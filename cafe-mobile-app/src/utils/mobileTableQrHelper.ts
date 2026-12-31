import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { toQR } from 'toqr';
import { getServerUrl } from '../config/api';
import apiClient from '../services/apiClient';
import { CafeTable } from '../types';

export const QR_BASE_URL_STORAGE_KEY = '@cafe_qr_base_url';
let cachedQrBaseUrl: string | null = null;

export interface TableQrBrandInfo {
  cafeName: string;
  branchName?: string;
  logo?: string;
}

export interface QrPathData {
  size: number;
  quietZone: number;
  viewBoxSize: number;
  pathData: string;
}

/**
 * Generates an SVG path representation of the QR code matrix for crisp rendering
 * in both React Native (`react-native-svg`) and printable HTML templates.
 */
export function buildQrSvgPath(content: string, quietZone = 2): QrPathData {
  const modules = toQR(content, 0);
  const size = Math.max(1, Math.round(Math.sqrt(modules.length)));
  const viewBoxSize = size + quietZone * 2;
  const parts: string[] = [];

  for (let y = 0; y < size; y++) {
    let x = 0;
    while (x < size) {
      if (modules[y * size + x]) {
        const startX = x;
        while (x < size && modules[y * size + x]) {
          x++;
        }
        const runLen = x - startX;
        parts.push(`M${startX + quietZone} ${y + quietZone}h${runLen}v1h-${runLen}z`);
      } else {
        x++;
      }
    }
  }

  return {
    size,
    quietZone,
    viewBoxSize,
    pathData: parts.join(''),
  };
}

// Pure-JS uncompressed PNG encoder for QR matrices (zero native dependencies)
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false);
  return out;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const trip = (b0 << 16) | (b1 << 8) | b2;
    out += chars[(trip >> 18) & 63];
    out += chars[(trip >> 12) & 63];
    out += i + 1 < bytes.length ? chars[(trip >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? chars[trip & 63] : '=';
  }
  return out;
}

function buildQrPngBase64(qrUrl: string, scale = 16, quietZone = 3): string {
  const modules = toQR(qrUrl, 0);
  const modSize = Math.max(1, Math.round(Math.sqrt(modules.length)));
  const totalMods = modSize + quietZone * 2;
  const imgSize = totalMods * scale;

  // Grayscale 8-bit raw scanlines (1 filter byte + imgSize pixels per row)
  const rowStride = 1 + imgSize;
  const raw = new Uint8Array(rowStride * imgSize);
  raw.fill(255); // white background

  for (let py = 0; py < imgSize; py++) {
    const rowOff = py * rowStride;
    raw[rowOff] = 0; // filter type 0
    const my = Math.floor(py / scale) - quietZone;
    if (my >= 0 && my < modSize) {
      for (let mx = 0; mx < modSize; mx++) {
        if (modules[my * modSize + mx]) {
          const startX = rowOff + 1 + (mx + quietZone) * scale;
          raw.fill(20, startX, startX + scale); // dark #141414 module
        }
      }
    }
  }

  // Zlib stream with uncompressed stored blocks (max 65535 bytes each)
  const blockMax = 65535;
  const numBlocks = Math.ceil(raw.length / blockMax);
  const zlibBuf = new Uint8Array(2 + raw.length + numBlocks * 5 + 4);
  let zp = 0;
  zlibBuf[zp++] = 0x78;
  zlibBuf[zp++] = 0x01;
  for (let off = 0; off < raw.length; off += blockMax) {
    const len = Math.min(blockMax, raw.length - off);
    const isFinal = off + len >= raw.length ? 1 : 0;
    zlibBuf[zp++] = isFinal;
    zlibBuf[zp++] = len & 0xff;
    zlibBuf[zp++] = (len >> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    zlibBuf[zp++] = nlen & 0xff;
    zlibBuf[zp++] = (nlen >> 8) & 0xff;
    zlibBuf.set(raw.subarray(off, off + len), zp);
    zp += len;
  }
  const adler = adler32(raw);
  new DataView(zlibBuf.buffer).setUint32(zp, adler, false);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, imgSize, false);
  ihdrView.setUint32(4, imgSize, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const c1 = pngChunk('IHDR', ihdr);
  const c2 = pngChunk('IDAT', zlibBuf);
  const c3 = pngChunk('IEND', new Uint8Array(0));
  const png = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
  let p = 0;
  png.set(sig, p); p += sig.length;
  png.set(c1, p); p += c1.length;
  png.set(c2, p); p += c2.length;
  png.set(c3, p);
  return uint8ToBase64(png);
}

async function saveQrPngToGallery(qrUrl: string, fileName: string): Promise<void> {
  const safeName = fileName.endsWith('.png') ? fileName : `${fileName}.png`;
  const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!baseDir) {
    throw new Error('Local storage directory unavailable');
  }
  const pngUri = `${baseDir}${safeName}`;
  const b64 = buildQrPngBase64(qrUrl, 16, 3);
  await FileSystem.writeAsStringAsync(pngUri, b64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (perm.granted) {
    await MediaLibrary.saveToLibraryAsync(pngUri);
    return;
  }

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(pngUri, {
      mimeType: 'image/png',
      dialogTitle: 'Save QR Image',
      UTI: 'public.png',
    });
    return;
  }

  throw new Error('Photos / Gallery permission is required to save QR image.');
}

/**
 * Resolves the default customer QR ordering web base URL (port 5173 by default in dev,
 * matching the web POS app route `/qr-order`).
 */
export async function resolveDefaultQrBaseUrl(): Promise<string> {
  if (cachedQrBaseUrl) {
    return cachedQrBaseUrl;
  }

  try {
    const saved = await AsyncStorage.getItem(QR_BASE_URL_STORAGE_KEY);
    if (saved && saved.trim()) {
      cachedQrBaseUrl = saved.trim().replace(/\/+$/, '');
      return cachedQrBaseUrl;
    }
  } catch {
    // ignore storage read failures
  }

  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    const host = window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') {
      cachedQrBaseUrl = window.location.origin.replace(/\/+$/, '');
      return cachedQrBaseUrl;
    }
  }

  // Instant derivation from active API server host (avoids blocking on network call)
  try {
    const apiUrl = await getServerUrl();
    const match = apiUrl.match(/^https?:\/\/([^:/]+)/);
    if (match && match[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
      cachedQrBaseUrl = `http://${match[1]}:5173`;
      return cachedQrBaseUrl;
    }
  } catch {
    // ignore
  }

  try {
    const res = await apiClient.get('/cafe/tables/qr-lan-host', { timeout: 1200 });
    const lanIp = res.data?.lanIp || res.data?.data?.lanIp;
    if (lanIp && typeof lanIp === 'string' && lanIp !== '127.0.0.1' && lanIp !== 'localhost') {
      cachedQrBaseUrl = `http://${lanIp}:5173`;
      return cachedQrBaseUrl;
    }
  } catch {
    // fallback
  }

  cachedQrBaseUrl = 'http://10.137.22.157:5173';
  return cachedQrBaseUrl;
}

export async function saveQrBaseUrl(baseUrl: string): Promise<string> {
  const cleaned = baseUrl.trim().replace(/\/+$/, '');
  cachedQrBaseUrl = cleaned || null;
  if (cleaned) {
    await AsyncStorage.setItem(QR_BASE_URL_STORAGE_KEY, cleaned).catch(() => {});
  } else {
    await AsyncStorage.removeItem(QR_BASE_URL_STORAGE_KEY).catch(() => {});
  }
  return cleaned;
}

export function buildCommonMenuQrUrl(
  baseUrl: string,
  businessId: number,
  branchId?: number | null
): string {
  const cleanBase = (baseUrl || '').trim().replace(/\/+$/, '');
  const params = [`businessId=${encodeURIComponent(String(businessId || 1))}`];
  if (branchId != null && branchId > 0) {
    params.push(`branchId=${encodeURIComponent(String(branchId))}`);
  }
  return `${cleanBase}/qr-order?${params.join('&')}`;
}

export function buildTableQrUrl(
  baseUrl: string,
  tableId: number,
  businessId: number,
  branchId?: number | null
): string {
  const cleanBase = (baseUrl || '').trim().replace(/\/+$/, '');
  const params = [`businessId=${encodeURIComponent(String(businessId || 1))}`, `tableId=${encodeURIComponent(String(tableId))}`];
  if (branchId != null && branchId > 0) {
    params.push(`branchId=${encodeURIComponent(String(branchId))}`);
  }
  return `${cleanBase}/qr-order?${params.join('&')}`;
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderCardHtml(
  table: CafeTable | undefined,
  qrUrl: string,
  brand: TableQrBrandInfo
): string {
  const { viewBoxSize, pathData } = buildQrSvgPath(qrUrl, 2);
  const badgeText = table ? `TABLE ${escapeHtml(table.tableNumber)}` : 'SCAN TO ORDER';
  const subText = table
    ? `${table.seatingCapacity || 4} Seats • ${escapeHtml(table.section || 'Main Hall')}`
    : 'Select Your Table • Browse Menu • Confirm Order';
  const safeLogo =
    brand.logo && brand.logo.trim().length > 0 && brand.logo.trim().length < 250000
      ? brand.logo.trim()
      : '';
  const logoHtml = safeLogo
    ? `<img src="${escapeHtml(safeLogo)}" alt="Logo" style="width:44px;height:44px;border-radius:10px;object-fit:cover;border:1.5px solid #e7d8c9;background:#fff;" />`
    : `<div style="width:44px;height:44px;border-radius:10px;background:linear-gradient(135deg,#8B4513,#C18553);color:#fff;font-weight:800;font-size:20px;display:flex;align-items:center;justify-content:center;">${escapeHtml(
        (brand.cafeName || 'C').charAt(0).toUpperCase()
      )}</div>`;

  return `
    <div class="qr-card">
      <div class="accent-bar"></div>
      <div class="brand-row">
        ${logoHtml}
        <div class="brand-meta">
          <div class="cafe-name">${escapeHtml(brand.cafeName || 'Our Cafe')}</div>
          ${brand.branchName ? `<div class="branch-name">${escapeHtml(brand.branchName)}</div>` : ''}
        </div>
      </div>

      <div class="qr-frame">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" width="188" height="188" shape-rendering="crispEdges">
          <rect width="100%" height="100%" fill="#FFFFFF" />
          <path d="${pathData}" fill="#1E140E" />
        </svg>
      </div>

      <div class="table-pill">${badgeText}</div>
      <div class="table-sub">${subText}</div>
      <div class="scan-cta">Scan with Phone Camera to Order</div>
      <div class="scan-sub">Browse menu &amp; place your order from your table</div>
    </div>
  `;
}

function wrapQrPrintDocument(cardsHtml: string, title: string, isMulti = false): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background: #FFFBF7;
      color: #1E140E;
    }
    .grid {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 20px;
    }
    .qr-card {
      width: ${isMulti ? '290px' : '320px'};
      background: #FFFFFF;
      border: 1.5px solid #E5D4C3;
      border-radius: 18px;
      overflow: hidden;
      padding: 18px 18px 20px;
      text-align: center;
      box-shadow: 0 6px 20px rgba(74, 44, 24, 0.08);
      page-break-inside: avoid;
      break-inside: avoid;
      position: relative;
    }
    .accent-bar {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 6px;
      background: linear-gradient(90deg, #8B4513, #C18553);
    }
    .brand-row {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      margin-top: 6px;
      margin-bottom: 14px;
      text-align: left;
    }
    .cafe-name {
      font-size: 16px;
      font-weight: 800;
      color: #2B1A10;
      line-height: 1.2;
    }
    .branch-name {
      font-size: 11px;
      font-weight: 600;
      color: #8A6B53;
      margin-top: 2px;
    }
    .qr-frame {
      display: inline-flex;
      padding: 12px;
      background: #FFFFFF;
      border: 1.5px solid #F0E4D8;
      border-radius: 14px;
      margin-bottom: 14px;
    }
    .table-pill {
      display: inline-block;
      padding: 6px 18px;
      border-radius: 999px;
      background: #8B4513;
      color: #FFFFFF;
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.6px;
    }
    .table-sub {
      margin-top: 7px;
      font-size: 11px;
      font-weight: 600;
      color: #7D6250;
    }
    .scan-cta {
      margin-top: 12px;
      font-size: 13px;
      font-weight: 800;
      color: #2B1A10;
    }
    .scan-sub {
      margin-top: 3px;
      font-size: 11px;
      color: #8A6B53;
    }
    @media print {
      body { background: #FFFFFF; padding: 10px; }
      .qr-card { box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="grid">
    ${cardsHtml}
  </div>
</body>
</html>`;
}

export async function printCommonQrMobile(
  qrUrl: string,
  brand: TableQrBrandInfo
): Promise<void> {
  const html = wrapQrPrintDocument(
    renderCardHtml(undefined, qrUrl, brand),
    `${brand.cafeName || 'Cafe'} Menu QR`,
    false
  );
  await Print.printAsync({ html });
}

async function saveOrSharePdfFile(
  tempUri: string,
  fileName: string,
  dialogTitle: string,
  fallbackHtml: string
): Promise<void> {
  const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  let shareUri = tempUri;

  try {
    const baseDir = FileSystem.documentDirectory || FileSystem.cacheDirectory;
    if (baseDir) {
      const targetUri = `${baseDir}${safeName}`;
      await FileSystem.copyAsync({ from: tempUri, to: targetUri });
      shareUri = targetUri;
    }
  } catch {
    // keep tempUri if copy fails
  }

  if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
    try {
      const saf = FileSystem.StorageAccessFramework;
      const ANDROID_DIR_KEY = '@cafe_android_download_dir_uri_v1';
      let dirUri = await AsyncStorage.getItem(ANDROID_DIR_KEY).catch(() => null);
      if (!dirUri) {
        const initialUri = saf.getUriForDirectoryInRoot('Download');
        const perm = await saf.requestDirectoryPermissionsAsync(initialUri);
        if (perm.granted && perm.directoryUri) {
          dirUri = perm.directoryUri;
          await AsyncStorage.setItem(ANDROID_DIR_KEY, dirUri).catch(() => {});
        }
      }
      if (dirUri) {
        const b64 = await FileSystem.readAsStringAsync(shareUri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        const destUri = await saf.createFileAsync(dirUri, safeName, 'application/pdf');
        await saf.writeAsStringAsync(destUri, b64, {
          encoding: FileSystem.EncodingType.Base64,
        });
        return;
      }
    } catch {
      // Fallback to native Share sheet below
    }
  }

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(shareUri, {
      mimeType: 'application/pdf',
      dialogTitle,
      UTI: 'com.adobe.pdf',
    });
  } else {
    await Print.printAsync({ html: fallbackHtml });
  }
}

export async function downloadOrShareCommonQrMobile(
  qrUrl: string,
  brand: TableQrBrandInfo
): Promise<void> {
  const html = wrapQrPrintDocument(
    renderCardHtml(undefined, qrUrl, brand),
    `${brand.cafeName || 'Cafe'}-Menu-QR`,
    false
  );

  if (Platform.OS === 'web') {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${String(brand.cafeName || 'cafe').replace(/[^a-zA-Z0-9_-]/g, '')}-menu-qr.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return;
  }

  const safeBase = String(brand.cafeName || 'Cafe').replace(/[^a-zA-Z0-9_-]/g, '_') || 'Cafe';
  await saveQrPngToGallery(qrUrl, `${safeBase}-Menu-QR-${Date.now()}.png`);
}

export async function printSingleTableQrMobile(
  table: CafeTable,
  qrUrl: string,
  brand: TableQrBrandInfo
): Promise<void> {
  const html = wrapQrPrintDocument(
    renderCardHtml(table, qrUrl, brand),
    `Table ${table.tableNumber} QR`,
    false
  );
  await Print.printAsync({ html });
}

export async function printAllTableQrsMobile(
  tables: CafeTable[],
  baseUrl: string,
  businessId: number,
  branchId: number | null | undefined,
  brand: TableQrBrandInfo
): Promise<void> {
  if (!tables || tables.length === 0) return;
  const cards = tables
    .map((tbl) => renderCardHtml(tbl, buildTableQrUrl(baseUrl, tbl.id, businessId, branchId), brand))
    .join('\n');
  const html = wrapQrPrintDocument(cards, `${brand.cafeName || 'Cafe'} - All Table QRs`, true);
  await Print.printAsync({ html });
}

export async function downloadOrShareTableQrMobile(
  table: CafeTable,
  qrUrl: string,
  brand: TableQrBrandInfo
): Promise<void> {
  const html = wrapQrPrintDocument(
    renderCardHtml(table, qrUrl, brand),
    `Table-${table.tableNumber}-QR`,
    false
  );

  if (Platform.OS === 'web') {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `table-${String(table.tableNumber || table.id).replace(/[^a-zA-Z0-9_-]/g, '')}-qr.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return;
  }

  const safeTbl = String(table.tableNumber || table.id).replace(/[^a-zA-Z0-9_-]/g, '_');
  await saveQrPngToGallery(qrUrl, `Table-${safeTbl}-QR-${Date.now()}.png`);
}

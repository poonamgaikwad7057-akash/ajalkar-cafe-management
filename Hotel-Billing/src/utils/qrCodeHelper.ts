import { toQR } from 'toqr';

export interface TableQrCardData {
  tableId?: number;
  tableNumber?: string;
  isCommon?: boolean;
  section?: string;
  seatingCapacity?: number;
  qrUrl: string;
  cafeName: string;
  logo?: string;
  branchName?: string;
}

export function getQrMatrix(text: string): { size: number; data: Uint8Array } {
  const bytes = toQR(text, 0); // ECLevel.M
  const size = Math.round(Math.sqrt(bytes.length));
  return { size, data: bytes };
}

export function buildCommonMenuQrUrl(
  baseUrl: string,
  businessId: number | string,
  branchId?: number | string | null
): string {
  const cleanBase = (baseUrl || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
  const params = new URLSearchParams();
  params.set('businessId', String(businessId || 1));
  if (branchId != null) params.set('branchId', String(branchId));
  return `${cleanBase}/qr-order?${params.toString()}`;
}

export function buildTableQrUrl(
  baseUrl: string,
  businessId: number | string,
  branchId: number | string | null | undefined,
  table: { id: number; tableNumber: string }
): string {
  const cleanBase = (baseUrl || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
  const params = new URLSearchParams();
  params.set('businessId', String(businessId || 1));
  if (branchId != null) params.set('branchId', String(branchId));
  params.set('tableId', String(table.id));
  params.set('table', table.tableNumber);
  return `${cleanBase}/qr-order?${params.toString()}`;
}

export function renderQrToSvgDataUrl(text: string, margin = 3): string {
  const { size, data } = getQrMatrix(text);
  const total = size + margin * 2;
  let rects = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (data[y * size + x]) {
        rects += `<rect x="${x + margin}" y="${y + margin}" width="1" height="1" fill="#1E140E"/>`;
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#FFFFFF"/>${rects}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function renderTableQrCardCanvas(card: TableQrCardData): Promise<HTMLCanvasElement> {
  const width = 720;
  const height = 940;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Outer warm cream card background
  ctx.fillStyle = '#FFFDF9';
  ctx.fillRect(0, 0, width, height);

  // Decorative border
  ctx.strokeStyle = '#E6D5C3';
  ctx.lineWidth = 6;
  roundRectPath(ctx, 20, 20, width - 40, height - 40, 28);
  ctx.stroke();

  // Top header accent band
  ctx.fillStyle = '#FAF0E6';
  roundRectPath(ctx, 24, 24, width - 48, 175, 24);
  ctx.fill();

  let headerTextX = width / 2;
  ctx.textAlign = 'center';

  const logoImg = card.logo ? await loadImage(card.logo) : null;
  if (logoImg) {
    const logoSize = 72;
    const logoX = (width - logoSize) / 2;
    const logoY = 40;
    ctx.save();
    roundRectPath(ctx, logoX, logoY, logoSize, logoSize, 16);
    ctx.clip();
    ctx.drawImage(logoImg, logoX, logoY, logoSize, logoSize);
    ctx.restore();

    ctx.fillStyle = '#332218';
    ctx.font = 'bold 30px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText((card.cafeName || 'Cafe & Bistro').slice(0, 32), headerTextX, 146);
    ctx.fillStyle = '#8C6D58';
    ctx.font = '600 17px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(card.branchName ? `${card.branchName} · Scan to Order` : 'Scan QR to Order from Your Table', headerTextX, 176);
  } else {
    ctx.fillStyle = '#332218';
    ctx.font = 'bold 34px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText((card.cafeName || 'Cafe & Bistro').slice(0, 32), headerTextX, 102);
    ctx.fillStyle = '#8C6D58';
    ctx.font = '600 18px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(card.branchName ? `${card.branchName} · Scan to Order` : 'Scan QR to Order from Your Table', headerTextX, 142);
  }

  // QR Container box
  const qrBoxSize = 460;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = 230;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#EEDFCF';
  ctx.lineWidth = 3;
  roundRectPath(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 22);
  ctx.fill();
  ctx.stroke();

  // Draw QR matrix
  const { size, data } = getQrMatrix(card.qrUrl);
  const padding = 28;
  const drawArea = qrBoxSize - padding * 2;
  const cell = Math.floor(drawArea / size);
  const actualSize = cell * size;
  const startX = qrBoxX + Math.floor((qrBoxSize - actualSize) / 2);
  const startY = qrBoxY + Math.floor((qrBoxSize - actualSize) / 2);

  ctx.fillStyle = '#1E140E';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (data[y * size + x]) {
        ctx.fillRect(startX + x * cell, startY + y * cell, cell, cell);
      }
    }
  }

  // Badge pill
  const pillW = 360;
  const pillH = 68;
  const pillX = (width - pillW) / 2;
  const pillY = 725;
  ctx.fillStyle = '#934B2D';
  roundRectPath(ctx, pillX, pillY, pillW, pillH, 16);
  ctx.fill();

  const isCommon = card.isCommon || !card.tableNumber;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(isCommon ? 'SCAN TO ORDER' : `TABLE ${card.tableNumber}`, width / 2, pillY + 46);

  // Section & instruction footer
  ctx.fillStyle = '#5C4738';
  ctx.font = '600 20px Inter, system-ui, -apple-system, sans-serif';
  const metaText = isCommon
    ? 'Select Your Table · Browse Menu · Confirm Order'
    : [card.section || 'Main Hall', card.seatingCapacity ? `${card.seatingCapacity} Seats` : ''].filter(Boolean).join(' • ');
  ctx.fillText(metaText, width / 2, 834);

  ctx.fillStyle = '#8C6D58';
  ctx.font = '500 17px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('Point your phone camera at the QR code to view menu & place order', width / 2, 874);

  return canvas;
}

export async function downloadTableQrPng(card: TableQrCardData): Promise<void> {
  const canvas = await renderTableQrCardCanvas(card);
  const url = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  const isCommon = card.isCommon || !card.tableNumber;
  const safeName = isCommon
    ? (card.cafeName || 'Cafe').replace(/[^a-zA-Z0-9_-]/g, '_')
    : (card.tableNumber || 'Table').replace(/[^a-zA-Z0-9_-]/g, '_');
  link.href = url;
  link.download = isCommon ? `${safeName}_Menu_QR.png` : `Table_${safeName}_QR.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function printTableQrCards(cards: TableQrCardData[]): void {
  if (!cards.length) return;
  const isSingle = cards.length === 1;
  const cardsHtml = cards
    .map((card) => {
      const qrSvg = renderQrToSvgDataUrl(card.qrUrl, 2);
      const safeCafe = escapeHtml(card.cafeName || 'Cafe & Bistro');
      const safeBranch = card.branchName ? escapeHtml(card.branchName) : '';
      const isCommon = card.isCommon || !card.tableNumber;
      const safeTable = escapeHtml(card.tableNumber || '');
      const safeSection = escapeHtml(card.section || 'Main Hall');
      const badgeLabel = isCommon ? 'SCAN TO ORDER' : `TABLE ${safeTable}`;
      const subLabel = isCommon
        ? 'Select Your Table · Browse Menu · Confirm Order'
        : `${safeSection}${card.seatingCapacity ? ` • ${card.seatingCapacity} Seats` : ''}`;
      const logoHtml = card.logo
        ? `<img src="${card.logo}" alt="Logo" style="width:52px;height:52px;border-radius:12px;object-fit:cover;border:1px solid #E6D5C3;" />`
        : '';
      return `
        <div class="qr-print-card ${isSingle ? 'single' : ''}">
          <div class="qr-card-header">
            ${logoHtml}
            <div>
              <div class="qr-cafe-name">${safeCafe}</div>
              ${safeBranch ? `<div class="qr-branch-name">${safeBranch}</div>` : ''}
            </div>
          </div>
          <div class="qr-code-box">
            <img src="${qrSvg}" alt="${badgeLabel}" class="qr-img" />
          </div>
          <div class="qr-table-pill">${badgeLabel}</div>
          <div class="qr-section">${subLabel}</div>
          <div class="qr-caption">Scan with your phone camera to order</div>
        </div>
      `;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Table QR Codes - ${escapeHtml(cards[0]?.cafeName || 'Cafe')}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 20px; font-family: Inter, system-ui, -apple-system, sans-serif; background: #fff; color: #1e140e; }
    .qr-grid { display: grid; grid-template-columns: ${isSingle ? '1fr' : 'repeat(2, 1fr)'}; gap: 20px; max-width: ${isSingle ? '420px' : '820px'}; margin: 0 auto; }
    .qr-print-card { border: 2px solid #e6d5c3; border-radius: 18px; padding: 20px; text-align: center; background: #fffdf9; page-break-inside: avoid; break-inside: avoid; }
    .qr-print-card.single { padding: 28px; }
    .qr-card-header { display: flex; align-items: center; justify-content: center; gap: 12px; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid #f0e3d5; }
    .qr-cafe-name { font-size: 18px; font-weight: 800; color: #332218; }
    .qr-branch-name { font-size: 12px; font-weight: 600; color: #8c6d58; margin-top: 2px; }
    .qr-code-box { background: #fff; border: 1px solid #eedfcf; border-radius: 14px; padding: 12px; display: inline-block; margin: 6px 0 14px; }
    .qr-img { width: ${isSingle ? '250px' : '190px'}; height: ${isSingle ? '250px' : '190px'}; display: block; image-rendering: pixelated; }
    .qr-table-pill { display: inline-block; background: #934b2d; color: #fff; font-size: 17px; font-weight: 800; padding: 8px 24px; border-radius: 10px; letter-spacing: 0.04em; }
    .qr-section { margin-top: 10px; font-size: 13px; font-weight: 600; color: #5c4738; }
    .qr-caption { margin-top: 4px; font-size: 11px; color: #8c6d58; }
    @media print {
      body { padding: 8mm; }
      @page { size: A4 portrait; margin: 10mm; }
    }
  </style>
</head>
<body>
  <div class="qr-grid">${cardsHtml}</div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=750');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  } else {
    // Fallback using hidden iframe if popup blocked
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.print();
        setTimeout(() => iframe.remove(), 2000);
      }, 300);
    }
  }
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

import { CafeKOT, CafeSettingsConfig } from '../types';
import { printKotHardware } from '../services/hardwarePrintService';
import { bluetoothPrinterService } from '../services/bluetoothPrinterService';
import { printKotViaBluetooth } from '../services/bluetoothPrintSlipService';

export async function autoPrintKotSlip(
  kot: CafeKOT,
  settings?: CafeSettingsConfig | null,
  onStatus?: (type: 'success' | 'error' | 'info' | 'warning', msg: string) => void
): Promise<boolean> {
  if (!kot?.orderId) return false;

  // 1. Try connected Web Bluetooth thermal printer first
  if (bluetoothPrinterService.isSupported() && bluetoothPrinterService.isConnected()) {
    try {
      const printerName = await printKotViaBluetooth(kot, settings);
      onStatus?.('success', `KOT #${kot.kotNumber} printed via Bluetooth (${printerName})!`);
      return true;
    } catch (btErr) {
      console.warn('Bluetooth KOT auto-print failed, falling back to hardware spooler:', btErr);
    }
  }

  // 2. Fallback to OS direct hardware printer spooler via backend
  try {
    const kotPrinterName = settings?.kotPrinterDevice || settings?.receiptPrinter;
    const paperWidth =
      (settings?.paperWidth as '58mm' | '80mm') ||
      (kotPrinterName?.includes('58mm') || settings?.receiptPrinter?.includes('58mm') ? '58mm' : '80mm');
    const copies = settings?.kotCopies ? parseInt(settings.kotCopies.replace(/\D/g, ''), 10) || 1 : 1;

    const res = await printKotHardware(kot.orderId, {
      printerName: kotPrinterName,
      paperWidth,
      copies,
      cutPaper: settings?.cutPaper ?? true,
      kotId: kot.id,
      kotNumber: kot.kotNumber,
    });
    if (res?.success) {
      onStatus?.('success', `KOT #${kot.kotNumber} printed to printer (${res.printerUsed || 'Ready'})!`);
      return true;
    }
  } catch (err) {
    console.warn('Hardware KOT auto-print failed:', err);
  }
  return false;
}

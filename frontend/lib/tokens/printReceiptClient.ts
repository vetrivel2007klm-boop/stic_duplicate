import { printTokenReceipt } from '@/lib/tokens/actions';
import { labelPrinter } from '@/lib/tokens/labelPrinter/singleton';
import { getPrinterSettings } from '@/lib/tokens/thermalPrinterUtils';
import { formatISTDateDMY } from '@/lib/tokens/timeUtils';

export interface ReceiptInput {
  tokenNumber: string;
  studentId: string;
  studentName: string;
  department?: string;
  category?: 'Student' | 'Intern';
  startupName?: string;
  session?: string;
  date: string;
  time: string;
}

/**
 * Prints a token: on the USB thermal printer attached to the server machine, or (per Printer Settings)
 * on the Bluetooth label printer paired to this browser.
 * Shows an alert if printing fails so the counter staff notice immediately.
 */
export async function printReceipt(token: ReceiptInput | null | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    if (getPrinterSettings().printMethod === 'bluetooth') {
      const isIntern = token.category === 'Intern' || token.studentId.startsWith('INT-');
      await labelPrinter.print({
        name: token.studentName,
        instituteId: token.studentId,
        category: isIntern ? 'Intern' : 'Student',
        dept: isIntern ? token.startupName || token.department : token.department,
        session: (token.session || 'LUNCH').toUpperCase() as 'BREAKFAST' | 'LUNCH' | 'DINNER',
        date: formatISTDateDMY(token.date),
        tokenNumber: token.tokenNumber,
      });
      return true;
    }
    const res = await printTokenReceipt({
      ...token,
      session: token.session || 'MEAL',
    });
    if (!res.success) {
      window.alert(`Printer error: ${res.message}`);
      return false;
    }
    return true;
  } catch (e: any) {
    window.alert(`Printer error: ${e?.message || 'could not reach the server'}`);
    return false;
  }
}

'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getMealSession, formatISTDateDMY, formatISTTime } from '@/lib/tokens/timeUtils';
import { getPrinterSettings, type PrinterSettings } from '@/lib/tokens/thermalPrinterUtils';
import { TICKET_TITLE, tokenSerial } from '@/lib/tokens/tokenFormat';

export interface TokenPrintData {
  tokenNumber: string;
  studentId: string;
  studentName: string;
  department?: string;
  year?: number;
  date: string;
  time: string;
  session?: string;
  isTestPrint?: boolean;
  category?: 'Student' | 'Intern';
  startupName?: string;
}

interface TokenPrintSlipProps {
  token: TokenPrintData | null;
  onClose?: () => void;
  autoPrint?: boolean;
}

export default function TokenPrintSlip({ token, onClose, autoPrint = false }: TokenPrintSlipProps) {
  const [mounted, setMounted] = useState(false);
  const [settings, setSettings] = useState<PrinterSettings>(() => getPrinterSettings());

  useEffect(() => {
    // Client-only: portal target and saved settings exist only after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSettings(getPrinterSettings());

    const handleSettingsChange = (e: Event) => {
      const customEvent = e as CustomEvent<PrinterSettings>;
      if (customEvent.detail) {
        setSettings(customEvent.detail);
      }
    };

    window.addEventListener('thermal-printer-settings-changed', handleSettingsChange);
    return () => {
      window.removeEventListener('thermal-printer-settings-changed', handleSettingsChange);
    };
  }, []);

  // Printing is done by the server over raw ESC/POS (see src/lib/thermalPrinter.ts).
  // This component only renders the browser-print fallback layout.

  if (!token) return null;

  const sessionName = token.session || getMealSession();
  const is58mm = settings.paperWidth === '58mm';

  const printContent = (
    <div
      id="token-slip-printable"
      className={`hidden print:block text-black bg-white font-mono p-1 ${
        is58mm ? 'slip-58mm max-w-[58mm] text-[10px]' : 'slip-80mm max-w-[80mm] text-[11px]'
      }`}
    >
      {/* Test Print Header Banner */}
      {token.isTestPrint && (
        <div className="border-2 border-black border-dashed p-1 mb-2 text-center text-[10px] font-bold">
          <div>*** DIAGNOSTIC TEST SLIP ***</div>
          <div className="text-[9px] font-normal">HARDWARE CALIBRATION & ALIGNMENT</div>
          <div className="mt-1 tracking-widest text-[8px]">████████████████████████</div>
        </div>
      )}

      {/* Institution & Counter Header */}
      <div className="text-center font-bold uppercase tracking-wide border-b-2 border-black pb-1.5 mb-2">
        <div className={is58mm ? 'text-[12px] font-black leading-tight' : 'text-[15px] font-black leading-tight'}>
          {settings.headerTitle}
        </div>
        <div className="text-[9px] font-semibold tracking-normal text-slate-800 mt-0.5">
          FOOD TOKEN SYSTEM · MESS COUNTER
        </div>
      </div>

      {/* TOKEN NUMBER label, INCUBATION - 001, then the date and the meal beside each other */}
      <div className="text-center my-2 border-2 border-black p-2 rounded">
        <div className="text-[9px] uppercase tracking-wider font-bold">TOKEN NUMBER</div>
        <div className={`font-black uppercase tracking-widest flex items-baseline justify-center gap-2 ${is58mm ? 'text-xl' : 'text-2xl'}`}>
          <span>{TICKET_TITLE}</span>
          <span>-</span>
          <span className="font-mono">{tokenSerial(token.tokenNumber)}</span>
        </div>
        <div className={`font-extrabold font-mono mt-1 flex items-center justify-center gap-3 ${is58mm ? 'text-xs' : 'text-sm'}`}>
          <span>{formatISTDateDMY(token.date)}</span>
          <span className="uppercase">{sessionName}</span>
        </div>
      </div>

      {/* Student & Project Details Table */}
      <div className="space-y-1 my-2 border-b-2 border-black pb-2 font-mono leading-tight">
        <div className="flex justify-between items-baseline gap-1">
          <span className="font-semibold text-slate-800">
            {token.category === 'Intern' || token.studentId.startsWith('INT-') ? 'INTERN:' : 'STUDENT:'}
          </span>
          <span className="font-bold text-right truncate">{token.studentName}</span>
        </div>
        <div className="flex justify-between items-baseline gap-1">
          <span className="font-semibold text-slate-800">ID NO:</span>
          <span className="font-bold text-right">
            {token.category === 'Intern' || token.studentId.startsWith('INT-')
              ? `${token.studentId} (Startup Intern)`
              : token.studentId}
          </span>
        </div>
        <div className="flex justify-between items-baseline gap-1">
          <span className="font-semibold text-slate-800">TIME:</span>
          <span className="text-right">{formatISTTime(token.time)}</span>
        </div>
      </div>

      {/* Security & Validity Disclaimer */}
      <div className="text-[8px] text-center text-slate-700 leading-tight pt-1 border-t border-dashed border-black">
        <div>{settings.footerDisclaimer}</div>
        <div className="mt-0.5">Printed via Incubation Hardware Terminal</div>
      </div>

      {/* Feed & Cut Margin Buffer (Ensures physical cutter doesn't clip text) */}
      <div className="pt-8 text-center text-[7px] text-slate-400 select-none">
        - - - - - - - - - - - - - - - - - -
      </div>
    </div>
  );

  return (
    <>
      {mounted && typeof document !== 'undefined' && createPortal(printContent, document.body)}
    </>
  );
}

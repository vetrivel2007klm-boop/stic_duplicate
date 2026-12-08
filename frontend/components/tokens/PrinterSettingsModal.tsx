'use client';

import { useSyncExternalStore } from 'react';
import { tokenFetch } from '@/lib/tokens/actions';
import { labelPrinter } from '@/lib/tokens/labelPrinter/singleton';

import { useState, useEffect } from 'react';
import {
  getPrinterSettings,
  savePrinterSettings,
  getDiagnosticTestTokenData,
  type PrinterSettings,
  type PaperWidth,
} from '@/lib/tokens/thermalPrinterUtils';
import type { TokenPrintData } from './TokenPrintSlip';

interface PrinterSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTriggerTestPrint: (testToken: TokenPrintData) => void;
}

export default function PrinterSettingsModal({
  isOpen,
  onClose,
  onTriggerTestPrint,
}: PrinterSettingsModalProps) {
  const [settings, setSettings] = useState<PrinterSettings>(() => getPrinterSettings());
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (isOpen) {
      // Re-read the saved settings each time the dialog opens.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSettings(getPrinterSettings());
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSavedNotice(false);
    }
  }, [isOpen]);

  const labelStatus = useSyncExternalStore(labelPrinter.subscribe, labelPrinter.getStatus, () => 'disconnected' as const);
  const labelError = useSyncExternalStore(labelPrinter.subscribe, labelPrinter.getError, () => null);

  if (!isOpen) return null;

  const handleSave = (updated: Partial<PrinterSettings>) => {
    const next = savePrinterSettings(updated);
    setSettings(next);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleConnectLabelPrinter = async () => {
    // Directly from the click: the browser only shows its port picker for a user gesture.
    try {
      await labelPrinter.connect();
    } catch {
      /* shown through labelError */
    }
  };

  const handleTestPrintClick = async () => {
    if (settings.printMethod === 'bluetooth') {
      try {
        await labelPrinter.print({
          name: 'Printer Test',
          instituteId: 'TEST-001',
          category: 'Student',
          dept: 'Label alignment check',
          session: 'LUNCH',
          date: new Date().toLocaleDateString('en-GB').replace(/\//g, '-'),
          tokenNumber: 'TEST-001',
        });
      } catch (e: any) {
        window.alert(`Printer error: ${e?.message || 'could not print'}`);
      }
      return;
    }
    try {
      const res = await tokenFetch('/api/tokens/printer/test', { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.success) window.alert(`Printer error: ${body.message || res.statusText}`);
    } catch (e: any) {
      window.alert(`Printer error: ${e?.message || 'could not reach the server'}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center text-lg">
              🖨️
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Thermal Printer Configuration</h2>
              <p className="text-xs text-slate-500">Hardware settings & diagnostic testing for POS receipt printers</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center text-lg transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-sm">
          {savedNotice && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-3.5 py-2.5 rounded-lg flex items-center gap-2">
              <span className="text-emerald-600 font-bold">✓</span>
              <span>Printer settings saved successfully!</span>
            </div>
          )}

          {/* Print method */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">Print Method</label>
            <div className="grid grid-cols-2 gap-3">
              {([
                ['server', 'USB thermal printer', 'Prints on the printer attached to the computer running this app.'],
                ['bluetooth', 'Bluetooth label printer', 'Prints from this browser to a label printer paired to this computer (needs HTTPS).'],
              ] as const).map(([value, title, hint]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => handleSave({ printMethod: value })}
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    settings.printMethod === value
                      ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-500/20 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="font-bold text-slate-900">{title}</div>
                  <div className="text-xs text-slate-500 mt-1 leading-normal">{hint}</div>
                </button>
              ))}
            </div>
            {settings.printMethod === 'bluetooth' && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    labelStatus === 'connected' ? 'bg-emerald-500' : labelStatus === 'connecting' ? 'bg-amber-500' : labelStatus === 'error' ? 'bg-rose-500' : 'bg-slate-400'
                  }`}
                />
                <span className="flex-1 text-xs font-semibold text-slate-800">
                  {labelStatus === 'connected'
                    ? 'Label printer connected'
                    : labelStatus === 'connecting'
                      ? 'Connecting…'
                      : labelStatus === 'error'
                        ? labelError || 'Printer error'
                        : labelPrinter.isSupported()
                          ? 'Label printer not connected'
                          : 'This browser does not support Web Serial (use Chrome or Edge over HTTPS)'}
                </span>
                {labelStatus === 'connected' ? (
                  <button type="button" onClick={() => void labelPrinter.disconnect()} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer bg-white">
                    Disconnect
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleConnectLabelPrinter}
                    disabled={labelStatus === 'connecting' || !labelPrinter.isSupported()}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Connect printer
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Paper Width Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
              Thermal Paper Roll Width
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleSave({ paperWidth: '80mm' })}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                  settings.paperWidth === '80mm'
                    ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-500/20 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">80 mm Standard POS</span>
                  {settings.paperWidth === '80mm' && (
                    <span className="w-2 h-2 rounded-full bg-indigo-600" />
                  )}
                </div>
                <div className="text-xs text-slate-500 mt-1 leading-normal">
                  Standard 3-inch wide receipt roll (POS-80, Epson, TVS, Xprinter, Helett).
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSave({ paperWidth: '58mm' })}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                  settings.paperWidth === '58mm'
                    ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-500/20 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">58 mm Compact POS</span>
                  {settings.paperWidth === '58mm' && (
                    <span className="w-2 h-2 rounded-full bg-indigo-600" />
                  )}
                </div>
                <div className="text-xs text-slate-500 mt-1 leading-normal">
                  2-inch mini receipt roll (POS-58, portable Bluetooth/USB thermal units).
                </div>
              </button>
            </div>
          </div>

          {/* Automation & Behavior Toggles */}
          <div className="space-y-3 pt-1">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
              Printing Automation
            </label>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3.5">
              <div>
                <div className="font-bold text-slate-900 text-xs">Auto-print on token issue</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Tokens print directly on the USB thermal printer attached to the computer running this app
                  (Breakfast and Lunch by default; set AUTO_PRINT_SESSIONS in .env to change).
                </div>
              </div>

              <div className="border-t border-slate-200" />

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.includeQrCode}
                  onChange={(e) => handleSave({ includeQrCode: e.target.checked })}
                  className="mt-0.5 w-4 h-4 rounded text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                />
                <div>
                  <div className="font-bold text-slate-900 text-xs">
                    Include Scannable Verification QR Code
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Embeds high-density 203 DPI QR code on physical slip for counter staff to scan and verify.
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* Diagnostic Hardware Test Action */}
          <div className="border-t border-slate-200 pt-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                <div className="font-bold text-xs text-slate-900">Physical Machine Verification</div>
                <div className="text-xs text-slate-500">Prints alignment markers & thermal density test block</div>
              </div>
              <button
                type="button"
                onClick={handleTestPrintClick}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white font-semibold text-xs hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
              >
                <span>🖨️</span>
                <span>Print Diagnostic Test Slip</span>
              </button>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-indigo-600 text-white font-semibold text-xs hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

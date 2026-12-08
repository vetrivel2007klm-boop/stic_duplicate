'use client';

import { PrintService, createDefaultPrinterTransport } from './PrintService';
import type { TokenPrintPayload } from './types';

/**
 * The browser-side Bluetooth label printer (TSPL over Web Serial). One connection per tab, shared by
 * the printer settings dialog and the token screens. Needs HTTPS (or localhost) and an OS-paired printer.
 */
export type LabelPrinterStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

let service: PrintService | null = null;
let status: LabelPrinterStatus = 'disconnected';
let errorMessage: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function getService(): PrintService {
  if (!service) {
    service = new PrintService(createDefaultPrinterTransport());
    service.onDisconnect(() => {
      status = 'disconnected';
      emit();
    });
  }
  return service;
}

export const labelPrinter = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getStatus: () => status,
  getError: () => errorMessage,
  isSupported: () => typeof navigator !== 'undefined' && ('serial' in navigator || process.env.NEXT_PUBLIC_PRINTER_MODE === 'mock'),

  /** Call straight from a click handler: the browser only opens its port picker for a user gesture. */
  async connect(): Promise<void> {
    status = 'connecting';
    errorMessage = null;
    emit();
    try {
      await getService().connect();
      status = 'connected';
    } catch (err) {
      status = 'error';
      errorMessage = err instanceof Error ? err.message : 'Failed to connect to the printer.';
      throw err;
    } finally {
      emit();
    }
  },

  async disconnect(): Promise<void> {
    await getService().disconnect();
    status = 'disconnected';
    emit();
  },

  async print(payload: TokenPrintPayload): Promise<void> {
    if (!getService().isConnected()) throw new Error('The Bluetooth label printer is not connected. Connect it in Printer Settings.');
    await getService().print(payload);
  },
};

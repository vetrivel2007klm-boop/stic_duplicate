import type { PrinterTransport } from "../PrinterTransport";

export interface MockPrinterTransportOptions {
  /**
   * If set to N > 0, every Nth `print()` call (1-indexed) rejects with a
   * simulated failure — lets the failure/reprint UI path be exercised
   * without hardware.
   */
  failEveryNthPrint?: number;
  connectLatencyMs?: number;
  /** Simulated per-byte transmission latency, added to `minPrintLatencyMs`. */
  printLatencyMsPerByte?: number;
  minPrintLatencyMs?: number;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * In-memory `PrinterTransport` for local dev and demoing without hardware.
 * Logs the rendered label bytes to the console with simulated latency
 * standing in for the real serial round-trip.
 */
export class MockPrinterTransport implements PrinterTransport {
  private readonly options: Required<MockPrinterTransportOptions>;
  private readonly disconnectCallbacks: Array<() => void> = [];
  private connected = false;
  private printAttempts = 0;

  constructor(options: MockPrinterTransportOptions = {}) {
    this.options = {
      failEveryNthPrint: options.failEveryNthPrint ?? 0,
      connectLatencyMs: options.connectLatencyMs ?? 400,
      printLatencyMsPerByte: options.printLatencyMsPerByte ?? 0.5,
      minPrintLatencyMs: options.minPrintLatencyMs ?? 300,
    };
  }

  isConnected(): boolean {
    return this.connected;
  }

  onDisconnect(cb: () => void): void {
    this.disconnectCallbacks.push(cb);
  }

  async connect(): Promise<void> {
    await delay(this.options.connectLatencyMs);
    this.connected = true;
     
    console.info("[MockPrinterTransport] connected");
  }

  async print(bytes: Uint8Array): Promise<void> {
    if (!this.connected) {
      throw new Error("MockPrinterTransport: cannot print while disconnected.");
    }

    this.printAttempts += 1;
    const attempt = this.printAttempts;
    const latencyMs = Math.max(this.options.minPrintLatencyMs, bytes.length * this.options.printLatencyMsPerByte);
    await delay(latencyMs);

    const text = new TextDecoder().decode(bytes);
     
    console.info(`[MockPrinterTransport] print attempt #${attempt} (${bytes.length} bytes):\n${text}`);

    if (this.options.failEveryNthPrint > 0 && attempt % this.options.failEveryNthPrint === 0) {
      throw new Error(`MockPrinterTransport: simulated failure on print attempt #${attempt}`);
    }
  }

  async disconnect(): Promise<void> {
    this.connected = false;
     
    console.info("[MockPrinterTransport] disconnected");
  }

  /** Test/demo helper: simulate the physical device dropping the link. */
  simulateDisconnect(): void {
    if (!this.connected) return;
    this.connected = false;
    for (const cb of this.disconnectCallbacks) {
      cb();
    }
  }
}

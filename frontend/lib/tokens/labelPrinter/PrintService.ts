import type { PrinterTransport } from "./PrinterTransport";
import { DEFAULT_RASTER_CONFIG, type RasterLabelConfig, rasterizeLabel } from "./raster/rasterize";
import { MockPrinterTransport } from "./mock/MockPrinterTransport";
import { SerialPrinterTransport } from "./serial/SerialPrinterTransport";
import { buildTsplPrintJob } from "./tspl/tsplEncoder";
import type { TokenPrintPayload } from "./types";

/**
 * Single wiring point for real-vs-mock transport selection. Set
 * `NEXT_PUBLIC_PRINTER_MODE=mock` in the env to use `MockPrinterTransport`
 * (no hardware needed); anything else uses the real `SerialPrinterTransport`.
 *
 * Real hardware talks over Web Serial, not Web Bluetooth — confirmed via
 * packet capture that the printer's TSPL parser lives on Classic Bluetooth
 * (Serial Port Profile), which only Web Serial (after OS-level Bluetooth
 * pairing) can reach. See the food_token PRINTER_SETUP.md notes.
 */
export function createDefaultPrinterTransport(): PrinterTransport {
  if (process.env.NEXT_PUBLIC_PRINTER_MODE === "mock") {
    return new MockPrinterTransport();
  }
  return new SerialPrinterTransport();
}

/**
 * Orchestrates TokenPrintPayload -> canvas raster -> TSPL bytes ->
 * transport.print(). Constructed with an injected `PrinterTransport` so the
 * UI never has to know or care whether it's talking to real hardware or the
 * mock.
 */
export class PrintService {
  constructor(
    private readonly transport: PrinterTransport,
    private readonly labelConfig: RasterLabelConfig = DEFAULT_RASTER_CONFIG,
  ) {}

  /** Render `payload` and send it to the printer. Issue-outcome-agnostic — call this the same way whether it's a fresh issue or a reprint. */
  async print(payload: TokenPrintPayload): Promise<void> {
    const bitmap = await rasterizeLabel(payload, this.labelConfig);
    const bytes = buildTsplPrintJob(bitmap);
    await this.transport.print(bytes);
  }

  connect(): Promise<void> {
    return this.transport.connect();
  }

  disconnect(): Promise<void> {
    return this.transport.disconnect();
  }

  isConnected(): boolean {
    return this.transport.isConnected();
  }

  onDisconnect(cb: () => void): void {
    this.transport.onDisconnect(cb);
  }
}

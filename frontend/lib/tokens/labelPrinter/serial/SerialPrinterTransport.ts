import type { PrinterTransport } from "../PrinterTransport";
import { Mutex } from "../util/mutex";

/**
 * Real transport, over the Web Serial API rather than Web Bluetooth.
 *
 * CONFIRMED (not guessed) via a packet capture of the printer's own Android
 * app: the printer's actual TSPL command parser lives on Classic Bluetooth
 * (RFCOMM / Serial Port Profile), not the BLE GATT service this project
 * initially targeted. Web Bluetooth is BLE-only and architecturally cannot
 * reach Classic SPP at all — no amount of correct byte content over BLE
 * would ever have worked. Web Serial, by contrast, can open whatever serial
 * port the OS exposes for a Bluetooth-SPP-paired device (a COM port on
 * Windows, a /dev/cu.* device on macOS) once it's paired at the OS level
 * (System Settings / Bluetooth on macOS, "Add device" on Windows) — that
 * OS-level pairing is a prerequisite this transport can't do on its own.
 *
 * IMPORTANT: `connect()` must be called directly from within a user gesture
 * handler (a button's onClick), with nothing awaited beforehand — browsers
 * reject `navigator.serial.requestPort()` calls that aren't the direct
 * result of user interaction, the same rule Web Bluetooth has.
 */

const DEFAULT_BAUD_RATE = 9600; // Bluetooth SPP virtual ports ignore the physical baud rate; this is a formality most drivers require regardless.

export class SerialPrinterTransport implements PrinterTransport {
  private readonly mutex = new Mutex();
  private readonly disconnectCallbacks: Array<() => void> = [];
  private readonly baudRate: number;

  private port: SerialPort | null = null;
  private connected = false;

  constructor(baudRate: number = DEFAULT_BAUD_RATE) {
    this.baudRate = baudRate;
    if (typeof navigator !== "undefined" && navigator.serial) {
      navigator.serial.addEventListener("disconnect", this.handleSerialDisconnect);
    }
  }

  isConnected(): boolean {
    return this.connected;
  }

  onDisconnect(cb: () => void): void {
    this.disconnectCallbacks.push(cb);
  }

  connect(): Promise<void> {
    return this.mutex.runExclusive(async () => {
      if (typeof navigator === "undefined" || !navigator.serial) {
        throw new Error("Web Serial is not available in this browser.");
      }

      const port = await navigator.serial.requestPort();
      try {
        await port.open({ baudRate: this.baudRate });
        this.port = port;
        this.connected = true;
      } catch (err) {
        this.resetConnectionState();
        throw err;
      }
    });
  }

  print(bytes: Uint8Array): Promise<void> {
    return this.mutex.runExclusive(async () => {
      if (!this.connected || !this.port?.writable) {
        throw new Error("Printer is not connected.");
      }
      const writer = this.port.writable.getWriter();
      try {
        await writer.write(bytes);
      } finally {
        writer.releaseLock();
      }
    });
  }

  disconnect(): Promise<void> {
    return this.mutex.runExclusive(async () => {
      if (this.port) {
        try {
          await this.port.close();
        } catch {
          // best effort — port may already be gone (e.g. device unplugged)
        }
      }
      this.resetConnectionState();
    });
  }

  /**
   * `navigator.serial`'s `disconnect` event is global (fires for ANY
   * previously-granted port becoming unavailable), so we check it's ours
   * before reacting. Deliberately does NOT attempt to reconnect — same
   * reasoning as the Bluetooth transport: browsers generally require a
   * fresh user gesture, so we just update state and let the UI offer a
   * manual "Reconnect" control.
   */
  private handleSerialDisconnect = (event: Event): void => {
    if (!this.port || (event as { target?: unknown }).target !== this.port) return;
    this.resetConnectionState();
    for (const cb of this.disconnectCallbacks) {
      cb();
    }
  };

  private resetConnectionState(): void {
    this.connected = false;
    this.port = null;
  }
}

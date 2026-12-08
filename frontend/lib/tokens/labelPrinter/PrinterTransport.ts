/**
 * Transport-agnostic contract for sending raw printer command bytes to a
 * physical label printer. `SerialPrinterTransport` (real hardware, over Web
 * Serial) and `MockPrinterTransport` (dev/testing, no hardware) both
 * implement this so `PrintService` and the UI never need to know which one
 * is active.
 */
export interface PrinterTransport {
  /**
   * Establish a connection to the printer. For the real implementation this
   * MUST be invoked synchronously from within a user gesture handler (e.g.
   * a button's onClick) — browsers reject `navigator.serial.requestPort()`
   * calls that aren't the direct result of user interaction.
   */
  connect(): Promise<void>;

  /** Send raw, already-encoded printer command bytes (a TSPL print job) to the printer. */
  print(bytes: Uint8Array): Promise<void>;

  /** Tear down the connection deliberately (operator-initiated). */
  disconnect(): Promise<void>;

  /** Current connection state, synchronously readable for UI rendering. */
  isConnected(): boolean;

  /**
   * Register a callback fired when the connection drops unexpectedly (out of
   * range, printer powered off, etc). Implementations must NOT attempt to
   * silently reconnect — surfacing the drop and letting the operator
   * reconnect (which may require a fresh user gesture) is the correct
   * behavior for this app.
   */
  onDisconnect(cb: () => void): void;
}

import 'server-only';
/**
 * Minimal ESC/POS builder for 80mm / 58mm thermal receipt printers.
 * Output is a Buffer of raw printer commands.
 */

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

export type Align = 'left' | 'center' | 'right';

export class EscPos {
  private chunks: Buffer[] = [];

  /** Characters per line in the normal (non-enlarged) font. */
  constructor(public readonly cols: number = 42) {
    this.raw([ESC, 0x40]); // initialise printer
  }

  private raw(bytes: number[]) {
    this.chunks.push(Buffer.from(bytes));
    return this;
  }

  /** Printers only reliably handle ASCII here; strip anything else. */
  private static ascii(text: string): string {
    return text
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\x20-\x7e]/g, '?');
  }

  align(a: Align) {
    return this.raw([ESC, 0x61, a === 'left' ? 0 : a === 'center' ? 1 : 2]);
  }

  bold(on: boolean) {
    return this.raw([ESC, 0x45, on ? 1 : 0]);
  }

  /** Character size multipliers, 1–8 each (1 = normal). */
  size(width: number, height: number) {
    const n = ((Math.min(Math.max(width, 1), 8) - 1) << 4) | (Math.min(Math.max(height, 1), 8) - 1);
    return this.raw([GS, 0x21, n]);
  }

  /** White text on black background. */
  invert(on: boolean) {
    return this.raw([GS, 0x42, on ? 1 : 0]);
  }

  text(s: string) {
    this.chunks.push(Buffer.from(EscPos.ascii(s), 'ascii'));
    return this;
  }

  line(s = '') {
    this.text(s);
    return this.raw([LF]);
  }

  feed(n = 1) {
    return this.raw([ESC, 0x64, Math.min(n, 255)]);
  }

  rule(ch = '-') {
    return this.line(ch.repeat(this.cols));
  }

  /** "LABEL ........ value" on one line, value right-aligned. */
  row(label: string, value: string) {
    const l = EscPos.ascii(label);
    let v = EscPos.ascii(value);
    const room = this.cols - l.length - 1;
    if (v.length > room) v = v.slice(0, Math.max(room, 0));
    return this.line(l + ' '.repeat(this.cols - l.length - v.length) + v);
  }

  /** Word-wrapped paragraph. */
  wrap(s: string) {
    const words = EscPos.ascii(s).split(/\s+/).filter(Boolean);
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > this.cols) {
        this.line(cur);
        cur = w;
      } else {
        cur = (cur + ' ' + w).trim();
      }
    }
    if (cur) this.line(cur);
    return this;
  }

  /** Feed then partial cut (printers without a cutter just feed). */
  cut() {
    this.feed(4);
    return this.raw([GS, 0x56, 0x42, 0x00]);
  }

  build(): Buffer {
    return Buffer.concat(this.chunks);
  }
}

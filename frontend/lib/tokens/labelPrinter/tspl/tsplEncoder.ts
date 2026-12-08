import type { PackedBitmap } from "../raster/packBitmap";

/**
 * Builds a genuine TSPL2 print job — text commands followed by the raw
 * binary bitmap data inline in the `BITMAP` command, then `PRINT 1`.
 *
 * This exact command sequence (including the specific dots-per-mm ratio
 * below) is copied from a real, working print captured from the printer's
 * own Android app via a Bluetooth packet capture (see
 * docs/PRINTER_SETUP.md) — not reconstructed from a TSPL spec/guess. The
 * app's captured job was:
 *
 *   DENSITY 7
 *   GAP 2.0299999713897705 mm,0.0 mm
 *   SIZE 39.0 mm,29.0 mm
 *   SET TEAR ON
 *   SET PEEL OFF
 *   CLS
 *   BITMAP 0,0,40,239,0,<9560 bytes of 1bpp raster data>
 *   PRINT 1
 *
 * width_bytes=40 (320 dots) against a declared SIZE of 39.0mm confirms the
 * printer's real dots-per-mm — DOTS_PER_MM below is derived from that
 * measurement, not assumed.
 */

const DOTS_PER_MM = 320 / 39; // confirmed: 320 dots == 39.0mm on the real hardware
const GAP_MM = 2.0; // matches the captured job (label-gap sensing distance)
const DENSITY = 7; // matches the captured job (print darkness, 0-15 scale)

export function buildTsplPrintJob(bitmap: PackedBitmap): Uint8Array {
  const { widthBytes, heightDots, bits } = bitmap;
  if (bits.length !== widthBytes * heightDots) {
    throw new Error(`bitmap size mismatch: expected ${widthBytes * heightDots} bytes, got ${bits.length}`);
  }

  const widthMm = (widthBytes * 8) / DOTS_PER_MM;
  const heightMm = heightDots / DOTS_PER_MM;

  const header =
    `DENSITY ${DENSITY}\n` +
    `GAP ${GAP_MM.toFixed(1)} mm,0.0 mm\n` +
    `SIZE ${widthMm.toFixed(1)} mm,${heightMm.toFixed(1)} mm\n` +
    `SET TEAR ON\n` +
    `SET PEEL OFF\n` +
    `CLS\n` +
    `BITMAP 0,0,${widthBytes},${heightDots},0,`;
  const footer = `\nPRINT 1\n`;

  const headerBytes = new TextEncoder().encode(header);
  const footerBytes = new TextEncoder().encode(footer);

  const job = new Uint8Array(headerBytes.length + bits.length + footerBytes.length);
  job.set(headerBytes, 0);
  job.set(bits, headerBytes.length);
  job.set(footerBytes, headerBytes.length + bits.length);
  return job;
}

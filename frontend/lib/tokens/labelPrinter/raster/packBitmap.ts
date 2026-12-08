/**
 * Pure bitmap-packing logic, kept free of any canvas/DOM dependency so it's
 * unit-testable without a browser. `rasterize.ts` is the DOM-dependent glue
 * that produces the `pixels` array this consumes (via canvas + the `qrcode`
 * library) — everything protocol-shape-relevant lives here instead.
 */

export interface PackedBitmap {
  /** Bytes per row — `ceil(widthDots / 8)`, the width ESC/POS's `GS v 0` expects. */
  widthBytes: number;
  heightDots: number;
  /** MSB-first packed 1bpp rows, bit=1 means "print this dot" (black). */
  bits: Uint8Array;
}

/**
 * Pack a row-major grayscale/alpha pixel buffer (one byte per pixel, 0-255,
 * darker = more ink) into an ESC/POS raster bitmap. Pixels below
 * `blackThreshold` are treated as black — biased toward capturing
 * anti-aliased text/QR edges as ink rather than losing them, since a
 * slightly bolder print is far less harmful than a broken QR module.
 */
export function packMonochromeBitmap(
  pixels: Uint8Array,
  widthDots: number,
  heightDots: number,
  blackThreshold = 200,
): PackedBitmap {
  if (pixels.length !== widthDots * heightDots) {
    throw new Error(
      `pixel buffer size mismatch: expected ${widthDots * heightDots} (${widthDots}x${heightDots}), got ${pixels.length}`,
    );
  }
  const widthBytes = Math.ceil(widthDots / 8);
  const bits = new Uint8Array(widthBytes * heightDots);

  for (let y = 0; y < heightDots; y++) {
    for (let byteX = 0; byteX < widthBytes; byteX++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = byteX * 8 + bit;
        if (x >= widthDots) continue; // pad columns beyond widthDots stay 0 (white)
        const pixel = pixels[y * widthDots + x];
        const isBlack = pixel < blackThreshold;
        if (isBlack) {
          byte |= 0x80 >> bit; // MSB-first: bit 0 of this pixel group -> bit 7 of the byte
        }
      }
      bits[y * widthBytes + byteX] = byte;
    }
  }

  return { widthBytes, heightDots, bits };
}

import { describe, expect, it } from "vitest";
import type { PackedBitmap } from "../raster/packBitmap";
import { buildTsplPrintJob } from "./tsplEncoder";

function decodeAscii(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

describe("buildTsplPrintJob", () => {
  it("emits the exact command sequence confirmed against real hardware", () => {
    const bitmap: PackedBitmap = { widthBytes: 40, heightDots: 239, bits: new Uint8Array(40 * 239).fill(0xff) };
    const job = buildTsplPrintJob(bitmap);

    // Matches the width_bytes/height used in the real captured job exactly,
    // so widthMm/heightMm should reproduce the real captured SIZE line.
    const text = decodeAscii(job);
    expect(text.startsWith("DENSITY 7\n")).toBe(true);
    expect(text).toContain("GAP 2.0 mm,0.0 mm\n");
    expect(text).toContain("SIZE 39.0 mm,29.1 mm\n");
    expect(text).toContain("SET TEAR ON\n");
    expect(text).toContain("SET PEEL OFF\n");
    expect(text).toContain("CLS\n");
    expect(text).toContain("BITMAP 0,0,40,239,0,");
    expect(text.trimEnd().endsWith("PRINT 1")).toBe(true);
  });

  it("places the raw bitmap bytes immediately after the BITMAP command, unescaped", () => {
    const bits = new Uint8Array([0x00, 0xff, 0x0a, 0x0d, 0x01]); // includes bytes that would corrupt naive text handling
    const bitmap: PackedBitmap = { widthBytes: 5, heightDots: 1, bits };
    const job = buildTsplPrintJob(bitmap);

    const marker = new TextEncoder().encode("BITMAP 0,0,5,1,0,");
    let markerStart = -1;
    outer: for (let i = 0; i <= job.length - marker.length; i++) {
      for (let j = 0; j < marker.length; j++) {
        if (job[i + j] !== marker[j]) continue outer;
      }
      markerStart = i;
      break;
    }
    expect(markerStart).toBeGreaterThan(-1);
    const bitmapStart = markerStart + marker.length;
    expect(Array.from(job.slice(bitmapStart, bitmapStart + bits.length))).toEqual(Array.from(bits));
  });

  it("ends with PRINT 1 immediately after the bitmap bytes", () => {
    const bitmap: PackedBitmap = { widthBytes: 2, heightDots: 2, bits: new Uint8Array([0x11, 0x22, 0x33, 0x44]) };
    const job = buildTsplPrintJob(bitmap);
    const tail = job.slice(job.length - 9);
    expect(decodeAscii(tail)).toBe("\nPRINT 1\n");
  });

  it("throws if the bitmap byte length doesn't match widthBytes * heightDots", () => {
    const bitmap: PackedBitmap = { widthBytes: 2, heightDots: 2, bits: new Uint8Array(3) };
    expect(() => buildTsplPrintJob(bitmap)).toThrow(/size mismatch/);
  });
});

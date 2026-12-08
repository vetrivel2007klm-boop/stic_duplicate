import { describe, expect, it } from "vitest";
import { packMonochromeBitmap } from "./packBitmap";

describe("packMonochromeBitmap", () => {
  it("packs an all-white row to a zero byte", () => {
    const pixels = new Uint8Array(8).fill(255);
    const result = packMonochromeBitmap(pixels, 8, 1);
    expect(result.widthBytes).toBe(1);
    expect(result.heightDots).toBe(1);
    expect(Array.from(result.bits)).toEqual([0x00]);
  });

  it("packs an all-black row to 0xFF", () => {
    const pixels = new Uint8Array(8).fill(0);
    const result = packMonochromeBitmap(pixels, 8, 1);
    expect(Array.from(result.bits)).toEqual([0xff]);
  });

  it("packs pixels MSB-first (leftmost pixel -> bit 7)", () => {
    const pixels = new Uint8Array(8).fill(255);
    pixels[0] = 0; // only the leftmost pixel is black
    const result = packMonochromeBitmap(pixels, 8, 1);
    expect(result.bits[0]).toBe(0x80);
  });

  it("packs the rightmost pixel of a byte to bit 0", () => {
    const pixels = new Uint8Array(8).fill(255);
    pixels[7] = 0;
    const result = packMonochromeBitmap(pixels, 8, 1);
    expect(result.bits[0]).toBe(0x01);
  });

  it("applies the black threshold (< threshold is black, >= is white)", () => {
    const pixels = new Uint8Array(8).fill(255);
    pixels[0] = 199;
    pixels[1] = 200;
    const result = packMonochromeBitmap(pixels, 8, 1, 200);
    // pixel 0 (199 < 200) -> black -> bit 7; pixel 1 (200, not < 200) -> white
    expect(result.bits[0]).toBe(0x80);
  });

  it("pads a width that isn't a multiple of 8 with white bits, without reading out of bounds", () => {
    const widthDots = 10;
    const pixels = new Uint8Array(widthDots).fill(0); // all black
    const result = packMonochromeBitmap(pixels, widthDots, 1);
    expect(result.widthBytes).toBe(2);
    expect(result.bits[0]).toBe(0xff); // first 8 pixels, all black
    expect(result.bits[1]).toBe(0xc0); // only 2 more real pixels (bits 7,6), rest padding/white
  });

  it("packs multiple rows in row-major order", () => {
    const pixels = new Uint8Array(16);
    pixels.fill(255); // row 0 white
    pixels.fill(0, 8, 16); // row 1 black
    const result = packMonochromeBitmap(pixels, 8, 2);
    expect(Array.from(result.bits)).toEqual([0x00, 0xff]);
  });

  it("throws on a pixel buffer that doesn't match widthDots * heightDots", () => {
    const pixels = new Uint8Array(5);
    expect(() => packMonochromeBitmap(pixels, 8, 1)).toThrow(/size mismatch/);
  });
});

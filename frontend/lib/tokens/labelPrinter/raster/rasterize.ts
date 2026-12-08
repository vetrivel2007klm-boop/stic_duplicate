import QRCode from "qrcode";
import type { TokenPrintPayload } from "../types";
import { type PackedBitmap, packMonochromeBitmap } from "./packBitmap";

/**
 * DOM-dependent glue: draws the label onto a canvas (text + QR) and hands
 * the pixel buffer to the pure `packMonochromeBitmap`. Not unit-tested
 * directly (would need a full canvas implementation); the packing logic it
 * delegates to is, and the layout itself is verified by physical test print.
 */
export interface RasterLabelConfig {
  /**
   * Printable width in dots. 320 is CONFIRMED against the actual hardware —
   * captured from a real print job sent by the printer's own Android app
   * (TSPL `BITMAP` command used width_bytes=40, i.e. 320 dots). Do not
   * change this without re-confirming against the real device; unlike most
   * other values in this file it isn't a guess.
   */
  widthDots: number;
  marginDots: number;
  qrSizeDots: number;
}

export const DEFAULT_RASTER_CONFIG: RasterLabelConfig = {
  widthDots: 320,
  marginDots: 6,
  qrSizeDots: 112,
};

const ORG_LINES = ["SRI SAIRAM TECHNO", "INCUBATOR FOUNDATION"];

/** The running number only: INC-261026-007 becomes 007. */
function serialOf(tokenNumber: string): string {
  const last = tokenNumber.split("-").pop() ?? "";
  return /^\d+$/.test(last) ? last : tokenNumber;
}

export async function rasterizeLabel(
  payload: TokenPrintPayload,
  cfg: RasterLabelConfig = DEFAULT_RASTER_CONFIG,
): Promise<PackedBitmap> {
  const { widthDots, marginDots, qrSizeDots } = cfg;
  const innerWidth = widthDots - marginDots * 2;
  const qrSize = Math.min(qrSizeDots, 96);
  const heightDots = 240;

  const canvas = document.createElement("canvas");
  canvas.width = widthDots;
  canvas.height = heightDots;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas context unavailable — cannot rasterize label");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, widthDots, heightDots);
  ctx.fillStyle = "#000000";
  ctx.textBaseline = "top";

  const centered = (text: string, font: string, y: number) => {
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.fillText(text, widthDots / 2, y, innerWidth);
  };
  const left = (text: string, font: string, x: number, y: number, maxWidth: number) => {
    ctx.font = font;
    ctx.textAlign = "left";
    ctx.fillText(text, x, y, maxWidth);
  };

  // Organisation name, large, then INCUBATION.
  let y = 4;
  for (const line of ORG_LINES) {
    centered(line, "bold 24px sans-serif", y);
    y += 25;
  }
  // TOKEN NUMBER label, then INCUBATION - 001.
  centered("TOKEN NUMBER", "bold 16px sans-serif", y);
  y += 17;
  centered(`INCUBATION - ${serialOf(payload.tokenNumber)}`, "bold 30px sans-serif", y);
  y += 34;

  // Date and meal beside each other on the left; QR on the right.
  const blockTop = y;
  const textWidth = widthDots - marginDots * 3 - qrSize;
  left(payload.date, "bold 22px sans-serif", marginDots, blockTop + 6, textWidth);
  left(payload.session, "bold 26px sans-serif", marginDots, blockTop + 36, textWidth);

  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, payload.tokenNumber, {
    margin: 0,
    width: qrSize,
    color: { dark: "#000000", light: "#ffffff" },
  });
  ctx.drawImage(qrCanvas, widthDots - marginDots - qrSize, blockTop, qrSize, qrSize);

  y = blockTop + qrSize + 3;
  left(payload.name, "bold 22px sans-serif", marginDots, y, innerWidth);
  left(payload.instituteId, "18px sans-serif", marginDots, y + 23, innerWidth);

  const imageData = ctx.getImageData(0, 0, widthDots, heightDots);
  const pixels = new Uint8Array(widthDots * heightDots);
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = imageData.data[i * 4]; // red channel — drawing is pure black/white, so R=G=B
  }

  return packMonochromeBitmap(pixels, widthDots, heightDots);
}

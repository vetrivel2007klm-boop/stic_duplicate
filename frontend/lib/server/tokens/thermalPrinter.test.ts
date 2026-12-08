import { describe, expect, it } from "vitest";
import { buildTokenSlip, type SlipData } from "./thermalPrinter";

const slip: SlipData = {
  tokenNumber: "INC-261026-007",
  studentId: "SIT23CS108",
  studentName: "Test Student",
  department: "Computer Science and Engineering",
  session: "DINNER",
  dateText: "26-10-2026",
  timeText: "07:52 PM",
};

// Printable text of the slip: the raw ESC/POS bytes with the control codes stripped out.
const text = (data: SlipData) =>
  buildTokenSlip(data)
    .toString("latin1")
    .replace(/[\x00-\x08\x0b-\x1f]|\x1b.|\x1d.{1,2}/g, "");

describe("token slip", () => {
  it("shows INCUBATION, the number alone, the date and the meal", () => {
    const out = text(slip);
    expect(out).toContain("INCUBATION");
    expect(out).toContain("007");
    expect(out).not.toContain("INC-261026-007");
    expect(out).toContain("26-10-2026");
    expect(out).toContain("DINNER");
  });

  it("keeps INCUBATION and the number on the same line, under a TOKEN NUMBER label", () => {
    expect(text(slip)).toMatch(/TOKEN NUMBER\n[\s\S]*INCUBATION - 007\n/);
  });

  it("shows the date and the meal beside each other", () => {
    expect(text(slip)).toMatch(/26-10-2026 +DINNER\n/);
    expect(text({ ...slip, session: "BREAKFAST" })).toMatch(/26-10-2026 +BREAKFAST\n/);
  });

  it("has no department or startup line", () => {
    const out = text(slip);
    expect(out).not.toContain("DEPT");
    expect(out).not.toContain("STARTUP");
    expect(out).not.toContain("Computer Science");
  });

  it("orders the label, INCUBATION, the number, the date and the meal", () => {
    const out = text(slip);
    const order = ["TOKEN NUMBER", "INCUBATION", "007", "26-10-2026", "DINNER"].map(part => out.indexOf(part));
    expect(order.every(i => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("names the meal for breakfast and lunch tokens too", () => {
    expect(text({ ...slip, session: "BREAKFAST" })).toContain("BREAKFAST");
    expect(text({ ...slip, session: "LUNCH" })).toContain("LUNCH");
  });

  it("keeps the member details and has no mentor line", () => {
    const out = text(slip);
    expect(out).toContain("Test Student");
    expect(out).toContain("SIT23CS108");
    expect(out).toContain("07:52 PM");
    expect(out.toUpperCase()).not.toContain("MENTOR");
  });

  it("prints the organisation name", () => {
    expect(text(slip)).toContain("SRI SAIRAM TECHNO INCUBATOR FOUNDATION");
  });

  it("never uses reverse (white-on-black) printing", () => {
    // GS B n switches reverse mode; this printer can stay stuck in it and print the rest black.
    const bytes = buildTokenSlip(slip);
    for (let i = 0; i < bytes.length - 1; i++) {
      expect(bytes[i] === 0x1d && bytes[i + 1] === 0x42).toBe(false);
    }
  });

  it("only uses text sizes up to 3x", () => {
    const bytes = buildTokenSlip(slip);
    for (let i = 0; i < bytes.length - 2; i++) {
      if (bytes[i] === 0x1d && bytes[i + 1] === 0x21) {
        expect(bytes[i + 2] >> 4).toBeLessThanOrEqual(2);
        expect(bytes[i + 2] & 0x0f).toBeLessThanOrEqual(2);
      }
    }
  });
});

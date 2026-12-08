import { describe, expect, it } from "vitest";
import { tokenSerial } from "./tokenFormat";

describe("tokenSerial", () => {
  it("shows only the running number", () => {
    expect(tokenSerial("INC-261026-001")).toBe("001");
    expect(tokenSerial("INC-261026-042")).toBe("042");
    expect(tokenSerial("INC-261026-1234")).toBe("1234");
  });

  it("keeps anything that is not in the token format as it is", () => {
    expect(tokenSerial("ABC")).toBe("ABC");
    expect(tokenSerial("")).toBe("");
  });
});

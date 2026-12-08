import { describe, expect, it } from "vitest";
import { parseStudentId } from "./studentIdParser";

// Late October 2026: the academic year that started in June 2026 is current.
const now = new Date("2026-10-26T12:00:00Z");

describe("parseStudentId", () => {
  it("reads a B.E. ID with a 3-letter prefix", () => {
    const id = parseStudentId("SIT23CS108", now);
    expect(id).toMatchObject({ collegeCode: "SIT", courseType: "Bachelor", joinYear: 2023, deptCode: "CS", serial: "108", year: 4 });
    expect(id?.inCurrentBatches).toBe(true);
    expect(id?.department).toBe("Computer Science and Engineering");
  });

  it("reads an M.E. ID with a 4-letter prefix (college code + P)", () => {
    const id = parseStudentId("SECP25ES01", now);
    expect(id).toMatchObject({ collegeCode: "SEC", courseType: "Master", joinYear: 2025, deptCode: "ES", serial: "01", year: 2 });
    expect(id?.inCurrentBatches).toBe(true);
    expect(id?.department).toBe("Embedded System Technologies (M.E.)");
  });

  it("treats the M.E. course as 2 years", () => {
    expect(parseStudentId("SECP26ES01", now)).toMatchObject({ year: 1, inCurrentBatches: true });
    expect(parseStudentId("SECP24ES01", now)).toMatchObject({ batchIssue: "graduated", inCurrentBatches: false });
    // The same join year is still current for a 4-year B.E. course.
    expect(parseStudentId("SEC24CS01", now)).toMatchObject({ courseType: "Bachelor", year: 3, inCurrentBatches: true });
  });

  it("leaves the department empty for M.E. codes it does not know, so it is chosen by hand", () => {
    expect(parseStudentId("SECP25ZZ01", now)).toMatchObject({ courseType: "Master", department: undefined });
  });

  it("is case-insensitive and rejects other shapes", () => {
    expect(parseStudentId("secp25es01", now)?.courseType).toBe("Master");
    expect(parseStudentId("SECX25ES01", now)).toBeNull();
    expect(parseStudentId("SECPP25ES01", now)).toBeNull();
    expect(parseStudentId("SIT23", now)).toBeNull();
  });
});

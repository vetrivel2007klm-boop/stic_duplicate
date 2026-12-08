import bcrypt from "bcryptjs";
import { parse } from "csv-parse/sync";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readUploadedFile } from "@/lib/server/http";
import { placeholderEmail, resolveCollegeId, resolveDepartmentId, throwStudentUniqueError } from "@/lib/server/students";

type CsvRecord = Record<string, string | undefined>;

// Accept the column spellings that existing spreadsheets use.
function pick(record: CsvRecord, ...columns: string[]): string {
  for (const column of columns) {
    const value = record[column]?.trim();
    if (value) return value;
  }
  return "";
}

export async function POST(request: Request) {
  return handle("Failed to process CSV upload", async () => {
    await requireUser(request, ["ADMIN"]);
    const file = await readUploadedFile(request);
    if (!file) throw new HttpError(400, "No CSV file uploaded");

    const records: CsvRecord[] = parse(file.buffer.toString("utf-8"), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    let count = 0;
    const warnings: string[] = [];

    for (const record of records) {
      const registrationNumber = pick(record, "regno", "reg_no", "RegNo", "idno", "id_no", "id");
      const identifier = pick(record, "idno", "id_no", "id") || registrationNumber;
      const name = pick(record, "name", "Name", "full_name");
      const email = pick(record, "email", "Email") || placeholderEmail(identifier);
      const phone = pick(record, "phone", "Phone", "mobile", "phone_number");

      if (!registrationNumber || !name) {
        warnings.push("Skipped invalid row: missing name or student ID");
        continue;
      }

      const [deptId, clgId] = await Promise.all([
        resolveDepartmentId(pick(record, "department", "dept", "deptid"), true),
        resolveCollegeId(pick(record, "college", "organization", "clgid", "collegename"), true),
      ]);

      try {
        // The student ID doubles as the initial password.
        const passwordHash = await bcrypt.hash(identifier, 10);
        await prisma.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: { email: email.toLowerCase(), passwordHash, role: "STUDENT", isFirstLogin: true },
          });
          await tx.student.create({
            data: {
              userId: user.id,
              name,
              regNo: registrationNumber,
              idNo: identifier,
              phone: phone || null,
              deptId,
              clgId,
              status: "ACTIVE",
            },
          });
        });
        count++;
      } catch (error) {
        let reason = error instanceof Error ? error.message.trim().split("\n").pop() : "unknown error";
        try {
          throwStudentUniqueError(error);
        } catch (mapped) {
          if (mapped instanceof HttpError) reason = mapped.message;
        }
        warnings.push(`Failed for ${identifier}: ${reason}`);
      }
    }

    return Response.json({ count, warnings });
  });
}

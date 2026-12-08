import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { throwStudentUniqueError } from "@/lib/server/students";
import { validatePhone } from "@/lib/validation";

export async function PUT(request: Request) {
  return handle("Failed to update phone number", async () => {
    const user = await requireUser(request, ["STUDENT"]);
    const rawPhone = str((await readJson(request)).phone);
    const check = validatePhone(rawPhone, { required: true });
    if (!check.valid || !check.value) {
      throw new HttpError(400, check.valid ? "Phone number is required." : check.error);
    }

    try {
      await prisma.student.update({ where: { userId: user.id }, data: { phone: check.value } });
    } catch (error) {
      throwStudentUniqueError(error);
    }
    return Response.json({ message: "Phone number updated successfully", phone: check.value });
  });
}

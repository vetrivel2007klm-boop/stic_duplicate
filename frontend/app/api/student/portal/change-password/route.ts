import { handleAccountPasswordChange } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";

export async function PUT(request: Request) {
  return handle("Failed to change password", () => handleAccountPasswordChange(request, ["STUDENT"]));
}

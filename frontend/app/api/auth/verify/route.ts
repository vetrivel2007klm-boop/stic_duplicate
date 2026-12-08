import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";

export async function GET(request: Request) {
  return handle("Failed to verify token", async () => {
    const user = await requireUser(request, undefined, { allowFirstLogin: true });
    return Response.json({ valid: true, user });
  });
}

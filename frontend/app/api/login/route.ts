import { handleLogin } from "@/lib/server/login";

export async function POST(request: Request) {
  return handleLogin(request);
}

import { handleCreateStudent } from "@/lib/server/students";

export async function POST(request: Request) {
  return handleCreateStudent(request);
}

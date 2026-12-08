import { handleOdLetterUpload } from "@/lib/server/uploads";

export async function POST(request: Request) {
  return handleOdLetterUpload(request);
}

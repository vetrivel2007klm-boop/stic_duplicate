import { handleSignedOfferUpload } from "@/lib/server/uploads";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleSignedOfferUpload(request, id, ["ADMIN", "STUDENT"]);
}

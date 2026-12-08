import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getLocalUploadsRoot } from "@/lib/server/storage";

const MIME_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".zip": "application/zip",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const segments = (await params).path;
  if (!segments?.length) {
    return NextResponse.json({ detail: "File path required" }, { status: 400 });
  }

  const root = path.resolve(getLocalUploadsRoot());
  const target = path.resolve(root, ...segments);
  if (!target.startsWith(`${root}${path.sep}`) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
    return NextResponse.json({ detail: "File not found" }, { status: 404 });
  }

  const ext = path.extname(target).toLowerCase();
  const data = fs.readFileSync(target);
  return new NextResponse(data, {
    headers: {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Content-Disposition": `inline; filename="${path.basename(target)}"`,
      "Cache-Control": "no-store",
    },
  });
}

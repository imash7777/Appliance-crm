// Upload one receipt photo (or PDF). Returns its id, which the report form attaches to a part.
import { NextResponse, type NextRequest } from "next/server";
import { db, t } from "@/db";
import { getCurrentUser } from "@/lib/auth";

const MAX_BYTES = 4 * 1024 * 1024; // Vercel allows ~4.5 MB per request
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"]);

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
  if (!ALLOWED.has(file.type)) return NextResponse.json({ error: "Use a photo (JPG, PNG) or a PDF" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "File is too big (max 4 MB)" }, { status: 400 });

  const data = Buffer.from(await file.arrayBuffer());
  const [row] = await db.insert(t.receipts).values({
    uploadedById: user.id, mimeType: file.type, sizeBytes: data.length, data,
  }).returning({ id: t.receipts.id });
  return NextResponse.json({ id: row.id, mimeType: file.type });
}

import { requireStaff } from "@/lib/staff-access";
import { prisma } from "@/lib/prisma";
import { storageRoot } from "@/lib/private-media";
import { readFile } from "node:fs/promises";
import path from "node:path";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const actor = await requireStaff();
  const row = await prisma.planningEntry.findFirst({
    where: {
      id: (await params).id,
      pass: { lead: { organizationId: actor.organizationId } },
    },
  });
  if (!row?.fileKey || !row.mime || !/^[a-f0-9-]{36}$/.test(row.fileKey))
    return new Response(null, { status: 404 });
  const bytes = await readFile(path.join(await storageRoot(), row.fileKey));
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition":
        "attachment; filename=project-" +
        row.id +
        "." +
        (row.mime === "video/quicktime" ? "mov" : row.mime.split("/")[1]),
      "Cache-Control": "private, no-store",
    },
  });
}

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { recordClientSelectionDecision, SelectionError } from "@/lib/selections";

/**
 * The client's own decision, posted from the portal. The token is the credential; everything else about the
 * item is re-resolved through the job it belongs to, so a token for one project cannot decide another's.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  try {
    const result = await recordClientSelectionDecision(prisma, {
      token,
      selectionItemId: String(body.selectionItemId || ""),
      signerName: String(body.signerName || ""),
      optionId: body.optionId ? String(body.optionId) : null,
      customRequest: body.customRequest ? String(body.customRequest).slice(0, 2000) : null,
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof SelectionError) {
      const absent = /not valid|not part of this project/i.test(error.message);
      return NextResponse.json({ error: error.message }, { status: absent ? 404 : 400 });
    }
    throw error;
  }
}

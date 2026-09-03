import { problemResponse } from "@/server/http";
import { readTicketAttachment } from "@/server/tickets";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: {
    params: Promise<{ id: string; attachmentId: string }>;
  },
) {
  try {
    const { id, attachmentId } = await context.params;
    const attachment = await readTicketAttachment(request, id, attachmentId);
    const body = attachment.body.buffer.slice(
      attachment.body.byteOffset,
      attachment.body.byteOffset + attachment.body.byteLength,
    ) as ArrayBuffer;
    return new Response(body, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": "inline",
        "Content-Type": attachment.contentType,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return problemResponse(error, request);
  }
}

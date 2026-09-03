import { noStoreJson, requireSameOrigin, route } from "@/server/http";
import { addTicketMessage, getTicketConversation } from "@/server/tickets";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    const { id } = await context.params;
    return noStoreJson(await getTicketConversation(request, id));
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    requireSameOrigin(request);
    const { id } = await context.params;
    return noStoreJson(await addTicketMessage(request, id), { status: 201 });
  });
}

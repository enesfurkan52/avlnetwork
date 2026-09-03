import { z } from "zod";

import {
  contentResourceSchema,
  listContentRevisions,
  rollbackContentRevision,
  rollbackContentRevisionSchema,
} from "@/server/admin-revisions";
import { requireAdmin, requireAdminMutation } from "@/server/auth";
import {
  HttpProblem,
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

const contentIdSchema = z.uuid();

async function parseParams(context: {
  params: Promise<{ resource: string; id: string }>;
}) {
  const params = await context.params;
  const resource = contentResourceSchema.safeParse(params.resource);
  const id = contentIdSchema.safeParse(params.id);
  if (!resource.success || !id.success)
    throw new HttpProblem(
      404,
      "Content not found",
      "The requested content history does not exist.",
    );
  return { resource: resource.data, id: id.data };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ resource: string; id: string }> },
) {
  return route(request, async () => {
    await requireAdmin(request, "content.manage");
    const { resource, id } = await parseParams(context);
    return noStoreJson(await listContentRevisions(resource, id));
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ resource: string; id: string }> },
) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "content.manage");
    const { resource, id } = await parseParams(context);
    const input = await parseJson(request, rollbackContentRevisionSchema);
    return noStoreJson(
      await rollbackContentRevision(auth, resource, id, input),
    );
  });
}

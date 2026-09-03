import { createHmac, randomBytes, randomUUID } from "node:crypto";

import { getRedis } from "@/realtime/network-state";

import { requireVoiceConfiguration } from "./config";

export interface VoiceTicketRecord {
  voiceId: string;
  userId: string;
  authSessionId: string;
  networkSessionId: string;
  clientInstanceHash: string;
  clientProduct: "AVLPILOT" | "AVLXPILOT";
  clientVersion: string;
}

function ticketKey(ticket: string): string {
  const hash = createHmac(
    "sha256",
    requireVoiceConfiguration({ requireRouter: false }).ticketHashSecret,
  )
    .update(ticket)
    .digest("hex");
  return `avl:voice:ticket:v1:${hash}`;
}

export async function issueVoiceTicket(
  record: Omit<VoiceTicketRecord, "voiceId">,
): Promise<{ ticket: string; expiresAtUtc: string }> {
  const ticket = randomBytes(32).toString("base64url");
  const value: VoiceTicketRecord = { ...record, voiceId: randomUUID() };
  await (
    await getRedis()
  ).set(ticketKey(ticket), JSON.stringify(value), { EX: 30, NX: true });
  return { ticket, expiresAtUtc: new Date(Date.now() + 30_000).toISOString() };
}

export async function consumeVoiceTicket(
  ticket: string,
): Promise<VoiceTicketRecord | null> {
  const value = await (
    await getRedis()
  ).sendCommand(["GETDEL", ticketKey(ticket)]);
  if (typeof value !== "string") return null;
  try {
    return JSON.parse(value) as VoiceTicketRecord;
  } catch {
    return null;
  }
}

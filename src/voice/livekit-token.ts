import { SignJWT } from "jose";

import { requireVoiceConfiguration } from "./config";

async function issueLiveKitToken(
  voiceId: string,
  room: string,
  role: "pilot" | "router",
): Promise<{ token: string; expiresAt: string }> {
  const config = requireVoiceConfiguration();
  const now = Math.floor(Date.now() / 1000);
  const expires = now + 5 * 60;
  const token = await new SignJWT({
    video: {
      roomJoin: true,
      room,
      canPublish: true,
      canPublishSources: ["microphone"],
      canSubscribe: true,
      canPublishData: false,
      canUpdateOwnMetadata: false,
    },
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(config.liveKitApiKey)
    .setSubject(`${role}-${voiceId}`)
    .setNotBefore(now - 5)
    .setIssuedAt(now)
    .setExpirationTime(expires)
    .sign(new TextEncoder().encode(config.liveKitApiSecret));
  return { token, expiresAt: new Date(expires * 1000).toISOString() };
}

export const issueLiveKitParticipantToken = (voiceId: string, room: string) =>
  issueLiveKitToken(voiceId, room, "pilot");

export const issueLiveKitRouterToken = (voiceId: string, room: string) =>
  issueLiveKitToken(voiceId, room, "router");

const booleanValue = (value: string | undefined) => value === "true";

export interface VoiceConfiguration {
  enabled: boolean;
  bindHost: string;
  bindPort: number;
  publicControlUrl: string;
  liveKitUrl: string;
  routerLiveKitUrl: string;
  liveKitApiKey: string;
  liveKitApiSecret: string;
  ticketHashSecret: string;
  routerGrpcTarget: string;
  routerCaPath: string;
  routerClientCertificatePath: string;
  routerClientKeyPath: string;
  routerServerName: string;
}

export function getVoiceConfiguration(): VoiceConfiguration {
  return {
    enabled: booleanValue(process.env.VOICE_ENABLED),
    bindHost: process.env.VOICE_CONTROL_BIND_HOST ?? "127.0.0.1",
    bindPort: Number(process.env.VOICE_CONTROL_BIND_PORT ?? 3002),
    publicControlUrl:
      process.env.VOICE_CONTROL_PUBLIC_URL ??
      "ws://localhost:3002/voice-control",
    liveKitUrl: process.env.LIVEKIT_PUBLIC_URL ?? "ws://localhost:7880",
    routerLiveKitUrl:
      process.env.LIVEKIT_ROUTER_URL ??
      process.env.LIVEKIT_PUBLIC_URL ??
      "ws://localhost:7880",
    liveKitApiKey: process.env.LIVEKIT_API_KEY ?? "",
    liveKitApiSecret: process.env.LIVEKIT_API_SECRET ?? "",
    ticketHashSecret: process.env.VOICE_TICKET_HASH_SECRET ?? "",
    routerGrpcTarget: process.env.VOICE_ROUTER_GRPC_TARGET ?? "127.0.0.1:7443",
    routerCaPath: process.env.VOICE_ROUTER_CA_PATH ?? "",
    routerClientCertificatePath:
      process.env.VOICE_ROUTER_CLIENT_CERT_PATH ?? "",
    routerClientKeyPath: process.env.VOICE_ROUTER_CLIENT_KEY_PATH ?? "",
    routerServerName:
      process.env.VOICE_ROUTER_SERVER_NAME ?? "avl-voice-router",
  };
}

export function requireVoiceConfiguration(
  options: { requireRouter?: boolean } = { requireRouter: true },
): VoiceConfiguration {
  const value = getVoiceConfiguration();
  if (!value.enabled) throw new Error("VOICE_DISABLED");
  if (value.ticketHashSecret.length < 32)
    throw new Error("VOICE_TICKET_HASH_SECRET is not configured.");
  if (value.liveKitApiKey.length < 3 || value.liveKitApiSecret.length < 32)
    throw new Error("LiveKit credentials are not configured.");
  if (
    !Number.isInteger(value.bindPort) ||
    value.bindPort < 1 ||
    value.bindPort > 65535
  )
    throw new Error("VOICE_CONTROL_BIND_PORT is invalid.");
  if (
    options.requireRouter !== false &&
    (!value.routerCaPath ||
      !value.routerClientCertificatePath ||
      !value.routerClientKeyPath)
  )
    throw new Error("Voice router mTLS credentials are not configured.");
  let controlUrl: URL;
  let liveKitUrl: URL;
  let routerLiveKitUrl: URL;
  try {
    controlUrl = new URL(value.publicControlUrl);
    liveKitUrl = new URL(value.liveKitUrl);
    routerLiveKitUrl = new URL(value.routerLiveKitUrl);
  } catch {
    throw new Error("Voice public URLs are invalid.");
  }
  if (
    !["ws:", "wss:"].includes(controlUrl.protocol) ||
    !["ws:", "wss:"].includes(liveKitUrl.protocol) ||
    !["ws:", "wss:"].includes(routerLiveKitUrl.protocol)
  )
    throw new Error("Voice public URLs must use WebSocket transport.");
  if (
    process.env.NODE_ENV === "production" &&
    (controlUrl.protocol !== "wss:" || liveKitUrl.protocol !== "wss:")
  )
    throw new Error("Production voice endpoints must use wss://.");
  const routerUsesLoopback =
    routerLiveKitUrl.protocol === "ws:" &&
    ["127.0.0.1", "localhost", "::1"].includes(routerLiveKitUrl.hostname);
  if (routerLiveKitUrl.protocol !== "wss:" && !routerUsesLoopback)
    throw new Error(
      "Voice router media endpoint must use wss:// or loopback ws://.",
    );
  return value;
}

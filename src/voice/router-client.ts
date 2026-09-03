import { readFileSync } from "node:fs";
import path from "node:path";

import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";

import { requireVoiceConfiguration } from "./config";

export interface RoutedReceiver {
  receiverVoiceId: string;
  quality: number;
  distanceNm: number;
}

export interface RegisterEndpointInput {
  voiceId: string;
  roomName: string;
  liveKitUrl: string;
  routerToken: string;
  ownerId: string;
  micGain: number;
  receiveVolume: number;
  dspIntensity: number;
}

export function createRegisterEndpointRequest(input: RegisterEndpointInput) {
  return {
    voiceId: input.voiceId,
    roomName: input.roomName,
    // proto-loader maps `livekit_url` to `livekitUrl` (lower-case `k`).
    livekitUrl: input.liveKitUrl,
    routerToken: input.routerToken,
    ownerId: input.ownerId,
    micGain: input.micGain,
    receiveVolume: input.receiveVolume,
    dspIntensity: input.dspIntensity,
  };
}

interface RouterClient {
  Health(
    request: object,
    options: grpc.CallOptions,
    callback: grpc.requestCallback<object>,
  ): void;
  RegisterEndpoint(
    request: object,
    options: grpc.CallOptions,
    callback: grpc.requestCallback<object>,
  ): void;
  SetEndpointPreferences(
    request: object,
    options: grpc.CallOptions,
    callback: grpc.requestCallback<object>,
  ): void;
  UnregisterEndpoint(
    request: object,
    options: grpc.CallOptions,
    callback: grpc.requestCallback<object>,
  ): void;
  BeginTransmission(
    request: object,
    options: grpc.CallOptions,
    callback: grpc.requestCallback<object>,
  ): void;
  UpdateRoutes(
    request: object,
    options: grpc.CallOptions,
    callback: grpc.requestCallback<object>,
  ): void;
  EndTransmission(
    request: object,
    options: grpc.CallOptions,
    callback: grpc.requestCallback<object>,
  ): void;
  close(): void;
}

type RouterConstructor = new (
  address: string,
  credentials: grpc.ChannelCredentials,
  options?: grpc.ChannelOptions,
) => RouterClient;

function loadClient(): RouterClient {
  const config = requireVoiceConfiguration();
  const definition = protoLoader.loadSync(
    path.join(process.cwd(), "src/voice/voice_router.proto"),
    {
      defaults: true,
      enums: String,
      keepCase: false,
      longs: String,
      oneofs: true,
    },
  );
  const root = grpc.loadPackageDefinition(definition) as unknown as {
    avl: { voice: { router: { v1: { VoiceRouter: RouterConstructor } } } };
  };
  const credentials = grpc.credentials.createSsl(
    readFileSync(config.routerCaPath),
    readFileSync(config.routerClientKeyPath),
    readFileSync(config.routerClientCertificatePath),
  );
  return new root.avl.voice.router.v1.VoiceRouter(
    config.routerGrpcTarget,
    credentials,
    {
      "grpc.ssl_target_name_override": config.routerServerName,
      "grpc.default_authority": config.routerServerName,
      "grpc.max_receive_message_length": 64 * 1024,
      "grpc.max_send_message_length": 64 * 1024,
      "grpc.keepalive_time_ms": 20_000,
    },
  );
}

function unary(
  client: RouterClient,
  method: keyof RouterClient,
  request: object,
  timeoutMilliseconds = 1_500,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const callback: grpc.requestCallback<{
      accepted?: boolean;
      ready?: boolean;
      errorCode?: string;
    }> = (error, reply) => {
      if (error) return reject(error);
      if (reply?.accepted === false || reply?.ready === false)
        return reject(new Error(reply.errorCode || "VOICE_ROUTER_REJECTED"));
      resolve();
    };
    const target = client[method];
    if (typeof target !== "function")
      return reject(new Error("VOICE_ROUTER_METHOD_UNAVAILABLE"));
    target.call(
      client,
      request,
      { deadline: Date.now() + timeoutMilliseconds },
      callback,
    );
  });
}

export class VoiceRouterClient {
  readonly #client = loadClient();

  health(): Promise<void> {
    return unary(this.#client, "Health", {});
  }
  registerEndpoint(input: RegisterEndpointInput): Promise<void> {
    return unary(
      this.#client,
      "RegisterEndpoint",
      createRegisterEndpointRequest(input),
      10_000,
    );
  }
  setEndpointPreferences(input: {
    voiceId: string;
    ownerId: string;
    micGain: number;
    receiveVolume: number;
    dspIntensity: number;
  }): Promise<void> {
    return unary(this.#client, "SetEndpointPreferences", input);
  }
  unregisterEndpoint(voiceId: string, ownerId: string): Promise<void> {
    return unary(this.#client, "UnregisterEndpoint", { voiceId, ownerId });
  }
  beginTransmission(input: {
    txId: string;
    senderVoiceId: string;
    channel: number;
    routes: RoutedReceiver[];
  }): Promise<void> {
    return unary(this.#client, "BeginTransmission", input);
  }
  updateRoutes(
    txId: string,
    channel: number,
    routes: RoutedReceiver[],
  ): Promise<void> {
    return unary(this.#client, "UpdateRoutes", { txId, channel, routes });
  }
  endTransmission(txId: string, reason: string): Promise<void> {
    return unary(this.#client, "EndTransmission", { txId, reason });
  }
  close(): void {
    this.#client.close();
  }
}

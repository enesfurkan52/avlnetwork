import {
  clientUpdateRequiredPayload,
  evaluateClientVersion,
  sameClientVersion,
  type ClientVersionPolicySnapshot,
} from "@/domain/client-version";

export type RealtimeClientVersionDecision =
  | { accepted: true }
  | {
      accepted: false;
      messageType: "forced_disconnect" | "validation_error";
      payload: Readonly<Record<string, unknown>>;
      closeReason: string;
    };

export function evaluateRealtimeClientVersion(
  payloadVersion: string | null | undefined,
  sessionVersion: string,
  policy: ClientVersionPolicySnapshot,
  rejectMissing: boolean,
): RealtimeClientVersionDecision {
  const payload = evaluateClientVersion(payloadVersion, policy, rejectMissing);
  if (!payload.accepted) {
    if (payload.reason === "invalid") {
      return {
        accepted: false,
        messageType: "validation_error",
        payload: {
          code: "INVALID_CLIENT_VERSION",
          detail: "Send a valid semantic AVLpilot version.",
        },
        closeReason: "Invalid client version",
      };
    }
    return {
      accepted: false,
      messageType: "forced_disconnect",
      payload: {
        ...clientUpdateRequiredPayload(policy),
        detail: "Install the required AVLpilot update.",
      },
      closeReason: "Client update required",
    };
  }

  const session = evaluateClientVersion(sessionVersion, policy, true);
  if (!session.accepted) {
    if (session.reason === "invalid") {
      return {
        accepted: false,
        messageType: "validation_error",
        payload: {
          code: "INVALID_CLIENT_VERSION",
          detail: "The authenticated AVLpilot session has an invalid version.",
        },
        closeReason: "Invalid client version",
      };
    }
    return {
      accepted: false,
      messageType: "forced_disconnect",
      payload: {
        ...clientUpdateRequiredPayload(policy),
        detail: "Install the required AVLpilot update.",
      },
      closeReason: "Client update required",
    };
  }

  if (
    payload.version &&
    session.version &&
    !sameClientVersion(payload.version, session.version)
  ) {
    return {
      accepted: false,
      messageType: "validation_error",
      payload: {
        code: "CLIENT_VERSION_MISMATCH",
        detail: "The WebSocket and authenticated session versions must match.",
      },
      closeReason: "Client version mismatch",
    };
  }
  return { accepted: true };
}

import "server-only";

const DATABASE_UNAVAILABLE_CODES = new Set([
  "P1000",
  "P1001",
  "P1002",
  "P1003",
  "P1017",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENOTFOUND",
  "ETIMEDOUT",
  "CONNECTION_BROKEN",
  "CONNECTION_CLOSED",
  "NR_CLOSED",
  "UNCERTAIN_STATE",
]);

const DATABASE_UNAVAILABLE_KINDS = new Set([
  "AuthenticationFailed",
  "ConnectionClosed",
  "DatabaseAccessDenied",
  "DatabaseDoesNotExist",
  "DatabaseNotReachable",
  "SocketTimeout",
  "TlsConnectionError",
  "TooManyConnections",
]);

interface ErrorLike {
  cause?: unknown;
  code?: unknown;
  kind?: unknown;
  message?: unknown;
  name?: unknown;
}

export class ServerConfigurationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ServerConfigurationError";
  }
}

function errorLike(value: unknown): ErrorLike | undefined {
  return typeof value === "object" && value !== null
    ? (value as ErrorLike)
    : undefined;
}

export function isInfrastructureUnavailable(error: unknown): boolean {
  const visited = new Set<unknown>();
  let candidate: unknown = error;

  for (let depth = 0; depth < 6 && candidate; depth += 1) {
    if (visited.has(candidate)) return false;
    visited.add(candidate);

    if (candidate instanceof ServerConfigurationError) return true;

    const value = errorLike(candidate);
    if (!value) return false;
    if (
      typeof value.code === "string" &&
      DATABASE_UNAVAILABLE_CODES.has(value.code)
    ) {
      return true;
    }
    if (
      typeof value.kind === "string" &&
      DATABASE_UNAVAILABLE_KINDS.has(value.kind)
    ) {
      return true;
    }
    if (value.name === "PrismaClientInitializationError") return true;

    candidate = value.cause;
  }

  return false;
}

function redactMessage(message: string): string {
  return message
    .replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/gi, "$1[REDACTED]@")
    .replace(
      /\b(password|secret|token|authorization|cookie|api[-_]?key|appid|code)\s*[=:]\s*(?:bearer\s+)?[^\s,;&]+/gi,
      "$1=[REDACTED]",
    )
    .replace(
      /([?&](?:access_token|refresh_token|token|code|key|api_key|appid)=)[^&#\s]+/gi,
      "$1[REDACTED]",
    )
    .replace(
      /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
      "[REDACTED_JWT]",
    )
    .replace(/[\r\n\t]+/g, " ")
    .slice(0, 1_000);
}

export function safeServerError(error: unknown): Readonly<{
  name: string;
  code?: string;
  kind?: string;
  message: string;
}> {
  const value = errorLike(error);
  const code = typeof value?.code === "string" ? value.code : undefined;
  const kind = typeof value?.kind === "string" ? value.kind : undefined;
  const message =
    typeof value?.message === "string"
      ? redactMessage(value.message)
      : "An unknown server error occurred.";

  return {
    name: typeof value?.name === "string" ? value.name : "UnknownError",
    ...(code ? { code } : {}),
    ...(kind ? { kind } : {}),
    message,
  };
}

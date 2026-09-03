import "server-only";

import { z } from "zod";

import { ServerConfigurationError } from "./infrastructure-errors";

const versionedSecretSchema = z.object({
  version: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{1,24}$/),
  secret: z.string().min(32),
});

function parseVersionedSecrets(value: string | undefined, fallback: string) {
  const source = value?.trim() || `development:${fallback}`;
  return source.split(",").map((entry) => {
    const separator = entry.indexOf(":");
    return {
      version: separator > 0 ? entry.slice(0, separator).trim() : "invalid",
      secret: separator > 0 ? entry.slice(separator + 1).trim() : "",
    };
  });
}

export function optionalEnvironmentValue(value: string | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

const serverEnvironmentSchema = z
  .object({
    databaseUrl: z.url(),
    accessTokenSecret: z.string().min(32),
    previousAccessTokenSecret: z.string().min(32).optional(),
    tokenHashSecret: z.string().min(32),
    issuer: z.string().trim().min(3).max(100),
    appUrl: z.url(),
    apiPublicOrigin: z.url(),
    mailTransport: z.enum(["development", "disabled", "resend"]),
    resendApiKey: z.string().min(20).optional(),
    resendFromEmail: z.email(),
    nodeEnv: z.enum(["development", "test", "production"]),
    redisUrl: z.url(),
    webSocketPublicUrl: z.url(),
    webSocketBindHost: z.string().min(1),
    webSocketBindPort: z.number().int().min(1).max(65_535),
    allowedOrigins: z.array(z.url()).min(1),
    networkTicketHashSecret: z.string().min(32),
    openWeatherApiKey: z.string().trim().min(8).max(256).optional(),
    objectStorageEndpoint: z.url().optional(),
    objectStorageRegion: z.string().trim().min(2).max(64).optional(),
    objectStorageBucket: z.string().trim().min(3).max(63).optional(),
    objectStorageAccessKeyId: z.string().trim().min(8).max(256).optional(),
    objectStorageSecretAccessKey: z.string().trim().min(16).max(512).optional(),
    accountRiskHmacKeys: z.array(versionedSecretSchema).min(1).max(3),
    accountReviewEventHmacSecret: z.string().min(32),
    adminTotpEncryptionKeys: z.array(versionedSecretSchema).min(1).max(3),
    webAuthnRpId: z.string().trim().min(3).max(253),
    webAuthnOrigin: z.url(),
    breakGlassEnabled: z.boolean(),
    breakGlassAdminUserId: z.string().trim().min(10).max(32).optional(),
    securityAuditBucket: z.string().trim().min(3).max(63).optional(),
    securityAlertsSnsTopicArn: z.string().trim().min(20).max(2048).optional(),
  })
  .superRefine((value, context) => {
    if (
      value.nodeEnv === "production" &&
      value.mailTransport === "development"
    ) {
      context.addIssue({
        code: "custom",
        message: "MAIL_TRANSPORT=development is forbidden in production.",
        path: ["mailTransport"],
      });
    }
    const storageFields = [
      value.objectStorageEndpoint,
      value.objectStorageRegion,
      value.objectStorageBucket,
      value.objectStorageAccessKeyId,
      value.objectStorageSecretAccessKey,
    ];
    const configuredStorageFields = storageFields.filter(Boolean).length;
    if (
      configuredStorageFields !== 0 &&
      configuredStorageFields !== storageFields.length
    ) {
      context.addIssue({
        code: "custom",
        message: "Object storage configuration must be complete.",
        path: ["objectStorageEndpoint"],
      });
    }
    if (value.mailTransport === "resend" && !value.resendApiKey) {
      context.addIssue({
        code: "custom",
        message: "MAIL_TRANSPORT=resend requires a Resend API key.",
        path: ["resendApiKey"],
      });
    }
    if (value.nodeEnv !== "production" && value.mailTransport === "disabled") {
      context.addIssue({
        code: "custom",
        message: "MAIL_TRANSPORT=disabled is reserved for production.",
        path: ["mailTransport"],
      });
    }
    if (
      value.nodeEnv === "production" &&
      !value.webSocketPublicUrl.startsWith("wss://")
    ) {
      context.addIssue({
        code: "custom",
        message: "Production WebSocket URL must use WSS.",
        path: ["webSocketPublicUrl"],
      });
    }
    if (
      value.nodeEnv === "production" &&
      value.networkTicketHashSecret === value.tokenHashSecret
    ) {
      context.addIssue({
        code: "custom",
        message: "Network tickets require an independent production secret.",
        path: ["networkTicketHashSecret"],
      });
    }
    if (value.nodeEnv === "production") {
      const secrets = [
        value.accessTokenSecret,
        value.tokenHashSecret,
        value.networkTicketHashSecret,
        value.accountReviewEventHmacSecret,
        ...value.accountRiskHmacKeys.map((key) => key.secret),
        ...value.adminTotpEncryptionKeys.map((key) => key.secret),
      ];
      if (new Set(secrets).size !== secrets.length) {
        context.addIssue({
          code: "custom",
          message:
            "Account risk, review, token and network secrets must be independent.",
          path: ["accountRiskHmacKeys"],
        });
      }
      if (!value.webAuthnOrigin.startsWith("https://")) {
        context.addIssue({
          code: "custom",
          message: "Production WebAuthn origin must use HTTPS.",
          path: ["webAuthnOrigin"],
        });
      }
      if (
        value.breakGlassEnabled &&
        (!value.securityAlertsSnsTopicArn || !value.breakGlassAdminUserId)
      ) {
        context.addIssue({
          code: "custom",
          message:
            "Break-glass requires an offline Super Admin ID and SNS security alert topic.",
          path: ["securityAlertsSnsTopicArn"],
        });
      }
    }
  });

export type ServerEnvironment = z.infer<typeof serverEnvironmentSchema>;

let cachedEnvironment: ServerEnvironment | undefined;

export function getServerEnvironment(): ServerEnvironment {
  if (!cachedEnvironment) {
    const result = serverEnvironmentSchema.safeParse({
      databaseUrl: process.env.DATABASE_URL,
      accessTokenSecret: process.env.AUTH_ACCESS_TOKEN_SECRET,
      previousAccessTokenSecret: process.env.AUTH_ACCESS_TOKEN_PREVIOUS_SECRET,
      tokenHashSecret: process.env.AUTH_TOKEN_HASH_SECRET,
      issuer: process.env.AUTH_ISSUER ?? "avl-network",
      appUrl: process.env.APP_URL ?? "http://localhost:3000",
      apiPublicOrigin:
        process.env.AVL_API_PUBLIC_ORIGIN ??
        (process.env.AVL_WS_PUBLIC_URL
          ? process.env.AVL_WS_PUBLIC_URL.replace(/^wss:/, "https:")
              .replace(/^ws:/, "http:")
              .replace(/\/ws\/?$/, "")
          : "http://localhost:3000"),
      mailTransport: process.env.MAIL_TRANSPORT ?? "development",
      resendApiKey: process.env.RESEND_API_KEY,
      resendFromEmail:
        process.env.RESEND_FROM_EMAIL ?? "noreply@aviation-lounge.com",
      nodeEnv: process.env.NODE_ENV ?? "development",
      redisUrl: process.env.REDIS_URL ?? "redis://localhost:6379",
      webSocketPublicUrl:
        process.env.AVL_WS_PUBLIC_URL ?? "ws://localhost:3001",
      webSocketBindHost: process.env.AVL_WS_BIND_HOST ?? "127.0.0.1",
      webSocketBindPort: Number(process.env.AVL_WS_BIND_PORT ?? 3001),
      allowedOrigins: (
        process.env.AVL_ALLOWED_ORIGINS ?? "http://localhost:3000"
      )
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
      networkTicketHashSecret:
        process.env.NETWORK_TICKET_HASH_SECRET ??
        process.env.AUTH_TOKEN_HASH_SECRET,
      openWeatherApiKey: process.env.OPENWEATHER_API_KEY,
      objectStorageEndpoint: process.env.OBJECT_STORAGE_ENDPOINT,
      objectStorageRegion: process.env.OBJECT_STORAGE_REGION,
      objectStorageBucket: process.env.OBJECT_STORAGE_BUCKET,
      objectStorageAccessKeyId: process.env.OBJECT_STORAGE_ACCESS_KEY_ID,
      objectStorageSecretAccessKey:
        process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY,
      accountRiskHmacKeys: parseVersionedSecrets(
        process.env.ACCOUNT_RISK_HMAC_KEYS,
        process.env.AUTH_TOKEN_HASH_SECRET ??
          "development-risk-secret-32-bytes",
      ),
      accountReviewEventHmacSecret:
        process.env.ACCOUNT_REVIEW_EVENT_HMAC_SECRET ??
        process.env.AUTH_TOKEN_HASH_SECRET ??
        "development-review-secret-32-bytes",
      adminTotpEncryptionKeys: parseVersionedSecrets(
        process.env.ADMIN_TOTP_ENCRYPTION_KEYS,
        "development-admin-totp-encryption-key-32-bytes",
      ),
      webAuthnRpId: process.env.WEBAUTHN_RP_ID ?? "aviation-lounge.com",
      webAuthnOrigin:
        process.env.WEBAUTHN_ORIGIN ??
        process.env.APP_URL ??
        "http://localhost:3000",
      breakGlassEnabled:
        (process.env.ACCOUNT_REVIEW_BREAK_GLASS_ENABLED ?? "false") === "true",
      breakGlassAdminUserId: optionalEnvironmentValue(
        process.env.ACCOUNT_REVIEW_BREAK_GLASS_ADMIN_USER_ID,
      ),
      securityAuditBucket: process.env.SECURITY_AUDIT_BUCKET,
      securityAlertsSnsTopicArn: optionalEnvironmentValue(
        process.env.SECURITY_ALERTS_SNS_TOPIC_ARN,
      ),
    });
    if (!result.success) {
      const invalidFields = [
        ...new Set(
          result.error.issues.map((issue) => String(issue.path[0] ?? "server")),
        ),
      ];
      throw new ServerConfigurationError(
        `Invalid server environment fields: ${invalidFields.join(", ")}.`,
        { cause: result.error },
      );
    }
    cachedEnvironment = result.data;
  }
  return cachedEnvironment;
}

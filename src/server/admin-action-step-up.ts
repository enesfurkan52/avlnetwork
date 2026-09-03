import "server-only";

import { z } from "zod";

import type { AuthenticatedRequest } from "./auth";
import {
  beginBoundAdminAssertion,
  verifyBoundAdminAssertion,
} from "./admin-passkeys";

export const adminActionStepUpSchema = z.object({
  flowId: z.string().uuid(),
  response: z.unknown(),
});

export const adminUserActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("role"),
    targetUserId: z.string().min(1).max(64),
    role: z.enum([
      "pilot",
      "superAdmin",
      "userAdmin",
      "contentEditor",
      "supportAgent",
    ]),
    reason: z.string().trim().min(5).max(500),
  }),
  z.object({
    action: z.literal("kick"),
    targetUserId: z.string().min(1).max(64),
    reason: z.string().trim().min(5).max(500),
  }),
  z.object({
    action: z.literal("ban"),
    targetUserId: z.string().min(1).max(64),
    scope: z.enum(["account", "network"]),
    reason: z.string().trim().min(5).max(500),
    expiresAt: z.iso.datetime().nullable(),
  }),
  z.object({
    action: z.literal("unban"),
    targetUserId: z.string().min(1).max(64),
    banId: z.string().uuid(),
    reason: z.string().trim().min(5).max(500),
  }),
]);

export type AdminUserAction = z.infer<typeof adminUserActionSchema>;

export function beginAdminUserActionStepUp(
  auth: AuthenticatedRequest,
  action: AdminUserAction,
) {
  return beginBoundAdminAssertion(auth, "admin-user-action", action);
}

export function verifyAdminUserActionStepUp(
  auth: AuthenticatedRequest,
  action: AdminUserAction,
  stepUp: z.infer<typeof adminActionStepUpSchema>,
) {
  return verifyBoundAdminAssertion(
    auth,
    "admin-user-action",
    stepUp.flowId,
    action,
    stepUp.response,
  );
}

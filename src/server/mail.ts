import "server-only";

import { Resend } from "resend";

import { getServerEnvironment } from "./env";
import {
  passwordResetEmailTemplate,
  pilotIdReminderEmailTemplate,
  type TransactionalMailTemplate,
  verificationEmailTemplate,
} from "./mail-templates";
import { hashSecret } from "./security";

export interface MailService {
  readonly enabled: boolean;
  sendVerificationEmail(email: string, token: string): Promise<void>;
  sendPasswordResetEmail(email: string, token: string): Promise<void>;
  sendPilotIdReminderEmail(email: string, pilotId: string): Promise<void>;
}

class DevelopmentMailService implements MailService {
  readonly enabled = true;

  async sendVerificationEmail(): Promise<void> {
    console.info("[AVL development mail] Verification email prepared.");
  }

  async sendPasswordResetEmail(): Promise<void> {
    console.info("[AVL development mail] Password reset email prepared.");
  }

  async sendPilotIdReminderEmail(): Promise<void> {
    console.info("[AVL development mail] Pilot ID reminder prepared.");
  }
}

class DisabledMailService implements MailService {
  readonly enabled = false;

  async sendVerificationEmail(): Promise<never> {
    throw new Error("Email delivery is disabled.");
  }

  async sendPasswordResetEmail(): Promise<never> {
    throw new Error("Email delivery is disabled.");
  }

  async sendPilotIdReminderEmail(): Promise<never> {
    throw new Error("Email delivery is disabled.");
  }
}

class ResendMailService implements MailService {
  readonly enabled = true;
  private readonly client: Resend;
  private readonly from: string;
  private readonly appUrl: string;

  constructor() {
    const environment = getServerEnvironment();
    if (!environment.resendApiKey) {
      throw new Error("Resend mail transport is missing its API key.");
    }
    this.client = new Resend(environment.resendApiKey);
    this.from = `AVL Network <${environment.resendFromEmail}>`;
    this.appUrl = environment.appUrl;
  }

  async sendVerificationEmail(email: string, token: string): Promise<void> {
    await this.send(
      email,
      verificationEmailTemplate(this.appUrl, token),
      `verification/${hashSecret(token)}`,
      "verification",
    );
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    await this.send(
      email,
      passwordResetEmailTemplate(this.appUrl, token),
      `password-reset/${hashSecret(token)}`,
      "password-reset",
    );
  }

  async sendPilotIdReminderEmail(
    email: string,
    pilotId: string,
  ): Promise<void> {
    await this.send(
      email,
      pilotIdReminderEmailTemplate(this.appUrl, pilotId),
      undefined,
      "pilot-id-reminder",
    );
  }

  private async send(
    to: string,
    message: TransactionalMailTemplate,
    idempotencyKey: string | undefined,
    kind: string,
  ): Promise<void> {
    try {
      const result = await this.client.emails.send(
        {
          from: this.from,
          to,
          subject: message.subject,
          html: message.html,
          text: message.text,
        },
        idempotencyKey ? { idempotencyKey } : undefined,
      );
      if (result.error) throw result.error;
    } catch (error) {
      const safeError =
        typeof error === "object" && error !== null
          ? {
              name:
                "name" in error && typeof error.name === "string"
                  ? error.name
                  : "ResendError",
              statusCode:
                "statusCode" in error && typeof error.statusCode === "number"
                  ? error.statusCode
                  : undefined,
            }
          : { name: "ResendError", statusCode: undefined };
      console.error("Transactional email delivery failed", {
        provider: "resend",
        kind,
        ...safeError,
      });
      throw new Error("Transactional email delivery failed.");
    }
  }
}

let cachedMailService: MailService | undefined;

export function getMailService(): MailService {
  cachedMailService ??= (() => {
    switch (getServerEnvironment().mailTransport) {
      case "development":
        return new DevelopmentMailService();
      case "resend":
        return new ResendMailService();
      case "disabled":
        return new DisabledMailService();
    }
  })();
  return cachedMailService;
}

export function isEmailDeliveryEnabled(): boolean {
  return getMailService().enabled;
}

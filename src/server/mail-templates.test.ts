// @vitest-environment node

import { describe, expect, it } from "vitest";

import {
  passwordResetEmailTemplate,
  pilotIdReminderEmailTemplate,
  verificationEmailTemplate,
} from "./mail-templates";

describe("transactional mail templates", () => {
  it("keeps verification and reset tokens in single-use fragment links", () => {
    const verification = verificationEmailTemplate(
      "https://aviation-lounge.com",
      "verification-token-value",
    );
    const reset = passwordResetEmailTemplate(
      "https://aviation-lounge.com",
      "reset-token-value",
    );

    expect(verification.html).toContain(
      "https://aviation-lounge.com/verify-email#token=verification-token-value",
    );
    expect(verification.text).toContain("within 24 hours");
    expect(reset.html).toContain(
      "https://aviation-lounge.com/reset-password#token=reset-token-value",
    );
    expect(reset.text).toContain("within one hour");
  });

  it("renders a responsive branded HTML and plain-text Pilot ID reminder", () => {
    const message = pilotIdReminderEmailTemplate(
      "https://aviation-lounge.com",
      "AVL1042",
    );

    expect(message.subject).toBe("Your AVL Pilot ID");
    expect(message.html).toContain('name="viewport"');
    expect(message.html).toContain("AVIATION LOUNGE");
    expect(message.html).toContain("AVL1042");
    expect(message.text).toContain("Your permanent Pilot ID is AVL1042");
  });

  it("escapes dynamic Pilot ID content before inserting it into HTML", () => {
    const message = pilotIdReminderEmailTemplate(
      "https://aviation-lounge.com",
      '<script>alert("unsafe")</script>',
    );

    expect(message.html).not.toContain("<script>");
    expect(message.html).toContain("&lt;script&gt;");
  });
});

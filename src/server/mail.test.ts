// @vitest-environment node

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { sendMock } = vi.hoisted(() => ({
  sendMock: vi.fn(),
}));

const testResendApiKey = "re_test_key_that_is_long_enough_for_validation";

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));

beforeAll(() => {
  process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
  process.env.AUTH_ACCESS_TOKEN_SECRET =
    "test-access-secret-that-is-longer-than-32-characters";
  process.env.AUTH_TOKEN_HASH_SECRET =
    "test-token-secret-that-is-different-and-long-enough";
  process.env.NETWORK_TICKET_HASH_SECRET =
    "test-network-secret-that-is-independent-and-long";
  process.env.REDIS_URL = "redis://localhost:6379";
  process.env.AUTH_ISSUER = "avl-network-test";
  process.env.APP_URL = "https://aviation-lounge.com";
  process.env.AVL_WS_PUBLIC_URL = "wss://api.aviation-lounge.com/ws";
  process.env.AVL_ALLOWED_ORIGINS = "https://aviation-lounge.com";
  process.env.MAIL_TRANSPORT = "resend";
  process.env.RESEND_API_KEY = testResendApiKey;
  process.env.RESEND_FROM_EMAIL = "noreply@aviation-lounge.com";
});

beforeEach(() => {
  sendMock.mockReset();
  sendMock.mockResolvedValue({ data: { id: "email_test" }, error: null });
});

describe("Resend mail service", () => {
  it("sends branded HTML and text from the configured account address", async () => {
    const { getMailService } = await import("./mail");
    await getMailService().sendVerificationEmail(
      "pilot@example.com",
      "safe-verification-token",
    );

    expect(sendMock).toHaveBeenCalledOnce();
    expect(sendMock.mock.calls[0]?.[0]).toMatchObject({
      from: "AVL Network <noreply@aviation-lounge.com>",
      to: "pilot@example.com",
      subject: "Verify your AVL Network account",
    });
    expect(sendMock.mock.calls[0]?.[0].html).toContain("AVIATION LOUNGE");
    expect(sendMock.mock.calls[0]?.[0].text).toContain(
      "Verify your AVL Network account",
    );
  });

  it("logs only sanitized provider failure metadata", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    sendMock.mockResolvedValueOnce({
      data: null,
      error: { name: "rate_limit_exceeded", statusCode: 429 },
    });
    const { getMailService } = await import("./mail");

    await expect(
      getMailService().sendPasswordResetEmail(
        "private@example.com",
        "secret-reset-token",
      ),
    ).rejects.toThrow("Transactional email delivery failed");
    const logged = JSON.stringify(consoleError.mock.calls);
    expect(logged).toContain("rate_limit_exceeded");
    expect(logged).not.toContain("private@example.com");
    expect(logged).not.toContain("secret-reset-token");
    expect(logged).not.toContain(testResendApiKey);
    consoleError.mockRestore();
  });
});

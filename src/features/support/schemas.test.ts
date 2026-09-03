import { describe, expect, it } from "vitest";

import { contactSupportSchema, reportIssueSchema } from "./schemas";

describe("support form validation", () => {
  it("accepts a complete contact request and trims its content", () => {
    const result = contactSupportSchema.parse({
      category: "technical",
      email: "pilot@example.com",
      message: "  I need help restoring my browser session after sign-in.  ",
      name: "  Alex Morgan  ",
      subject: "  Session recovery  ",
    });

    expect(result.name).toBe("Alex Morgan");
    expect(result.subject).toBe("Session recovery");
  });

  it("rejects incomplete contact details", () => {
    const result = contactSupportSchema.safeParse({
      category: "account",
      email: "invalid",
      message: "Too short",
      name: "A",
      subject: "Help",
    });

    expect(result.success).toBe(false);
  });

  it("accepts an issue without reproduction steps", () => {
    const result = reportIssueSchema.safeParse({
      area: "pilotClient",
      description:
        "The connection indicator remains offline after the simulator has started.",
      email: "pilot@example.com",
      name: "Alex Morgan",
      severity: "normal",
      stepsToReproduce: "",
      summary: "Connection indicator remains offline",
    });

    expect(result.success).toBe(true);
  });

  it("rejects unsupported issue classifications", () => {
    const result = reportIssueSchema.safeParse({
      area: "server",
      description:
        "A sufficiently detailed description of the observed problem.",
      email: "pilot@example.com",
      name: "Alex Morgan",
      severity: "critical",
      stepsToReproduce: "Open the application and observe the status.",
      summary: "Unexpected application status",
    });

    expect(result.success).toBe(false);
  });
});

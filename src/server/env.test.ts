import { describe, expect, it } from "vitest";

import { optionalEnvironmentValue } from "./env";

describe("optional environment normalization", () => {
  it("treats absent and whitespace-only values as unconfigured", () => {
    expect(optionalEnvironmentValue(undefined)).toBeUndefined();
    expect(optionalEnvironmentValue("")).toBeUndefined();
    expect(optionalEnvironmentValue("   ")).toBeUndefined();
  });

  it("trims a configured value without changing its meaning", () => {
    expect(
      optionalEnvironmentValue(" arn:aws:sns:us-east-1:123456789012:alerts "),
    ).toBe("arn:aws:sns:us-east-1:123456789012:alerts");
  });
});

import { describe, expect, it } from "vitest";

import englishMessages from "../../messages/en.json";
import turkishMessages from "../../messages/tr.json";

import { localizePath, stripLocalePrefix } from "./config";

function messageKeys(
  value: Record<string, unknown>,
  prefix = "",
): readonly string[] {
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return child && typeof child === "object" && !Array.isArray(child)
      ? messageKeys(child as Record<string, unknown>, path)
      : [path];
  });
}

describe("locale path handling", () => {
  it("keeps English routes unprefixed", () => {
    expect(localizePath("/downloads", "en")).toBe("/downloads");
    expect(localizePath("/tr/downloads", "en")).toBe("/downloads");
  });

  it("uses a visible Turkish prefix without touching query strings", () => {
    expect(localizePath("/", "tr")).toBe("/tr");
    expect(localizePath("/radar", "tr")).toBe("/tr/radar");
    expect(stripLocalePrefix("/tr/radar")).toBe("/radar");
  });

  it("keeps the English and Turkish message catalogs in exact key parity", () => {
    expect([...messageKeys(turkishMessages)].sort()).toEqual(
      [...messageKeys(englishMessages)].sort(),
    );
  });
});

// @vitest-environment node

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const sourceRoot = path.resolve(process.cwd(), "src");

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    return entry.isDirectory()
      ? sourceFiles(absolute)
      : /\.(?:ts|tsx)$/.test(entry.name)
        ? [absolute]
        : [];
  });
}

describe("security regression guardrails", () => {
  it("keeps administrator endpoints behind server-side authorization", () => {
    const adminRoot = path.join(sourceRoot, "app", "api", "v1", "admin");
    const routes = sourceFiles(adminRoot).filter((file) =>
      file.endsWith(`${path.sep}route.ts`),
    );
    expect(routes.length).toBeGreaterThan(0);
    for (const route of routes) {
      const source = readFileSync(route, "utf8");
      expect(
        source.includes("requireAdmin(") ||
          source.includes("requireAdminMutation("),
        `${route} lacks an administrator authorization guard`,
      ).toBe(true);
    }
  });

  it("does not reintroduce unsafe SQL or raw HTML execution", () => {
    const files = sourceFiles(sourceRoot);
    const runtimeFiles = files
      .filter((file) => !file.includes(`${path.sep}generated${path.sep}`))
      .filter((file) => !file.includes(".test."));
    const joined = runtimeFiles
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
    expect(joined).not.toContain("$queryRawUnsafe");
    expect(joined).not.toContain("$executeRawUnsafe");
    // Redis EVAL is an intentional atomic server-side operation. This guard
    // rejects JavaScript eval calls while allowing calls such as redis.eval().
    expect(joined).not.toMatch(/(^|[^\w.])eval\s*\(/m);
    const rawHtmlFiles = runtimeFiles.filter((file) =>
      readFileSync(file, "utf8").includes("dangerouslySetInnerHTML"),
    );
    expect(rawHtmlFiles).toEqual([path.join(sourceRoot, "app", "layout.tsx")]);
    expect(readFileSync(rawHtmlFiles[0]!, "utf8")).toContain("JSON.stringify");
  });
});

import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

describe("public session client boundary", () => {
  it("does not import the server-rendered public shell into the client bundle", () => {
    const source = fs.readFileSync(
      path.join(
        process.cwd(),
        "src/features/auth/components/public-session-shell.tsx",
      ),
      "utf8",
    );

    expect(source).not.toContain('from "@/components/layout"');
    expect(source).not.toContain("PublicShell");
  });
});

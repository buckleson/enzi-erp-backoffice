// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// S5.1 edges (plan S5.1 AC 5): the domain package exports ./production/*. src/production holds only an empty index for now.
const pkg = JSON.parse(readFileSync(new URL("../../../../packages/domain/package.json", import.meta.url), "utf8")) as { exports: Record<string, string> };

describe("@enzi/domain/production/* export", () => {
  it("maps to src/production/*.ts like the other area subpaths", () => {
    expect(pkg.exports["./production/*"]).toBe("./src/production/*.ts");
    expect(pkg.exports["./warehouse/*"]).toBe("./src/warehouse/*.ts");
  });

  it("@enzi/domain/production/index resolves from apps/web", async () => {
    const mod = await import("@enzi/domain/production/index");
    expect(mod).toBeDefined();
  });

  it("a production module that does not exist does not resolve", async () => {
    await expect(import(/* @vite-ignore */ ["@enzi/domain", "production", "no-such-module"].join("/"))).rejects.toThrow();
  });
});

// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// S6.1 edges (plan S6.1 AC 5): the domain package exports ./finance/*. src/finance holds only an empty index for now.
const pkg = JSON.parse(readFileSync(new URL("../../../../packages/domain/package.json", import.meta.url), "utf8")) as { exports: Record<string, string> };

describe("@enzi/domain/finance/* export", () => {
  it("maps to src/finance/*.ts like the other area subpaths", () => {
    expect(pkg.exports["./finance/*"]).toBe("./src/finance/*.ts");
    expect(pkg.exports["./production/*"]).toBe("./src/production/*.ts");
  });

  it("the earlier subpaths are still exported", () => {
    for (const k of ["./warehouse/*", "./stock/*", "./production/*", "./activity", "./dates", "./access"]) expect(pkg.exports[k], k).toBeDefined();
  });

  it("@enzi/domain/finance/index resolves from apps/web", async () => {
    const mod = await import("@enzi/domain/finance/index");
    expect(mod).toBeDefined();
  });

  it("a finance module that does not exist does not resolve", async () => {
    await expect(import(/* @vite-ignore */ ["@enzi/domain", "finance", "no-such-module"].join("/"))).rejects.toThrow();
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_VERSION } from "../shared/appVersion";

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function jsonVersion(path: string): string {
  return (JSON.parse(read(path)) as { version: string }).version;
}

function tomlVersion(path: string): string {
  const match = read(path).match(/^version\s*=\s*"([^"]+)"/m);
  if (!match?.[1]) throw new Error(`No package version found in ${path}`);
  return match[1];
}

describe("single app version", () => {
  it("keeps package, Tauri, desktop crate, and workspace versions identical", () => {
    const versions = {
      packageJson: jsonVersion("package.json"),
      tauriConfig: jsonVersion("src-tauri/tauri.conf.json"),
      desktopCrate: tomlVersion("src-tauri/Cargo.toml"),
      workspaceCrates: tomlVersion("Cargo.toml"),
      frontendFallback: APP_VERSION,
    };

    expect(new Set(Object.values(versions))).toEqual(
      new Set([versions.packageJson]),
    );
  });

  it("makes every workspace crate inherit the workspace version", () => {
    for (const path of [
      "crates/domain/Cargo.toml",
      "crates/application/Cargo.toml",
      "crates/infrastructure/Cargo.toml",
    ]) {
      expect(read(path), path).toContain("version.workspace = true");
      expect(read(path), path).not.toMatch(/^version\s*=\s*"/m);
    }
  });

  it("does not hardcode a stale diagnostics fallback in the app shell", () => {
    const app = read("src/app/App.tsx");
    expect(app).toContain("diagnostics?.app_version ?? APP_VERSION");
    expect(app).not.toMatch(/diagnostics\?\.app_version \?\? "0\./);
  });
});

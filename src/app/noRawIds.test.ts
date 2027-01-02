import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)
      ? [path]
      : [];
  });
}

describe("no raw internal ids in UI", () => {
  it("never slices or interpolates an entity id into user-facing text", () => {
    const offenders: string[] = [];
    for (const path of sourceFiles("src")) {
      const source = readFileSync(path, "utf8");
      if (/\.id\.slice\(/.test(source)) offenders.push(`${path}: id.slice`);
      if (/(notify|title|body|label|text)\s*[=:][^\n]*\$\{[^}]*\.id\b/.test(source)) {
        offenders.push(`${path}: id in user text`);
      }
      if (/\{id\}/.test(source) && path.endsWith("messages.ts")) {
        offenders.push(`${path}: {id} message placeholder`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("keeps F/W business codes beside party names", () => {
    const partyBalance = readFileSync("src/shared/party/partyBalance.ts", "utf8");
    expect(partyBalance).toContain("code: party.code");
    const dialog = readFileSync(
      "src/features/counter/PostSalePaymentDialog.tsx",
      "utf8",
    );
    expect(dialog).toContain("sale.farmer_code");
    expect(dialog).toContain("sale.wholesaler_code");
  });
});

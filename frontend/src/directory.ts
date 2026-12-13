import { walletToKeyHash } from "./units";

/**
 * Who is behind a wallet key. The chain holds only keys, never names: anyone
 * can check the rules, nobody learns who works where. The company keeps the
 * names itself, and the page asks this directory, and nothing else, for them.
 */
export interface EmployeeDirectory {
  /** The name for a payment key hash (lowercase hex), or null when unknown. */
  nameOf(keyHash: string): string | null;
  /** Everyone in the directory, in file order. */
  people(): { name: string; keyHash: string }[];
}

/** One line of the directory file: a name and the person's wallet (an address or a key hash). */
type Entry = { name: string; wallet: string };

/**
 * A directory read from `frontend/employees.local.json`, a file the company
 * keeps next to the page (git-ignored, like .env.local; see
 * employees.example.json). Without the file every name is unknown and the
 * page shows keys. A company database behind its login would be another
 * implementation of the same interface (docs/roadmap.md).
 */
export function fileDirectory(entries: unknown): EmployeeDirectory {
  const names = new Map<string, string>();
  for (const e of Array.isArray(entries) ? (entries as Entry[]) : []) {
    try {
      if (typeof e?.name !== "string" || e.name.trim() === "") throw new Error("missing name");
      names.set(walletToKeyHash(String(e.wallet), "wallet"), e.name.trim());
    } catch (err) {
      console.warn("EquityLedger: skipped a line of employees.local.json", e, err);
    }
  }
  return {
    nameOf: (keyHash) => names.get(keyHash.toLowerCase()) ?? null,
    people: () => [...names].map(([keyHash, name]) => ({ name, keyHash })),
  };
}

// The company's own file when present (local use), otherwise the public demo
// people of employees.example.json. A hosted build has only the demo file,
// so no real names reach the public JavaScript (docs/security.md).
const local = import.meta.glob<unknown>("../employees.local.json", { eager: true, import: "default" });
const demo = import.meta.glob<unknown>("../employees.example.json", { eager: true, import: "default" });

export const directory: EmployeeDirectory = fileDirectory(Object.values(local)[0] ?? Object.values(demo)[0]);

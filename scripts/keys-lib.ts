// New keys for claude.ai's two connectors: the tutor's (/mcp/<key>) and the creator's (/studio/mcp/<key>). Each lives
// in its file in data/, unless the environment sets it (then that is where it changes). Tested in test/demo.test.ts.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONNECTOR_KEYS, newKey } from "../src/auth.js";

export type ConnectorName = keyof typeof CONNECTOR_KEYS;

export interface Rotation {
  /** The keys written anew, by connector. */
  rotated: ConnectorName[];
  /** The keys the environment sets: a file wouldn't change them, so they are left for the person to change. */
  fromEnv: { name: ConnectorName; env: string }[];
}

export function rotateKeys(dir: string, env: Record<string, string | undefined> = process.env, make: () => string = newKey): Rotation {
  const result: Rotation = { rotated: [], fromEnv: [] };
  for (const name of Object.keys(CONNECTOR_KEYS) as ConnectorName[]) {
    const { env: envName, file } = CONNECTOR_KEYS[name];
    if (env[envName]?.trim()) {
      result.fromEnv.push({ name, env: envName });
      continue;
    }
    writeFileSync(join(dir, file), `${make()}\n`);
    result.rotated.push(name);
  }
  return result;
}

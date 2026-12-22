// New keys for the two connectors (see keys-lib.ts), for when a connector URL may have been seen: in a log, on a
// screen, in a chat. The server reads them when it starts, so it refuses while one runs. Afterwards both connectors in
// claude.ai have to be made again (they can't be edited); with a fixed tunnel, their new URLs go to data/connectors.txt.
//   npm run keys:rotate
import "../src/env.js";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { creatorKey, tutorKey } from "../src/auth.js";
import { renderConnectorsFile, tunnelPlan } from "./demo-lib.js";
import { rotateKeys } from "./keys-lib.js";
import { serverAt } from "./reset-lib.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const OUT = (process.env.DEMO_DIR ?? `${ROOT}data`).replace(/[\\/]+$/, "") + "/";
const WEB = `http://localhost:${process.env.PORT ?? 3100}`;

if (await serverAt(WEB)) {
  console.error(`A server is running at ${WEB}, and it reads the keys when it starts. Stop it (Ctrl+C in its window) and run this again.`);
  process.exit(1);
}

mkdirSync(`${ROOT}data`, { recursive: true });
const { rotated, fromEnv } = rotateKeys(`${ROOT}data`);
const label = { tutor: "LearnPack Tutor", studio: "LearnPack Studio" } as const;
for (const name of rotated) console.log(`✓ New key for ${label[name]}.`);
for (const { name, env } of fromEnv) console.log(`✗ The key for ${label[name]} comes from ${env} (in .env or the environment): change it there.`);

if (rotated.length) {
  const plan = tunnelPlan(process.env);
  if (plan.kind === "named") {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(`${OUT}connectors.txt`, renderConnectorsFile(plan.url, { tutor: tutorKey(), studio: creatorKey() }));
    console.log(`The new URLs are in ${OUT}connectors.txt.`);
  } else console.log("npm run demo will write the new URLs.");
  const which = rotated.length === 2 ? "both connectors and create them again with the new URLs" : `"${label[rotated[0]]}" and create it again with the new URL`;
  console.log(`In claude.ai > Customize > Connectors, delete ${which}. The old URLs stop working when the server starts.`);
}

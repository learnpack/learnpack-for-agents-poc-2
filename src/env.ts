// Local settings (the model key for Rigobot, say) from .env when there is one; the real environment wins. A module
// of its own, imported first by the composition root, so that modules reading process.env when they load see it too.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ENV_FILE = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

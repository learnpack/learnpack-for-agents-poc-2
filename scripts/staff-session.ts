// A staff session for the studio's MCP server, until the studio has its own sign-in (branch 5b). It opens one for a
// seeded staff User with one of their roles and prints the token (lps_…) to pass as `session` to the studio tools.
//   npm run studio:session -- [user] [role]      (default: camila Author)
import { fileURLToPath } from "node:url";
import { LearningCore } from "../src/core/learning.js";
import type { ContentSource } from "../src/domain/content.js";
import { isStaffRole } from "../src/domain/staff.js";
import { Store } from "../src/store/store.js";

const DB_PATH = process.env.DB_PATH ?? fileURLToPath(new URL("../data/learnpack.db", import.meta.url));
const [user = "camila", role = "Author"] = process.argv.slice(2);
if (!isStaffRole(role)) throw new Error(`"${role}" is not a staff role (Author, AcademyAdmin, TenantAdmin)`);

// A session needs only the store: no content is read.
const noContent: ContentSource = { listPrograms: async () => [], loadProgram: async (slug) => Promise.reject(new Error(`no content here (${slug})`)) };
const core = new LearningCore(new Store(DB_PATH), noContent);
const token = core.createStaffSession(user, role);
const ctx = core.resolveStaffSession(token);
console.log(`${ctx.user.name} (${ctx.role}, ${ctx.tenant.name}): ${token}`);

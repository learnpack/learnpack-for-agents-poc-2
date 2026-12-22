// The naming batch's stub server over stdio, in the arm given by NAMING_ARM (piece | content_piece).
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ARMS, type Arm } from "./catalog.js";
import { createNamingServer } from "./server.js";

// stdout carries the protocol: anything logged must go to stderr.
console.log = console.error;

const arm = process.env.NAMING_ARM as Arm;
if (!ARMS.includes(arm)) throw new Error(`NAMING_ARM must be one of ${ARMS.join(", ")}`);
await createNamingServer(arm).connect(new StdioServerTransport());

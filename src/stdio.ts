// MCP over stdio: the same agent adapter as src/server.ts, without the network. Clients that launch
// the server as a process (Claude Code, the bench's tutor runs) use this; it also sidesteps local
// HTTP inspection by antivirus and self-signed certificates.
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { boot } from "./boot.js";
import { createMcpServer } from "./mcp/server.js";

// stdout carries the protocol: anything logged must go to stderr.
console.log = console.error;

const core = await boot();
await createMcpServer(core).connect(new StdioServerTransport());

---
readingTime:
  minutes: 1.36
  words: 341
fkglResult: 9.5
---

# 02.0 Building a Client in TypeScript

Building an MCP client in TypeScript is your gateway to connecting applications or agents to powerful servers exposing useful tools. With the official MCP TypeScript SDK, you can create a client that establishes a connection, discovers what the server offers, and prepares to call those tools safely.

![GENERATING: Conceptual illustration showing an MCP client in TypeScript creating a client instance, selecting the stdio transport to spawn a local server process, connecting to the server, and listing available tools by name, highlighting the minimal connect and list flow as the foundation for further interactions](/.learn/assets/yzh3za8hvol)

## Setting Up Your MCP Client

First, install the MCP SDK package:

```bash
pnpm install @modelcontextprotocol/sdk
```

Then, import the necessary client and transport classes in your TypeScript file:

```typescript
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
```

## Creating the Client and Choosing a Transport

To create a client, instantiate the `Client` class with a name and version that identify your client to the server during the handshake:

```typescript
const client = new Client({ name: "my-client", version: "1.0.0" });
```

Next, choose a transport. For local servers, the **stdio transport** is ideal. It spawns the server as a child process and communicates over standard input/output streams:

```typescript
const transport = new StdioClientTransport({
  command: "node",
  args: ["server.js"],
});
```

This setup is perfect for development environments where your client and server run on the same machine.

With the client and transport in place, only a few lines are needed to open the connection and see what the server offers.

## The Minimal Connect and List Flow

With the client and transport ready, you can connect to the server and list its available tools:

```typescript
await client.connect(transport);

const { tools } = await client.listTools();
for (const tool of tools) {
  console.log("Tool:", tool.name);
}

await client.close();
```

This minimal flow establishes the connection, discovers the server's capabilities, and cleanly closes the session.

## Why This Matters

This minimal connect-and-list flow is the foundation of all MCP client interactions. It allows your client to understand what the server can do before deciding which tools to call. This separation keeps your host application insulated from protocol details and enables safe, explicit interactions.

This minimal client setup — create, connect, list, close — is the reliable skeleton that every richer MCP client, including one that calls tools, is built on top of.
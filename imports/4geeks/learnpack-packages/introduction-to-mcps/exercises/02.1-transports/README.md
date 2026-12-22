---
readingTime:
  minutes: 1.25
  words: 313
fkglResult: 9.5
---

# 02.1 Transports

In the Model Context Protocol (MCP), a **transport** is the communication channel that connects the client and the server. While the protocol defines the messages exchanged, the transport defines how those messages travel between participants.

Understanding the differences between transports helps you choose the right one for your MCP setup, balancing speed, locality, and security.

## The Two Main MCP Transports

### 1. stdio Transport

- **Local and fast:** The server runs as a child process of the host application.
- Communication happens over the server's standard input and output streams (stdin/stdout).
- No network involved, so no authentication is needed.
- Supports a single client connection.

**Example:** A coding assistant embedded in an IDE might launch a local filesystem server over stdio to read and write files instantly.

**Implementation snippet:**

```js
const { spawn } = require('child_process');
const server = spawn('mcp-filesystem-server');

// Send a request to the server
server.stdin.write(JSON.stringify(request));

// Listen for server responses
server.stdout.on('data', (data) => {
  // Handle server response
});
```

### 2. Streamable HTTP Transport

- **Remote and multi-client:** The server runs on a remote machine and is accessed over HTTP.
- Supports multiple clients connecting simultaneously.
- Requires authentication and authorization to secure access.
- Suitable for shared services accessible over a network.

**Example:** A company might host an internal-docs MCP server over Streamable HTTP, allowing all employees' assistants to query documents securely.

**Example HTTP request:**

```http
POST /mcp/request HTTP/1.1
Authorization: Bearer <token>
Content-Type: application/json

{ "tool": "search_docs", "input": { "query": "MCP transports" } }
```

## Choosing the Right Transport

| Scenario                          | Recommended Transport | Reason                                      |
|----------------------------------|-----------------------|---------------------------------------------|
| Local, single-user, on-machine    | stdio                 | Fast, simple, no network or auth needed     |
| Shared, remote, multi-user service| Streamable HTTP       | Supports multiple clients, requires auth   |

The stdio-local and HTTP-remote split above is the common case rather than a strict rule — Streamable HTTP can also run against a server on your own machine — but matching the transport to whether the server is local and single-user or shared and networked is what keeps a setup both fast and secure.

**Security note:** Exposing sensitive capabilities over HTTP without proper authentication is a serious risk. Always secure remote servers, and treat authentication as part of the transport choice rather than an afterthought.
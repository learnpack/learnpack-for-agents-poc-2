---
readingTime:
  minutes: 0.55
  words: 138
fkglResult: 8.5
---

# 02.1 Connecting to a Server

You have a local MCP server that exposes a simple `add` tool, and now you'll write the client that drives it end to end — connecting, discovering what it offers, calling the tool, and showing the result.

**Your task:** complete the client in `client.ts` so it runs the full connect, discover, call, and return flow against the local server.

- Work in `client.ts`.
- Create a `Client` and connect to the local MCP server over a **stdio transport**.
- List the server's tools.
- Call one tool (for example, `add`) with arguments.
- Print the text result the tool returns.
- Close the connection when you are done.

**Expected result:** running the file connects to the server, lists its tools, and prints the tool's result, such as the sum returned by the `add` tool.


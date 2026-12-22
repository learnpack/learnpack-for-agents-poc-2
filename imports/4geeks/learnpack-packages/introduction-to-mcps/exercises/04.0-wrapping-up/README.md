---
readingTime:
  minutes: 0.98
  words: 246
fkglResult: 9.66
---

# 04.0 Wrapping Up

You can now explain what the Model Context Protocol is and why it turns the tangled M×N integration problem into a manageable M+N one. You can describe the roles of host, client, and server, name the three server primitives (tools, resources, and prompts), follow how a request flows through discovery and invocation, choose between the stdio and Streamable HTTP transports, and apply the responsible-use habits of explicit consent, least privilege, and distrust of unknown servers.

## What Comes Next

This conceptual foundation is exactly what you draw on the first time you wire a real MCP server into an assistant or IDE. It is the mental model behind configuring an editor to talk to a filesystem or GitHub server, deciding whether a capability belongs behind stdio or HTTP, and reviewing a third-party server's tool descriptions before you trust it with real actions. The next natural step is to make it concrete: install an existing MCP server in a host that supports it, watch a client discover its tools, and trace a single tool call from consent prompt to result.

To keep going, these references are worth bookmarking:

- [Model Context Protocol site](https://modelcontextprotocol.io)
- [MCP specification](https://modelcontextprotocol.io/specification/latest)
- [MCP servers and SDKs on GitHub](https://github.com/modelcontextprotocol)

Everything else you build with MCP — writing your own servers, connecting new tools, securing remote deployments — rests on the same roles, primitives, and flow you now understand.
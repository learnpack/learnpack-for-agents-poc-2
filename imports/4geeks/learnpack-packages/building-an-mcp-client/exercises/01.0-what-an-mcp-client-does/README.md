---
readingTime:
  minutes: 1.59
  words: 398
fkglResult: 9.25
---

# 01.0 What an MCP Client Does

Understanding the **MCP client** is essential to grasp how applications interact with servers behind the scenes. The client acts as the vital bridge that manages connections, discovers server capabilities, and safely invokes tools to bring functionality to life.

## The Host, Client, and Server Relationship

In the MCP ecosystem, three roles work together:

- **Host:** Owns the model and the conversation. It is the application or agent that wants to use external capabilities.
- **Client:** Speaks the MCP protocol and connects the host to exactly one server. It handles communication details so the host doesn't have to.
- **Server:** Exposes tools and capabilities that the client can discover and call.

Typically, a host holds multiple clients if it needs to interact with multiple servers. Each client manages one server connection, keeping the system modular and manageable.

## Core Responsibilities of an MCP Client

During a session, the client performs a clear sequence of tasks:

1. **Connect:** Establish a connection to the server over a chosen transport (e.g., stdio for local servers, HTTP for remote).
2. **Discover:** Request and receive the list of tools the server offers, including each tool's name, description, and input schema.
3. **Call:** Invoke a specific tool by name with the appropriate arguments, as decided by the host/model.
4. **Return:** Receive the tool's result and pass it back to the host for further use in the conversation.

This **connect → discover → call → return** loop is the heartbeat of the MCP client.

## Why This Separation Matters

By isolating protocol communication within the client, the host and model remain insulated from low-level details. This design allows the host to add new servers simply by creating new clients without changing the model's logic.

## Real-World Examples

- An **IDE assistant** (host) holds separate clients for a filesystem server, a git server, and a terminal server, each managing its own connection and tools.
- A **chat application** backend (host) uses a single client to connect to a remote HTTP MCP server that provides customer support tools like "create ticket" or "look up order".
- An **intelligent agent** connects to multiple servers simultaneously (search, database, calendar), orchestrating calls across them through individual clients.

Across every one of these cases, the client is the piece that turns a raw server connection into safe, usable capabilities while the host stays focused on the model and the conversation.
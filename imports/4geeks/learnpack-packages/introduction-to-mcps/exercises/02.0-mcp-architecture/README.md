---
readingTime:
  minutes: 1.81
  words: 453
fkglResult: 9.99
---

# 02.0 MCP Architecture

Understanding the **Model Context Protocol (MCP)** architecture is key to grasping how agents connect to external capabilities in a standardized, reusable way. This lesson dives into the three core server primitives, the flow of requests through the system, and how clients discover what servers offer.

---

## The Three Core Server Primitives

An MCP **server** exposes three fundamental types of capabilities to the client and, ultimately, the agent:

- **Tools**: These are actions the agent can invoke to perform tasks. Think of them as functions that do something, like reading a file, creating a ticket, or running a database query. Tools are where MCP extends function calling by standardizing how these actions are described and called.

- **Resources**: These are data objects the server exposes for the agent to read as context. For example, a file's contents, a database record, or a document. Resources provide the agent with information it can use to make decisions or generate responses.

- **Prompts**: These are reusable, server-defined prompt templates that the host can offer to the user. For instance, a prompt like "summarize this pull request" can be standardized and reused across different agents and hosts.

Each primitive has a clear role, enabling modular and predictable integrations.

---

## How Requests Flow in MCP

The communication between the host, client, and server follows a clear sequence:

```mermaid
sequenceDiagram
    participant Agent as Agent (in Host)
    participant Client as Client
    participant Server as Server

    Agent->>Client: Decides to invoke a tool or access a resource
    Client->>Server: Sends standardized request
    Server-->>Client: Executes and returns result
    Client-->>Agent: Provides result as context
```

This flow ensures that the agent's decisions are carried out through the client-server connection, with results fed back as context for further reasoning.

---

## Discovery and Introspection

Before an agent can use any capability, the client must discover what the server offers. This is done through **introspection**:

- The client sends a discovery request to the server.
- The server responds with a machine-readable list of its tools, resources, and prompts.
- Each tool includes a **name**, **description**, and **input schema** detailing what arguments it expects.

This explicit discovery step is crucial because:

- It makes capabilities predictable and auditable.
- The agent can only use what it can see and understand.
- It prevents blind or unsafe invocations.

For example, a GitHub MCP server might expose a `create_issue` tool, a `repository_file` resource, and a `review_pull_request` prompt template, each with detailed descriptions and input requirements.

---

## Why This Architecture Matters

By standardizing these primitives and the request flow, MCP transforms isolated tools into a cohesive ecosystem. Agents can dynamically discover and use capabilities across multiple servers without bespoke glue code. This leads to integrations that are:

- **Reusable**: Write once, use anywhere.
- **Scalable**: Easily add new servers or clients.
- **Secure**: Explicit discovery and clear contracts reduce risks.

Together, the three primitives, the request flow, and the discovery step are what let an agent treat any compliant server as a predictable, well-described extension of its own capabilities.
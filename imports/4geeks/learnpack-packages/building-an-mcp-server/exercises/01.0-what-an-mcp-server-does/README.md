---
readingTime:
  minutes: 1.4
  words: 350
fkglResult: 9.72
---

# 01.0 What an MCP Server Does

Understanding the precise role of an MCP server is crucial to building secure and effective capability providers. Let's explore what an MCP server actually does, how it organizes its responsibilities, and how it communicates with agents.

## The Core Job of an MCP Server

An **MCP server** acts as a **well-scoped capability provider**. Its main responsibilities are:

- **Advertising a set of capabilities** it offers to agents.
- **Executing those capabilities on request**, while maintaining full control over what is exposed and how.

Think of the server as a gatekeeper: it decides what tools, resources, or prompts an agent can access and enforces boundaries to keep interactions safe.

## The Discovery Contract

Agents need a way to find out what a server offers before they can use it. This is where the **discovery contract** comes in:

- The agent **asks the server what capabilities it exposes**.
- The server responds with a **machine-readable list** of available capabilities.
- The agent can only invoke capabilities that appear in this discovery response.

This contract ensures transparency and security by limiting the agent's actions to what the server explicitly allows.

## One Clear Responsibility per Server

A best practice in MCP server design is to give each server **one clear responsibility**. This means:

- Each server should focus on a **single domain or capability set**.
- Avoid creating a "do-everything" server that exposes multiple unrelated capabilities.

Why?

- **Smaller attack surface:** Less code and fewer capabilities reduce security risks.
- **Clear permissions:** Easier to apply least privilege and guardrails.
- **Simpler maintenance:** Easier to update, replace, or scale individual servers.

### Examples

- A **ticketing server** that only exposes tools to create and manage support tickets.
- A **database analytics server** that only exposes read-only queries about sales data.
- A **filesystem server** scoped to a single project directory for safe file access.

Splitting responsibilities like this helps keep your system secure and manageable.

Taken together, these ideas describe a server that owns its capabilities, advertises them honestly through the discovery contract, and stays narrow enough that every agent interaction is easy to reason about and secure.
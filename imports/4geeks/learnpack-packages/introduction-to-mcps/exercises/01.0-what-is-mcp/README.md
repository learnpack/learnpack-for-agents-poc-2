---
readingTime:
  minutes: 1.22
  words: 305
fkglResult: 8.35
---

# 01.0 What Is MCP

Understanding the **Model Context Protocol (MCP)** is key to unlocking a scalable and reusable way to connect intelligent agents to external capabilities.

## What is MCP?

MCP is an **open, model-agnostic protocol** that defines a standard language for communication between an agent host and external servers exposing tools, data, and prompts. It is designed to solve the integration challenge by allowing any compliant agent to use any compliant server without custom glue code.

Think of MCP as the universal adapter that lets different agents plug into various tools seamlessly.

## How Does MCP Relate to Function Calling?

You already know how function calling lets an agent decide when to invoke a tool inside a single app. MCP **extends** this concept by standardizing how these tools are described, discovered, and accessed across multiple apps and agents.

- MCP does **not replace** function calling; it builds on it.
- The agent still decides **when** to call a tool.
- MCP standardizes **how** the tool is exposed and reached.

## Why Use MCP?

The biggest payoff of MCP is **reusability**:

- Write an integration once (for example, a GitHub server).
- Use it with any MCP-compliant host, such as a desktop assistant, an IDE, or a custom agent.
- No need to rewrite glue code for each new agent-tool pair.

This transforms the complex M×N integration problem into a simpler M+N problem.

## Real-World Examples

- A customer support MCP server used by multiple chatbots to provide consistent and up-to-date product information.
- A financial data MCP server that various trading agents query to access real-time market data without building individual adapters.
- Connecting the Coding Agent to GitHub with MCP to manage repositories, enabling seamless repo creation, updates, and issue tracking across different development tools.

By standardizing how tools are exposed, discovered, and reached, MCP turns one-off integrations into a shared vocabulary that any compliant agent can speak — which is what makes the same server useful to a desktop assistant, an IDE, and a custom agent alike.
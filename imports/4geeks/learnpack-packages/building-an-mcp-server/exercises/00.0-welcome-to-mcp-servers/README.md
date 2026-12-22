---
readingTime:
  minutes: 1.55
  words: 388
fkglResult: 10.26
---

# 00.0 Welcome to MCP Servers

Imagine a world where intelligent agents can seamlessly interact with your software systems, performing tasks and retrieving information on demand. The **Model Context Protocol (MCP) server** is the gateway that makes this possible. It exposes real capabilities to agents, allowing them to act within well-defined boundaries.

## What is an MCP Server?

An **MCP server** is the side of the MCP connection that **provides capabilities** to agents. It controls what an agent can do by exposing tools, resources, and prompts that the agent can invoke. Think of it as a carefully guarded door: it decides who can enter and what they can access.

![GENERATING: Conceptual illustration of an MCP server acting as a gateway between intelligent agents and capabilities, showing agents on one side getting tools, resources, and prompts from the server, capabilities going to the server, with clear boundaries and security guardrails between the MCP server and agents depicted to emphasize controlled access and safety
](/.learn/assets/3wbpt80wxzz)

This illustration shows the MCP server as the central authority that exposes capabilities to agents while enforcing strict boundaries to keep your systems safe.

## Why Build MCP Servers?

Building MCP servers empowers you to:

- **Expose powerful functionality** to intelligent agents.
- **Control and secure** what agents can do, protecting your systems.
- **Create focused, well-scoped servers** that do one thing well.

This balance between capability and security is crucial. A careless server can become a vulnerability, while a well-designed server becomes a trusted partner for agents.

## Real-World Examples

- A **support desk server** wrapping an internal ticketing system, letting agents create support tickets.
- A **read-only analytics server** that answers questions like "How many orders shipped yesterday?"
- A **filesystem server** scoped to a single project directory, enabling coding agents to read files safely.

## What You'll Be Able to Do

Throughout this learnpack, you will:

- Understand the **role and responsibilities** of an MCP server.
- Build a working server using **FastMCP** in Python.
- Define **tools** that agents can invoke.
- Learn about **resources** and **prompts** and when to use each.
- Apply **security best practices** to protect your server.
- Harden your tools with **guardrails** to ensure safe operation.

The rest of this course builds a working server step by step, so you can expose real capabilities to agents while keeping full control over what they are allowed to do.
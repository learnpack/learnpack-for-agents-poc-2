---
readingTime:
  minutes: 1.55
  words: 388
fkglResult: 9.41
---

# 00.0 Welcome to MCPs

Imagine you have multiple intelligent agents, each designed to perform specific tasks, and many external tools or systems they need to interact with. Without a standard way to connect them, you face the **M×N wiring problem**: every agent needs a unique integration with every tool, leading to a tangled web of one-off connections that are hard to build and maintain.

**What is the M×N wiring problem?**

- If you have **M** agents and **N** tools, you might end up writing **M×N** separate integrations.
- This approach does not scale and quickly becomes unmanageable.

**Why do agents need external systems?**

Agents are powerful, but their usefulness is limited by what they can access. For example:

- A coding assistant that needs to read and edit files in your project repository.
- A customer support chatbot that must open, update, and close tickets in a helpdesk system.
- A data analysis agent querying a company’s data warehouse to answer complex questions.

Each of these scenarios requires the agent to reach beyond its core capabilities to interact with external tools and data.

**Enter the Model Context Protocol (MCP)**

MCP is an **open standard protocol** designed to solve this integration challenge by turning the M×N problem into an **M+N problem**. Instead of building a unique connection for every agent-tool pair, you build each tool integration once, and any compliant agent can use it.

Think of MCP as the **"USB-C for AI tools"**: just as USB-C provides a universal interface for many devices, MCP provides a universal language for agents and tools to communicate.

![GENERATING: Conceptual illustration of MCP as a universal connector bridging multiple agents and tools, represented by colorful shapes connected through a central hub, symbolizing the simplification of complex integrations into a shared standard](/.learn/assets/3i0tnclstjj)

**What will you learn in this course?**

- What MCP is and how it extends the function calling you already know.
- The roles of hosts, clients, and servers in MCP.
- The core server primitives: Tools, Resources, and Prompts.
- How requests flow through the MCP architecture.
- The transports MCP uses to connect clients and servers.
- The responsible-use mindset necessary for safe and secure MCP deployments.

This course will build your conceptual foundation so you can confidently understand and work with MCP setups.
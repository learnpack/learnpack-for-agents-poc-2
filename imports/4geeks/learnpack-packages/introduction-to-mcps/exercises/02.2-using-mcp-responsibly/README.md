---
readingTime:
  minutes: 1.58
  words: 394
fkglResult: 9.16
---

# 02.2 Using MCP Responsibly

In the world of MCP, invoking a tool is not just a simple function call — it triggers real-world actions that can have significant consequences. This lesson explores how to use MCP responsibly by applying key safety habits: **explicit consent**, **least privilege**, and **distrust of unknown servers**.

## When to Use MCP

Before diving into safety, ask yourself: is MCP the right choice here?

- Use MCP when you want a capability reused across multiple agents or apps.
- Use MCP when the capability is connected over a network or maintained independently of the agent.
- For simple, single-agent, in-app functions, plain function calling is often enough.
- If no external system is needed, avoid adding unnecessary complexity.

## Safety Habit 1: Explicit Consent

Every tool call is a real action — deleting files, charging cards, sending emails. The host must always ask the user for **explicit consent** before executing a tool, showing the exact operation and its parameters.

**Example:**

> A support chatbot wants to run `delete_customer_record` with `{id: 12345}`.
>
> The host should prompt:
>
> "Are you sure you want to delete customer record #12345?"

This ensures users approve the real operation, not just a vague intent.

## Safety Habit 2: Least Privilege

Limit each server's permissions strictly to what it needs. This minimizes potential damage if something goes wrong.

- If your analytics agent only reads data, configure its MCP server connection with **read-only** credentials.
- Disable any write or admin tools that are not necessary.
- Keep each server focused on a single responsibility to reduce its blast radius.

## Safety Habit 3: Distrust Unknown Servers

Never blindly trust servers you don't know.

- Use **introspection** to list all tools a server exposes.
- Carefully review tool names, descriptions, and input schemas.
- Avoid connecting to servers from untrusted sources or those with ambiguous tool descriptions.

### Example: Introspecting and Filtering Tools

```js
// Client introspects server tools
const tools = await serverClient.discoverTools();

// Filter out suspicious tools
const safeTools = tools.filter(tool => {
  return tool.description && !tool.name.includes('dangerous') && tool.inputSchema;
});

console.log('Safe tools available:', safeTools.map(t => t.name));
```

This practice helps prevent accidental or malicious misuse.

## Transport Security Reminder

Remember, the choice of transport affects security:

- **Streamable HTTP** servers are remote and require authentication and authorization.
- **stdio** servers run locally but still require explicit consent dialogs since they operate with your machine's privileges.

When explicit consent, least privilege, and a healthy distrust of unknown servers are built into your client and host design rather than bolted on afterward, MCP's power to act in the real world stays firmly under the user's control.
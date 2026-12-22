---
readingTime:
  minutes: 2.26
  words: 564
fkglResult: 10.2
---

# 03.0 Server Security

Building a secure MCP server is not just about writing code; it's about making thoughtful decisions that protect your system and its users. In this lesson, we'll explore why **authentication is strongly recommended**, how to apply the **principle of least privilege**, and what **server-side guardrails** you should implement to keep your MCP server safe.

## Why Authentication Matters

An MCP server exposes real capabilities that execute code on your host. The MCP specification says servers **SHOULD** authenticate their callers: authentication is a strong best practice rather than a strict protocol requirement, but skipping it on a networked server is genuinely dangerous. Consider this:

- An MCP server running over HTTP without authentication is an **open door** to anyone on the network — an unauthenticated remote server is a real, exploitable vulnerability.
- Local servers using stdio are limited to a single parent process, so the risk is lower; but the moment a server is exposed remotely, authenticating callers should be treated as essential.

## Applying Least Privilege

The principle of least privilege means giving each tool and user only the permissions they absolutely need. This reduces the attack surface and limits potential damage.

Examples:

- A filesystem tool should be scoped to a **single directory**, not the entire disk.
- A database tool should have **read-only** access if it never needs to write.

By narrowing capabilities, you make your server safer and easier to manage.

## Authenticating Remote Servers

When your server is reachable over HTTP, *how* it authenticates callers matters as much as whether it does. For remote servers, the MCP specification points to **OAuth 2.1**, using the **PKCE** (Proof Key for Code Exchange) extension so the authorization flow cannot be hijacked — even for clients that cannot safely keep a secret.

OAuth also raises a subtler question: a token issued for one server should never work on another. That is what **Resource Indicators (RFC 8707)** are for. The client names the exact server a token is meant for, and the authorization server binds the token to that server. This prevents a malicious or compromised server from taking a token intended for a different server and replaying it to impersonate the user elsewhere.

You don't need to implement all of this by hand today, but knowing that remote MCP authentication means OAuth 2.1 with PKCE and audience-bound tokens tells you what "authenticated" should really mean for a production server.

## Server-Side Guardrails

To harden your MCP server, consider these guardrails:

- **Authentication:** Verify who is calling your server.
- **Permission Checks:** Confirm the caller is authorized to perform the requested action.
- **Input Validation:** Ensure inputs are well-formed and safe.
- **Context Validation:** Check not just input shape but also the caller's rights.
- **Rate Limiting:** Prevent abuse of costly or external API calls.
- **Health Checks and Deploy Strategies:** For production servers, implement readiness and health endpoints and zero-downtime deploys.

## Real-World Examples

- An internal filesystem server accidentally left open on the office network allowed any machine to read files.
- A database tool with write access was compromised, leading to data loss.
- Rate limiting a translation API tool prevented runaway costs from infinite loops.

Security is a continuous process: by authenticating callers on networked servers, scoping every capability to the least privilege it needs, and validating both input and context before acting, you build a server that stays trustworthy as it grows.
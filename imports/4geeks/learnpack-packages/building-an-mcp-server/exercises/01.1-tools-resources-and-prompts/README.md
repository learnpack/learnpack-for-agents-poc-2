---
readingTime:
  minutes: 1.84
  words: 459
fkglResult: 9.9
---

# 01.1 Tools, Resources, and Prompts

Understanding the three core MCP primitives is essential for designing safe and effective servers. Each primitive serves a distinct purpose and carries different safety implications. Let's explore **tools**, **resources**, and **prompts** from the author's perspective.

## The Three MCP Primitives

The three primitives differ in what they let an agent do and how much risk each one carries, as the illustration below highlights.

![GENERATING: GENERATING: Conceptual illustration showing three distinct MCP primitives: a "Tool" represented by a gear icon symbolizing action and execution, a "Resource" depicted as a locked document icon representing safe, read-only data access, and a "Prompt" shown as a speech bubble icon indicating reusable instruction templates. The illustration uses color coding to differentiate each primitive and includes annotations explaining their roles and safety implications, helping learners visually grasp the distinctions and their importance in MCP server design.](/.learn/assets/hkpqz4txiyq)

### 1. Tools: Actions with Effects

- **Definition:** Tools are capabilities that perform actions when invoked. They execute code that can change state or produce side effects.
- **Examples:** Creating a support ticket, running a database query, or writing a file.
- **Safety Consideration:** Because tools execute code, they carry the highest risk. Invoking a tool can alter data or system state, so they require strict input validation and security guards.

### 2. Resources: Read-Only Data

- **Definition:** Resources provide read-only access to data addressed by a URI. They are read-only and produce no side effects, so reading one never changes anything in your system.
- **Examples:** Fetching yesterday's sales report, reading a configuration file, or accessing a reference document.
- **Safety Consideration:** Resources are inherently safer than tools since they only expose data without changing anything. Prefer resources when the agent only needs to read information.

### 3. Prompts: Reusable Instruction Templates

- **Definition:** Prompts are predefined templates that standardize instructions or queries for agents or users.
- **Examples:** A "summarize conversation" prompt or a "generate customer response" template.
- **Safety Consideration:** Prompts perform no state-changing actions and expose no data directly; their handlers are still ordinary functions, but they only return reusable instruction text, so they mainly help maintain consistency in agent instructions.

## Choosing the Right Primitive

Selecting the appropriate primitive reduces risk and clarifies the server's capabilities:

- Use **resources** when only read access is needed.
- Use **tools** only when an action or state change is required.
- Use **prompts** to standardize recurring instructions.

This distinction mirrors real-world APIs, such as Twitter's read-only timelines (resources) versus posting tweets (tools).

## FastMCP Examples

```python
# Defining a resource
@mcp.resource("uri://reports/yesterday-sales")
def yesterday_sales() -> dict:
    """Return yesterday's sales data."""
    return {"total": 12345, "currency": "USD"}

# Defining a tool
@mcp.tool
def create_ticket(subject: str, description: str) -> dict:
    """Create a support ticket with subject and description."""
    ticket_id = save_ticket_to_db(subject, description)  # hypothetical function
    return {"ticket_id": ticket_id, "status": "created"}

# Defining a prompt
@mcp.prompt
def summarize_conversation() -> str:
    """Template to summarize a customer support conversation."""
    return "Summarize the key points and next steps from the conversation."
```

By matching each capability to the right primitive — actions to tools, reads to resources, and recurring instructions to prompts — you keep the highest-risk surface (tools) small, minimize security risks, and make your server easier to maintain.
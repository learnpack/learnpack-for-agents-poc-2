---
readingTime:
  minutes: 1.83
  words: 457
fkglResult: 8.02
---

# 01.2 Diagram to Digital Logic

Understanding how your workflow diagrams translate into n8n's digital automation is a crucial step in bringing your ideas to life. Each shape in your diagram corresponds to a specific type of node in n8n, and the connections between shapes become the data flow paths.

## Mapping Diagram Shapes to n8n Nodes

Here's how common diagram elements map to n8n components:

![/.learn/assets/excalidraw-whiteboard-12-10-2025_03_03_pm.png](/.learn/assets/excalidraw-whiteboard-12-10-2025_03_03_pm.png)

- **Rounded Rectangle (Start):** Becomes a **Manual Trigger** node that initiates the workflow.
- **Rectangle (Step):** Becomes an **Action node**, such as an **Edit Fields** node, which performs tasks or creates data.
- **Diamond (Decision):** Becomes an **IF** node that evaluates conditions and branches the workflow.
- **Arrow:** Represents a **Connection** between nodes, showing the flow of data.

## Example: Morning Routine Workflow

Imagine a simple morning routine diagram: 

```mermaid
flowchart TD
    Start([Wake up]) --> CheckTime[Check time]
    CheckTime --> Late{Late?}
    Late -->|Yes| Skip[Skip breakfast]
    Late -->|No| Make[Make breakfast]
```

1. **Wake up** (Rounded Rectangle) → Manual Trigger node
2. **Check time** (Rectangle) → Date & Time node that provides the current time
3. **Late?** (Diamond) → IF node that checks if the time is late
4. **Skip breakfast** and **Make breakfast** (Rectangles) → Separate Edit Fields nodes on the IF node's false and true branches

This structure ensures your digital workflow mirrors your diagram's logic precisely.

## How This Translates to n8n

![/.learn/assets/my-workflow-2-n8n-12-10-2025_03_54_pm.png](/.learn/assets/my-workflow-2-n8n-12-10-2025_03_54_pm.png)

1. **Manual Trigger node**: This rounded rectangle with a cursor icon represents the workflow's starting point. When you click to execute, it initiates the entire process—similar to the "Wake up" action that begins your day.
2. **Get current time node**: The clock icon indicates a Date & Time node that captures and stores the current time as a variable. This data becomes available for subsequent nodes to reference and use in their logic.
3. **Do I have time for breakfast? node**: The arrow icon represents an IF node that evaluates a condition. It checks the time data from the previous node (using expressions like `{{ $json.time }}`) and branches into two paths based on whether you're running late.
4. **Connected flow**: The green lines with "1 item" labels show how data flows from one node to the next. Each connection transfers information from the output dot of one node to the input dot of another, creating a logical sequence. The IF node splits into two branches—"true" leads to the "Yes!" path (make breakfast) and "false" leads to the "No =(" path (skip breakfast).

This one-to-one mapping is what keeps a diagram and its n8n implementation in sync: every shape you draw has a direct counterpart on the canvas, and every arrow becomes a real data connection between nodes.
---
readingTime:
  minutes: 1.08
  words: 271
fkglResult: 5.01
---

# 05.0 Adding Decisions with IF Nodes

Imagine your workflow could make choices just like you do when deciding what to do next. With **IF nodes** in n8n, this becomes a reality. They let your automation check conditions and branch into different paths based on the data it processes.

## What is an IF Node?

An **IF node** acts like a decision point in your workflow. It evaluates a condition and directs the flow down one of two paths:

- **True path:** If the condition is met.
- **False path:** If the condition is not met.

This transforms your workflow from a simple sequence into a dynamic process that adapts to different situations.

## Types of Conditions You Can Check

IF nodes can evaluate various types of data:

- **Numbers:** Is a value greater than 5? Equal to 10? Less than or equal to 3?
- **Text:** Does a string contain "urgent"? Is the status equal to "complete"?
- **Boolean:** Is a flag true or false?

You configure these conditions in the IF node's settings, referencing data from previous nodes using expressions like `{{ $json.fieldName }}`.

## How Branching Works

Only one path executes per run:

```mermaid
flowchart TD
    A[Start] --> B[IF Node]
    B -->|True| C[True Path Node]
    B -->|False| D[False Path Node]
```

If the condition is true, the workflow continues along the true path, skipping the false path, and vice versa.

## Why Use IF Nodes?

- Create workflows that respond to different data inputs.
- Automate decisions without manual intervention.
- Build complex automations with branching logic.

With an IF node in place, a single workflow can respond differently to different inputs — routing one kind of data down the true path and everything else down the false path — instead of always running the same fixed sequence of steps.

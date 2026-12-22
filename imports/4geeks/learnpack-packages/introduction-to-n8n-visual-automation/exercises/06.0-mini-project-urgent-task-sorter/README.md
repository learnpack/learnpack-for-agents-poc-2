---
readingTime:
  minutes: 1.73
  words: 433
fkglResult: 7.96
---

# 06.0 Mini Project Urgent Task Sorter

Building your own **Urgent Task Sorter** workflow is a powerful way to move beyond theory and create a tool that actively prioritizes and manages tasks based on real conditions. This project will help you translate decision logic into a functioning automation that routes tasks dynamically, making your work more efficient.

## Workflow Structure Overview

```mermaid
flowchart TD
    A[Manual Trigger] --> B[Edit Fields: Create Task]
    B --> C[IF: Check Urgency]
    C -->|True| D[Edit Fields: Urgent Action]
    C -->|False| E[Edit Fields: Normal Action]
```

- **Manual Trigger**: Starts the workflow manually
- **Edit Fields: Create Task**: Defines task details
- **IF: Check Urgency**: Decides if the task is urgent
- **Edit Fields: Urgent Action**: Actions for urgent tasks
- **Edit Fields: Normal Action**: Actions for normal priority tasks

## Step-by-Step Instructions

1. **Create a New Workflow**
   - Name it "Urgent Task Sorter"

2. **Add a Manual Trigger Node**
   - This will start your workflow manually.

3. **Add an Edit Fields node named "Create Task"**
   - Add fields:
     - `task` (String): e.g., "Fix critical bug"
     - `priority` (String): e.g., "High"
     - `dueHours` (Number): e.g., 2

4. **Add an IF Node named "Check Urgency"**
   - In the operator dropdown, choose the `#` (Number) type
   - First value field: `{{ $json.dueHours }}` (reference the dueHours field)
   - Operation: Is less than
   - Second value field: 4

5. **Add an Edit Fields node on the TRUE path named "Urgent Action"**
   - Fields:
     - `action`: "URGENT: Handle immediately"
     - `alert`: "Send notification to team"

6. **Add an Edit Fields node on the FALSE path named "Normal Action"**
   - Fields:
     - `action`: "Normal priority: Schedule for later"
     - `alert`: "Add to daily task list"

7. **Connect all nodes properly**

8. **Execute and Verify**
   - Run the workflow and check that the TRUE path executes when `dueHours` is less than 4.
   - Inspect the output data in the execution panel.

## Testing Your Workflow

Try these variations:

- **Very Urgent**: Set `dueHours` to 1, execute, and confirm the TRUE path runs.
- **Not Urgent**: Set `dueHours` to 24, execute, and confirm the FALSE path runs.
- **Boundary Case**: Set `dueHours` to 4, execute, and observe which path runs and why.
- **Modify Condition**: Change IF condition to `<= 4`, set `dueHours` to 4, and test again.

## Extension Challenges

If you finish early, try these:

- Add a second IF node on the TRUE path — **between "Check Urgency" and "Urgent Action"** — to check if `priority` is "High" and create an extra-urgent path. Placing it there keeps the `priority` field available, since the "Urgent Action" node only outputs `action` and `alert`.
- Add more task details like assignee or department and reference them in output nodes.
- Combine multiple conditions using AND logic.

Whichever extensions you attempt, the sorter follows one pattern you can reuse anywhere: create data, test it with an IF node, and let the true and false paths take over from there.

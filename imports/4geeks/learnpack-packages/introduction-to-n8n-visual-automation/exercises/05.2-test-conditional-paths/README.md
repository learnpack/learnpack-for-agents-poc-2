---
readingTime:
  minutes: 1.09
  words: 272
fkglResult: 6.41
---

# 05.2 Test Conditional Paths

Let's explore how your conditional workflow behaves with different input values and IF node conditions. This hands-on testing will help you understand how n8n routes workflow execution based on your logic.

## Experimenting with Input Values

Open your **Number Check Workflow** in n8n, which includes:
- A **Manual Trigger** node
- An **Edit Fields** node with a numeric field named `value`
- An **IF** node that checks if `value` is greater than 5

### Steps to Test:

1. Click the **Edit Fields** node and change the **value** field to different numbers.
2. Click the **Execute Workflow** button (top right).
3. Observe the execution panel at the bottom:
   - The IF node will highlight green on either the **True** or **False** output path, showing which branch ran.
   - Click on the Edit Fields node connected to the executed path to view its output data.

### Try These Test Values:

- **Value = 3**: The **False** path executes because 3 is not greater than 5.
- **Value = 7**: The **True** path executes since 7 is greater than 5.
- **Value = 5**: The **False** path executes because 5 is not strictly greater than 5.

```json
// Example output when True path executes
{
  "result": "Number is greater than 5"
}
```

```json
// Example output when False path executes
{
  "result": "Number is 5 or less"
}
```

## Modifying the IF Node Condition

Try changing the IF node condition from **greater than (>)** to **greater or equal (>=)** and test with value 5 again. Notice how the path execution changes:

- With **>= 5**, value 5 will now follow the **True** path.

This demonstrates how small changes in conditions affect workflow branching.

## Why This Matters

By experimenting with different values and conditions, you gain confidence in designing workflows that react correctly to data. This skill is essential for real-world automations like task prioritization or user input validation.

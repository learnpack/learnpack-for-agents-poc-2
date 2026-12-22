---
readingTime:
  minutes: 3.03
  words: 757
fkglResult: 7.48
---

# 04.1 Inspecting Node Outputs

Executing your workflow in n8n is where your automation comes to life. Once you click the **Execute Workflow** button, each node will have a colored border showing its status:

- **Green**: Node executed successfully
- **Red**: Node encountered an error
- **Gray**: Node was not executed (not in the current path)

## Exploring the Execution Panel

When you execute your workflow, a bottom panel should open to show you execution details. If it does not, click on the small arrow on the bottom left of the window.

Click on any node in the execution panel to inspect its data. You'll see two tabs:

- **Input**: The data the node received
- **Output**: The data the node produced

Outputs are shown in table format, called **Schema**, which presents the data in a visually pleasing layout.

### Example Output

To follow along, build a quick two-node workflow: a **Manual Trigger** feeding an **Edit Fields** node that sets three fields — `name` = "Alex", `status` = "Active", and `score` = 95. Execute it and open the Edit Fields node's output:

![/.learn/assets/my-workflow-n8n-12-10-2025_04_26_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_26_pm.png)

Here:

- **name**, **status**, and **score** are keys (field names)
- "Alex", "Active", and 95 are their corresponding values

Understanding this structure is essential because subsequent nodes use this data to make decisions or perform actions.

## Other Views in the Execution Panel

Besides the default **Schema** view, the execution panel also offers two other ways to inspect node output data:

- **Table View**: Displays the output data as a table, with each field shown in its own column — handy for scanning many items at once.

![/.learn/assets/my-workflow-n8n-12-10-2025_04_22_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_22_pm.png)

- **JSON View**: Shows the full JSON structure with nested objects and arrays, useful for understanding complex data hierarchies.

![/.learn/assets/my-workflow-n8n-12-10-2025_04_27_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_27_pm.png)

You can switch between these views using the tabs at the top of the output panel. Choosing the right view helps you quickly find and understand the data your nodes produce.

![/.learn/assets/my-workflow-n8n-12-10-2025_04_29_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_29_pm.png)

## Referencing Data from Previous Nodes

In n8n, data flows from one node to the next as the workflow executes. Each node processes its input data and produces output data, which is then passed along to subsequent nodes connected downstream.

### How Data is Propagated

- When a node finishes execution, it outputs data in JSON format.
- This output becomes the input for the next connected node(s).
- Nodes can access this data using expressions like `{{ $json.fieldName }}` to dynamically reference values from previous nodes, where `fieldName` is the name of the field you want to reference.

### Drag and Drop Values into Concurrent Nodes

n8n provides a convenient drag-and-drop feature to map data between nodes, especially useful when working with concurrent or parallel nodes:

1. In the node configuration panel, you can drag a value from the output data of a previous node.
2. Drop it into the input field of the current node where you want to use that value.
3. n8n automatically creates the correct expression to reference that data.

![/.learn/assets/my-workflow-n8n-12-10-2025_04_40_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_40_pm.png)

This tells n8n to dynamically pull the value of **name** when the workflow runs and simplifies building complex workflows by making data connections intuitive and reducing manual expression writing.

By understanding data propagation and using drag-and-drop mapping, you can efficiently build dynamic workflows that react to and manipulate data across multiple nodes.

## Hands-On Practice

Try this exercise to see data referencing in action:

1. Add a second **Edit Fields** node after the one that sets `name`, `status`, and `score`.
2. In its configuration, add a field that builds a greeting from the previous node's `name`:
   - Field Name: `name`
   - Value: `Hello, {{ $json.name }}`

![/.learn/assets/my-workflow-n8n-12-10-2025_04_42_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_42_pm.png)

3. Execute the workflow again.
4. Inspect the output of this new Edit Fields node in the execution panel.

In the JSON output view, you should see:

![/.learn/assets/my-workflow-n8n-12-10-2025_04_44_pm-1.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_44_pm-1.png)

This confirms that the Edit Fields node successfully used the previous node's `name` to build the value `Hello, Alex`.

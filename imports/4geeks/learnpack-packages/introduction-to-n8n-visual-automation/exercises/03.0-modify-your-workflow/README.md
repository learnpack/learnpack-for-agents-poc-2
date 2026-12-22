---
readingTime:
  minutes: 1.85
  words: 462
fkglResult: 7.67
---

# 03.0 Modify Your Workflow

Let's enhance your "Hello Workflow" by modifying data values and adding a second Edit Fields node to deepen your understanding of how data flows through multiple nodes in n8n.

## Step 1: Open Your Existing "Hello Workflow"
- In n8n, locate and open the workflow you created previously named **Hello Workflow**.
- You should see two connected nodes: **Manual Trigger** and **Edit Fields**.

## Step 2: Modify the First Edit Fields node
- Double click the **Edit Fields** node to open its configuration pane.
- Locate the existing fields:
  - **name**
  - **status**
- Change the **name** value to your actual name, for example, "Alex".
- Change the **status** value to **First automation works!**.

## Step 3: Execute and Inspect
- Click the **Execute Workflow** button.
- Wait for the execution panel to appear at the bottom.
- Click on the **Edit Fields** node in the execution panel.
- Confirm the output reflects your updated values.

## Step 4: Add a Second Edit Fields node
- Hover over the right side of the first Edit Fields node.
- Click the small **+** button that appears.
- Search for **Edit Fields** and select it.
- A new Edit Fields node will appear connected to the first.

![/.learn/assets/modify-canvas-n8n.png](/.learn/assets/modify-canvas-n8n.png)

## Step 5: Configure the Second Edit Fields node
- Click the new Edit Fields node to open its configuration panel.
- Click **Add Field** twice to add two new fields.
- For the first field:
  - Type: **String**
  - Name: **task**
  - Value: **Learn n8n**
- For the second field:
  - Type: **String**
  - Name: **priority**
  - Value: **High**

## Step 6: Execute and Observe Multiple Outputs
- Click **Execute Workflow** again.
- In the execution panel, click the first Edit Fields node to see its output.
- Then click the second Edit Fields node to see its output.
- Notice each node produces its own entry in the data table independently.

![/.learn/assets/modify-multiple-outputs-n8n.png](/.learn/assets/modify-multiple-outputs-n8n.png)

## Step 7: Rename Nodes for Clarity
- Click the first Edit Fields node.
- At the top of the configuration panel, rename it to **Create User Info**.
- Click the second Edit Fields node and rename it to **Create Task Info**.

![/.learn/assets/modify-rename-node-n8n.png](/.learn/assets/modify-rename-node-n8n.png)

## Step 8: Final Execution
- Run the workflow once more.
- The execution panel now shows nodes with descriptive names.
- Outputs remain as expected, helping you track data flow clearly.

---

This process teaches you how to extend workflows by adding nodes and managing multiple outputs, a common pattern in real-world automations. For example, Instagram might load user info first, then fetch posts separately, each step producing its own data.

Try experimenting by adding more fields or additional Edit Fields nodes to represent other data, such as timestamps or statuses, to deepen your understanding of data flow in n8n.
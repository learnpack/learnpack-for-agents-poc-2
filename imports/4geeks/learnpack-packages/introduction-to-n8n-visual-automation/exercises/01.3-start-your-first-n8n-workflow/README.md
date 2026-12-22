---
readingTime:
  minutes: 2.85
  words: 712
fkglResult: 5.57
---

# 01.3 Start Your First n8n Workflow

Creating your first automation in n8n is like bringing your diagrams to life. Let's build a simple workflow that starts manually and produces data, laying the foundation for all your future automations.

## Step 1: Begin with an Empty Canvas
- Open n8n and click **New Workflow**.
- You'll see a blank canvas ready for your nodes.
- Click the workflow's title at the top left (it starts as "My workflow") and rename it to **Hello Workflow**, so you can find and reopen it later. 

![/.learn/assets/workflows-n8n-12-10-2025_03_20_pm.png](/.learn/assets/workflows-n8n-12-10-2025_03_20_pm.png) 

![/.learn/assets/workflow-automation-n8n-12-10-2025_03_21_pm.png](/.learn/assets/workflow-automation-n8n-12-10-2025_03_21_pm.png)

## Step 2: Add a Manual Trigger Node
- Click the **+ Add first step** button on the canvas.
- Search for **Manual Trigger** and select it.
- This node starts your workflow when you click **Execute Workflow**. 

![/.learn/assets/workflow-automation-n8n-12-10-2025_03_23_pm.png](/.learn/assets/workflow-automation-n8n-12-10-2025_03_23_pm.png)

## Step 3: Add an Edit Fields node Connected to the Manual Trigger
- Hover over the Manual Trigger node.
- Click the small **+** button on its right side.
- Search for **Edit Fields** and select it. 

![/.learn/assets/workflow-automation-n8n-12-10-2025_03_25_pm.png](/.learn/assets/workflow-automation-n8n-12-10-2025_03_25_pm.png)

## Step 4: Configure the Edit Fields node to Create Data
- Click the Edit Fields node to open its configuration panel on the right.
- Click **Add Field** and choose **String**.
- Set the field name to **name** and the value to your name (e.g., "Luis").
- Click **Add Field** again, choose **String**.
- Set the field name to **status** and the value to **Hello World**. 
- Press `Esc` on your keyboard or click **Back to canvas** on the top left of the page to close the editor.

![/.learn/assets/workflow-automation-n8n-12-10-2025_03_33_pm.png](/.learn/assets/workflow-automation-n8n-12-10-2025_03_33_pm.png) 

![/.learn/assets/workflow-automation-n8n-12-10-2025_03_34_pm.png](/.learn/assets/workflow-automation-n8n-12-10-2025_03_34_pm.png)

## Step 5: Ensure Nodes Are Connected
- If not already connected, drag from the Manual Trigger's output dot (right side) to the Edit Fields node's input dot (left side).

## Step 6: Execute the Workflow
- Click the big **Execute Workflow** button at the bottom center or bottom right.
- Wait a moment for the execution panel to appear at the bottom. 

![/.learn/assets/my-workflow-2-n8n-12-10-2025_03_39_pm.png](/.learn/assets/my-workflow-2-n8n-12-10-2025_03_39_pm.png)

## Step 7: Inspect the Output
- In the execution panel, click on the Edit Fields node.
- You should see output similar to this:

![/.learn/assets/my-workflow-2-n8n-12-10-2025_03_42_pm.png](/.learn/assets/my-workflow-2-n8n-12-10-2025_03_42_pm.png)

This confirms your workflow created and passed data correctly. 

## Understanding the Sequence of Events Leading to the Output

When you execute your workflow, several things happen in order:

1. **Manual Trigger Activation**: Clicking the **Execute Workflow** button activates the Manual Trigger node, which acts as the starting point.
2. **Signal Propagation**: The Manual Trigger sends a signal to the connected Edit Fields node, telling it to start processing.
3. **Data Creation in Edit Fields node**: The Edit Fields node uses the configuration you provided (fields like `name` and `status`) to create a data object.
4. **Data Passing**: This data object is then passed along the workflow, making it available for any subsequent nodes.
5. **Execution Panel Display**: The output from the Edit Fields node is displayed in the execution panel at the bottom, showing the data created during the run.

This sequence ensures that your workflow runs in a controlled manner, starting from a trigger, processing data, and finally showing the results for you to inspect.

## Practice Suggestions
- Change the **name** and **status** values and re-execute.
- Add a third field, like **timestamp** with a string value (e.g., "8:00 AM").
- Add a second Edit Fields node after the first to create additional data.
- Rename nodes by clicking their labels and editing in the configuration panel.

Each of these small changes reinforces the same core loop — trigger, create data, execute, inspect — which is the pattern every workflow you build from here will follow.
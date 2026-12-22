---
readingTime:
  minutes: 1.96
  words: 491
fkglResult: 4.7
---

# 05.1 Build a Conditional Workflow

Let's put your knowledge of IF nodes into practice by building a simple conditional workflow in n8n. This workflow will check if a number is greater than 5 and route the flow accordingly.

## Step 1: Create a New Workflow and Add a Manual Trigger
- Open n8n and create a new workflow.
- Name it **Number Check Workflow** — lesson 05.2 will reopen it by this name.
- Drag the **Manual Trigger** node onto the canvas. This node will start your workflow when you click **Execute**.

## Step 2: Add an Edit Fields node to Define the Number
- Click the **+** button on the right side of the Manual Trigger node.
- Search for **Edit Fields** and select it.
- In the Edit Fields node configuration panel (right side):
  - Click **Add Field** and choose **Number**.
  - Set the field name to **value**.
  - Set the value to **7** (or any number you want to test). 

![/.learn/assets/my-workflow-n8n-12-10-2025_04_52_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_52_pm.png)

## Step 3: Add an IF Node to Evaluate the Condition
- Click the **+** button on the right side of the Edit Fields node.
- Search for **IF** and select it.
- In the IF node configuration panel:
  - In the first value field, enter `{{ $json.value }}`. This references the number from the Edit Fields node.
  - Open the operator dropdown and choose the `#` (Number) type — the String default has no "is greater than" option, so selecting Number is what unlocks numeric comparisons.
  - Set the operation to **is greater than**.
  - In the second value field, enter **5**. 

![/.learn/assets/my-workflow-n8n-12-10-2025_04_52_pm-1.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_52_pm-1.png)

## Step 4: Add Edit Fields nodes for True and False Paths
- Click the **+** button on the green output (True) of the IF node.
  - Add an Edit Fields node.
  - Add a **String** field named **result** with the value **Number is greater than 5**. 

![/.learn/assets/my-workflow-n8n-12-10-2025_04_53_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_53_pm.png)

- Click the **+** button on the red output (False) of the IF node.
  - Add another Edit Fields node.
  - Add a **String** field named **result** with the value **Number is 5 or less**. 

## Step 5: Execute and Observe
- Click the **Execute Workflow** button.
- In the execution panel at the bottom, observe which path executed (green nodes).
- Click on the executed Edit Fields node to see the output data. 

![/.learn/assets/my-workflow-n8n-12-10-2025_04_51_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_51_pm.png)

## Step 6: Experiment with Different Values
- Go back to the first Edit Fields node.
- Change the **value** field to different numbers like **3**, **5**, or **10**.
- Re-execute the workflow each time.
- Notice how the IF node routes the flow to the True or False path based on the number.

You've now built a working conditional workflow that reacts to whatever number it receives.


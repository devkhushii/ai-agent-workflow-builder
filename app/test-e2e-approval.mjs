import fs from 'fs';

async function run() {
  const HASURA_URL = 'https://bwxmetiurpfyqjmckcdg.graphql.ap-south-1.nhost.run/v1';
  const HASURA_ADMIN_SECRET = 'pbU4E5Zh9bXBzW4r9rD,J)BBro^BA:Ly';

  async function request(query, variables = {}) {
    const response = await fetch(HASURA_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-hasura-admin-secret': HASURA_ADMIN_SECRET,
        'x-hasura-role': 'admin'
      },
      body: JSON.stringify({ query, variables })
    });
    return response.json();
  }

  console.log("0. Fetching existing organization_id and user_id...");
  const orgQuery = `
    query {
      workflows(limit: 1) {
        organization_id
      }
      users(limit: 1) {
        id
      }
    }
  `;
  let initData = await request(orgQuery);
  const orgId = initData.data.workflows[0].organization_id;
  
  // If no user is found, just use orgId or null, but usually there's at least one user
  if (!initData.data.users || initData.data.users.length === 0) {
      console.error("No users found in the DB. Cannot approve.");
      return;
  }
  const userId = initData.data.users[0].id;
  console.log("Found organization_id:", orgId);
  console.log("Found user_id:", userId);

  console.log("1. Creating Workflow...");
  const createMutation = `
    mutation CreateTestWorkflow {
      insert_workflows_one(object: {
        name: "E2E Approval Test - ${Date.now()}",
        description: "Test workflow with approval gate",
        organization_id: "${orgId}",
        workflow_steps: {
          data: [
            { type: "notify", step_index: 1, config: { message: "Step 1" } },
            { type: "approval_gate", step_index: 2, config: { message: "Please approve" } },
            { type: "notify", step_index: 3, config: { message: "Step 3" } }
          ]
        }
      }) {
        id
      }
    }
  `;

  let wfData = await request(createMutation);
  if (wfData.errors) {
    console.error("Error creating workflow:", JSON.stringify(wfData.errors, null, 2));
    return;
  }
  const workflowId = wfData.data.insert_workflows_one.id;
  console.log("Created Workflow ID:", workflowId);

  console.log("2. Executing Workflow...");
  const executeMutation = `
    mutation ExecuteWorkflow {
      execute_workflow(input: {
        workflow_id: "${workflowId}"
      }) {
        success
        workflow_run_id
      }
    }
  `;
  let execData = await request(executeMutation);
  const runId = execData.data.execute_workflow.workflow_run_id;
  console.log("Triggered Run ID:", runId);

  console.log("3. Waiting for paused state...");
  await new Promise(r => setTimeout(r, 3000));

  console.log("4. Fetching Paused State...");
  const stateQuery = `
    query GetExecutionState($runId: uuid!) {
      workflow_runs_by_pk(id: $runId) {
        id
        status
        step_runs(order_by: {started_at: asc}) {
          id
          status
          workflow_step {
            step_index
            type
          }
        }
      }
    }
  `;
  let pausedStateData = await request(stateQuery, { runId });
  const pausedRun = pausedStateData.data.workflow_runs_by_pk;
  console.log("PAUSED STATE:");
  console.log(JSON.stringify(pausedRun, null, 2));

  // Find approval step run
  const approvalStepRun = pausedRun.step_runs.find(s => s.workflow_step.type === 'approval_gate');
  if (!approvalStepRun || approvalStepRun.status !== 'awaiting_approval') {
    console.error("Approval step run not found or not in awaiting_approval state!");
    return;
  }

  console.log("5. Approving Step...");
  const approveMutation = `
    mutation ApproveStep($stepRunId: String!, $approvedBy: String!) {
      approve_step(input: {
        stepRunId: $stepRunId,
        approvedBy: $approvedBy
      }) {
        success
      }
    }
  `;
  let approveData = await request(approveMutation, { 
    stepRunId: approvalStepRun.id,
    approvedBy: userId
  });
  
  if (approveData.errors) {
    console.error("Error approving step:", JSON.stringify(approveData.errors, null, 2));
    return;
  }
  console.log("Approval result:", approveData.data.approve_step);

  console.log("6. Waiting for completion...");
  await new Promise(r => setTimeout(r, 3000));

  console.log("7. Fetching Final State...");
  let finalStateData = await request(stateQuery, { runId });
  console.log("FINAL STATE:");
  console.log(JSON.stringify(finalStateData.data.workflow_runs_by_pk, null, 2));
}

run();

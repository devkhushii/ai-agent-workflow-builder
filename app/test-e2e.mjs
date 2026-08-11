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

  console.log("0. Fetching existing organization_id...");
  const orgQuery = `
    query {
      workflows(limit: 1) {
        organization_id
      }
    }
  `;
  let orgData = await request(orgQuery);
  if (orgData.errors || orgData.data.workflows.length === 0) {
    console.error("Could not find an organization_id.", orgData.errors);
    return;
  }
  const orgId = orgData.data.workflows[0].organization_id;

  console.log("1. Creating Workflow...");
  const createMutation = `
    mutation CreateTestWorkflow {
      insert_workflows_one(object: {
        name: "E2E Notify Test - ${Date.now()}",
        description: "Test workflow with two notify steps",
        organization_id: "${orgId}",
        workflow_steps: {
          data: [
            { type: "notify", step_index: 1, config: { message: "Step 1" } },
            { type: "notify", step_index: 2, config: { message: "Step 2" } }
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

  console.log("2. Executing Workflow via Action...");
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
  if (execData.errors) {
    console.error("Error executing workflow:", JSON.stringify(execData.errors, null, 2));
    return;
  }

  const runId = execData.data.execute_workflow.workflow_run_id;
  console.log("Triggered Run ID:", runId);

  console.log("3. Waiting for execution (3 seconds)...");
  await new Promise(r => setTimeout(r, 3000));

  console.log("4. Fetching Execution State...");
  const stateQuery = `
    query GetExecutionState {
      workflow_runs_by_pk(id: "${runId}") {
        id
        status
        trigger_type
        started_at
        finished_at
        step_runs(order_by: {started_at: asc}) {
          id
          step_id
          status
          started_at
          finished_at
          attempt_count
          workflow_step {
            step_index
          }
        }
      }
    }
  `;

  let stateData = await request(stateQuery);
  if (stateData.errors) {
    console.error("Error fetching state:", JSON.stringify(stateData.errors, null, 2));
    return;
  }

  console.log("FINAL STATE:");
  console.log(JSON.stringify(stateData.data.workflow_runs_by_pk, null, 2));
}

run();

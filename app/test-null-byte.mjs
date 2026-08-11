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
  const orgId = orgData.data.workflows[0].organization_id;

  console.log("1. Creating Workflow...");
  const createMutation = `
    mutation CreateTestWorkflow($config: jsonb!) {
      insert_workflows_one(object: {
        name: "E2E Null Byte Failure Test - ${Date.now()}",
        description: "Test workflow with unsupported step",
        organization_id: "${orgId}",
        workflow_steps: {
          data: [
            { type: "notify", step_index: 1, config: $config },
            { type: "notify", step_index: 2, config: { message: "Step 2" } }
          ]
        }
      }) {
        id
      }
    }
  `;

  let wfData = await request(createMutation, { config: { message: "test\u0000byte" } });
  if (wfData.errors) {
    console.error("Error creating workflow:", JSON.stringify(wfData.errors, null, 2));
    return;
  }
  const workflowId = wfData.data.insert_workflows_one.id;
  console.log("Created Workflow ID:", workflowId);
}

run();

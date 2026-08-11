import fs from 'fs';

async function run() {
  const HASURA_URL = 'https://bwxmetiurpfyqjmckcdg.graphql.ap-south-1.nhost.run/v1';
  const HASURA_ADMIN_SECRET = 'pbU4E5Zh9bXBzW4r9rD,J)BBro^BA:Ly';
  
  const query = `
    query GetWorkflows {
      workflows {
        id
        name
        workflow_steps(order_by: {step_index: asc}) {
          id
          type
          step_index
        }
      }
    }
  `;
  
  const response = await fetch(HASURA_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-hasura-admin-secret': HASURA_ADMIN_SECRET
    },
    body: JSON.stringify({ query })
  });
  
  const data = await response.json();
  console.log(JSON.stringify(data, null, 2));
}

run();

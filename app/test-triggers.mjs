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

  console.log("Checking triggers via pg_trigger (using raw SQL if possible, or just introspection)...");
  // Hasura run_sql
  const sqlResponse = await fetch('https://bwxmetiurpfyqjmckcdg.hasura.ap-south-1.nhost.run/v2/query', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-hasura-admin-secret': HASURA_ADMIN_SECRET
    },
    body: JSON.stringify({
      type: 'run_sql',
      args: {
        sql: "SELECT tgname, proname FROM pg_trigger JOIN pg_proc ON pg_trigger.tgfoid = pg_proc.oid WHERE tgrelid = 'public.step_runs'::regclass;"
      }
    })
  });
  const sqlData = await sqlResponse.json();
  console.log("Triggers:", JSON.stringify(sqlData, null, 2));
}

run();

import { hasuraRequest } from '@/src/lib/hasura/client';

const CREATE_WORKFLOW_RUN = `
  mutation CreateWorkflowRun($object: workflow_runs_insert_input!) {
    insert_workflow_runs_one(object: $object) {
      id
    }
  }
`;

interface CreateWorkflowRunResponse {
  insert_workflow_runs_one: {
    id: string;
  } | null;
}

export async function createWorkflowRun(
  workflowId: string,
  triggerType: string,
  startedBy: string | null
): Promise<string> {
  const variables = {
    object: {
      workflow_id: workflowId,
      trigger_type: triggerType,
      started_by: startedBy,
      status: 'running',
    },
  };

  const headers = {
    'x-hasura-admin-secret': process.env.HASURA_ADMIN_SECRET || '',
  };

  const data = await hasuraRequest<CreateWorkflowRunResponse>(
    CREATE_WORKFLOW_RUN,
    variables,
    headers
  );

  if (!data.insert_workflow_runs_one) {
    throw new Error('Failed to create workflow run');
  }

  return data.insert_workflow_runs_one.id;
}

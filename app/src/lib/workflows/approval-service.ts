import { hasuraRequest } from '@/src/lib/hasura/client';
import { executeWorkflowRun } from '@/src/lib/workflows/execution-service';

// --- GraphQL Operations ---

const GET_STEP_RUN = `
  query GetStepRun($id: uuid!) {
    step_runs_by_pk(id: $id) {
      id
      run_id
      step_id
      status
    }
  }
`;

const UPDATE_STEP_RUN_APPROVAL = `
  mutation UpdateStepRunApproval(
    $id: uuid!,
    $status: step_run_status!,
    $approvedAt: timestamptz!,
    $approvedBy: String!,
    $finishedAt: timestamptz!,
    $output: jsonb,
    $error: String
  ) {
    update_step_runs_by_pk(pk_columns: {id: $id}, _set: {
      status: $status,
      approved_at: $approvedAt,
      approved_by: $approvedBy,
      finished_at: $finishedAt,
      output: $output,
      error: $error
    }) {
      id
    }
  }
`;

const UPDATE_WORKFLOW_RUN_STATUS = `
  mutation UpdateWorkflowRunStatus($id: uuid!, $status: run_status!) {
    update_workflow_runs_by_pk(pk_columns: {id: $id}, _set: {status: $status}) {
      id
    }
  }
`;

// --- Types ---

interface StepRunRecord {
  id: string;
  run_id: string;
  step_id: string;
  status: string;
}

interface GetStepRunResponse {
  step_runs_by_pk: StepRunRecord | null;
}

// --- Service ---

/**
 * Approves a workflow step that is awaiting approval.
 *
 * This function:
 * 1. Validates the step_run exists and is in 'awaiting_approval' status.
 * 2. Marks the step_run as 'completed' with approval metadata.
 * 3. Sets the parent workflow_run back to 'running'.
 * 4. Resumes workflow execution from where it paused.
 */
export async function approveWorkflowStep(
  stepRunId: string,
  approvedBy: string
): Promise<void> {
  const headers = {
    'x-hasura-admin-secret': process.env.HASURA_ADMIN_SECRET || '',
  };

  // 1. Load the step_run by ID
  const stepRunData = await hasuraRequest<GetStepRunResponse>(
    GET_STEP_RUN,
    { id: stepRunId },
    headers
  );

  const stepRun = stepRunData.step_runs_by_pk;

  // 2. Validate existence
  if (!stepRun) {
    throw new Error(`Step run ${stepRunId} not found`);
  }

  // 3. Validate status
  if (stepRun.status !== 'awaiting_approval') {
    throw new Error(
      `Step run ${stepRunId} is not awaiting approval (current status: ${stepRun.status})`
    );
  }

  const now = new Date().toISOString();
  const workflowRunId = stepRun.run_id;

  // 4. Update the step_run to completed with approval metadata
  await hasuraRequest(
    UPDATE_STEP_RUN_APPROVAL,
    {
      id: stepRunId,
      status: 'completed',
      approvedAt: now,
      approvedBy: approvedBy,
      finishedAt: now,
      output: {
        approved: true,
        approved_by: approvedBy,
        approved_at: now,
      },
      error: null,
    },
    headers
  );

  // 5. Set workflow_run status back to 'running'
  await hasuraRequest(
    UPDATE_WORKFLOW_RUN_STATUS,
    {
      id: workflowRunId,
      status: 'running',
    },
    headers
  );

  // 6. Resume execution — executeWorkflowRun will skip completed steps
  await executeWorkflowRun(workflowRunId);
}

import { hasuraRequest } from '@/src/lib/hasura/client';

const GET_RUN_DETAILS = `
  query GetRunDetails($runId: uuid!) {
    workflow_runs_by_pk(id: $runId) {
      workflow_id
    }
  }
`;

const GET_EXISTING_STEP_RUNS = `
  query GetExistingStepRuns($runId: uuid!) {
    step_runs(where: {run_id: {_eq: $runId}}, order_by: {started_at: asc}) {
      id
      step_id
      status
    }
  }
`;

const UPDATE_WORKFLOW_RUN_STATUS = `
  mutation UpdateWorkflowRunStatus(
    $id: uuid!
    $status: run_status!
    $pausedAt: timestamptz
  ) {
    update_workflow_runs_by_pk(
      pk_columns: {id: $id}
      _set: {
        status: $status
        paused_at: $pausedAt
      }
    ) {
      id
    }
  }
`;

const GET_STEPS = `
  query GetSteps($workflowId: uuid!) {
    workflow_steps(where: {workflow_id: {_eq: $workflowId}}, order_by: {step_index: asc}) {
      id
      type
      config
    }
  }
`;

const INSERT_STEP_RUN = `
  mutation InsertStepRun($object: step_runs_insert_input!) {
    insert_step_runs_one(object: $object) {
      id
    }
  }
`;

const UPDATE_STEP_RUN = `
  mutation UpdateStepRun($id: uuid!, $status: step_run_status!, $output: jsonb, $error: String, $finishedAt: timestamptz) {
    update_step_runs_by_pk(pk_columns: {id: $id}, _set: {status: $status, output: $output, error: $error, finished_at: $finishedAt}) {
      id
    }
  }
`;

const UPDATE_WORKFLOW_RUN = `
  mutation UpdateWorkflowRun($id: uuid!, $status: run_status!, $finishedAt: timestamptz) {
    update_workflow_runs_by_pk(pk_columns: {id: $id}, _set: {status: $status, finished_at: $finishedAt}) {
      id
    }
  }
`;

interface GetRunDetailsResponse {
  workflow_runs_by_pk: {
    workflow_id: string;
  } | null;
}

interface WorkflowStep {
  id: string;
  type: string;
  config: Record<string, unknown>;
}

interface GetStepsResponse {
  workflow_steps: WorkflowStep[];
}

interface InsertStepRunResponse {
  insert_step_runs_one: {
    id: string;
  } | null;
}

interface ExistingStepRun {
  id: string;
  step_id: string;
  status: string;
}

interface GetExistingStepRunsResponse {
  step_runs: ExistingStepRun[];
}

export async function executeWorkflowRun(workflowRunId: string): Promise<void> {
  const headers = {
    'x-hasura-admin-secret': process.env.HASURA_ADMIN_SECRET || '',
  };

  try {
    // 1. Get workflow_id from the run
    const runDetails = await hasuraRequest<GetRunDetailsResponse>(
      GET_RUN_DETAILS,
      { runId: workflowRunId },
      headers
    );

    if (!runDetails.workflow_runs_by_pk) {
      throw new Error(`Workflow run ${workflowRunId} not found`);
    }

    const workflowId = runDetails.workflow_runs_by_pk.workflow_id;

    // 2. Query steps, ordered by step_index
    const stepsData = await hasuraRequest<GetStepsResponse>(
      GET_STEPS,
      { workflowId },
      headers
    );

    const steps = stepsData.workflow_steps;

    // 2b. Load existing step_runs for resume support
    const existingData = await hasuraRequest<GetExistingStepRunsResponse>(
      GET_EXISTING_STEP_RUNS,
      { runId: workflowRunId },
      headers
    );

    // Build a map of step_id -> existing step_run for quick lookup
    const existingStepRunsByStepId = new Map<string, ExistingStepRun>();
    for (const sr of existingData.step_runs) {
      existingStepRunsByStepId.set(sr.step_id, sr);
    }

    // 3. Process each step
    for (const step of steps) {
      // Check for existing step_run (resume support)
      const existingRun = existingStepRunsByStepId.get(step.id);

      if (existingRun) {
        // If already completed, skip this step
        if (existingRun.status === 'completed') {
          continue;
        }

        // If still awaiting approval, remain paused and stop execution
        if (existingRun.status === 'awaiting_approval') {
          return;
        }

        // If already running, prevent duplicate execution
        if (existingRun.status === 'running') {
          return;
        }
      }

      // Validate step type
      if (step.type !== 'notify' && step.type !== 'approval_gate') {
        throw new Error(`Unsupported workflow step type: ${step.type}`);
      }

      // Handle approval step type
      if (step.type === 'approval_gate') {
        // Insert step_run with status 'awaiting_approval'
        await hasuraRequest<InsertStepRunResponse>(
          INSERT_STEP_RUN,
          {
            object: {
              run_id: workflowRunId,
              step_id: step.id,
              status: 'awaiting_approval',
              attempt_count: 1,
              input: step.config || {},
              started_at: new Date().toISOString(),
            },
          },
          headers
        );

        // Pause the workflow run
        await hasuraRequest(
          UPDATE_WORKFLOW_RUN_STATUS,
          {
            id: workflowRunId,
            status: 'paused',
            pausedAt: new Date().toISOString(),
          },
          headers
        );

        // Stop execution immediately
        return;
      }

      // Retrieve maxAttempts from config (default 1)
// Retrieve maxAttempts from config (default 1)
const maxAttempts = Number(step.config?.max_attempts) || 1;
let attemptCount = 0;

      while (attemptCount < maxAttempts) {
        // Insert step_run row with status 'running' and current attempt count
        const insertStepRun = await hasuraRequest<InsertStepRunResponse>(
          INSERT_STEP_RUN,
          {
            object: {
              run_id: workflowRunId,
              step_id: step.id,
              status: 'running',
              attempt_count: attemptCount + 1,
              input: step.config || {},
              started_at: new Date().toISOString(),
            },
          },
          headers,
        );

        const stepRunId = insertStepRun.insert_step_runs_one?.id;
        if (!stepRunId) {
          throw new Error('Failed to insert step run');
        }

        try {
          // Simulated error support
          if (step.config?.simulate_error === true) {
            throw new Error('Simulated error for testing');
          }
          // Execute deterministic notify behavior
          const output = {
            message: 'Notification sent deterministically',
            original_config: step.config,
            timestamp: new Date().toISOString(),
          };

          // Update step_run to completed
          await hasuraRequest(
            UPDATE_STEP_RUN,
            {
              id: stepRunId,
              status: 'completed',
              output,
              error: null,
              finishedAt: new Date().toISOString(),
            },
            headers,
          );

          // Success – exit retry loop
          break;
        } catch (err: unknown) {
          const errorMessage = err instanceof Error ? err.message : 'Unknown error during step execution';
          // Handle step failure
          await hasuraRequest(
            UPDATE_STEP_RUN,
            {
              id: stepRunId,
              status: 'failed',
              output: null,
              error: errorMessage,
              finishedAt: new Date().toISOString(),
            },
            headers,
          );

          attemptCount += 1;
          if (attemptCount >= maxAttempts) {
            // Retries exhausted – re‑throw to fail the entire workflow run
            throw err;
          }
          // Otherwise, loop continues to retry
        }
      }
    }

    // 4. After all steps complete successfully, update workflow_run
    await hasuraRequest(
      UPDATE_WORKFLOW_RUN,
      {
        id: workflowRunId,
        status: 'completed',
        finishedAt: new Date().toISOString(),
      },
      headers
    );

  } catch (error: unknown) {
    console.error(`Workflow run ${workflowRunId} failed:`, error);

    // Update workflow_run to failed
    await hasuraRequest(
      UPDATE_WORKFLOW_RUN,
      {
        id: workflowRunId,
        status: 'failed',
        finishedAt: new Date().toISOString(),
      },
      headers
    ).catch(e => console.error('Failed to update workflow run status to failed', e));

    throw error;
  }
}

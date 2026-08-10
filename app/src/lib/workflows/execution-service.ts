import { hasuraRequest } from '@/src/lib/hasura/client';

const GET_RUN_DETAILS = `
  query GetRunDetails($runId: uuid!) {
    workflow_runs_by_pk(id: $runId) {
      workflow_id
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
  config: any;
}

interface GetStepsResponse {
  workflow_steps: WorkflowStep[];
}

interface InsertStepRunResponse {
  insert_step_runs_one: {
    id: string;
  } | null;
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

    // 3. Process each step
    for (const step of steps) {
      // For this phase, only 'notify' is supported
      if (step.type !== 'notify') {
        throw new Error(`Unsupported workflow step type: ${step.type}`);
      }

      // Create step_run row with status 'running'
      const insertStepRun = await hasuraRequest<InsertStepRunResponse>(
        INSERT_STEP_RUN,
        {
          object: {
            run_id: workflowRunId,
            step_id: step.id,
            status: 'running',
            attempt_count: 1,
            input: step.config || {},
            started_at: new Date().toISOString(),
          },
        },
        headers
      );

      const stepRunId = insertStepRun.insert_step_runs_one?.id;
      if (!stepRunId) {
        throw new Error('Failed to insert step run');
      }

      try {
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
          headers
        );
      } catch (err: any) {
        // Handle step failure
        await hasuraRequest(
          UPDATE_STEP_RUN,
          {
            id: stepRunId,
            status: 'failed',
            output: null,
            error: err.message || 'Unknown error during step execution',
            finishedAt: new Date().toISOString(),
          },
          headers
        );
        throw err; // Re-throw to fail the entire workflow run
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

  } catch (error: any) {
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

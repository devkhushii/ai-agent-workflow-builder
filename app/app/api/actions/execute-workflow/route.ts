import { NextRequest, NextResponse } from 'next/server';
import { validateHasuraActionSecret, handleActionError } from '@/src/lib/hasura/action-handler';
import { HasuraActionPayload } from '@/src/types/hasura-actions';
import { createWorkflowRun } from '@/src/lib/workflows/run-service';
import { executeWorkflowRun } from '@/src/lib/workflows/execution-service';

interface ExecuteWorkflowInput {
  workflow_id: string;
  trigger_type?: string;
}

export async function POST(request: NextRequest) {
  // 1. Validate Secret
  if (!validateHasuraActionSecret(request)) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  try {
    // 2. Parse Payload
    const payload = (await request.json()) as HasuraActionPayload<{ input: ExecuteWorkflowInput }>;
    const { input, session_variables } = payload;

    // 3. Extract parameters (Hasura wraps action args under input.input)
    const actionInput = input.input;
    const workflow_id = actionInput.workflow_id;
    const trigger_type = actionInput.trigger_type ?? 'manual';
    const started_by = session_variables['x-hasura-user-id'] ?? null;

    // 4. Create workflow run
    const workflow_run_id = await createWorkflowRun(workflow_id, trigger_type, started_by);

    // 5. Trigger execution orchestrator asynchronously
    executeWorkflowRun(workflow_run_id).catch((err) => {
      console.error('Background execution failed:', err);
    });

    // 6. Return Success (expected by Hasura Action)
    return NextResponse.json({
      success: true,
      workflow_run_id,
    });
  } catch (error) {
    console.error('Error processing execute-workflow action:', error);
    return handleActionError('Internal Server Error', '500');
  }
}

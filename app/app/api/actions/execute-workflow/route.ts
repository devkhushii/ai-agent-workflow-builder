import { NextRequest, NextResponse } from 'next/server';
import { validateHasuraActionSecret, handleActionError } from '@/src/lib/hasura/action-handler';
import { HasuraActionPayload } from '@/src/types/hasura-actions';
import { createWorkflowRun } from '@/src/lib/workflows/run-service';
import { executeWorkflowRun } from '@/src/lib/workflows/execution-service';
import { hasuraRequest } from '@/src/lib/hasura/client';

// GraphQL response types for quota checks
type GetWorkflowResult = {
  workflows_by_pk: {
    organization_id: string;
  } | null;
};

type OrgQuotaResult = {
  organizations_by_pk: {
    execution_quota: number | null;
  } | null;
  workflow_runs_aggregate: {
    aggregate: {
      count: number;
    } | null;
  } | null;
};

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

    // 4️⃣ Quota check – fetch organization and enforce daily limit
    // a) Get the workflow to obtain organization_id
    const wfDetails = await hasuraRequest<GetWorkflowResult>(
      `query GetWorkflow($id: uuid!) {
        workflows_by_pk(id: $id) { organization_id }
      }`,
      { id: workflow_id },
      { 'x-hasura-admin-secret': process.env.HASURA_ADMIN_SECRET || '' }
    );
    const orgId = wfDetails.workflows_by_pk?.organization_id;
    if (!orgId) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 400 });
    }

    // b) Determine start of current UTC day
    const utcDayStart = new Date().toISOString().slice(0, 10) + 'T00:00:00Z';

    // c) Fetch quota and today's run count
    const quotaRes = await hasuraRequest<OrgQuotaResult>(
      `query OrgQuota($orgId: uuid!, $dayStart: timestamptz!) {
        organizations_by_pk(id: $orgId) { execution_quota }
        workflow_runs_aggregate(where: { workflow: { organization_id: { _eq: $orgId } }, started_at: { _gte: $dayStart } }) { aggregate { count } }
      }`,
      { orgId, dayStart: utcDayStart },
      { 'x-hasura-admin-secret': process.env.HASURA_ADMIN_SECRET || '' }
    );
    const quota = quotaRes.organizations_by_pk?.execution_quota;
    const todayCount = quotaRes.workflow_runs_aggregate?.aggregate?.count ?? 0;

    // d) Enforce rules
    if (quota != null) {
      if (quota === 0) {
        return NextResponse.json({ error: 'Daily execution quota exceeded' }, { status: 429 });
      }
      if (todayCount >= quota) {
        return NextResponse.json({ error: 'Daily execution quota exceeded' }, { status: 429 });
      }
    }

    // 5. Create workflow run
    const workflow_run_id = await createWorkflowRun(workflow_id, trigger_type, started_by);

    // 6. Trigger execution orchestrator asynchronously
    executeWorkflowRun(workflow_run_id).catch((err) => {
      console.error('Background execution failed:', err);
    });

    // 7. Return Success (expected by Hasura Action)
    return NextResponse.json({
      success: true,
      workflow_run_id,
    });
  } catch (error) {
    console.error('Error processing execute-workflow action:', error);
    return handleActionError('Internal Server Error', '500');
  }
}

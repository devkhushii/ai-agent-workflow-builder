import { NextRequest, NextResponse } from 'next/server';
import { validateHasuraActionSecret, handleActionError } from '@/src/lib/hasura/action-handler';
import { HasuraActionPayload } from '@/src/types/hasura-actions';
import { approveWorkflowStep } from '@/src/lib/workflows/approval-service';

interface ApproveStepInput {
  stepRunId: string;
  approvedBy: string;
}

export async function POST(request: NextRequest) {
  // 1. Validate Secret
  if (!validateHasuraActionSecret(request)) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  try {
    // 2. Parse Payload
    const payload = (await request.json()) as HasuraActionPayload<{ input: ApproveStepInput }>;
    const { input } = payload;

    // 3. Extract parameters
    const actionInput = input.input;
    const stepRunId = actionInput.stepRunId;
    const approvedBy = actionInput.approvedBy;

    // 4. Validate required fields
    if (!stepRunId || !approvedBy) {
        return handleActionError(
            'Missing required fields: stepRunId and approvedBy are required.',
            '400'
        );
    }

    // 5. Approve workflow step
    await approveWorkflowStep(stepRunId, approvedBy);

    // 6. Return Success
    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error('Error processing approve-step action:', error);
    return handleActionError('Internal Server Error', '500');
  }
}

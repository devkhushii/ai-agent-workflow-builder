import { NextRequest, NextResponse } from 'next/server';

/**
 * Validates the request from Hasura by checking the action secret.
 */
export function validateHasuraActionSecret(request: NextRequest): boolean {
  const secretHeader = request.headers.get('x-hasura-action-secret');
  const expectedSecret = process.env.HASURA_ACTION_SECRET;

  if (!expectedSecret) {
    console.warn('HASURA_ACTION_SECRET environment variable is not set.');
    return false;
  }

  return secretHeader === expectedSecret;
}

/**
 * Helper to format error responses for Hasura Actions.
 */
export function handleActionError(message: string, code: string = '400') {
  return NextResponse.json(
    { message, code },
    { status: 400 }
  );
}

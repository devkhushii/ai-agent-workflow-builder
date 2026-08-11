export interface HasuraSessionVariables {
  'x-hasura-user-id'?: string;
  'x-hasura-role'?: string;
  [key: string]: string | undefined;
}

export interface HasuraActionPayload<TInput = Record<string, unknown>> {
  action: {
    name: string;
  };
  input: TInput;
  session_variables: HasuraSessionVariables;
  request_query: string;
}

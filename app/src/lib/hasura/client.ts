const HASURA_GRAPHQL_URL =
    'https://bwxmetiurpfyqjmckcdg.graphql.ap-south-1.nhost.run/v1';

export async function hasuraRequest<T>(
    query: string,
    variables?: Record<string, unknown>,
    headers?: Record<string, string>
): Promise<T> {
    const response = await fetch(HASURA_GRAPHQL_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...headers,
        },
        body: JSON.stringify({
            query,
            variables,
        }),
    });

    const result = await response.json();

    if (!response.ok || result.errors) {
        console.error('Hasura GraphQL error:', result.errors ?? result);
        throw new Error('Hasura GraphQL request failed');
    }

    return result.data as T;
}

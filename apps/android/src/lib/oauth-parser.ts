export interface ParsedOAuthCallback {
  code: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  type: string | null;
  error: string | null;
  errorDescription: string | null;
  cancelled: boolean;
}

export function parseAuthCallbackUrl(callbackUrl: string): ParsedOAuthCallback {
  const queryIndex = callbackUrl.indexOf('?');
  const hashIndex = callbackUrl.indexOf('#');

  const queryPart =
    queryIndex !== -1
      ? callbackUrl.slice(
          queryIndex + 1,
          hashIndex !== -1 && hashIndex > queryIndex ? hashIndex : undefined,
        )
      : '';
  const hashPart = hashIndex !== -1 ? callbackUrl.slice(hashIndex + 1) : '';

  const queryParams = new URLSearchParams(queryPart);
  const hashParams = new URLSearchParams(hashPart);

  const getParam = (key: string): string | null =>
    queryParams.get(key) ?? hashParams.get(key) ?? null;

  const error = getParam('error');
  const errorDescription = getParam('error_description');
  const cancelled =
    error === 'access_denied' || (errorDescription ?? '').toLowerCase().includes('cancel');

  return {
    code: getParam('code'),
    accessToken: getParam('access_token'),
    refreshToken: getParam('refresh_token'),
    type: getParam('type'),
    error,
    errorDescription,
    cancelled,
  };
}

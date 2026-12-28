type OAuthConfig = {
  id: string;
  secret: string;
  target: {
    tokenHost: string;
    tokenPath: string;
    authorizePath: string;
  };
};

export class OAuthClient {
  private clientConfig: OAuthConfig;

  constructor(config: OAuthConfig) {
    this.clientConfig = config;
  }

  authorizeURL(options: { redirect_uri: string; scope: string; state: string }) {
    const { clientConfig } = this;
    const { tokenHost, authorizePath } = clientConfig.target;
    const { redirect_uri, scope, state } = options;

    const url = new URL(authorizePath, tokenHost);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: clientConfig.id.trim(),
      redirect_uri,
      scope,
      state,
    }).toString();

    return url.toString();
  }

  async getToken(options: { code: string; redirect_uri: string }) {
    const { clientConfig } = this;
    const { tokenHost, tokenPath } = clientConfig.target;
    const { code, redirect_uri } = options;

    const response = await fetch(`${tokenHost}${tokenPath}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: clientConfig.id.trim(),
        client_secret: clientConfig.secret,
        code,
        redirect_uri,
        grant_type: 'authorization_code',
      }),
    });

    const responseText = await response.text();
    let json: {
      access_token?: string;
      error?: string;
      error_description?: string;
      message?: string;
      documentation_url?: string;
    } = {};

    try {
      json = JSON.parse(responseText);
    } catch {
      // Keep non-JSON response bodies out of logs; status and headers are still useful.
    }

    if (!response.ok || !json.access_token) {
      const diagnostic = {
        status: response.status,
        statusText: response.statusText,
        githubRequestId: response.headers.get('x-github-request-id'),
        retryAfter: response.headers.get('retry-after'),
        rateLimit: {
          limit: response.headers.get('x-ratelimit-limit'),
          remaining: response.headers.get('x-ratelimit-remaining'),
          reset: response.headers.get('x-ratelimit-reset'),
          used: response.headers.get('x-ratelimit-used'),
          resource: response.headers.get('x-ratelimit-resource'),
        },
        error: json.error,
        errorDescription: json.error_description,
        message: json.message,
        documentationUrl: json.documentation_url,
      };

      console.error('GitHub OAuth token exchange diagnostic:', diagnostic);
      throw new Error(`GitHub token exchange failed: HTTP ${response.status}`);
    }

    return json.access_token;
  }
}

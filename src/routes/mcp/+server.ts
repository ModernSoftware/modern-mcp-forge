import type { RequestHandler } from './$types';

import { forgeMcpHandler } from '#lib/server/mcp/handler';
import { validateLocalMcpRequest } from '#lib/server/mcp/local-request-guard';
import { currentPrincipal } from '#lib/server/mcp/auth';
import { supportsTrustedIdentity } from '#lib/server/mcp/server';
import { loadProjectManifest } from '#lib/server/project/loader';

export const prerender = false;

const handle: RequestHandler = async ({ request }) => {
  const rejection = validateLocalMcpRequest(request);

  if (rejection) {
    return rejection;
  }

  if (currentPrincipal() && !supportsTrustedIdentity(loadProjectManifest())) {
    return Response.json(
      {
        error: 'jwt_requires_native_sources',
        message:
          'Disable classic definitions, bridges and external sources in this JWT project.'
      },
      { status: 503, headers: { 'cache-control': 'no-store' } }
    );
  }

  return forgeMcpHandler.fetch(request);
};

export const GET = handle;
export const POST = handle;
export const DELETE = handle;

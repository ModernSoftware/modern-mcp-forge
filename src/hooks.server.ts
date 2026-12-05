import {
  withMcpAuthentication,
  protectedResourceMetadata
} from '#lib/server/mcp/auth';
import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';

import { hasActiveProject } from '#lib/server/project/loader';

const projectPagePrefixes = [
  '/tools',
  '/resources',
  '/prompts',
  '/executions',
  '/workspace',
  '/project/'
];

const projectApiPrefixes = ['/api/project/', '/api/tools/'];

export const handle: Handle = async (input) => {
  const path = input.event.url.pathname;
  if (
    path === '/.well-known/oauth-protected-resource' ||
    path === '/.well-known/oauth-protected-resource/mcp'
  )
    return protectedResourceMetadata(input.event.request);
  if (path === '/mcp' || path.startsWith('/mcp/'))
    return withMcpAuthentication(input.event.request, async () =>
      resolveProject(input)
    );
  return resolveProject(input);
};

const resolveProject: Handle = async ({ event, resolve }) => {
  const pathname = event.url.pathname;

  if (hasActiveProject()) {
    return resolve(event);
  }

  if (pathname === '/mcp' || pathname.startsWith('/mcp/')) {
    return new Response(
      JSON.stringify({
        error: 'no_active_project',
        message: 'No Modern MCP Forge project is currently open.'
      }),
      {
        status: 503,
        headers: {
          'content-type': 'application/json'
        }
      }
    );
  }

  if (projectApiPrefixes.some((prefix) => pathname.startsWith(prefix))) {
    return new Response(
      JSON.stringify({
        error: 'no_active_project',
        message: 'Open or create a Forge project first.'
      }),
      {
        status: 409,
        headers: {
          'content-type': 'application/json'
        }
      }
    );
  }

  if (
    pathname === '/project' ||
    projectPagePrefixes.some((prefix) => pathname.startsWith(prefix))
  ) {
    throw redirect(303, '/projects');
  }

  return resolve(event);
};

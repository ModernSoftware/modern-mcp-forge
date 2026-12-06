import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  createJwtAuthorizer,
  JwtAuthorizationError,
  type JwtAuthorizationOptions,
  type TrustedPrincipal
} from '@modern-software/mcpack';
import { validateLocalRequest } from '../local-request-guard';

const identity = new AsyncLocalStorage<TrustedPrincipal | undefined>();
export const currentPrincipal = () => identity.getStore();
export const jwtRequired = () => process.env.FORGE_JWT_CONFIG !== undefined;

export function loadJwtConfiguration(filename: string) {
  if (!filename.trim()) throw new Error('Invalid JWT configuration');
  const path = resolve(filename);
  if (statSync(path).size > 65_536)
    throw new Error('Invalid JWT configuration');
  const config = JSON.parse(
    readFileSync(path, 'utf8')
  ) as JwtAuthorizationOptions;
  const authorize = createJwtAuthorizer(config); // MCPack owns strict validation.
  if (new URL(config.resource).pathname !== '/mcp')
    throw new Error('Forge JWT resource must use /mcp');
  return { config, authorize };
}

type Configuration = ReturnType<typeof loadJwtConfiguration>;
let cached: { path: string; value?: Configuration } | undefined;
function configuration() {
  const path = process.env.FORGE_JWT_CONFIG;
  if (path === undefined) return undefined;
  if (cached?.path !== path) {
    cached = { path };
    try {
      cached.value = loadJwtConfiguration(path);
    } catch {
      /* Fail closed. */
    }
  }
  if (!cached.value) throw new Error('Invalid JWT configuration');
  return cached.value;
}

/** Only public configuration is returned to the local workbench. */
export function jwtStatus() {
  try {
    const state = configuration();
    return state
      ? {
          mode: 'jwt' as const,
          resource: state.config.resource,
          issuer: state.config.issuer,
          scopes: state.config.requiredScopes,
          profile: state.config.profile ?? 'access-token'
        }
      : { mode: 'local' as const };
  } catch {
    return { mode: 'invalid' as const };
  }
}

function response(status: number, error: string, challenge?: string) {
  return Response.json(
    { error },
    {
      status,
      headers: {
        'cache-control': 'no-store',
        ...(challenge ? { 'www-authenticate': challenge } : {})
      }
    }
  );
}

export function protectedResourceMetadata(request: Request) {
  const rejection = validateLocalRequest(request);
  if (rejection) return rejection;
  try {
    const state = configuration();
    if (!state) return response(404, 'not_found');
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response(null, {
        status: 405,
        headers: { allow: 'GET, HEAD' }
      });
    return new Response(
      request.method === 'HEAD'
        ? null
        : JSON.stringify({
            resource: state.config.resource,
            authorization_servers: [state.config.issuer],
            scopes_supported: state.config.requiredScopes,
            bearer_methods_supported: ['header']
          }),
      {
        headers: {
          'content-type': 'application/json',
          'cache-control': 'no-store'
        }
      }
    );
  } catch {
    return response(503, 'jwt_configuration_invalid');
  }
}

/** Run before the SDK creates a request-scoped server; never trust args or _meta. */
export async function withMcpAuthentication(
  request: Request,
  next: () => Promise<Response>
) {
  const rejection = validateLocalRequest(request);
  if (rejection) return rejection;
  let state: Configuration | undefined;
  try {
    state = configuration();
  } catch {
    return response(503, 'jwt_configuration_invalid');
  }
  if (!state) return identity.run(undefined, next);
  const metadata = new URL(
    '/.well-known/oauth-protected-resource/mcp',
    state.config.resource
  ).href;
  const challenge = `Bearer resource_metadata="${metadata}", scope="${state.config.requiredScopes.join(' ')}"`;
  let principal: TrustedPrincipal;
  try {
    const result = await state.authorize({
      method: request.method,
      url: new URL(request.url),
      headers: request.headers,
      signal: request.signal
    });
    if (!result || result === true)
      return response(401, 'Unauthorized', challenge);
    principal = result.principal;
  } catch (error) {
    if (
      error instanceof JwtAuthorizationError &&
      error.code === 'insufficient_scope'
    )
      return response(
        403,
        'Forbidden',
        `${challenge}, error="insufficient_scope"`
      );
    if (
      error instanceof JwtAuthorizationError &&
      error.code === 'invalid_token'
    )
      return response(
        401,
        'Unauthorized',
        `${challenge}, error="invalid_token"`
      );
    return response(503, 'temporarily_unavailable');
  }
  return identity.run(principal, next);
}

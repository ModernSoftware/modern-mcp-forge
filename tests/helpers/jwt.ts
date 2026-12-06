import { generateKeyPairSync, sign } from 'node:crypto';
import type { JwtAuthorizationOptions } from '@modern-software/mcpack';

/** Synthetic issuer: no AWS account, real credentials or external requests. */
export function jwtFixture(resource: string) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048
  });
  const jwk = {
    ...publicKey.export({ format: 'jwk' }),
    kid: 'forge-test',
    alg: 'RS256',
    use: 'sig'
  };
  const host = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch(request) {
      return new URL(request.url).pathname === '/issuer/.well-known/jwks.json'
        ? Response.json({ keys: [jwk] })
        : new Response(null, { status: 404 });
    }
  });
  const issuer = `http://127.0.0.1:${host.port}/issuer`;
  const config: JwtAuthorizationOptions = {
    profile: 'cognito-m2m',
    issuer,
    jwksUri: `${issuer}/.well-known/jwks.json`,
    resource,
    clientIds: ['agent-a', 'agent-b'],
    requiredScopes: [`${resource}/invoke`],
    allowInsecureLoopback: true,
    clockToleranceSeconds: 0
  };
  return {
    config,
    close: () => host.stop(true),
    token(subject: string, overrides: Record<string, unknown> = {}) {
      const now = Math.floor(Date.now() / 1000);
      const encode = (value: unknown) =>
        Buffer.from(JSON.stringify(value)).toString('base64url');
      const input = `${encode({ alg: 'RS256', kid: 'forge-test', typ: 'JWT' })}.${encode(
        {
          iss: issuer,
          sub: subject,
          client_id: subject,
          token_use: 'access',
          scope: config.requiredScopes.join(' '),
          iat: now,
          exp: now + 300,
          ...overrides
        }
      )}`;
      return `${input}.${sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url')}`;
    }
  };
}

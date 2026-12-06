import { expect, test } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { jwtFixture } from '../helpers/jwt';
import {
  currentPrincipal,
  loadJwtConfiguration,
  protectedResourceMetadata,
  withMcpAuthentication,
  jwtStatus
} from '../../src/lib/server/mcp/auth';

test('JWT admission isolates concurrent calls and fails closed without leaking tokens', async () => {
  const root = await mkdtemp(join(tmpdir(), 'forge-jwt-'));
  const previous = process.env.FORGE_JWT_CONFIG;
  const resource = 'http://localhost:5173/mcp';
  const fixture = jwtFixture(resource);
  const config = join(root, 'jwt.json');
  const request = (token?: string) =>
    new Request(resource, {
      headers: token ? { authorization: `Bearer ${token}` } : {}
    });
  const invoke = (token?: string) =>
    withMcpAuthentication(request(token), async () => {
      await Bun.sleep(5);
      return Response.json({ principal: currentPrincipal() ?? null });
    });
  try {
    await writeFile(config, JSON.stringify(fixture.config));
    process.env.FORGE_JWT_CONFIG = config;
    expect(jwtStatus().mode).toBe('jwt');
    expect((await invoke()).status).toBe(401);
    const [a, b] = await Promise.all(
      ['agent-a', 'agent-b'].map(async (name) =>
        (await invoke(fixture.token(name))).json()
      )
    );
    expect(a.principal.subject).toBe('agent-a');
    expect(b.principal.subject).toBe('agent-b');
    expect(currentPrincipal()).toBeUndefined();
    for (const claims of [
      { exp: 1 },
      { iss: 'https://wrong.example/' },
      { aud: 'https://wrong.example/mcp' },
      { token_use: 'id' },
      { sub: 'human' }
    ]) {
      const token = fixture.token('agent-a', claims);
      const result = await invoke(token);
      expect(result.status).toBe(401);
      expect(await result.text()).not.toContain(token);
    }
    expect((await invoke(fixture.token('agent-a') + 'tampered')).status).toBe(
      401
    );
    expect((await invoke(fixture.token('not-allowed'))).status).toBe(401);
    expect(
      (await invoke(fixture.token('agent-a', { scope: 'wrong' }))).status
    ).toBe(403);
    const info = protectedResourceMetadata(
      new Request(
        'http://localhost:5173/.well-known/oauth-protected-resource/mcp'
      )
    );
    expect(await info.json()).toMatchObject({
      resource,
      authorization_servers: [fixture.config.issuer]
    });
    expect(
      (
        await withMcpAuthentication(
          new Request(resource, {
            headers: { origin: 'https://evil.example' }
          }),
          async () => Response.json({})
        )
      ).status
    ).toBe(403);
    fixture.close();
    const unavailable = join(root, 'fresh-authorizer.json');
    await writeFile(unavailable, JSON.stringify(fixture.config));
    process.env.FORGE_JWT_CONFIG = unavailable;
    expect((await invoke(fixture.token('agent-a'))).status).toBe(503);
    process.env.FORGE_JWT_CONFIG = join(root, 'missing.json');
    expect(jwtStatus().mode).toBe('invalid');
    expect((await invoke()).status).toBe(503);
    await writeFile(join(root, 'large.json'), ' '.repeat(65_537));
    expect(() => loadJwtConfiguration(join(root, 'large.json'))).toThrow();
    process.env.FORGE_JWT_CONFIG = '';
    expect((await invoke()).status).toBe(503);
    delete process.env.FORGE_JWT_CONFIG;
    expect(await (await invoke(fixture.token('agent-a'))).json()).toEqual({
      principal: null
    });
    expect(jwtStatus().mode).toBe('local');
  } finally {
    if (previous === undefined) delete process.env.FORGE_JWT_CONFIG;
    else process.env.FORGE_JWT_CONFIG = previous;
    fixture.close();
    await rm(root, { recursive: true, force: true });
  }
});

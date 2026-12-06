import { expect, test } from 'bun:test';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';
import {
  Client,
  StreamableHTTPClientTransport
} from '@modelcontextprotocol/client';
import { z } from 'zod';
import { installedMCPackCli } from '../../src/lib/server/mcpack/session';
import { createManifest, writeProject } from '../helpers/project';
import { getAvailablePort, waitForHttp } from '../helpers/network';
import { jwtFixture } from '../helpers/jwt';

test('verified identities reach Node/Python through Forge and a clean JWT export with Forge stopped', async () => {
  const root = await mkdtemp(join(tmpdir(), 'forge jwt export '));
  const project = join(root, 'project');
  const target = join(root, 'export');
  const oldDb = process.env.MCP_FORGE_DB_PATH;
  const oldJwt = process.env.FORGE_JWT_CONFIG;
  const port = await getAvailablePort();
  const base = `http://127.0.0.1:${port}`;
  const fixture = jwtFixture(`${base}/mcp`);
  const clients: Client[] = [];
  let host: ReturnType<typeof Bun.spawn> | undefined;
  let closed = false;
  const manifest = createManifest({ name: 'Synthetic JWT identity' });
  manifest.sources = [
    {
      id: 'identity',
      kind: 'native',
      enabled: true,
      manifest: 'native/mcpack.json'
    }
  ];
  writeProject(project, manifest);
  await cp(
    join(dirname(installedMCPackCli()), '../examples/identity-lab'),
    join(project, 'native'),
    { recursive: true }
  );
  // Even a visible JSON configuration inside the source must not enter export.
  const configPath = join(project, 'native', 'auth-config.json');
  await writeFile(configPath, JSON.stringify(fixture.config));
  await writeFile(
    join(project, 'native', 'cognito.env'),
    'CLIENT_SECRET=do-not-export-this'
  );
  process.env.FORGE_JWT_CONFIG = configPath;
  process.env.MCP_FORGE_DB_PATH = join(root, 'forge.db');
  const vite = await createServer({
    server: { port, host: '127.0.0.1', strictPort: true },
    logLevel: 'error'
  });
  const post = (path: string, body: object) =>
    fetch(`${base}/api/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    });
  const raw = (method: string, token?: string, rpcMethod = 'tools/list') =>
    fetch(`${base}/mcp`, {
      method,
      headers: {
        accept: 'application/json, text/event-stream',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(method === 'POST' ? { 'content-type': 'application/json' } : {})
      },
      ...(method === 'POST'
        ? { body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: rpcMethod }) }
        : {})
    });
  async function connect(subject: string) {
    const client = new Client({ name: 'forge-jwt-test', version: '1' });
    clients.push(client);
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
        requestInit: {
          headers: { authorization: `Bearer ${fixture.token(subject)}` }
        }
      })
    );
    return client;
  }
  async function check(client: Client, subject: string) {
    expect((await client.listTools()).tools).toHaveLength(2);
    for (const runtime of ['node', 'python']) {
      const result = await client.callTool({
        name: `whoami_${runtime}`,
        arguments: {},
        _meta: {
          principal: { subject: 'forged' },
          authorization: 'Bearer forged'
        }
      });
      expect(result.structuredContent).toMatchObject({
        runtime,
        principal: { subject, clientId: subject }
      });
      const resource = await client.readResource({
        uri: `identity://lab/${runtime}`
      });
      expect(
        JSON.parse((resource.contents[0] as { text: string }).text).principal
          .subject
      ).toBe(subject);
      const prompt = await client.getPrompt({ name: `identity_${runtime}` });
      expect(
        JSON.parse((prompt.messages[0].content as { text: string }).text)
          .principal.subject
      ).toBe(subject);
    }
    const invalid = await client
      .callTool({
        name: 'whoami_node',
        arguments: { principal: { subject: 'forged' } }
      })
      .then(
        (result) => result.isError === true,
        () => true
      );
    expect(invalid).toBe(true);
    await expect(
      client.request(
        {
          method: 'forge/invoke',
          params: {
            kind: 'tool',
            name: 'whoami_node',
            principal: { subject: 'forged' }
          }
        },
        z.record(z.string(), z.unknown())
      )
    ).rejects.toThrow();
  }
  async function closeForge() {
    await Promise.all(clients.splice(0).map((client) => client.close()));
    await post('projects/close', {});
    (await vite.ssrLoadModule('/src/lib/server/database.ts')).closeDatabase();
    await vite.close();
    closed = true;
  }
  try {
    await vite.listen();
    // Authentication precedes even the no-active-project response.
    expect((await raw('GET')).status).toBe(401);
    const metadata = await fetch(
      `${base}/.well-known/oauth-protected-resource/mcp`
    );
    expect(metadata.status).toBe(200);
    expect(await metadata.json()).toMatchObject({
      resource: fixture.config.resource
    });
    expect((await post('projects/open', { folderPath: project })).status).toBe(
      200
    );
    expect(await (await fetch(`${base}/project`)).text()).toContain(
      'JWT access tokens required'
    );
    for (const method of ['GET', 'POST', 'DELETE'])
      expect((await raw(method)).status).toBe(401);
    expect(
      (await raw('POST', fixture.token('agent-a', { scope: 'wrong' }))).status
    ).toBe(403);
    expect(
      (await raw('POST', fixture.token('agent-a', { exp: 1 }))).status
    ).toBe(401);
    const unsupported = structuredClone(manifest);
    unsupported.sources!.push({
      id: 'remote',
      kind: 'external',
      enabled: true,
      url: 'https://example.com/mcp'
    });
    await writeFile(
      join(project, 'forge.project.json'),
      JSON.stringify(unsupported)
    );
    const refused = await raw('POST', fixture.token('agent-a'));
    expect(refused.status).toBe(503);
    expect(await refused.json()).toMatchObject({
      error: 'jwt_requires_native_sources'
    });
    await writeFile(
      join(project, 'forge.project.json'),
      JSON.stringify(manifest)
    );
    const [a, b] = await Promise.all(['agent-a', 'agent-b'].map(connect));
    await Promise.all([
      check(a, 'agent-a'),
      check(b, 'agent-b'),
      check(a, 'agent-a')
    ]);
    const { projectSources } = await vite.ssrLoadModule(
      '/src/lib/server/sources/manager.ts'
    );
    const snapshot = projectSources.snapshot();
    await expect(
      projectSources.invoke(
        manifest.project.id,
        snapshot.generation,
        'identity',
        {
          kind: 'tool',
          name: 'whoami_node',
          arguments: {}
        }
      )
    ).rejects.toThrow('trusted principal');

    const { previewExport, exportPack } = await vite.ssrLoadModule(
      '/src/lib/server/deployment/native-export.ts'
    );
    const preview = await previewExport(project, manifest, 'identity');
    expect(
      preview.files.map((file: { path: string }) => file.path)
    ).not.toContain('auth-config.json');
    expect(
      preview.files.map((file: { path: string }) => file.path)
    ).not.toContain('cognito.env');
    const archive = new Bun.Archive(
      await exportPack(project, manifest, 'identity', preview.revision, [])
    );
    await mkdir(target);
    await archive.extract(target);
    const packageJson = JSON.parse(
      await readFile(join(target, 'package.json'), 'utf8')
    );
    expect(packageJson.dependencies['@modern-software/mcpack']).toBe('0.10.0');
    expect(packageJson.scripts.start).toContain('--jwt-config jwt.json');
    expect(packageJson.scripts['start:stdio']).toBeUndefined();
    await closeForge();
    await rm(project, { recursive: true, force: true });
    // Install exclusively the export's locked runtime, not Forge's node_modules.
    if (process.platform === 'win32')
      execFileSync('cmd.exe', ['/d', '/c', 'npm', 'ci', '--ignore-scripts'], {
        cwd: target,
        stdio: 'pipe'
      });
    else
      execFileSync('npm', ['ci', '--ignore-scripts'], {
        cwd: target,
        stdio: 'pipe'
      });
    const args = [
      Bun.which('node')!,
      join(target, 'node_modules/@modern-software/mcpack/dist/cli.js'),
      'serve',
      'pack/mcpack.json',
      '--transport',
      'http',
      '--jwt-config',
      'jwt.json',
      '--host',
      '127.0.0.1',
      '--port',
      String(port)
    ];
    const missing = Bun.spawn(args, {
      cwd: target,
      stdout: 'ignore',
      stderr: 'pipe'
    });
    expect(await missing.exited).not.toBe(0);
    await writeFile(join(target, 'jwt.json'), JSON.stringify(fixture.config));
    host = Bun.spawn(args, { cwd: target, stdout: 'ignore', stderr: 'pipe' });
    await waitForHttp(`${base}/healthz`);
    expect((await raw('POST')).status).toBe(401);
    const [exportA, exportB] = await Promise.all(
      ['agent-a', 'agent-b'].map(connect)
    );
    await Promise.all([check(exportA, 'agent-a'), check(exportB, 'agent-b')]);
  } finally {
    await Promise.all(
      clients.splice(0).map((client) => client.close().catch(() => {}))
    );
    host?.kill();
    if (host) await host.exited;
    if (!closed) await closeForge();
    fixture.close();
    if (oldDb === undefined) delete process.env.MCP_FORGE_DB_PATH;
    else process.env.MCP_FORGE_DB_PATH = oldDb;
    if (oldJwt === undefined) delete process.env.FORGE_JWT_CONFIG;
    else process.env.FORGE_JWT_CONFIG = oldJwt;
    await rm(root, { recursive: true, force: true });
  }
}, 120_000);

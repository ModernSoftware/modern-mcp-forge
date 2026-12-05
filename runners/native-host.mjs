import { z } from 'zod';
// Private, parent-owned stdio channel. Never expose forge/invoke on HTTP.
// Node owns MCPack and its workers; Forge's Bun process owns authentication.
import { dirname, join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { ProtocolError } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';

const [cli, manifest, identityMode] = process.argv.slice(2);

let runtime;
let host;
let stopping;
async function close() {
  await host?.close();
  await runtime?.close();
  process.stdin.pause();
}
const stop = () => {
  stopping ??= close().catch(() => {
    process.exitCode = 1;
  });
};

try {
  const metadata = JSON.parse(
    await readFile(join(dirname(cli), '../package.json'), 'utf8')
  );
  const version = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(
    metadata.version ?? ''
  );
  if (
    metadata.name !== '@modern-software/mcpack' ||
    !version ||
    (Number(version[1]) === 0 && Number(version[2]) < 10)
  ) {
    throw new Error(
      'Forge requires MCPack 0.10.0 or newer. Unset or update FORGE_MCPACK_CLI.'
    );
  }
  // Old overrides must not silently ignore the principal/requirePrincipal contract.
  const { MCPackRuntime, MCPackError, createMcpServer } = await import(
    pathToFileURL(join(dirname(cli), 'index.js')).href
  );
  runtime = await MCPackRuntime.load(manifest, {
    requirePrincipal: identityMode === 'require-principal',
    diagnostic: (id, stream, text) =>
      process.stderr.write(`[${id}:${stream}] ${text}`)
  });
  await runtime.start();
  host = serveStdio(() => {
    const server = createMcpServer(runtime);
    server.setRequestHandler(
      'forge/invoke',
      {
        params: z
          .object({
            kind: z.enum(['tool', 'resource', 'prompt']),
            name: z.string().min(1),
            arguments: z.record(z.string(), z.unknown()).optional(),
            principal: z.unknown().optional()
          })
          .strict()
      },
      async (params, context) => {
        if (
          !params ||
          !['tool', 'resource', 'prompt'].includes(params.kind) ||
          typeof params.name !== 'string' ||
          !params.name ||
          Object.keys(params).some(
            (key) => !['kind', 'name', 'arguments', 'principal'].includes(key)
          )
        ) {
          throw new ProtocolError(-32602, 'Invalid private invocation');
        }
        try {
          const signal = context.mcpReq.signal;
          if (params.kind === 'tool')
            return await runtime.callTool(
              params.name,
              params.arguments ?? {},
              signal,
              params.principal
            );
          if (params.kind === 'resource')
            return await runtime.readResource(
              params.name,
              signal,
              params.principal
            );
          return await runtime.getPrompt(
            params.name,
            params.arguments ?? {},
            signal,
            params.principal
          );
        } catch (error) {
          if (error instanceof MCPackError) {
            throw new ProtocolError(
              ['INVALID_ARGUMENTS', 'NOT_FOUND'].includes(error.code)
                ? -32602
                : -32603,
              error.message,
              { mcpackCode: error.code }
            );
          }
          throw new ProtocolError(-32603, 'Internal MCPack error');
        }
      }
    );
    return server;
  });
  process.stdin.once('end', stop);
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Native host failed to initialize'}\n`
  );
  await close();
  process.exitCode = 1;
}

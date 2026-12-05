// Uses only the published MCPack fixtures. Generates synthetic, local files.
import { cp, mkdir, writeFile, access } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const target = resolve('.forge-jwt-lab');
try {
  await access(target);
  throw new Error(
    'The .forge-jwt-lab folder already exists. Reuse it or move it before preparing a new lab.'
  );
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const installed = dirname(
  dirname(fileURLToPath(import.meta.resolve('@modern-software/mcpack')))
);
await mkdir(join(target, 'project'), { recursive: true });
await cp(
  join(installed, 'examples/identity-lab'),
  join(target, 'project/native'),
  { recursive: true }
);
const json = (value) => JSON.stringify(value, null, 2) + '\n';
await writeFile(
  join(target, 'project/forge.project.json'),
  json({
    schemaVersion: 1,
    project: { id: randomUUID(), name: 'JWT identity lab — synthetic' },
    server: {
      name: 'forge-jwt-identity-lab',
      version: '1.0.0',
      instructions: 'Synthetic machine identity tests only.'
    },
    tools: [],
    resources: [],
    prompts: [],
    sources: [
      {
        id: 'identity',
        kind: 'native',
        enabled: true,
        manifest: 'native/mcpack.json'
      }
    ]
  })
);
await writeFile(
  join(target, 'jwt.json'),
  json({
    profile: 'cognito-m2m',
    issuer: 'http://localhost:5181/issuer',
    jwksUri: 'http://localhost:5181/issuer/.well-known/jwks.json',
    resource: 'http://localhost:5180/mcp',
    clientIds: ['agent-a', 'agent-b'],
    requiredScopes: ['http://localhost:5180/mcp/invoke'],
    allowInsecureLoopback: true,
    clockToleranceSeconds: 0
  })
);
console.log(
  `Prepared ${target}. Follow docs/jwt-authentication.md; no cloud resources were created.`
);

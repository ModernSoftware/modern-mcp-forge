import { jwtRequired, jwtStatus } from '../mcp/auth';
import {
  capabilityKey,
  capabilityKinds,
  exportContents
} from '../../deployment/selection';
import { createHash } from 'node:crypto';
import {
  closeSync,
  constants,
  fstatSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { loadProject } from '@modern-software/mcpack';
import { containedFile } from '../sources/authoring';
import type { ForgeProjectManifest } from '../project/schema';
import type { ProjectSource } from '../sources/schema';
import { resolveDatabasePath } from '../database';
import { NativeProjectError } from '../mcpack/session';
import hostPackage from './template/package.json';
import hostLock from './template/package-lock.json';
import { localImportScanner } from './local-imports';

const maxBytes = 32 * 1024 * 1024;
const maxEntries = 2048;
const slash = (path: string) => path.split(sep).join('/');
const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
const dependencies =
  /^(?:package(?:-lock)?\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|requirements[^/]*\.txt|pyproject\.toml|uv\.lock|poetry\.lock)$/i;
const excluded =
  /^(?:node_modules|venv|__pycache__|coverage|forge\.(?:project|cases)\.json|forge\.db|id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?)$|\.(?:env|pem|pfx|p12|key|pyc|tgz|zip)$|-(?:shm|wal|journal)$|\.env\./i;
type NativeSource = Extract<ProjectSource, { kind: 'native' }>;

export function exportSources(project: ForgeProjectManifest) {
  return (project.sources ?? []).filter(
    (s): s is NativeSource => s.kind === 'native' && s.enabled
  );
}

// Compare source paths in the same namespace. Windows temp directories can have
// a short (8.3) alias, and drive-letter casing differs between filesystem APIs.
function pathKey(path: string) {
  const normalized = resolve(path);
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized;
}

function candidates(folder: string, blocked: Set<string>) {
  const excludedPaths = new Set([...blocked].map(pathKey));
  const result = new Map<string, { size: number; mtime: number }>();
  let visited = 0;
  function walk(dir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const name = entry.name;
      const path = join(dir, name);
      if (
        name.startsWith('.') ||
        /[\\:\x00-\x1f]/.test(name) ||
        excluded.test(name) ||
        excludedPaths.has(pathKey(path))
      )
        continue;
      if (++visited > maxEntries)
        throw new NativeProjectError(
          'Source folder has too many entries. Place this pack in a dedicated folder (up to 2048 entries).'
        );
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) {
        const info = statSync(path);
        result.set(slash(relative(folder, path)), {
          size: info.size,
          mtime: info.mtimeMs
        });
      }
    }
  }
  walk(folder);
  return result;
}

async function prepare(
  root: string,
  project: ForgeProjectManifest,
  id: string
) {
  const source = exportSources(project).find((s) => s.id === id);
  if (!source) throw new NativeProjectError('Choose an enabled native source.');
  root = realpathSync.native(root);
  const filename = containedFile(root, source.manifest);
  if (statSync(filename).size > 2 * 1024 * 1024)
    throw new NativeProjectError('Native manifest exceeds 2 MiB.');
  const { manifest, root: packRoot } = await loadProject(filename);
  const folder = realpathSync.native(packRoot);
  const used = new Set<string>();
  for (const kind of capabilityKinds) {
    const hidden = new Set(
      source.disabledCapabilities
        ?.filter((c) => c.kind === kind)
        .map((c) => c.name)
    );
    // Preserve the per-kind types of each manifest list.
    for (let i = manifest[kind].length - 1; i >= 0; i--) {
      const item = manifest[kind][i];
      if (hidden.has(item.name)) manifest[kind].splice(i, 1);
      else used.add(item.worker);
    }
  }
  if (!used.size)
    throw new NativeProjectError(
      'Enable at least one native tool, resource or prompt before exporting.'
    );
  const workers = [];
  for (const [id, worker] of Object.entries(manifest.workers)) {
    if (!used.has(id)) {
      delete manifest.workers[id];
      continue;
    }
    worker.module = slash(relative(folder, realpathSync.native(worker.module)));
    worker.inheritEnv = [
      ...new Set([...worker.inheritEnv, ...Object.keys(worker.env)])
    ];
    worker.env = {};
    workers.push({
      id,
      module: worker.module,
      runtime: worker.runtime,
      imports: [] as string[],
      warnings: [] as string[],
      errors: [] as string[],
      environment: worker.inheritEnv,
      assets: Object.values(worker.config)
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.replace(/^\.\//, ''))
    });
    // Let MCPack choose the target platform's Python interpreter. A local venv path is not portable.
    if (
      worker.runtime === 'python' &&
      (/[\\/]/.test(worker.executable) ||
        ['python', 'python3'].includes(worker.executable))
    ) {
      Reflect.deleteProperty(worker, 'executable');
    }
  }
  const blocked = new Set([
    realpathSync.native(filename),
    join(folder, 'mcpack.json'),
    join(root, 'bridges')
  ]);
  blocked.add(resolveDatabasePath());
  if (process.env.FORGE_JWT_CONFIG) {
    const path = resolve(process.env.FORGE_JWT_CONFIG);
    blocked.add(path);
    try {
      blocked.add(realpathSync.native(path));
    } catch {
      /* Missing config remains excluded. */
    }
  }
  for (const file of [
    ...project.tools.map((t) => t.entrypoint),
    ...project.resources.map((r) => r.source),
    ...project.prompts.map((p) => p.template)
  ]) {
    blocked.add(resolve(root, file.replaceAll('\\', '/')));
  }
  for (const s of project.sources ?? []) {
    if (s.id === id || s.kind === 'external') continue;
    const path = resolve(
      root,
      (s.kind === 'native' ? s.manifest : s.entrypoint).replaceAll('\\', '/')
    );
    blocked.add(path);
    if (relative(dirname(path), folder) && relative(dirname(path), root))
      blocked.add(dirname(path));
    if (s.kind === 'bridge' && s.cwd && !s.checkoutEnv) {
      const cwd = resolve(root, s.cwd.replaceAll('\\', '/'));
      if (relative(cwd, folder)) blocked.add(cwd);
    }
  }
  const inventory = candidates(folder, blocked);
  let inspectedBytes = 0;
  const scanImports = localImportScanner(
    folder,
    new Set(inventory.keys()),
    (path) => {
      const file = inventory.get(path)!;
      if ((inspectedBytes += file.size) > maxBytes)
        throw new NativeProjectError(
          'JavaScript sources exceed the 32 MiB inspection limit.'
        );
      return readExportFile(folder, { path, ...file }).toString('utf8');
    }
  );
  for (const worker of workers) {
    worker.assets = worker.assets.filter((name) => inventory.has(name));
    if (!inventory.has(worker.module))
      throw new NativeProjectError(
        'A required worker module is outside the exportable files: ' +
          worker.module
      );
    if (worker.runtime === 'node')
      Object.assign(worker, scanImports(worker.module));
    else
      worker.warnings.push(
        `${worker.module}: select local Python helpers and data files manually.`
      );
  }
  const files = [...inventory]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([path, info]) => ({
      path,
      size: info.size,
      dependency: dependencies.test(path)
    }));
  const revision = createHash('sha256')
    .update(json(manifest))
    .update(json(workers))
    .update(json(files.map((f) => [f.path, inventory.get(f.path)])))
    .digest('hex');
  const preview = {
    revision,
    files,
    workers,
    capabilities: capabilityKinds.flatMap((kind) =>
      manifest[kind].map(({ name, worker, description }) => ({
        kind,
        name,
        worker,
        description
      }))
    )
  };
  return { folder, manifest, preview };
}

export async function previewExport(
  root: string,
  project: ForgeProjectManifest,
  id: string
) {
  return (await prepare(root, project, id)).preview;
}

export async function exportPack(
  root: string,
  project: ForgeProjectManifest,
  id: string,
  revision: string,
  extras: string[],
  capabilities?: string[]
) {
  const { folder, manifest, preview } = await prepare(root, project, id);
  if (preview.revision !== revision)
    throw new NativeProjectError(
      'The source changed. Refresh the preview and review the export again.',
      409
    );
  const available = new Set(preview.capabilities.map(capabilityKey));
  const selected = new Set(capabilities ?? available);
  if (!selected.size)
    throw new NativeProjectError('Select at least one capability to export.');
  for (const key of selected)
    if (!available.has(key))
      throw new NativeProjectError(
        'Select only enabled capabilities from this source.'
      );
  const contents = exportContents(preview, [...selected]);
  if (contents.errors.length)
    throw new NativeProjectError(contents.errors.join('\n'));
  for (const kind of capabilityKinds) {
    for (let i = manifest[kind].length - 1; i >= 0; i--) {
      if (!selected.has(capabilityKey({ kind, ...manifest[kind][i] })))
        manifest[kind].splice(i, 1);
    }
  }
  for (const worker of Object.keys(manifest.workers)) {
    if (!contents.workers.has(worker)) delete manifest.workers[worker];
  }
  const files = new Set([...contents.required, ...extras]);
  const inventory = new Map(preview.files.map((f) => [f.path, f]));
  let bytes = 0;
  const entries: Record<string, string | Uint8Array<ArrayBuffer>> = {
    'package.json': json(exportHostPackage()),
    'jwt.example.json': json({
      profile: 'access-token',
      issuer: 'https://issuer.example.com/',
      jwksUri: 'https://issuer.example.com/.well-known/jwks.json',
      resource: 'https://mcp.example.com/mcp',
      requiredScopes: ['mcp:invoke']
    }),
    'package-lock.json': json(hostLock),
    'pack/mcpack.json': json(manifest)
  };
  for (const path of files) {
    const file = inventory.get(path);
    if (!file)
      throw new NativeProjectError(
        'A selected file is outside this native source.'
      );
    if ((bytes += file.size) > maxBytes)
      throw new NativeProjectError(
        'The selected files exceed the 32 MiB export limit.'
      );
    entries['pack/' + path] = readExportFile(folder, file);
  }
  entries['README.md'] = deploymentGuide(id, files, contents.environment);
  return new Bun.Archive(entries, { compress: 'gzip' }).blob();
}

function readExportFile(folder: string, file: { path: string; size: number }) {
  const full = containedFile(folder, file.path);
  if (relative(realpathSync.native(full), join(folder, file.path)))
    throw new NativeProjectError(
      'A selected path changed. Review the export again.',
      409
    );
  const descriptor = openSync(
    full,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)
  );
  try {
    const info = fstatSync(descriptor);
    if (!info.isFile() || info.size !== file.size)
      throw new NativeProjectError(
        'A selected file changed. Review the export again.',
        409
      );
    return readFileSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
}

function exportHostPackage() {
  if (jwtStatus().mode === 'invalid')
    throw new NativeProjectError(
      'Fix FORGE_JWT_CONFIG and restart Forge before exporting.'
    );
  const result = structuredClone(hostPackage);
  if (jwtRequired()) {
    result.scripts.start = result.scripts['start:jwt'];
    // No accidental anonymous stdio fallback from a protected export.
    delete (result.scripts as Record<string, string>)['start:stdio'];
  }
  return result;
}

function deploymentGuide(id: string, files: Set<string>, env: string[]) {
  const lines = [
    '# Deploy ' + id,
    '',
    'Extract the archive into an empty directory. Run these commands from that directory with Node.js 22 or newer. Install Python 3 if the pack uses Python workers.',
    '',
    '```sh',
    'npm ci',
    '```',
    '',
    'The root lockfile installs the MCPack host. The pack/ folder contains the worker code, assets and dependency files you selected.'
  ];
  if (files.has('package-lock.json') || files.has('npm-shrinkwrap.json'))
    lines.push('', '```sh', 'npm ci --prefix pack', '```');
  else if (files.has('package.json'))
    lines.push(
      '',
      'Install the worker package with its package manager inside pack/. For an npm project run npm install --prefix pack.'
    );
  if (files.has('requirements.txt'))
    lines.push(
      '',
      'In the deployment Python environment, run python -m pip install -r pack/requirements.txt.'
    );
  if (files.has('pyproject.toml'))
    lines.push(
      '',
      'Install the Python project in pack/ using its declared package manager. Activate that environment before starting the server.'
    );
  lines.push(
    '',
    'Set any required worker environment variables in the service environment. The manifest lists the variables each worker inherits. Local Python interpreter paths use the deployment Python on PATH.'
  );
  if (env.length) lines.push('', ...env.map((key) => '- ' + key));
  lines.push(
    '',
    'Validate the manifest and start the HTTP endpoint on http://127.0.0.1:3000/mcp.',
    '',
    '```sh',
    'npm run validate',
    'npm start',
    '```',
    '',
    'JWT access-token validation is available with npm run start:jwt. Copy jwt.example.json to jwt.json and configure the target issuer, trusted JWKS URL, MCP resource URL and required scopes. Do not place client secrets or access tokens in this file or the pack. The example contains placeholders, not working credentials.',
    '',
    jwtRequired()
      ? 'This archive was exported with JWT mode enabled. npm start REQUIRES jwt.json and fails closed without valid configuration. Forge configuration and credentials were not copied. Configure the deployment before starting.'
      : 'npm start is anonymous local development. Use start:jwt for authenticated HTTP and keep anonymous development on loopback. start:stdio is local process access and does not supply a principal.',
    '',
    'For Cognito client credentials use profile cognito-m2m, configure clientIds, and require a resource-specific custom scope such as https://mcp.example.com/mcp/invoke. The machine principal is the app client, not a human customer. In Cognito, also enable the custom scope for the app client.',
    '',
    'For local JWT tests, use resource http://localhost:3000/mcp and allowInsecureLoopback: true; then run npm run start:jwt -- --host localhost. Match the resource and scope in the token and configuration.',
    '',
    'For a network deployment, terminate TLS at your reverse proxy and set the public hostname allowlist. Do not combine --jwt-config with --token-env.',
    '',
    '```sh',
    'npm run start:jwt -- --host 0.0.0.0 --port 3000 --allow-host mcp.example.com',
    '```',
    '',
    'Send Authorization: Bearer <access-token> from the MCP client on every request. Obtain it from your IdP; the LLM does not generate tokens. Node handlers receive call.principal and Python handlers receive call["principal"]. Handlers remain responsible for authorization and data ownership.',
    '',
    'Without a bearer token, /mcp must return 401. Read /.well-known/oauth-protected-resource/mcp to check public authorization metadata. Check valid, expired, wrong-scope and wrong-issuer tokens, and concurrent identities through tools, resources and prompts before deployment.',
    ''
  );
  return lines.join('\n');
}

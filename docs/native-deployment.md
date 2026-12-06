# Deploy a native MCPack source

In **Workspace → Export native pack**, choose an enabled native source. MCPack 0.10.0 serves one manifest per process. A project with several native sources offers a separate download for each. The workspace filters, search, view and expanded source groups are remembered per project for the current browser tab, including after a refresh. They are independent of the export selection.

1. Under **Capabilities to include**, choose the tools, static resources and prompts you want clients to discover. All enabled capabilities start selected. The selection applies only to this download.
2. Review the expanded **Review deployment files** section. Forge includes worker modules, root dependency manifests and lockfiles, files named directly in worker configuration, and recursively discovered local JavaScript imports. Under **Additional files**, select Python helpers, CommonJS `require()` dependencies, computed imports and data files your code reads. Including a file cannot enable a tool. Review application code and configuration for secrets.
3. Download the archive and extract it into an empty directory. The root contains the pinned MCPack host package, npm lockfile and a README. The pack's rewritten manifest, original module layout, selected files and dependency declarations live under `pack/`. Project and source files on disk stay unchanged.

## Run the compatibility lab export

Choose **order-desk** from the compatibility lab. Select both tools for the walkthrough below. To deploy shipping alone, select only `estimate_delivery`. The archive then contains `shipping.py` and the package files, and the deployed server lists one tool. With Node.js 24 and Python 3 available, run the following from the extracted directory.

```sh
npm ci
npm ci --prefix pack
npm run validate
npm start
```

Connect Inspector over Streamable HTTP to `http://127.0.0.1:3000/mcp`. Run `get_quote_by_sku` with `{"sku":"ACT-42","quantity":3,"tier":"premium"}` for USD 59.93. Run `estimate_delivery` with `{"orderedAtLocal":"2026-10-30T16:00","service":"express","parcels":[{"kg":2}]}` for delivery on November 4. A stdio client can launch `npm run --silent start:stdio` in the extracted directory.

## Local JavaScript helpers

For a Node worker that imports `./services/customer-service.mjs`, the archive
automatically contains `pack/services/customer-service.mjs`. Relative imports
inside that helper are followed too. The original directory layout is preserved;
there is no bundling, source rewriting or execution during dependency discovery.

Discovery supports JavaScript ESM `import`, `export ... from`, `export * from`
and `import('./literal-path.mjs')`. Paths resolve relative to the importing file,
with explicit filenames and extensions. Imported JSON/assets and nested
`package.json` scopes are included. Bare package imports such as `pg` remain
dependencies to install with the pack's package manager; installed modules are
never copied. Only dependencies reachable from selected workers are automatic.

A missing, excluded or out-of-folder relative import prevents that worker's
export and is shown above the file list. Fix the import/file, then refresh the
preview. Imports cannot bypass hidden-file, symlink or source-boundary exclusions.

Computed imports, aliases, absolute imports and `require()` are not resolved;
Forge shows review messages when it encounters them. A JavaScript parse failure
also produces a review message. Python helpers and files loaded with filesystem
APIs need manual selection, as do dependencies of manually selected extra files.
This is source discovery, not a complete dependency analyzer. Review the list and
test the archive in an empty directory with Forge stopped. Nested packages may
need their own dependency installation.

## Deployment settings

The archive includes an explicit `start:jwt` command and a placeholder
`jwt.example.json`. Copy it to `jwt.json` and configure your target issuer, JWKS,
resource URL and required scopes. See the [JWT workshop](jwt-authentication.md).
For Cognito M2M, use the `cognito-m2m` profile, allowed client IDs and a
resource-specific custom scope enabled for the app client.

An export made while `FORGE_JWT_CONFIG` is set keeps JWT authentication required
by its default `npm start`; missing configuration prevents startup. The active
Forge configuration is not copied. Such an export omits `start:stdio` to avoid an
accidental anonymous fallback. Without Forge JWT mode, the basic compatibility
walkthrough above remains anonymous and local; use `start:jwt` for authenticated HTTP.

Run under your process manager with TLS at your reverse proxy and a public
hostname allowlist:

```sh
npm run start:jwt -- --host 0.0.0.0 --port 3000 --allow-host mcp.example.com
```

Clients obtain access tokens from their IdP and send the Authorization bearer
header on every request. Configure browser origins with `--allow-origin` if
needed. A shared service token remains a separate MCPack mode; it does not supply
per-caller identity and cannot be combined with `--jwt-config`.

The generated README lists worker environment-variable names. Worker `env`
literals become `inheritEnv` references; supply values on the deployment host.
Custom worker configuration and selected files remain application content: review
them for secrets. Install Python dependencies in the deployment environment;
machine-specific interpreter paths use the target platform's default Python.

## Export boundaries

- Disabling a capability removes its binding from the exported manifest. Workers with no remaining bindings are omitted. Code shared by multiple handlers remains in its original module.
- Bridge connections, remote descriptors, Forge settings, installed dependencies, hidden files, private-key files and symlinks are excluded. Review the file list if source and application directories overlap. The selection is limited to regular files inside the pack directory, 32 MiB combined, with up to 2,048 entries scanned.
- Deployment of external sources behind the same endpoint is tracked in [issue #23](https://github.com/ModernSoftware/modern-mcp-forge/issues/23). The proposed gateway reads the production URL and bearer token from separate environment variables. The current export serves native capabilities.


## Rehearsal acceptance

Run the archive outside the original project and stop Forge while testing it.
Verify the chosen catalog, each selected capability type, a business failure and
required environment values. Do not copy `node_modules` or a host virtual
environment to another platform. The archive's MCPack dependency remains 0.10.0;
its application package version is independent of Forge 0.10.0.

The basic host requires Node 22+, but application code can require a newer
runtime (the compatibility lab uses Node 24). Python must be installed on the
deployment host for Python workers. The export is not a container or a dependency
installer. Use the generated README and review [security boundaries](security.md).

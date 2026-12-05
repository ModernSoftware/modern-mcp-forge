# JWT authentication and trusted identity

Forge uses published MCPack **0.10.0** to validate JWT access tokens and propagate
verified identity to native Node and Python handlers. Enable it with the
process-level `FORGE_JWT_CONFIG` variable, pointing to a JSON configuration file.
The JSON format is the same as MCPack's `--jwt-config` option. Restart Forge after
configuration or environment changes. Missing, empty or invalid configuration
blocks MCP requests; it never falls back to anonymous access.

This protects `/mcp`, including discovery, tools, resources, prompts and all HTTP
methods. The authoring UI remains a trusted local developer tool: **keep Forge on
loopback**. Use the exported MCPack server for public deployment.

## Local workshop: two machines, no AWS

Requires Node **22.17+**, Bun from `packageManager`, and Python **3.11+** on PATH.
Stop any existing MCPack lab server on port 5180. Run from the Forge repository:

```sh
bun install --frozen-lockfile
node examples/jwt-identity/prepare.mjs
```

The preparer creates `.forge-jwt-lab/project` and `.forge-jwt-lab/jwt.json`, using
the identity example shipped in the installed npm package. It refuses to
overwrite an existing lab. All identities and client secrets are synthetic.

In terminal 1, start only the local issuer:

```sh
node examples/jwt-identity/issuer.mjs
```

In terminal 2, start Forge. Git Bash/bash:

```sh
export FORGE_JWT_CONFIG="$PWD/.forge-jwt-lab/jwt.json"
bun run dev -- --host localhost --port 5180 --strictPort
```

PowerShell equivalent:

```powershell
$env:FORGE_JWT_CONFIG = Join-Path $PWD '.forge-jwt-lab/jwt.json'
bun run dev -- --host localhost --port 5180 --strictPort
```

Visit `http://localhost:5180`, choose **Projects → Open project**, and select the
generated `.forge-jwt-lab/project` folder. Configuration must show **JWT access
tokens required**. Both workers must be ready. The local Test buttons have no
authenticated identity; use the external probe below for authenticated calls.
Setting a customer number, arguments or `_meta.principal` does not sign you in.

In terminal 3:

```sh
node node_modules/@modern-software/mcpack/examples/jwt-lab/probe.mjs agent-a
node node_modules/@modern-software/mcpack/examples/jwt-lab/probe.mjs agent-b
node node_modules/@modern-software/mcpack/examples/jwt-lab/probe.mjs both
curl -i http://localhost:5180/mcp
curl -i http://localhost:5180/.well-known/oauth-protected-resource/mcp
```

Expected results:

| Check | Expected |
| --- | --- |
| Each probe | PASS for Node/Python tools, resources and prompts |
| `both` | Each client sees its own identity, even with concurrent calls |
| Short token lifetime | Probe obtains a fresh token automatically |
| Wrong client credentials/scope | Rejected by the synthetic issuer |
| `/mcp` without bearer token | 401 plus a `WWW-Authenticate` metadata challenge |
| Protected-resource metadata | 200 with the configured resource, issuer and scope |

The probe never prints access tokens. Its short renewal wait is intentional.
For invalid signatures, expired tokens, wrong issuer/audience/token type, unknown
clients, scope denial, spoofed identity and a clean exported-server rehearsal:

```sh
bun run test:jwt
```

These automated tests use temporary keys and local servers, install the exported
package with `npm ci`, stop Forge, and verify both identities again. They require
registry access but no cloud credentials, account or paid inference.

## Repeat with your Cognito M2M pool

Use the same working pool and app client from the MCPack workshop. Keep Forge on
5180 to reuse the resource `http://localhost:5180/mcp` and custom scope
`http://localhost:5180/mcp/invoke`. Configure the app client's **Login pages** to
allow **Client credentials** and that custom scope; creating a resource server
alone does not enable it for the app client.

Copy your MCPack Cognito validator JSON into a local ignored folder. It contains
the issuer, JWKS URI, allowed client IDs, required scope and
`allowInsecureLoopback: true`, with profile `cognito-m2m`. Point
`FORGE_JWT_CONFIG` at its absolute path and restart Forge. Keep the generated
identity project open. The synthetic issuer is no longer needed.

Keep the six `MCPACK_*` client variables in your private Cognito env file, exactly
as in the successful MCPack test. The client secret belongs only to the consuming
client; Forge only needs public validator configuration. Run:

```sh
node --env-file=/absolute/path/to/cognito.env node_modules/@modern-software/mcpack/examples/jwt-lab/probe.mjs live
```

Use `C:/...` paths in Git Bash on Windows. Expected: PASS for both runtimes,
resources and prompts. The subject/client ID will identify the **machine app
client**, not Ana, Luis or any human customer. Customer login/delegation and the
subject-to-customer mapping remain application work for the gas demo.

An agent's application obtains an access token using OAuth client credentials,
caches it, renews it when needed and attaches it to MCP HTTP requests. The LLM
does not generate a token. Browser login and federation are separate flows.

## Handler contract and boundaries

Node handlers read `call.principal`; Python handlers read `call['principal']`.
The verified snapshot contains `issuer`, `subject`, optional `clientId`, and
`scopes`. No raw token is forwarded to workers. Application handlers must still
enforce ownership and operation-specific permissions.

Forge verifies each HTTP request before the SDK constructs its server. That
server captures the immutable principal; a private parent-owned stdio call passes
it to MCPack. Queued/concurrent calls never select identity through a shared
environment variable. Public tool arguments, headers other than the verified
bearer token and `_meta` cannot set identity. The private `forge/invoke` method is
not registered on public HTTP. Native runtimes in JWT mode require a principal,
so direct workbench tests cannot silently bypass authenticated handler calls.

JWT mode requires a project with **only enabled native sources**. Disable classic
definitions, bridges and external sources in the identity project. Forge does not
delegate incoming tokens or claim trusted identity support for those adapters.
Their existing local development modes continue to work without JWT mode.

Authenticated tool inputs/results are not persisted in Forge execution history.
Handlers can still write sensitive values to their own outputs or stderr; never
log credentials. Configuration shows only public issuer/resource/scope settings.

## Export and return to anonymous local development

An export made while JWT mode is enabled keeps `npm start` protected with
`--jwt-config jwt.json`. It intentionally has no anonymous `start:stdio` shortcut.
Provide a target-specific `jwt.json`; the active Forge configuration, env files,
private keys and tokens are not copied. The archive includes `jwt.example.json`
with placeholders and a deployment README. A missing config must prevent startup.
See [native deployment](native-deployment.md) for TLS and host restrictions.

To return Forge to anonymous local work, stop it, unset `FORGE_JWT_CONFIG`, and
restart. Bash: `unset FORGE_JWT_CONFIG`; PowerShell:
`Remove-Item Env:FORGE_JWT_CONFIG`. Anonymous calls carry no trusted identity.
The local issuer and Forge stop with Ctrl+C; this workshop creates no AWS resources.

# Security and trust model

## Local development boundary

Forge is a trusted, single-user local workbench. Opening an enabled project can
start its workers and adapters. They run with the operating-system account's
permissions and can access files, the network and configured credentials.
Separate processes, cwd settings and virtual environments are not sandboxes.
Inspect unknown projects before enabling their sources.

Management and MCP endpoints use local Host/Origin checks. Keep the workbench on
your machine; Compose binds its published port to `127.0.0.1`. These protections
do not make the workbench a multi-user login system or application authorization service.
Optional [JWT validation](jwt-authentication.md) protects MCP calls, not authoring access.
Do not expose the authoring UI through a public reverse proxy.

## Credentials and upstream servers

Store variable names in project manifests and supply values in the process
starting Forge. Do not put tokens in URLs, args, cases or source-controlled files.
Bun can load a local `.env` file; keep it untracked. Environment changes require
restarting Forge. Containers require explicit environment forwarding.

Each external source uses its own configured credential. Forge does not forward
inbound caller Authorization headers or caller identity to the upstream. Bearer
authentication requires HTTPS except for literal loopback hosts. Redirects and
cross-endpoint requests are rejected. See [external sources](external-sources.md)
for bounds and diagnostics. OAuth login and refresh happen outside Forge.

Bridge processes inherit basic OS variables and only explicitly configured
additional names. MCPack manifests control worker environment inheritance.
Only connect servers and implementations you trust: testing makes real calls.
Exposure controls change the shared agent catalog, not source permissions.

## Results, logs and exported files

Tool output is untrusted data. Inspect responses before acting on instructions
inside them. Execution history includes inputs/results; worker stderr can contain
secrets. Local SQLite databases, screenshots and shared bug reports can therefore
contain sensitive data even when manifests store only variable names.

Exports omit known excluded files and environment values, but arbitrary code,
assets and custom configuration are copied as selected. Review them for secrets.
The exporter cannot identify every credential hidden in application content.
Cases should use synthetic data. Do not commit real tokens or customer records.

## Standalone production deployment

Deploy native capabilities through the exported MCPack server, not the Forge UI.
For a network listener, follow [native deployment](native-deployment.md): configure
JWT validation, TLS and allowed hosts/origins, and use a process manager. A shared
service token is not OAuth delegation or per-user access control. Application
handlers remain responsible for their business authorization and data access.

## Dependency maintenance and release gates

Run `bun run audit:dependencies` and `bun run audit:export` after a frozen install.
The second command audits the separate npm lockfile shipped in native exports.
The Dependency security workflow runs both checks on PRs, release/main pushes and
weekly on the default branch. High/critical findings block the check; full JSON
reports retain low/moderate findings for review. Registry failures also fail.
There are no suppressed advisory IDs or `continue-on-error` audit gates.
The Docker publication workflow repeats both checks before publishing an image.
Configure both `Dependency audit` matrix checks as required branch checks.

Dependabot proposes Bun, export npm and GitHub Actions updates against the
repository's default branch (`main`). The configuration omits `target-branch` so
updates do not remain tied to the 0.10.0 release branch. Weekly schedules and
Dependabot configuration become active from the default branch.
Review updates, their release notes, functional tests and deployment/browser CI;
do not automatically merge dependency major versions.

### Security patch release order

Forge and its export template both pin published MCPack **0.10.0**, which uses
MCP SDK 2.3.0. For future security patches:

1. Review, merge and publish the MCPack patch using its staged npm workflow and
   maintainer approval before updating Forge to that version.
2. Update Forge's exact MCPack pin and `bun.lock`, and the exact pin and
   `package-lock.json` under `src/lib/server/deployment/template`, using the real
   published package. Run `bun install` in the Forge root. Run
   `npm install --package-lock-only --ignore-scripts` with the template directory
   as the working directory. The host template must depend only on MCPack and
   must not contain a local `file:` dependency or link to the Forge checkout.
3. Update current-version documentation/fixtures and the MCPack Support Desk
   registry example. Repeat published-package, Node/Python compatibility, native
   export, browser and container checks. An audit of Forge alone does not certify
   the exported package or a user's application dependencies.
4. Merge Forge only with passing audits and functional checks, then perform the
   final clean-install/export smoke test and release. Do not suppress the SDK
   advisories, use unpublished version pins, or treat source-built tests as proof
   that a registry package has been published.

### Mitigations and remaining findings

The workbench's MCP endpoint caps POST bodies at 1 MiB and tool argument object
members/array elements at 10,000 before SDK schema validation. The patched SDK
also caps JSON-RPC batches at 100 messages. These are admission limits, not rate
limiting, authentication, or an instruction to expose the authoring UI publicly.
See the [SDK validation advisory](https://github.com/advisories/GHSA-46jr-4wx8-v453).

Monaco vendors DOMPurify, so the Vite alias redirects its sanitizer import to our
patched `dompurify` dependency. The direct dependency and override update the
dependency graph too. Keep the alias and browser regression check until upstream
Monaco includes the patched sanitizer; a lockfile-only override is insufficient.

Review dated **2026-12-05**, rechecked **2026-12-06** for the 0.11.0 release:
the updated workbench and standalone host lockfiles
both report **zero known vulnerabilities** in their dependency audits. The audit
gates remain enabled with no advisory suppressions. This is a dependency result,
not a guarantee that the application or every supported pack is vulnerability-free.

The update includes:

- SvelteKit **3.5.0**, adapter-node **6.0.6**, Vite Svelte plugin **7.3.3** and
  Svelte **5.60.2**. Configuration, subpath imports, parameter matchers and hook
  types follow the [SvelteKit 3 migration](https://svelte.dev/docs/kit/migrating-to-sveltekit-3).
  This supersedes the earlier SvelteKit 2 reachability assessments, including
  [GHSA-3r8g-jcqq-3p5j](https://github.com/advisories/GHSA-3r8g-jcqq-3p5j).
- DOMPurify **3.5.1**, retaining the Monaco sanitizer alias and browser test,
  addresses [GHSA-hrxw-jjj6-2g2j](https://github.com/advisories/GHSA-hrxw-jjj6-2g2j).
- A **cross-spawn 7.1.1** override keeps MCP SDK consumers on the patched compatible
  7.x line for [Windows command/argument injection](https://github.com/advisories/GHSA-w3gc-668g-rf8f).
  Keep direct executable paths and separate arguments; do not concatenate shell commands.
- MCPack **0.10.0** is pinned in Forge and the independent export lockfile.
  The authenticated export requires its target configuration and does not export
  Forge's active JWT file or `.env`/`*.env` files.

JWT verification runs before MCP discovery or invocation. A request-scoped
principal is captured by the server and sent only over the private parent-owned
stdio channel. Node/Python workers require identity in JWT mode. Public `_meta`
and arguments cannot assert identity, and external/bridge sources do not receive
inbound tokens or an invented principal. Authenticated tool results are omitted
from local execution history. Worker/application code remains trusted and is
responsible for business authorization, secret handling and ownership checks.

Enable private vulnerability reporting, dependency alerts, secret scanning and
push protection where available, and require reviews/checks on release branches.
Maintain container OS scans and image provenance, non-root deployment and ingress
limits, and audit Python/application dependencies independently. Dependency audits
do not detect every vulnerability or replace these controls. Repository settings
and production infrastructure are not changed by this patch.

## Reporting a vulnerability

Use the repository's [Security page](https://github.com/ModernSoftware/modern-mcp-forge/security)
to check available private reporting channels. Do not include secrets or working
exploit credentials in a public issue. If private reporting is unavailable, open
a minimal contact request without sensitive details so maintainers can arrange
an appropriate channel.

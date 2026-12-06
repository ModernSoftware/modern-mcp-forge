# Release scope and roadmap

Forge 0.11.0 adds JWT authentication and trusted native identity to the local
development workflow delivered in 0.10.0. It also clears the dependency security
backlog and improves standalone helper exports. Forge and MCPack have independent
versions; this release uses published MCPack 0.10.0.

## Previous release: 0.10.0 acceptance mapping

The following work is included in Forge 0.10.0. Issue state may lag merged code;
use the linked implementation and tests to reconcile GitHub, not the issue title
alone. The mapping was reviewed for the 0.10.0 rehearsal on 2026-11-05.

| Issue | Implemented evidence | Acceptance disposition |
| --- | --- | --- |
| [#5](https://github.com/ModernSoftware/modern-mcp-forge/issues/5) npm scope | [PR #6](https://github.com/ModernSoftware/modern-mcp-forge/pull/6), `@modern-software/mcpack` resolution | Completed; the old private/local install path is superseded by published-package setup and explicit CLI override |
| [#7](https://github.com/ModernSoftware/modern-mcp-forge/issues/7) npm consumption | [PR #8](https://github.com/ModernSoftware/modern-mcp-forge/pull/8), package and lockfile | Completed; its original alpha pin was subsequently upgraded |
| [#9](https://github.com/ModernSoftware/modern-mcp-forge/issues/9) MCPack 0.9.0 | [PR #10](https://github.com/ModernSoftware/modern-mcp-forge/pull/10), [runtime parity tests](../tests/integration/mcpack-session.test.ts) | Completed; cross-platform published-package checks remain a release gate |
| [#11](https://github.com/ModernSoftware/modern-mcp-forge/issues/11) source lifecycle | [PR #12](https://github.com/ModernSoftware/modern-mcp-forge/pull/12), [source tests](../tests/integration/project-sources.test.ts) | Completed; standalone preview was superseded by the unified project workflow |
| [#13](https://github.com/ModernSoftware/modern-mcp-forge/issues/13) native authoring | [PR #14](https://github.com/ModernSoftware/modern-mcp-forge/pull/14), [HTTP authoring tests](../tests/e2e/native-authoring.test.ts) | Completed; folder editing/automatic migration were explicitly separate |
| [#15](https://github.com/ModernSoftware/modern-mcp-forge/issues/15) unified workspace | [PR #16](https://github.com/ModernSoftware/modern-mcp-forge/pull/16), [workspace browser checks](../tests/browser/workspace-export.mjs) | Completed; individual-worker controls remain deferred |
| [#17](https://github.com/ModernSoftware/modern-mcp-forge/issues/17) external sources | [PR #18](https://github.com/ModernSoftware/modern-mcp-forge/pull/18), [external E2E tests](../tests/e2e/external-sources.test.ts) | Completed for Streamable HTTP and supplied bearer tokens; OAuth/templates were excluded |
| [#20](https://github.com/ModernSoftware/modern-mcp-forge/issues/20) five frameworks | [PR #22](https://github.com/ModernSoftware/modern-mcp-forge/pull/22), [lab and Inspector replay](../examples/bridges/compatibility-lab/README.md) | Completed for pinned fixtures; cancellation proves caller cancellation/cleanup, not interruption of every framework handler |
| [#25](https://github.com/ModernSoftware/modern-mcp-forge/issues/25) visual tool inputs | [PR #26](https://github.com/ModernSoftware/modern-mcp-forge/pull/26), [tester browser checks](../tests/browser/tool-arguments.mjs) | Completed with JSON fallback for unsupported forms |

Bridges were delivered in [PR #19](https://github.com/ModernSoftware/modern-mcp-forge/pull/19),
native export in [PR #24](https://github.com/ModernSoftware/modern-mcp-forge/pull/24),
and named cases/exposure in [PR #27](https://github.com/ModernSoftware/modern-mcp-forge/pull/27).
Acceptance is bounded by the documented feature scope, not universal framework
compatibility or proof that every application is safe to run.

[PR #4](https://github.com/ModernSoftware/modern-mcp-forge/pull/4)
merged the `v0.10.0` release into `main`, including the security update
in [PR #30](https://github.com/ModernSoftware/modern-mcp-forge/pull/30).
The [release checklist](release-checklist.md) records the final manual and
automated acceptance evidence. Tagging and publishing remain maintainer actions.

## Forge 0.11.0 acceptance

[PR #46](https://github.com/ModernSoftware/modern-mcp-forge/pull/46) implements
JWT access-token validation and trusted native Node/Python identity
with a [local/Cognito workshop](jwt-authentication.md) and authenticated standalone
export rehearsal. The SvelteKit 3 migration and patched dependencies replace the
previous framework audit backlog; see [security](security.md). Customer login and
identity-to-customer authorization remain gas-demo application work. The
maintainer verified local and real Cognito M2M calls on 2026-12-06; details and
automated evidence are in the [release checklist](release-checklist.md).
[Release notes](releases/v0.11.0.md) are prepared for publication after final CI.

## Deferred work

| Item | Scope |
| --- | --- |
| [Dependency manager #21](https://github.com/ModernSoftware/modern-mcp-forge/issues/21) | Inspect/manage native and adapter dependencies; never rewrite the connected application's manifests |
| [Deployment gateway #23](https://github.com/ModernSoftware/modern-mcp-forge/issues/23) | Opt-in external connections, production URL/token variables and failure isolation; current export is native-only |
| OAuth client workflow | Login, consent and refresh rather than supplied access tokens |
| Runtime controls | Individual-worker stop/restart and richer telemetry |
| Catalog updates | Automatic notification/rediscovery rather than explicit source reload and client reconnect |
| .NET/Go | MCPack runtime contracts and parity first, then Forge authoring/integration |
| Broader authoring/testing | Folder editing, compilation, resource/prompt cases and a supported saved-case CI runner |
| Broader MCP relay | Resource templates/subscriptions, server-initiated sampling/elicitation and task APIs |

These features are outside the 0.11.0 release. Use the
[release checklist](release-checklist.md) to finish acceptance before adding scope.

## Authoring follow-ups

- Explore multiple helper files in the native and adapter editors, with scoped filesystem access, per-file revisions, unsaved-change guards and import navigation. Current implementations can already import helpers edited in an IDE.
- Extend previewed shared-worker insertion beyond direct object/dictionary factories if real projects justify more patterns. Direct Node/Python factories already support adding tools, resources and prompts in the same module.
- Evaluate live MCP catalog notifications and client behavior across source reloads, exposure changes and project switches. Reconnection remains the current workflow.

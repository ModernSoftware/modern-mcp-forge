# Forge 0.11.0 release rehearsal checklist

Use a fresh checkout of the release candidate and a new project directory.
Record the commit, OS, Bun/Node/Python versions, browser and test date. These
checkboxes are a reusable verification guide; the dated record below identifies
the evidence collected for 0.11.0. Publication remains a separate maintainer step.

## Acceptance record — 2026-12-06

Implementation [PR #46](https://github.com/ModernSoftware/modern-mcp-forge/pull/46)
was merged as `4c844667832894627ecbeb30ac61e360727d2aac`. Its tested head was
`d3695edb3d1bca7df25711529f700fbf3987ac21`. The release-preparation PR changes
version metadata, documentation and release/tag verification triggers; it must
pass its own checks before publication. Its PR Checks tab is the record for the
final candidate; the links below identify the implementation acceptance baseline.

On December 6, Diego reported passing the JWT workshop in Windows Git Bash on
`feat/mcpack-jwt-security`. The terminal evidence verifies:

- `agent-a`, `agent-b` and concurrent `both` probes: verified identity in Node
  and Python, resources and prompts, automatic token renewal, and rejection of
  incorrect credentials/scopes.
- Unauthenticated `/mcp`: 401 with the protected-resource metadata challenge.
- Public `/.well-known/oauth-protected-resource/mcp`: 200 with resource,
  authorization server and scope information.
- Restarting Forge with the existing Cognito validator configuration and running
  `probe.mjs live`: successful real Cognito M2M identity in both runtimes,
  resources and prompts. No browser login or new customer identity was involved.

This is maintainer-reported acceptance. The supplied output does not record a
commit SHA, so it is not presented as a separate manual run on an exact release
commit. No credentials, token contents or account-specific identifiers are stored
in this record. A new manual macOS/Linux or public deployment run is not claimed.

All final implementation PR checks passed:

- [CI](https://github.com/ModernSoftware/modern-mcp-forge/actions/runs/47581324192):
  Linux, Windows, macOS and coverage; 247 unit/integration, 11 E2E and 10 published
  MCPack integration tests, documentation/type checks and production builds.
- [Multilanguage examples](https://github.com/ModernSoftware/modern-mcp-forge/actions/runs/47581324228):
  Node/Python compatibility, clean Linux/Windows exports and Chrome authoring,
  testing and export checks.
- [Docker](https://github.com/ModernSoftware/modern-mcp-forge/actions/runs/47581324137):
  image build and container health smoke test.
- [Dependency security](https://github.com/ModernSoftware/modern-mcp-forge/actions/runs/47581324142):
  workbench and independent export audits passed; the dated dependency assessment
  is in [the security guide](security.md).

The workbench and standalone export audits were re-run on December 6 during
release preparation and both reported zero known vulnerabilities.

The two-client published MCPack probe also passed against the production Forge
build, and automated JWT export tests stop Forge before invoking the exported
server. Superseded dependency PRs #31–#38, #40 and #41 and helper-export PR #42
were consolidated into #46. Security backlog issue #43 closed on merge.

The previous 0.10.0 acceptance record remains available in its
[tagged checklist](https://github.com/ModernSoftware/modern-mcp-forge/blob/v0.10.0/docs/release-checklist.md).
The following checkboxes are reusable guidance, not a claim that all manual
scenarios have been repeated for this release.

## Scope and prerequisites

- [ ] Review [release scope and issue mapping](roadmap.md); distinguish completed work from deferred features.
- [ ] Use the published MCPack 0.10.0 dependency; unset any `FORGE_MCPACK_CLI` override.
- [ ] Fresh `bun install --frozen-lockfile` succeeds; document any project-specific dependencies.
- [ ] Read the [developer guide](developer-guide.md) as a new user and follow its first-tool example.
- [ ] Record each finding with reproduction steps, expected/actual behavior and sanitized evidence.

## From-scratch project rehearsal

- [ ] Create a project; close, reopen, forget without deleting files, and open it again.
- [ ] Confirm project IDs remain stable when the folder is moved; recover a missing folder.
- [ ] Create Node and Python native tools, a static resource and a prompt.
- [ ] Edit definitions, full schemas and code. Test shared-worker bindings and helper modules with dependencies.
- [ ] Save and execute; verify new creation starts/discovers automatically.
- [ ] Edit code in an IDE, reload and confirm the implementation changes.
- [ ] Exercise a revision conflict and repair a malformed manifest/handler without losing saved work.
- [ ] Disable/enable capabilities; detach/reattach a source and confirm its files remain.

## Bridges and external sources

- [ ] Attach a Node adapter and Python adapter using the documented hook contract.
- [ ] Try same-project application code with `cwd`, then a separate checkout via `checkoutEnv`.
- [ ] Confirm adapter/app dependency ownership and Python interpreter selection.
- [ ] Attach an existing stdio MCP server without changing its implementation.
- [ ] Connect public and bearer-authenticated HTTP servers using variable names only.
- [ ] Fail/cancel a new connection; confirm the project was not left with an accidental saved source.
- [ ] Break a saved upstream; confirm healthy sources still work, then repair/reload it.
- [ ] Inspect empty and disabled bridges; verify management/reload remain reachable.
- [ ] Replay the [five-framework lab](../examples/bridges/compatibility-lab/README.md), including business errors and reload.

## Tester and named cases

- [ ] Verify form/JSON round trips, optional omission, nested arrays/objects and validation paths.
- [ ] Try a complex unsupported form schema in JSON; keep incomplete input without losing the draft.
- [ ] Populate sample input; verify replacement confirmation and handling when generation fails.
- [ ] Review structured/text/image previews and complete Raw JSON.
- [ ] Save success, expected tool-error and invalid-input cases with exact assertions.
- [ ] Make an assertion fail; inspect expected/actual values. Verify a transport error cannot pass as a tool error.
- [ ] Filter, select/deselect and batch-run cases across source types; stop after the active case.
- [ ] Change a schema or remove a tool; reconcile blocked cases and save again.
- [ ] Reopen the project; confirm definitions and local verdicts/timestamps persist appropriately.

## Agent exposure and MCP clients

- [ ] Hide/show a bridge/external tool, resource and prompt; override aliases/descriptions and restore defaults.
- [ ] Verify conflicting aliases are rejected without corrupting saved settings.
- [ ] Reconnect Inspector; confirm public discovery uses overrides and hidden direct calls are rejected.
- [ ] Confirm hidden upstream tools remain locally testable and their cases use original identities.
- [ ] Verify resource aliases preserve routing URIs and reads still succeed.
- [ ] Use a real host/IDE or the [agent example](../examples/agent/README.md) in addition to Inspector.
- [ ] Verify explicit-project stdio discovery/calls and clean protocol stdout.
- [ ] Close/switch projects; verify source cleanup, stale-result protection and no-active-project HTTP 503.

## Persistence, UX and diagnostics

- [ ] Restart Forge and resume from an existing tab, Projects and a fresh bookmark.
- [ ] Confirm filters, search, grouping and expanded groups survive navigation/refresh within a project/tab.
- [ ] Confirm another project's view preferences and execution history remain separate.
- [ ] Check execution history for workbench/agent tool calls, results and error details.
- [ ] In both themes and a narrow window, complete an edit and a test with
  Tab/Shift+Tab and Enter/Space. Open a path picker, use Escape to dismiss it,
  and check that focus returns to Browse. Expand a long description and check
  that controls remain visible and reachable.
- [ ] Inspect browser console for unexpected errors.

## Native deployment and Forge distribution

- [ ] Export a source with selected tools/resources/prompts and dynamic helpers/assets.
- [ ] Check original project files remain unchanged; disabled/excluded bindings are absent in the archive.
- [ ] Extract into a clean directory outside Forge; install dependencies and validate/start using its README.
- [ ] Invoke through HTTP and stdio without Forge running.
- [ ] Verify deployment variables, platform-specific interpreter paths and expected business errors.
- [ ] For a network listener, verify token/host/origin settings and TLS at the intended proxy.
- [ ] Build the candidate Docker image locally, start Compose and verify health, project mounts and persisted data.
- [ ] Exercise a native source and adapter in the container with Linux-installed dependencies.
- [ ] Verify the workbench port remains bound to host loopback.

## Automated gate on the final candidate

- [ ] Documentation links: `bun run check:docs`.
- [ ] Svelte/TypeScript, unit/integration, E2E and build: `bun run test:all`.
- [ ] Coverage: `bun run test:coverage`.
- [ ] Published runtime parity: `bun run test:mcpack`.
- [ ] Compatibility lab, native clean-install deployment and Chrome suites pass in the Multilanguage examples workflow.
- [ ] CI passes on Ubuntu, Windows and macOS; native deployment passes on Linux and Windows.
- [ ] Docker build and smoke checks pass; inspect uploaded browser screenshots.
- [ ] Perform manual project creation/runtime discovery/filesystem browsing on supported platforms. Record unavailable platforms as unverified.

`test:all` does not run coverage, lab, deployment or Chrome checks. See
[testing](testing.md) for those commands. Do not equate a green unit suite with
completed manual acceptance.

## Publication — only after acceptance

- [ ] Resolve release-blocking findings and rerun affected checks on the final commit.
- [ ] Confirm README, developer guide, changelog, package version, image examples and Compose version all agree on Forge 0.11.0.
- [ ] Keep MCPack pinned to its independently released 0.10.0; verify the frozen lockfile.
- [ ] Verify no secrets, local databases, personal recordings or implementation handoff documents are tracked.
- [ ] Record acceptance evidence and reconcile completed GitHub issues.
- [ ] Merge the release candidate into the intended release branch/main after maintainer review.
- [ ] Confirm the finalized changelog and use the prepared [release notes](releases/v0.11.0.md); record the actual publication date in GitHub.
- [ ] Create tag `v0.11.0` on the reviewed merge commit and wait for tag CI/security checks, then publish the GitHub release with the prepared notes.
- [ ] Verify release workflow provenance, `0.11.0`/`0.11` image tags and `latest` only for a non-prerelease publication.
- [ ] Fresh clone from the tag and fresh pull of the published image both work.

Preparation of this checklist does not create a tag, release or published image.

## MCPack 0.10.0 / JWT regression checklist

- [ ] Run `bun run test:jwt`: both identities, Node/Python, tools/resources/prompts,
  spoofing/authentication rejection and clean protected export with Forge stopped.
- [ ] Complete the [JWT workshop](jwt-authentication.md); optionally repeat the
  known-working Cognito pool test. Record commit and package versions, never tokens.
- [ ] Review zero-finding workbench/export audits and all three OS CI checks.
- [ ] Check SvelteKit 3 browser authoring, cases, export and Docker checks.
- [ ] Review any remaining security alerts independently; passing dependency
  audits do not replace application or container security review.

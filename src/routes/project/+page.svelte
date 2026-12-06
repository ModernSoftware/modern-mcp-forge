<script lang="ts">
  import ProjectSources from '#lib/components/ProjectSources.svelte';
  let { data } = $props();
</script>

<svelte:head><title>Configuration · Modern MCP Forge</title></svelte:head>
<section class="page-heading">
  <div>
    <div class="eyebrow">PROJECT CONFIGURATION</div>
    <h1>{data.project.name}</h1>
    <p>Manage source lifecycles and inspect worker definitions.</p>
  </div>
  <a class="secondary-button" href="/workspace">Open workspace</a>
</section>
<section class="glass-card workflow-form" aria-label="MCP authentication">
  <h2>MCP authentication</h2>
  {#if data.authentication.mode === 'jwt'}
    <p>JWT access tokens required. Verified identity reaches native Node and Python handlers for each call.</p>
    <p>Resource: <code>{data.authentication.resource}</code></p>
    <p>Issuer: <code>{data.authentication.issuer}</code></p>
    <p>Profile: <code>{data.authentication.profile}</code> · Scopes: {data.authentication.scopes.join(', ')}</p>
    <p>Use an MCP client with a bearer access token to test authenticated calls. Workbench tests have no identity and are rejected by protected native workers. Authenticated calls are not saved to execution history.</p>
  {:else if data.authentication.mode === 'invalid'}
    <p role="alert">JWT configuration is invalid. MCP requests are blocked. Check FORGE_JWT_CONFIG and restart Forge.</p>
  {:else}
    <p>Local development without authentication. Handlers receive no trusted principal.</p>
  {/if}
  <p>Set FORGE_JWT_CONFIG in Forge's launching environment and restart to enable JWT validation. JWT mode supports native sources; it does not sign users in or forward tokens to external servers. Keep the workbench on loopback.</p>
</section>
<ProjectSources
  projectId={data.project.id}
  sources={data.sources.map((entry) => entry.source)}
  snapshot={data.snapshot}
  cold={data.cold}
  catalogError={data.catalogError}
/>
{#each data.sources as entry}
  {#if entry.manifest}<section class="glass-card workflow-form">
      <h2>{entry.source.id} · Workers</h2>
      <p class="workflow-muted">
        Configured workers, not live per-worker telemetry. Source controls
        affect every worker in that source; reload restarts all project sources.
      </p>
      {#each Object.entries(entry.manifest.workers) as [id, worker]}<div
          class="workflow-row"
        >
          <div>
            <strong>{id}</strong>
            <p>{worker.runtime} · <code>{worker.module}</code></p>
          </div>
          <span>Concurrency: {worker.maxConcurrent}</span>
        </div>{/each}
      <h3>Capability details</h3>
      {#each ['tools', 'resources', 'prompts'] as kind}{#each entry.manifest[kind as 'tools' | 'resources' | 'prompts'] as item}<p
          >
            <a
              href={`/workspace/native/${encodeURIComponent(entry.source.id)}/${kind}/${encodeURIComponent(item.name)}`}
              >{item.name}</a
            >
            · {kind}
          </p>{/each}{/each}
    </section>{/if}
{/each}

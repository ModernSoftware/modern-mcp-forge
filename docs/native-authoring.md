# Native authoring in a Forge project

Forge uses the published `@modern-software/mcpack@0.10.0` runtime for native sources.
Your project owns the MCPack manifests and handler modules: the same files can run
with the standalone MCPack CLI without Forge.

## Try it

1. Create or open a project from **Projects**. The recent list is searchable by name or folder; the active project has a green indicator.
2. In **Project workspace**, choose **Add tool**, **Add resource** or **Add prompt**. New authoring uses Native MCPack.
3. Create a source and choose Node/Python, or select an existing source. **Add a new handler to an existing worker** previews code insertion into its module. **Create a new worker and handler** creates a separate module. **Use an existing handler** binds a function already returned by a selected worker factory.
4. Edit the name, description and definition. Tool inputs support a simple-field builder or full JSON Schema. Applying simple fields explicitly replaces the schema draft; it never silently flattens a complex schema.
5. Choose **Edit code & test**, open the worker module, implement your behavior and save. The generated handler is a placeholder. Implement it against your declared schema; see the [first-tool walkthrough](developer-guide.md#create-your-first-native-tool).
6. Connect Inspector or an agent to `http://localhost:5173/mcp`. Reconnect after changing or restarting sources.

The workspace lists all native capability types and supports searching, filtering,
and disabling individual capabilities. **Configuration** lists source controls,
worker definitions and links to the same capability editors. Attach an existing
MCPack manifest there instead of creating a new source.

The old standalone preview is retired: `/mcpack` redirects to Projects and its API
returns 410. A project must be open to serve MCP. Closing stops sources and protects
unsaved edits; reopening starts the configured sources again.

## Files and definitions

New sources live under `native/<source-id>/` with a manifest and worker module.
Creation exposes only the capability you chose. The creation form can generate a
handler in an existing module or create a new module in the same source. Shared
handlers use the selected worker's runtime, settings and initialized dependencies.
Previewing reads files without writing them or executing the factory. Confirming
creation checks both file revisions, inserts the handler and adds its manifest
binding. A stale preview must be refreshed before retrying.

Automatic insertion supports factories that directly return an object/dictionary
with literal handler groups. Dynamic registries and conditional returns require
manual editing and **Use an existing handler**, or a separate new worker. Existing
handlers, imports and comments are preserved. See the [worker choices and shared
factory examples](developer-guide.md#resources-and-prompts). The separate
demonstration source contains examples for all three kinds.
Node workers use JavaScript modules; compile TypeScript yourself and point the
manifest at its output. Python uses the executable configured in the manifest,
defaulting to `python`. Forge does not install handler dependencies.

Attach existing code with a manifest path relative to the Forge project. Its worker
modules must remain inside the manifest folder, including through symlinks.

Select the manifest to add bindings with the form or edit its complete JSON in
Monaco. Tool inputs support simple string/number/boolean fields or full JSON Schema
with nested objects and arrays. Existing schemas are never flattened. Resource URIs and prompt arguments have visual fields and a JSON definition view. **Add to draft** changes only the editor
buffer. Implement the named handler in its worker module and save the files.
Incomplete handlers may fail startup; the files stay editable for repair.

The creation form can generate additional workers. For custom worker configuration,
edit MCPack's manifest and create any referenced module files in your repository. This release edits manifests and declared
worker modules only. Folder exploration, arbitrary file creation and automatic
compilation are later work. A shared worker module may implement many capabilities.

## Lifecycle and errors

- File revisions prevent overwriting external changes. A 409 conflict preserves the Forge draft and the disk file. Copy the draft for a manual merge or reload the disk version after confirming draft discard. Reload progress remains visible while sources restart. Files are replaced atomically and have a 256 KiB editor limit.
- Saving/reloading restarts all project sources and discards worker memory. Schema
  and path failures reject the save. Runtime validation failures retain saved work
  and show startup errors, allowing repair.
- Disabling a capability hides it from discovery and rejects direct Forge calls; it does not stop its shared worker. This exposure preference lives in the Forge source descriptor, not the deployment manifest. Enable a disabled capability before renaming it.
- Disabling a source keeps an editable descriptor without executing it. Detach removes only
  the descriptor and retains every file. Attach can reuse those files later.
- Calls include project identity and generation. Switching/reloading invalidates
  obsolete calls and results. Side effects may already have occurred; Forge never
  automatically retries operations.
- MCPack validates nested tool inputs. Prompt values must be strings. Tests execute
  real trusted handlers and their configured environment; workers are not sandboxes.

Duplicate tool/prompt names, resource names, or resource URIs across enabled native
and classic capabilities prevent construction of the combined endpoint. Project
shows the collision. Rename the declaration or disable/detach a source. Forge does
not silently rename or shadow names. Source-specific testing remains available.

## Compatibility and scope

Existing classic handlers keep their ABI and are not automatically converted. The
workspace explicitly identifies legacy definitions and links to their older views.
New authoring starts with native MCPack; old creation URLs redirect to the new form. Legacy detail routes remain for deliberate migration.
Execution history includes classic, native, bridged and external tool calls. For native
tools, the Test tab shows the result immediately. Open Execution history to
compare that workbench test with calls from an MCP client. Resource reads and
prompt retrievals do not create tool execution records. Worker listings show the
project's configuration.
To migrate deliberately, create a native definition, port its handler signature and
result format, test it, then disable the old classic definition. Existing classic
files are not directly deployable with MCPack merely by attaching them.

MCPack deployment remains native-only. [External MCP connections](external-sources.md)
are available in the project workspace. [Local bridges](bridged-sources.md) can wire adapters or run existing stdio servers. Use [Export native pack](native-deployment.md) to deploy a native source independently. The management API uses Forge's existing local
Host/Origin guards. Keep the authoring service on your local development machine.

## Verification

Tests cover creation and attachment, retained files after detachment, conflicts,
size limits, symlink containment, malformed-manifest repair, collisions and config
drift. Real HTTP tests exercise Node/Python tools, resources and prompts alongside
classic resources, schema fidelity and validation, stale generations, source
restarts and recovery after a deliberately broken handler.


## Test tool arguments

On **Definition**, a tool such as `get_quote_by_sku` opens with visual fields, including the allowed values for `tier`. Use **Edit as JSON** to edit its enum or published examples. Switching views preserves those rules. Nested schemas such as `estimate_delivery` open in JSON for authoring and still support a nested form for testing.

Open a tool’s **Test** tab. The form uses the running tool’s input schema. For the compatibility lab, enter `ACT-42`, quantity `3` and tier `premium` in `get_quote_by_sku`, then run it to see a total of `59.93`. In `estimate_delivery`, add a parcel to enter its weight. **Omit** removes an optional property from the request.

**Edit as JSON** shows the same arguments, including additional properties. An incomplete draft stays editable and disables Run. A validation error identifies its property or array index. Tools with unions, references or other unsupported form constructs open in JSON. If a schema cannot be validated locally, Forge explains that the server will validate the request.

In the JSON editor, **Populate sample** builds an argument object from the tool’s schema. Forge uses valid published examples when available and checks generated values before inserting them. Choose **Replace draft** or **Keep draft** if you already have input. Review identifiers, URLs and other values specific to your application before selecting **Run**. If Forge cannot generate a valid sample, you can still edit the JSON yourself.

After a call, **Preview** displays structured content, text and supported inline images. **Raw JSON** shows the complete response, including metadata and original image data. Try **Populate sample** on the compatibility lab’s `get_quote_by_sku` and run it to see the structured quote.

## Prompt authoring and testing

Declare string arguments with **Add argument** on Definition, or edit their declarations in JSON. The Test tab provides synchronized Form/JSON inputs and rejects non-string values. The [developer guide](developer-guide.md#resources-and-prompts) includes complete Node and Python factories and explains model settings.

import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const installed = dirname(
  dirname(fileURLToPath(import.meta.resolve('@modern-software/mcpack')))
);
const { startLabIssuer } = await import(
  pathToFileURL(join(installed, 'examples/jwt-lab/issuer.mjs')).href
);
const issuer = await startLabIssuer();
console.log(
  'Synthetic issuer listening on http://localhost:5181/issuer. Start Forge separately on port 5180.'
);
let closing;
const stop = () => {
  closing ??= issuer.close();
};
process.once('SIGINT', stop);
process.once('SIGTERM', stop);

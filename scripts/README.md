# JavaScript modules

Use ES modules for workspace code, build scripts and configuration. The repo pins Node in
`.nvmrc`. Node entry points use `.js` with `"type": "module"` in the nearest package manifest.
The client uses Vite, and the string templates bundle keeps its existing `.mjs` path.

TypeScript uses `ESNext` with `bundler` resolution. Vite, Rollup and esbuild resolve relative
source imports. Use explicit file extensions in scripts run directly by Node and in
external dependency paths where Node requires them. Run `yarn build` to produce runnable
bundles. Use `import.meta.dirname` for adjacent assets. The server and worker copy templates
and isolated VM bundles into `dist`.

The Node builds provide `createRequire` for bundled third-party CommonJS dependencies.
The browser-compatible `types` and `shared-core` builds omit it with `--shared`.
Keep the query worker's dependency graph synchronous so `worker-farm` can load its
named `execute` export. User scripts still run as scripts inside the isolated VM.

Run tests with `yarn test` inside a package. The frontend uses Vitest. Shared core and
string templates use Jest's ESM mode. Server, worker and backend core still use Jest's
CommonJS transform for mock hoisting. The server's ESM transformer compiles Svelte
components for that test environment. Jest loads CLI filters synchronously, so those ESM
files use Node's `"module.exports"` export name to expose a callable function.

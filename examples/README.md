# Shared canvas examples

The two posters and two films use the same project files and media in both environments.

- In Docker, sign in and open `/examples/`. Each import creates a project and registers its media in the signed-in user's library. Reimporting starts from the original.
- The public demo opens `/design` or `/video` on a dedicated origin. Its service worker handles editor requests locally. IndexedDB holds changes and additional files. Reset restores one project. Clear the site's data to erase all local files. The editor can load static fonts, icons and images from its usual CDNs.

## Check the public demo

From the repository root, use the pinned Node and pnpm versions with Chrome installed.

```sh
pnpm install --frozen-lockfile
node --test examples/library.test.mjs
node examples/build.mjs
node examples/check.mjs
```

The build runs the self-hosted Web build, then packages the guest site into `dist/guest`. The browser test starts a temporary loopback server, substitutes local CDN fixtures and checks editing, uploads, exports, reset and two simultaneous tabs. To update the sample documents, edit `generate.mjs`, run `node --import tsx examples/generate.mjs` and format `examples/projects` with Biome.

Deploy only `dist/guest` at the root of a dedicated HTTPS origin with HTML navigation fallback to `index.html`. The service worker controls that entire origin. Keep it separate from any authenticated app, API, storage bucket or provider credentials. The included Wrangler config targets the project's public demo domain. Change the route and service name before hosting your own copy.

## Check a disposable Docker install

Use a new, loopback-only Compose project named `berryon-guest-<suffix>` with a fresh database and object store, local email login and no email or model keys. Once healthy, run `node examples/check-docker.mjs berryon-guest-<suffix>`. The test signs in with a throwaway local address using the code from the API container log, creates projects, edits both formats, retries a failed import and checks duplicate imports. Remove the disposable stack and its volumes afterwards.

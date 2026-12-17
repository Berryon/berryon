# Editable examples for Docker

Sign in to your local installation and open [the examples](http://localhost:8080/examples/). Choose a Sola skincare poster, a Marea coffee poster, the Orbit short film or a Sola product film. The importer registers the bundled media in your library and opens an editable project. Import again to create another copy from the original. Editing and exporting these projects requires no provider key.

## Update the examples

Edit `generate.mjs`, run `node --import tsx examples/generate.mjs` from the repository root and format `examples/projects` with Biome.

## Check a disposable Docker install

Use a new, loopback-only Compose project named `berryon-examples-<suffix>` with a fresh database and object store, local email login and no email or model keys. Once healthy, run `node examples/check-docker.mjs berryon-examples-<suffix>`. The test signs in with a throwaway local address using the code from the API container log, creates projects, edits both formats, retries a failed import and checks duplicate imports. Remove the disposable stack and its volumes afterwards.

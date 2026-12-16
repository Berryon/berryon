# 001 Keep user provider credentials separate from deployment defaults

Recorded from the existing implementation.

A deployment can point its LLM client at a private proxy with its own model names.
Passing a user's key to that proxy would send it to a destination the user did not select.

When a caller supplies BYOK credentials, resolve the key, endpoint and model together.
An omitted endpoint selects the provider's official endpoint. An omitted model uses the
provider or consumer default. Neither may come from the deployment proxy configuration.
Only consult deployment settings when no usable user key was supplied.

Keep the routing and fallback cases in `apps/api/src/lib/agent-model/llm-provider.test.ts`
aligned with `resolveByok` in `llm-provider.ts`. Include a deployment with its own proxy
and a user key with no endpoint or model when testing new providers.

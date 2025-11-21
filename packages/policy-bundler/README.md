# Policy Bundler

CLI utility for packaging OPA policies stored under `infrastructure/opa/policies` into tar.gz bundles that can be shipped to the gateway or stored in artifact registries.

## Usage

```bash
pnpm --filter policy-bundler start -- --input infrastructure/opa/policies --output dist/policies --name authz
```

# Validation, Backup, and Handoff Plan

## 1. Validation Checklist
1. **Secrets**: Vault initialized/unsealed, policies created, device fingerprint salts stored, and service tokens scoped minimally. Validate via `vault token lookup`.
2. **TLS**: ACME automation run for `zenfund.zencoserve.com` (13.247.123.185), certificates stored in `infrastructure/api-gateway/certs/zenfund.zencoserve.com/`, ingested into Vault, and APISIX hot reloaded.
3. **Identity & MFA**: Keycloak realm imported, admin creds rotated, WebAuthn + TOTP enforced, email fallback verified, SMS disabled unless explicitly enabled. Device fingerprints linked to accounts.
4. **Gateway**: APISIX routes/plugins applied, ext-auth to OPA verified, device/geo headers forwarded, WAF + rate limiting active. Health check `curl -i https://zenfund.zencoserve.com/status` returns 200.
5. **OPA**: Bundle pulled, signature verified, policy tests executed. Sample requests covering KYC tiers, device changes, geo anomalies evaluated.
6. **MongoDB**: Replica set initialized, audit collections created, connection from services verified. Sample audit events ingested and queryable.
7. **Ballerine**: Workflows executed for tiers 0–4, webhooks authenticated, Keycloak attributes updated, console shows status timeline.
8. **Console & Landing**: OIDC login, MFA enrollment wizard, device management, telemetry overlays all functioning. Sample API call succeeds with APISIX-protected backend.
9. **Telemetry & Logging**: Prometheus/Grafana dashboards show metrics (failed MFA, OPA denies, WAF hits, MongoDB ops), Loki contains structured logs with device/geo data, SIEM receives audit stream.
10. **Backup Jobs**: Vault snapshots, Postgres dumps, MongoDB dumps, etcd snapshots, ACME directory backups, and Git tag exports scheduled and verified.

## 2. Backup Runbooks
- **Vault**: Daily `vault operator raft snapshot save`, encrypted and shipped off-host. Document restore command and verification process.
- **PostgreSQL (Keycloak/Ballerine)**: Nightly encrypted `pg_dump`, integrity-checked via `pg_verifybackup`. Store checksums in Vault.
- **etcd**: Automated `etcdctl snapshot save` container with retention policy; restore drills described step-by-step.
- **Telemetry Data**: Export Prometheus TSDB + Loki chunks weekly to object storage for long-term retention.
- **ACME Assets**: Backup `/etc/letsencrypt` and cert mount after each renewal.

## 3. Handoff Items for Implementation Mode
- Author automation scripts (Compose bootstrap, ACME helper, Vault secret sync) in TypeScript and Bash with strict linting.
- Build `.env.example` covering domain/IP references, policy bundle tags, telemetry endpoints, MFA providers.
- Produce Keycloak realm export template with RBAC/MFA defaults, device attributes, and identity provider settings.
- Generate OPA bundle skeleton including device trust, geo fences, MFA requirements, and add policy tests.
- Draft Next.js console wireframes including MFA and device management screens.
- Document day-2 runbooks: Vault seal/unseal, Ballerine workflow tuning, APISIX plugin upgrades, device anomaly triage.

## 4. Acceptance Criteria
- Architecture, operations, security, frontend, and validation docs approved with the TypeScript/security mandates.
- Implementation team acknowledges prerequisites (DNS pointing zenfund.zencoserve.com → 13.247.123.185, Vault availability, telemetry stack).
- Risk register updated (e.g., single-node etcd) with mitigation steps and review cadence.

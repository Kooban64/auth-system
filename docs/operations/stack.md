# Operational Stack Plan

## 1. Docker Compose Topology
- **Networks**: Primary overlay network `apznet` (external) plus optional `apznet_internal` for backend-only communication. Compose file documents network IP ranges and ties ingress routing to `zenfund.zencoserve.com` (13.247.123.185).
- **Core services**:
  - `gateway`: APISIX 3.9 with declarative config volumes, mTLS enabled, WAF plugins, device fingerprint header enforcement, rate limiting tuned per tenant. Depends on etcd, Keycloak, Vault, OPA.
  - `etcd`: Single node (3.5.x) with TLS certs from Vault. Volume-backed snapshots stored under `/data/etcd` and shipped off-host.
  - `keycloak`: Two replicas (23.x) plus `kc-db` Postgres 15. Vault injects admin credentials via init container. MFA (WebAuthn + TOTP) enforced by default.
  - `opa`: Companion container for APISIX using bundle mode; exposes gRPC server with mTLS. Shares `/policies` volume for cache.
  - `vault`: 1.17.x server with integrated storage. Auto-unseal via Transit/HSM; policies defined for each service. Exposes PKI, transit, secrets engines.
  - `mongodb`: Replica set (7.x) for audit logging and unstructured data. Collections for security events, device fingerprints, workflow metadata. TLS enabled, credentials from Vault.
  - `ballerine`: Latest stable workflow orchestrator plus Postgres/Redis dependencies; configured to route callbacks through APISIX.
  - `console`: Next.js 14 TS SSR container, behind APISIX. Pulls configuration from Vault-secured API.
  - `landing`: TypeScript SPA for customer testing and device fingerprint validation.
  - `telemetry`: Prometheus, Loki, Grafana stack (optional profile) capturing device/location logs.
  - `acme-helper`: Ephemeral nginx container for ACME challenge when issuing SSL certs for `zenfund.zencoserve.com`.
- **Profiles**: `core` (infra + security), `ui` (console + landing), `telemetry`, `acme`. Example bring-up: `docker compose --profile core --profile ui up -d`.
- **TypeScript tooling**: Any custom sidecars or workers compiled via `ts-node`/`esbuild` with `strict: true` configured in `tsconfig.base.json`.

## 2. Environment & Secret Management
- `.env.example` enumerates non-secret toggles (domain names, ports, feature flags). Actual `.env` references Vault secret paths rather than raw values.
- Vault stores: Keycloak admin password, APISIX admin key, database passwords, JWT signing keys, ACME account key, device fingerprint salts, telemetry API keys.
- Bootstrap scripts fetch secrets via Vault CLI/API and render Compose overrides (e.g., `docker compose --env-file <(vault kv get -format=json ...) config`).
- Document manual overrides only for air-gapped scenarios, ensuring secrets rotate via Vault.

## 3. SSL Automation Flow (zenfund.zencoserve.com)
1. Script stops APISIX briefly, launches `acme-helper` nginx on port 80 bound to host IP 13.247.123.185.
2. Certbot runs in `webroot` mode using shared volume `ssl-public`; domains include `zenfund.zencoserve.com` and wildcard SANs if required.
3. Certificates copied into `infrastructure/api-gateway/certs/zenfund.zencoserve.com/` volume mounted read-only by APISIX, with Vault ingest for secure storage.
4. Renewal process scheduled via host systemd timer calling automation script with quiet mode and APISIX hot reload.

### Manual Fallback
- Document `certbot certonly --standalone` path when automation unavailable, including steps to map port 80 to `acme-helper` container manually and verifying DNS records for zenfund subdomain.

## 4. Security Controls
- Compose file enforces read-only root filesystems where possible, seccomp/apparmor profiles, and `no-new-privileges` flags.
- All internal traffic uses mTLS certs issued by Vault PKI; Compose sets `VAULT_ADDR` and `VAULT_TOKEN` via secret injection process.
- Device fingerprints collected at console/landing layer hashed and stored in Vault; APISIX attaches fingerprint hash + geo headers for OPA evaluation.
- Logging includes geo-IP, ASN, device info, MFA method used, and anomaly scores; forwarded to telemetry profile.

## 5. Backup & Restore Strategy
- **Vault**: Automated Raft snapshots with encryption; store off-host and test restores quarterly.
- **Keycloak/Ballerine DBs**: Nightly encrypted `pg_dump`, with retention across primary + DR sites.
- **MongoDB**: Automated `mongodump` with encryption; store off-host with retention policy. Replica set oplog ensures point-in-time recovery.
- **etcd**: `etcdctl snapshot save` scheduled container; replicates to object storage bucket. Restore drills documented.
- **ACME assets**: Backup `/etc/letsencrypt` and `infrastructure/api-gateway/certs/` directories after each renewal.
- Compose files and TS automation scripts versioned in Git with tags for reproducibility.

## 6. Monitoring & Validation
- Services expose `/healthz` endpoints aggregated through APISIX. Compose includes synthetic check container hitting console, Keycloak, Ballerine, MongoDB, and device fingerprint endpoints.
- Prometheus scrapes APISIX, Keycloak, Vault, Ballerine, Postgres, MongoDB. Loki collects structured logs with device/geo metadata.
- Alerting thresholds defined for failed MFA attempts, OPA denials, Vault seal events, MongoDB connection issues, and certificate expiry windows.

## 7. Next Steps for Implementation Mode
- Author `docker-compose.yml`, `.env.example`, and automation scripts referencing `zenfund.zencoserve.com` and 13.247.123.185.
- Harden base images (drop root privileges, enable distroless where feasible).
- Implement ACME helper script and manual fallback doc under `operations/manual-fallback.md`.
- Add TypeScript build pipeline definitions for console/landing and any Node-based helpers.

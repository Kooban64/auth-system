# Universal Auth Stack Blueprint

## 1. Scope and Assumptions
- **Deployment target**: Single Docker Compose stack on the apznet network with production-ready defaults and overridable `.env` plus Vault secrets. Kubernetes considerations remain out of scope for this iteration.
- **Auth coverage**: Centralized authentication via Keycloak (OIDC/SAML), centralized authorization via OPA, secrets via Vault, API ingress via APISIX, config state via etcd, compliance workflows via Ballerine, and edge TLS automation via Let's Encrypt ACME against test subdomain `zenfund.zencoserve.com` (13.247.123.185).
- **Zero Trust posture**: Every component communicates over mTLS inside apznet, JWT validation enforced at APISIX, and OPA policies gate traffic before services. Device fingerprinting, geo-IP mapping, and anomaly scoring feed into OPA decisions.
- **Tenancy**: Multitenant Keycloak realm segmentation with optional dedicated realms per tenant; APISIX routes apply tenant-aware upstream selection. Ballerine workflows run for every onboarding track. Strong MFA (email + authenticator + optional SMS) enforced for all privileged roles.
- **Language standard**: All custom services and tooling (Next.js console, supporting APIs, automation scripts where applicable) must use strict TypeScript with `strict: true` and latest stable Node LTS.

## 2. Component Responsibilities (Pinned Versions)
- **APISIX 3.9.x**: North-south gateway, JWT validation, routing to management console, Ballerine, and downstream apps. Hosts OpenID Connect plugin configured against Keycloak and can call OPA via ext-auth hook. Ship with APISIX Dashboard disabled in prod; use declarative config.
- **Keycloak 23.x**: IAM source of truth, MFA, social login, realm-level RBAC role issuance, service accounts for APISIX and console. Enforce WebAuthn + TOTP as primary second factors; SMS only when explicitly enabled due to cost.
- **OPA 1.1x**: Runs as sidecar/companion container behind APISIX to evaluate request context (tenant, KYC level, RBAC role, device hash, geo). Bundles retrieved from Git artifact storage, signed, and verified.
- **Vault 1.17.x**: Manages signing keys, database credentials, APISIX certificates, Keycloak admin secrets, and provides dynamic short-lived creds for workloads. Acts as PKI for internal mTLS and stores device fingerprint seeds.
- **etcd 3.5.x**: Backing store for APISIX configuration and service discovery data; secured via TLS, client cert auth, and periodic snapshots.
- **MongoDB 7.x**: Document database for unstructured audit logs, device fingerprint collections, workflow event metadata, and telemetry aggregations. Provides flexible querying for complex audit trails and anomaly detection.
- **Ballerine latest stable**: Default onboarding orchestrator enforcing KYC tiers 0–4, exposing webhooks back to Keycloak for profile enrichment, raising events to console. Integrated via TypeScript SDK.
- **Next.js 14 LTS (App Router) with strict TS**: Management console, telemetry dashboards, workflow oversight.

## 3. Logical Architecture Diagram
```mermaid
graph LR
    user[User] --> console[Next.js TS Console]
    user --> landing[Test Landing SPA]
    console --> apisix[APISIX 3.9]
    landing --> apisix
    apisix --> keycloak[Keycloak 23]
    apisix --> opa[OPA 1.1x]
    apisix --> ballerine[Ballerine]
    apisix --> backend[Downstream Apps]
    opa --> vault[Vault 1.17]
    keycloak --> vault
    apisix --> etcd[etcd 3.5]
    ballerine --> vault
    console --> telemetry[Telemetry Bus]
```

## 4. Data Flows
1. **AuthN**: User hits console or landing page → redirected to Keycloak → obtains OIDC tokens → APISIX validates JWT using Keycloak JWKs and device fingerprint headers.
2. **AuthZ**: APISIX packages request context (roles, KYC tier claims, device ID, geo coordinates, risk score) → calls OPA → OPA returns allow/deny plus obligations (e.g., require step-up MFA).
3. **KYC**: Successful login triggers onboarding service that calls Ballerine to orchestrate tiered checks. Webhooks update Keycloak custom attributes and event bus topics consumed by console. Device + location metadata appended to user attributes.
4. **Secrets & Certificates**: Vault issues certs for internal TLS, signs JWTs (optional Keycloak signing key escrow), and stores ACME outputs before copying into APISIX cert mount referencing zenfund.zencoserve.com.
5. **Audit & Events**: All security events (logins, MFA attempts, policy decisions, device changes) written to MongoDB collections with rich metadata. Structured audit trails enable complex queries for compliance reporting and anomaly detection.
6. **Config & Telemetry**: APISIX admin API writes to etcd; GitOps pipeline pushes config bundles. All services emit structured logs with device/location metadata to telemetry bus, consumed by SIEM.

## 5. Non-Functional Guardrails
- **Availability**: Compose stack uses replica counts of two for APISIX, Keycloak (with shared DB), OPA, and Ballerine where possible; etcd in single-node mode but with external snapshotting and restore drills.
- **Security**: Network policies restrict components to apznet. Vault auto-unseal with Transit or HSM-based seal recommended. Device fingerprints derived from browser hints + WebAuthn attestation; hashed and stored in Vault.
- **Observability**: APISIX and Ballerine emit metrics to Prometheus, logs to Loki; console consumes audit streams. Additional telemetry pipeline collects device/geo data for anomaly detection.

## 6. Interfaces to Implement
- **Management Console APIs**: GraphQL/REST endpoints exposed via APISIX for tenant provisioning, RBAC role assignment, workflow oversight, device inventory, and MFA enrollment. All TS-first.
- **Automation Hooks**: Scripts use `docker compose` profiles to stand up base stack, run ACME helper container, sync Vault secrets, and register domain `zenfund.zencoserve.com`. Manual fallback documented in `operations` docs.
- **Extension Points**: Additional identity providers integrate via Keycloak identity brokering; extra workflows plug into Ballerine via TypeScript connectors. Device intelligence providers can emit signals to OPA.

## 7. Open Items for Implementation Mode
- Finalize `.env.example` variables per service including domain/IP references and telemetry endpoints.
- Produce hardened Dockerfiles or image references with CIS-compliant configs.
- Generate initial OPA bundle skeleton tied to KYC tiers, device posture, and geo fences.
- Build management console wireframes and sitemap covering MFA enrollment flows.
- Integrate device fingerprint SDK (e.g., Fingerprint Pro self-hosted) via TypeScript libraries routed through APISIX.

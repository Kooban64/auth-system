# RBAC and KYC Enforcement Plan

## 1. RBAC Model Overview
- **Realm-level Roles (Keycloak)**: `super-admin`, `security-admin`, `tenant-admin`, `compliance-analyst`, `auditor`, `developer`, `support`, `read-only`.
- **Client Scopes**: Management console receives scoped tokens (e.g., `auth-console`) with embedded RBAC roles, KYC claims, device hash, MFA method, and geo metadata.
- **APISIX Mapping**: Gateway maps Keycloak roles to APISIX consumer groups, enabling per-route plugin chains for WAF, rate limiting, and device trust enforcement.
- **OPA Policies**: Rego rules evaluate roles + claims + device fingerprint + geo coordinates + risk score. Example: `allow if role in permitted_roles and kyc_level >= route_requirement and device_trust >= threshold`.
- **Delegated Administration**: `tenant-admin` can assign roles within their tenant boundaries via console workflows, guarded by OPA policies verifying tenant IDs and MFA completion.
- **Integrity Logging**: Every RBAC change triggers immutable log entry (Keycloak admin events + APISIX audit) with device hash and location.

## 2. MFA Strategy
- **Primary**: WebAuthn (passkeys) + TOTP via authenticator apps (Time-based OTP). Enforced for all privileged roles.
- **Secondary**: Email OTP fallback for users lacking hardware support.
- **Tertiary**: SMS fallback available but disabled by default due to cost; requires policy override and rate limiting.
- **Enrollment**: Console enforces MFA enrollment before granting access beyond KYC level 0. Device attestation stored in Vault.

## 3. KYC Levels (0–4)
| Level | Description | Requirements | Access Impact | Signals Logged |
|-------|-------------|--------------|---------------|----------------|
| 0 | Pre-registration | Email verification, device fingerprint capture, geo baseline | Static content only | Device hash, IP, ASN |
| 1 | Basic | Government ID snapshot, liveness selfie, TOTP enrollment | Sandbox APIs | Device + photo match confidence |
| 2 | Enhanced | Proof of address, sanctions screening, WebAuthn challenge | Low-risk production APIs | Address geocode, sanctions result |
| 3 | Advanced | Manual review, income/wealth verification, multi-factor audit | High-risk features, higher limits | Reviewer ID, evidence hash |
| 4 | VIP/Institutional | KYB, source-of-funds audits, continuous monitoring | Enterprise APIs, unlimited | Institution profile, monitoring feed |

- **Storage**: KYC results stored as Keycloak user attributes (`kyc_level`, `kyc_status_timestamp`, `device_hash`, `geo_region`). Mirrored in Ballerine and telemetry warehouse.
- **Expiry/Revalidation**: Levels >=2 revalidated every 12 months or when risk scoring flags anomalies (geo mismatch, device change). OPA denies high-risk operations until revalidation completed.

## 4. Onboarding Flow with Ballerine
1. User completes signup → Keycloak user created with `kyc_level=0`, device fingerprint stored, MFA enrollment initiated.
2. APISIX routes onboarding API calls to Ballerine orchestrator with headers for device hash, geo, and MFA status.
3. Ballerine executes workflow (document upload, AML checks). Webhooks push status + signals back to Keycloak via admin API service account and event bus.
4. When workflow reaches target tier, OPA bundle updates mapping user ID → tier + trust score; Keycloak attributes updated.
5. Console displays real-time onboarding state, device anomalies, and required actions for compliance analysts.

### Integration Details
- APISIX injects Ballerine session tokens plus device/geo headers derived from console telemetry.
- Ballerine webhook signatures validated via Vault-stored HMAC keys; events stored immutably with hash chaining for integrity.
- Failed workflows trigger OPA obligations requiring manual review, MFA re-check, or physical verification.

## 5. Device Fingerprinting & Geo Traceability
- Use self-hosted device intelligence service (TypeScript SDK) capturing hardware signatures, browser entropy, IP, ASN, and approximate location.
- Console/landing embed TS SDK and send signed payloads via APISIX to telemetry service; Vault stores salts.
- OPA consumes device confidence score (`device_trust`) and geofence evaluation results. Sudden changes enforce step-up MFA or block access.

## 6. Policy Packaging & Distribution
- Rego bundles include RBAC mappings, KYC requirements, device trust thresholds, MFA requirements per route.
- Bundles stored in OCI registry, signed, and versioned; Compose references `POLICY_BUNDLE_TAG` env var.
- CI pipeline runs unit tests (e.g., `opa test`) and ensures telemetry schema alignment before publishing.

## 7. Audit & Reporting
- Console exposes audit views filtered by RBAC role, showing device/MFA data per action.
- Events forwarded to SIEM include: role changes, KYC transitions, device anomalies, geo mismatches, MFA failures.
- Monthly attestation export merges Keycloak admin events, Ballerine case lifecycle, APISIX logs, and device telemetry hashes.

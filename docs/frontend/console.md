# Frontend & UX Plan

## 1. Next.js Management Console (TypeScript-Only)
- **Stack**: Next.js 14 (App Router) with TypeScript `strict: true`, ESLint + Prettier enforcing security linting. Use server actions for privileged flows, client components only where necessary.
- **Navigation Layout**: Sidebar with sections (Dashboard, Tenants, RBAC, Workflows, Policies, Secrets, Audit, Devices, MFA). Top bar shows active realm, device trust indicator, and alert badges.
- **Authentication**: Keycloak JS adapter in TS, using PKCE, silent refresh, and memory storage. APISIX injects CSP and sec-fetch headers. Console enforces WebAuthn + TOTP enrollment prior to privileged actions.
- **RBAC-aware UI**: `usePermission` hook implemented in TS to check Keycloak roles and OPA obligations. UI hides controls if user lacks role or device trust is below threshold.
- **Device Signals**: Self-hosted fingerprint SDK (TypeScript) runs on console and landing; captures hardware/software entropy, IP, geo coordinates. Payload signed and sent via APISIX to telemetry service; console displays device history table per user.
- **Real-time Signals**: WebSocket/SSE multiplexed stream for Ballerine workflow status, Vault seal events, APISIX route changes, and device anomaly alerts.
- **Secrets & Config Views**: Console never shows raw secrets. Instead, it triggers Vault workflows (signed requests) and presents status updates. All network calls typed via generated client (OpenAPI/GraphQL) in TS.

## 2. Test Landing Page / Sample Client
- TypeScript SPA demonstrating OIDC login, device fingerprint capture, geo verification, and protected API call via APISIX.
- Buttons to simulate KYC tier progression (mock endpoints) and to test MFA flows (WebAuthn, TOTP, email fallback). Visual indicators for device trust and geo match.
- Logging pipeline posts anonymized metrics (TS typed payloads) to telemetry bus for anomaly detection.

## 3. MFA & UX Enhancements
- Enrollment wizard guiding users through WebAuthn (primary), TOTP (secondary), email OTP (fallback), SMS (disabled by default but toggleable).
- Device management view allowing revocation of old fingerprints; requires step-up MFA.
- Accessibility: WCAG 2.2 AA compliance; keyboard navigation for MFA flows, ARIA labels on security components.
- Theme system: Tenant-specific branding via design tokens stored in Vault-managed config but loaded into TS theme provider.
- Telemetry overlay: Visual timeline of logins showing device, geo, MFA method, KYC tier transitions.

## 4. Implementation Notes
- Component library: Radix UI + Tailwind with TS-friendly typings. Charting via Tremor or Recharts (TS).
- Strict CSP, feature policy, and Trusted Types enforced through Next.js headers.
- Provide fallback CLI admin workflow (TS Node script) for disaster recovery; doc pointer in operations manual.
- Observability hooks: Structured audit events (TypeScript interfaces) posted to `/audit` endpoint behind APISIX.

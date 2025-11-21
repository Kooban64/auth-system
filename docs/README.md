# Universal Auth System Documentation

## Project Overview

The Universal Auth System is a comprehensive, production-ready authentication and authorization platform built with modern cloud-native technologies. It provides centralized identity management, multi-factor authentication (MFA), role-based access control (RBAC), Know Your Customer (KYC) workflows, device fingerprinting, and comprehensive audit logging.

### Key Features

- **Centralized Authentication**: Keycloak-based OIDC/OAuth2 identity provider with social login and strong MFA (WebAuthn + TOTP + SMS)
- **Authorization Engine**: Open Policy Agent (OPA) for fine-grained policy enforcement based on user roles, KYC levels, device trust, and geo-location
- **API Gateway**: APISIX ingress controller with JWT validation, rate limiting, and security plugins
- **Compliance Workflows**: Ballerine integration for automated KYC tier progression (0-4) with webhook-driven user attribute updates
- **Device Intelligence**: Browser fingerprinting and anomaly detection for enhanced security
- **Audit & Monitoring**: MongoDB-backed structured audit logging with Prometheus/Loki/Grafana telemetry stack
- **Secrets Management**: HashiCorp Vault for dynamic credentials, certificate management, and secure storage
- **Infrastructure**: Docker Compose deployment with Zero Trust networking, mTLS, and automated SSL via Let's Encrypt

### Core Components

- **Frontend**: Next.js management console and test landing page
- **Backend Services**: TypeScript audit service, workflow synchronization service
- **Infrastructure**: APISIX, Keycloak, OPA, Vault, etcd, MongoDB, PostgreSQL
- **Compliance**: Ballerine workflow orchestration
- **Monitoring**: Prometheus, Loki, Grafana with pre-built dashboards

### Technology Stack

- **Languages**: TypeScript (strict mode), Rego (OPA policies)
- **Frameworks**: Next.js 14, Fastify, React
- **Infrastructure**: Docker Compose, APISIX 3.9, Keycloak 23, Vault 1.17, MongoDB 7, PostgreSQL 15
- **Security**: OPA 1.1x, mTLS, JWT, WebAuthn, Device Fingerprinting
- **Observability**: Prometheus, Loki, Grafana

## Documentation Structure

- `architecture/blueprint.md` — End-to-end system design, network layout on apznet, data flows, and dependencies.
- `deployment.md` — Step-by-step deployment guide for bringing up the full stack
- `operations/stack.md` — Docker Compose topology, environment management, Let's Encrypt automation/manual fallback, and backup strategy.
- `operations/validation.md` — Validation checklists, backup runbooks, and operational procedures
- `security/rbac-kyc.md` — RBAC model, KYC tier definitions (0–4), policy enforcement guardrails, and OPA policy packaging rules.
- `frontend/console.md` — Next.js management console, RBAC-aware navigation, sample landing page/test client expectations, and UX telemetry requirements.
- `implementation-plan.md` — Detailed implementation workstreams and completion status

Each subsection calls out required secrets, configuration templates, validation steps, and operational procedures. All documentation reflects the production-ready state of the system.

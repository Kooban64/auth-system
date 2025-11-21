# Universal Auth System

A production-grade, TypeScript-first authentication and compliance platform built around APISIX, Keycloak, Vault, OPA, etcd, MongoDB, and Ballerine. Features zero-trust security, multi-tenant architecture, device fingerprinting, KYC compliance, and comprehensive audit logging.

## 🚀 Quick Start

### Automated Setup (Recommended)
```bash
# Clone the repository
git clone <repository-url>
cd auth-system

# Run interactive setup
pnpm install
pnpm run setup
```

The setup script will:
- Generate cryptographically secure passwords
- Configure your domain and environment
- Create the `.env` file with all required settings
- Optionally encrypt sensitive passwords

### Manual Setup
```bash
# Copy environment template
cp .env.example .env

# Edit with your configuration
# ... manual configuration ...

# Validate setup
pnpm run bootstrap
```

## 🏗️ Architecture

- **API Gateway**: APISIX with OIDC authentication and OPA authorization
- **Identity Management**: Keycloak with MFA, social login, and RBAC
- **Secrets Management**: Vault with dynamic credentials and PKI
- **Authorization**: OPA policies for fine-grained access control
- **Audit Logging**: MongoDB with structured event storage
- **Compliance**: Ballerine KYC workflows and device fingerprinting
- **Monitoring**: Prometheus, Loki, Grafana stack

## 📚 Documentation

- **[Deployment Guide](docs/deployment.md)** - Step-by-step setup instructions
- **[Architecture](docs/architecture/blueprint.md)** - System design and data flows
- **[Operations](docs/operations/)** - Maintenance, backup, and troubleshooting
- **[Security](docs/security/)** - RBAC, MFA, and compliance features

## 🛠️ Development

```bash
# Install dependencies
pnpm install

# Type checking
pnpm run typecheck

# Validation
pnpm run validate-deployment

# Development server
pnpm run dev
```

## 🔐 Security Features

- **Zero-Trust Architecture**: Every component communicates over mTLS
- **Device Intelligence**: Browser fingerprinting and behavioral analysis
- **Multi-Factor Authentication**: WebAuthn, TOTP, email/SMS verification
- **KYC Compliance**: Tiered verification with Ballerine integration
- **Audit Trails**: Comprehensive logging with MongoDB storage
- **Policy Enforcement**: OPA-based authorization with geo-fencing

## 📊 Monitoring

- **Real-time Dashboards**: Grafana with security and performance metrics
- **Structured Logging**: Loki aggregation with device/geo metadata
- **Alerting**: Prometheus rules for security events and system health
- **Audit Analytics**: MongoDB queries for compliance reporting

## 🤝 Contributing

This system is designed for enterprise production use. All components follow strict TypeScript standards with comprehensive testing and security hardening.

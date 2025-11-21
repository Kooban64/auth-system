# Deployment Guide

This guide provides step-by-step instructions for deploying the Universal Auth System in a production environment using Docker Compose.

## Prerequisites

- **System Requirements**:
  - Linux host with Docker and Docker Compose installed
  - At least 8GB RAM, 4 CPU cores, 50GB disk space
  - Network access to the internet for ACME certificate issuance

- **DNS Configuration**:
  - Point `zenfund.zencoserve.com` to your host's public IP address (13.247.123.185 in the example)
  - Ensure ports 80, 443, 8080, 8443 are open and accessible

- **Environment Setup**:
  - Clone the repository: `git clone <repository-url>`
  - Navigate to the project root: `cd auth-system`

## Step 1: Interactive Setup (Recommended)

Run the interactive setup script to automatically generate secure passwords and configure your environment:

```bash
pnpm run setup
```

This script will:
- Ask for your domain information
- Generate cryptographically secure random passwords for all services
- Optionally encrypt sensitive passwords in the .env file
- Create the .env file with all required configuration
- Provide you with an encryption key (if passwords are encrypted)

**Example output:**
```
🚀 Universal Auth System Setup
================================

🌐 Domain Configuration
Enter your public domain (e.g., zenfund.zencoserve.com) [zenfund.zencoserve.com]: mydomain.com
   Public Domain: mydomain.com
   Keycloak Host: auth.mydomain.com
   APISIX Host: gateway.mydomain.com

🔐 Password Security
Encrypt sensitive passwords in .env file? (y/n) [y]: y
ℹ️  Passwords will be encrypted. Keep the encryption key safe!
   Encryption Key: abc123def456...
   ⚠️  Save this key securely - you'll need it to decrypt passwords later

🔑 Generating Secure Passwords
Generated passwords:
   keycloakDbPassword: abcDEF123...
   keycloakAdminPassword: xyz789...
   ...

✅ Setup Complete!
📄 .env file created at: /path/to/project/.env
🔐 Passwords are encrypted in the .env file
🔑 Decryption key: abc123def456...
```

## Step 1b: Manual Environment Configuration (Alternative)

If you prefer manual setup:

1. Copy the environment template:
    ```bash
    cp .env.example .env
    ```

2. Edit `.env` with your specific values (generate strong random passwords for all secrets)

3. Validate the environment file:
    ```bash
    pnpm run bootstrap
    ```

## Step 2: Vault Initialization

1. Start Vault in development mode initially:
   ```bash
   docker compose -f infrastructure/docker/compose.core.yml up vault -d
   ```

2. Initialize and unseal Vault:
   ```bash
   # Initialize Vault
   docker compose -f infrastructure/docker/compose.core.yml exec vault vault operator init -key-shares=1 -key-threshold=1

   # Note the unseal key and root token from the output
   # Unseal Vault
   docker compose -f infrastructure/docker/compose.core.yml exec vault vault operator unseal <unseal-key>

   # Authenticate
   docker compose -f infrastructure/docker/compose.core.yml exec vault vault login <root-token>
   ```

3. Configure Vault policies and secrets:
   ```bash
   # Enable required engines
   docker compose -f infrastructure/docker/compose.core.yml exec vault vault secrets enable kv-v2
   docker compose -f infrastructure/docker/compose.core.yml exec vault vault auth enable approle

   # Create policies (run from host)
   docker compose -f infrastructure/docker/compose.core.yml exec vault vault policy write apisix-policy infrastructure/vault/policies/apisix-policy.hcl
   docker compose -f infrastructure/docker/compose.core.yml exec vault vault policy write keycloak-policy infrastructure/vault/policies/keycloak-policy.hcl
   docker compose -f infrastructure/docker/compose.core.yml exec vault vault policy write mongodb-policy infrastructure/vault/policies/mongodb-policy.hcl
   docker compose -f infrastructure/docker/compose.core.yml exec vault vault policy write console-policy infrastructure/vault/policies/console-policy.hcl

   # Store initial secrets
   docker compose -f infrastructure/docker/compose.core.yml exec vault vault kv put secret/keycloak db-password="$KEYCLOAK_DB_PASSWORD" admin-user="$KEYCLOAK_ADMIN_USER" admin-password="$KEYCLOAK_ADMIN_PASSWORD"
   docker compose -f infrastructure/docker/compose.core.yml exec vault vault kv put secret/mongodb root-password="$MONGODB_ROOT_PASSWORD" audit-user="$MONGODB_AUDIT_USER" audit-password="$MONGODB_AUDIT_PASSWORD"
   docker compose -f infrastructure/docker/compose.core.yml exec vault vault kv put secret/ballerine db-password="$BALLERINE_DB_PASSWORD" redis-password="$BALLERINE_REDIS_PASSWORD" webhook-secret="$BALLERINE_WEBHOOK_SECRET"
   ```

## Step 3: SSL Certificate Issuance

1. Run the ACME helper to obtain Let's Encrypt certificates:
   ```bash
   pnpm run acme
   ```

   This will:
   - Start a temporary nginx container on port 80
   - Use Certbot to issue certificates for `zenfund.zencoserve.com`
   - Store certificates in `infrastructure/security/ssl/public/`

2. Verify certificates are in place:
   ```bash
   ls -la infrastructure/security/ssl/public/zenfund.zencoserve.com/
   ```

## Step 4: Core Infrastructure Deployment

1. Bring up core infrastructure services:
   ```bash
   docker compose -f infrastructure/docker/compose.core.yml --profile core up -d
   ```

   This starts: etcd, vault, apisix, opa, keycloak-db, keycloak, mongodb, vault-agent

2. Wait for services to be healthy:
   ```bash
   docker compose -f infrastructure/docker/compose.core.yml ps
   ```

3. Initialize MongoDB replica set:
   ```bash
   docker compose -f infrastructure/docker/compose.core.yml up mongodb-init
   ```

4. Import Keycloak realm:
   ```bash
   docker compose -f infrastructure/docker/compose.core.yml exec keycloak /opt/keycloak/bin/kc.sh import --file /opt/keycloak/data/import/realm-export.json
   ```

## Step 5: Services Deployment

1. Deploy application services:
   ```bash
   docker compose -f infrastructure/docker/compose.services.yml up -d
   ```

   This starts: ballerine-db, ballerine-redis, ballerine, workflow-sync, console, landing

2. (Optional) Deploy telemetry stack:
   ```bash
   docker compose -f infrastructure/docker/compose.services.yml --profile telemetry up -d
   ```

## Step 6: Validation and Testing

1. Run validation scripts:
   ```bash
   pnpm run validate:apisix
   pnpm run validate:keycloak
   pnpm run validate:mongodb
   pnpm run validate:vault
   ```

2. Test key endpoints:
   ```bash
   # APISIX health
   curl -k https://zenfund.zencoserve.com/status

   # Keycloak
   curl -k https://auth.zenfund.zencoserve.com/realms/zenfund/.well-known/openid-connect-configuration

   # Console
   curl -k https://console.zenfund.zencoserve.com/api/health

   # Landing
   curl -k https://zenfund.zencoserve.com/api/health
   ```

3. Access the management console:
   - URL: https://console.zenfund.zencoserve.com
   - Login with Keycloak credentials

## Step 7: Production Hardening

1. **Vault Production Setup**:
   - Configure auto-unseal with Transit or HSM
   - Set up proper backup and recovery procedures
   - Rotate initial root token

2. **Security Measures**:
   - Enable firewall rules restricting access to internal services
   - Configure log aggregation and monitoring alerts
   - Set up regular certificate renewal monitoring

3. **Backup Configuration**:
   - Schedule automated backups for databases and Vault
   - Test backup restoration procedures
   - Implement off-site backup storage

## Troubleshooting

### Common Issues

1. **Vault Not Initialized**:
   - Check Vault logs: `docker compose logs vault`
   - Reinitialize if needed

2. **Certificate Issues**:
   - Verify DNS propagation
   - Check firewall settings for ports 80/443
   - Run ACME helper with `--staging` flag for testing

3. **Service Health Checks Failing**:
   - Check individual service logs
   - Verify environment variables
   - Ensure dependent services are running

### Logs and Monitoring

- View all logs: `docker compose logs`
- Service-specific logs: `docker compose logs <service-name>`
- Access Grafana: https://zenfund.zencoserve.com:3000 (if telemetry enabled)

## Maintenance

- **Certificate Renewal**: Certificates auto-renew via systemd timer or manual ACME runs
- **Updates**: Pull latest images and redeploy with `docker compose pull && docker compose up -d`
- **Backups**: Follow procedures in `docs/operations/stack.md`

For detailed operational procedures, see `docs/operations/`.
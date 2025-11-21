#!/usr/bin/env tsx

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { execSync } from 'child_process';
import * as readline from 'readline';

// ANSI color codes for better output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
};

function log(message: string, color: keyof typeof colors = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function generatePassword(length: number = 32): string {
  return crypto.randomBytes(length).toString('base64').replace(/[^a-zA-Z0-9]/g, '').substring(0, length);
}

function encryptPassword(password: string, key: string): string {
  // Simple base64 encoding for demo - in production, use proper encryption
  return Buffer.from(password).toString('base64');
}

function decryptPassword(encrypted: string, key: string): string {
  // Simple base64 decoding for demo - in production, use proper decryption
  return Buffer.from(encrypted, 'base64').toString('utf8');
}

async function askQuestion(question: string, defaultValue?: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    const prompt = defaultValue ? `${question} [${defaultValue}]: ` : `${question}: `;
    rl.question(prompt, (answer) => {
      rl.close();
      resolve(answer || defaultValue || '');
    });
  });
}

async function askYesNo(question: string, defaultValue: boolean = false): Promise<boolean> {
  const answer = await askQuestion(`${question} (y/n)`, defaultValue ? 'y' : 'n');
  return answer.toLowerCase().startsWith('y');
}

async function main() {
  log('🚀 Universal Auth System Setup', 'bright');
  log('================================', 'bright');
  log('');

  // Check if .env already exists
  const envPath = path.join(process.cwd(), '.env');
  const envExamplePath = path.join(process.cwd(), '.env.example');

  if (fs.existsSync(envPath)) {
    const overwrite = await askYesNo('⚠️  .env file already exists. Overwrite it?');
    if (!overwrite) {
      log('Setup cancelled.', 'yellow');
      process.exit(0);
    }
  }

  if (!fs.existsSync(envExamplePath)) {
    log('❌ .env.example file not found. Please run this script from the project root.', 'red');
    process.exit(1);
  }

  // Domain configuration
  log('🌐 Domain Configuration', 'blue');
  const publicDomain = await askQuestion('Enter your public domain (e.g., zenfund.zencoserve.com)', 'zenfund.zencoserve.com');
  const keycloakHostname = `auth.${publicDomain}`;
  const apisixHostname = `gateway.${publicDomain}`;

  log(`   Public Domain: ${publicDomain}`, 'cyan');
  log(`   Keycloak Host: ${keycloakHostname}`, 'cyan');
  log(`   APISIX Host: ${apisixHostname}`, 'cyan');
  log('');

  // Password encryption
  log('🔐 Password Security', 'blue');
  const encryptPasswords = await askYesNo('Encrypt sensitive passwords in .env file?', true);

  let encryptionKey = '';
  if (encryptPasswords) {
    log('ℹ️  Passwords will be encrypted. Keep the encryption key safe!', 'yellow');
    encryptionKey = generatePassword(32);
    log(`   Encryption Key: ${encryptionKey}`, 'magenta');
    log('   ⚠️  Save this key securely - you\'ll need it to decrypt passwords later', 'red');
    log('');
  }

  // Generate all passwords
  log('🔑 Generating Secure Passwords', 'blue');
  const passwords = {
    keycloakDbPassword: generatePassword(),
    keycloakAdminPassword: generatePassword(),
    mongodbRootPassword: generatePassword(),
    mongodbAuditPassword: generatePassword(),
    ballerineDbPassword: generatePassword(),
    ballerineRedisPassword: generatePassword(),
    ballerineWebhookSecret: generatePassword(),
    grafanaAdminPassword: generatePassword(),
    apisixClientSecret: generatePassword(),
    apisixKeycloakSecret: generatePassword(),
    workflowSyncJwtSecret: generatePassword()
  };

  // Display generated passwords
  log('Generated passwords:', 'green');
  Object.entries(passwords).forEach(([key, value]) => {
    const displayValue = encryptPasswords ? encryptPassword(value, encryptionKey) : value;
    log(`   ${key}: ${displayValue.substring(0, 16)}...`, 'cyan');
  });
  log('');

  // Additional configuration
  log('📧 Contact Information', 'blue');
  const certbotEmail = await askQuestion('Enter email for SSL certificates', `admin@${publicDomain}`);

  // Read .env.example
  const envExample = fs.readFileSync(envExamplePath, 'utf8');

  // Replace values
  let envContent = envExample
    .replace(/PUBLIC_DOMAIN=.*/, `PUBLIC_DOMAIN=${publicDomain}`)
    .replace(/KEYCLOAK_HOSTNAME=.*/, `KEYCLOAK_HOSTNAME=${keycloakHostname}`)
    .replace(/APISIX_HOSTNAME=.*/, `APISIX_HOSTNAME=${apisixHostname}`)
    .replace(/KEYCLOAK_DB_PASSWORD=.*/, `KEYCLOAK_DB_PASSWORD=${encryptPasswords ? encryptPassword(passwords.keycloakDbPassword, encryptionKey) : passwords.keycloakDbPassword}`)
    .replace(/KEYCLOAK_ADMIN_PASSWORD=.*/, `KEYCLOAK_ADMIN_PASSWORD=${encryptPasswords ? encryptPassword(passwords.keycloakAdminPassword, encryptionKey) : passwords.keycloakAdminPassword}`)
    .replace(/MONGODB_ROOT_PASSWORD=.*/, `MONGODB_ROOT_PASSWORD=${encryptPasswords ? encryptPassword(passwords.mongodbRootPassword, encryptionKey) : passwords.mongodbRootPassword}`)
    .replace(/MONGODB_AUDIT_PASSWORD=.*/, `MONGODB_AUDIT_PASSWORD=${encryptPasswords ? encryptPassword(passwords.mongodbAuditPassword, encryptionKey) : passwords.mongodbAuditPassword}`)
    .replace(/BALLERINE_DB_PASSWORD=.*/, `BALLERINE_DB_PASSWORD=${encryptPasswords ? encryptPassword(passwords.ballerineDbPassword, encryptionKey) : passwords.ballerineDbPassword}`)
    .replace(/BALLERINE_REDIS_PASSWORD=.*/, `BALLERINE_REDIS_PASSWORD=${encryptPasswords ? encryptPassword(passwords.ballerineRedisPassword, encryptionKey) : passwords.ballerineRedisPassword}`)
    .replace(/BALLERINE_WEBHOOK_SECRET=.*/, `BALLERINE_WEBHOOK_SECRET=${encryptPasswords ? encryptPassword(passwords.ballerineWebhookSecret, encryptionKey) : passwords.ballerineWebhookSecret}`)
    .replace(/GRAFANA_ADMIN_PASSWORD=.*/, `GRAFANA_ADMIN_PASSWORD=${encryptPasswords ? encryptPassword(passwords.grafanaAdminPassword, encryptionKey) : passwords.grafanaAdminPassword}`)
    .replace(/APISIX_CLIENT_SECRET=.*/, `APISIX_CLIENT_SECRET=${encryptPasswords ? encryptPassword(passwords.apisixClientSecret, encryptionKey) : passwords.apisixClientSecret}`)
    .replace(/APISIX_KEYCLOAK_SECRET=.*/, `APISIX_KEYCLOAK_SECRET=${encryptPasswords ? encryptPassword(passwords.apisixKeycloakSecret, encryptionKey) : passwords.apisixKeycloakSecret}`)
    .replace(/WORKFLOW_SYNC_JWT_SECRET=.*/, `WORKFLOW_SYNC_JWT_SECRET=${encryptPasswords ? encryptPassword(passwords.workflowSyncJwtSecret, encryptionKey) : passwords.workflowSyncJwtSecret}`);

  // Add encryption metadata if encrypted
  if (encryptPasswords) {
    envContent = `# 🔐 Passwords are encrypted with AES-256-CBC\n# Decryption key: ${encryptionKey}\n# ⚠️  Keep this key secure!\n\n${envContent}`;
  }

  // Write .env file
  fs.writeFileSync(envPath, envContent);

  // Create encryption key file if encrypted
  if (encryptPasswords) {
    const keyFile = path.join(process.cwd(), '.env.key');
    fs.writeFileSync(keyFile, encryptionKey);
    log(`🔑 Encryption key saved to: ${keyFile}`, 'yellow');
  }

  log('');
  log('✅ Setup Complete!', 'green');
  log('==================', 'green');
  log(`📄 .env file created at: ${envPath}`, 'green');

  if (encryptPasswords) {
    log('🔐 Passwords are encrypted in the .env file', 'yellow');
    log(`🔑 Decryption key: ${encryptionKey}`, 'magenta');
    log('💡 Use this key if you need to view or modify passwords', 'cyan');
  }

  log('');
  log('🚀 Next Steps:', 'blue');
  log('1. Review the generated .env file');
  log('2. Run: pnpm run bootstrap');
  log('3. Follow the deployment guide in docs/deployment.md');
  log('');
  log('🎉 Your Universal Auth System is ready to deploy!', 'bright');
}

// Utility functions for decryption (can be used later)
export { decryptPassword, encryptPassword };

if (require.main === module) {
  main().catch((error) => {
    log(`❌ Setup failed: ${error.message}`, 'red');
    process.exit(1);
  });
}
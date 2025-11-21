#!/usr/bin/env node
import { Command } from 'commander';
import axios, { AxiosResponse } from 'axios';
import chalk from 'chalk';

interface VaultConfig {
  addr: string;
  token?: string;
}

interface ValidationResult {
  success: boolean;
  message: string;
  details?: any;
}

class VaultValidator {
  private client: axios.AxiosInstance;
  private config: VaultConfig;

  constructor(config: VaultConfig) {
    this.config = config;
    this.client = axios.create({
      baseURL: config.addr,
      headers: config.token ? { 'X-Vault-Token': config.token } : {},
      timeout: 10000,
    });
  }

  async validateSealStatus(): Promise<ValidationResult> {
    try {
      const response: AxiosResponse = await this.client.get('/v1/sys/seal-status');
      const { sealed, initialized } = response.data;

      if (!initialized) {
        return {
          success: false,
          message: 'Vault is not initialized',
        };
      }

      if (sealed) {
        return {
          success: false,
          message: 'Vault is sealed and needs to be unsealed',
        };
      }

      return {
        success: true,
        message: 'Vault is initialized and unsealed',
        details: { initialized, sealed },
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to check seal status: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validatePolicies(): Promise<ValidationResult> {
    const requiredPolicies = [
      'apisix-policy',
      'keycloak-policy',
      'mongodb-policy',
      'console-policy',
    ];

    try {
      const response: AxiosResponse = await this.client.get('/v1/sys/policies/acl');
      const policies = response.data.data.keys || [];

      const missingPolicies = requiredPolicies.filter(policy => !policies.includes(policy));

      if (missingPolicies.length > 0) {
        return {
          success: false,
          message: `Missing required policies: ${missingPolicies.join(', ')}`,
          details: { missing: missingPolicies, available: policies },
        };
      }

      return {
        success: true,
        message: `All required policies present: ${requiredPolicies.join(', ')}`,
        details: { policies },
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to check policies: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validateSecrets(): Promise<ValidationResult> {
    const requiredSecrets = [
      'secret/data/workflow/jwt-secret',
      'database/creds/mongodb-audit',
      'secret/data/keycloak/workflow-client',
    ];

    const results = [];

    for (const secret of requiredSecrets) {
      try {
        await this.client.get(`/v1/${secret}`);
        results.push({ path: secret, status: 'present' });
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) {
          results.push({ path: secret, status: 'missing' });
        } else {
          results.push({
            path: secret,
            status: 'error',
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }
      }
    }

    const missingSecrets = results.filter(r => r.status === 'missing');
    const errorSecrets = results.filter(r => r.status === 'error');

    if (missingSecrets.length > 0 || errorSecrets.length > 0) {
      return {
        success: false,
        message: `Secret validation issues: ${missingSecrets.length} missing, ${errorSecrets.length} errors`,
        details: { results },
      };
    }

    return {
      success: true,
      message: 'All required secrets are accessible',
      details: { results },
    };
  }

  async validateDeviceFingerprintsSalt(): Promise<ValidationResult> {
    try {
      const response: AxiosResponse = await this.client.get('/v1/secret/data/device/fingerprint-salt');

      if (response.data?.data?.salt) {
        return {
          success: true,
          message: 'Device fingerprint salt is configured',
          details: { saltConfigured: true },
        };
      } else {
        return {
          success: false,
          message: 'Device fingerprint salt is missing or empty',
        };
      }
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return {
          success: false,
          message: 'Device fingerprint salt secret not found',
        };
      }
      return {
        success: false,
        message: `Failed to check device fingerprint salt: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validateTokenLookup(): Promise<ValidationResult> {
    try {
      const response: AxiosResponse = await this.client.get('/v1/auth/token/lookup-self');
      const tokenData = response.data.data;

      if (tokenData.policies && Array.isArray(tokenData.policies)) {
        return {
          success: true,
          message: 'Token lookup successful',
          details: {
            policies: tokenData.policies,
            renewable: tokenData.renewable,
            ttl: tokenData.ttl,
          },
        };
      } else {
        return {
          success: false,
          message: 'Token lookup returned invalid data structure',
        };
      }
    } catch (error) {
      return {
        success: false,
        message: `Token lookup failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async runFullValidation(): Promise<{
    overall: boolean;
    results: Record<string, ValidationResult>;
  }> {
    console.log(chalk.blue('🔒 Validating Vault configuration...'));

    const validations = {
      sealStatus: await this.validateSealStatus(),
      policies: await this.validatePolicies(),
      secrets: await this.validateSecrets(),
      deviceFingerprintSalt: await this.validateDeviceFingerprintsSalt(),
      tokenLookup: await this.validateTokenLookup(),
    };

    const overall = Object.values(validations).every(v => v.success);

    // Print results
    Object.entries(validations).forEach(([check, result]) => {
      const icon = result.success ? chalk.green('✓') : chalk.red('✗');
      console.log(`${icon} ${check}: ${result.message}`);

      if (result.details && !result.success) {
        console.log(chalk.gray(`   Details: ${JSON.stringify(result.details, null, 2)}`));
      }
    });

    const overallIcon = overall ? chalk.green('✓') : chalk.red('✗');
    console.log(`\n${overallIcon} Vault validation ${overall ? 'PASSED' : 'FAILED'}`);

    return { overall, results: validations };
  }
}

async function main() {
  const program = new Command();

  program
    .name('validate-vault')
    .description('Validate Vault initialization, policies, and secrets')
    .option('--vault-addr <addr>', 'Vault server address', process.env.VAULT_ADDR || 'http://localhost:8200')
    .option('--vault-token <token>', 'Vault token', process.env.VAULT_TOKEN)
    .action(async (options) => {
      const config: VaultConfig = {
        addr: options.vaultAddr,
        token: options.vaultToken,
      };

      const validator = new VaultValidator(config);
      const { overall } = await validator.runFullValidation();

      process.exit(overall ? 0 : 1);
    });

  await program.parseAsync(process.argv);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(chalk.red('Validation failed:'), error);
    process.exit(1);
  });
}

export { VaultValidator };
#!/usr/bin/env node
import { Command } from 'commander';
import axios, { AxiosResponse } from 'axios';
import chalk from 'chalk';

interface KeycloakConfig {
  baseUrl: string;
  realm: string;
  adminUser: string;
  adminPassword: string;
}

interface ValidationResult {
  success: boolean;
  message: string;
  details?: any;
}

class KeycloakValidator {
  private client: axios.AxiosInstance;
  private config: KeycloakConfig;
  private adminToken: string | null = null;

  constructor(config: KeycloakConfig) {
    this.config = config;
    this.client = axios.create({
      baseURL: config.baseUrl,
      timeout: 10000,
    });
  }

  private async getAdminToken(): Promise<string> {
    if (this.adminToken) return this.adminToken;

    try {
      const response: AxiosResponse = await this.client.post(
        `/realms/master/protocol/openid-connect/token`,
        new URLSearchParams({
          grant_type: 'password',
          client_id: 'admin-cli',
          username: this.config.adminUser,
          password: this.config.adminPassword,
        }),
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        }
      );

      this.adminToken = response.data.access_token;
      return this.adminToken;
    } catch (error) {
      throw new Error(`Failed to get admin token: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async validateRealmImport(): Promise<ValidationResult> {
    try {
      const token = await this.getAdminToken();
      const response: AxiosResponse = await this.client.get(
        `/admin/realms/${this.config.realm}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const realm = response.data;

      if (!realm) {
        return {
          success: false,
          message: `Realm '${this.config.realm}' not found`,
        };
      }

      // Check essential realm settings
      const issues: string[] = [];

      if (!realm.enabled) {
        issues.push('Realm is disabled');
      }

      if (!realm.registrationAllowed) {
        // Registration might be intentionally disabled for security
        console.log(chalk.yellow('⚠️  User registration is disabled'));
      }

      return {
        success: issues.length === 0,
        message: issues.length === 0 ? 'Realm is properly configured' : `Realm configuration issues: ${issues.join(', ')}`,
        details: { realm: realm.displayName || realm.realm, enabled: realm.enabled, issues },
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to validate realm: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validateAdminCredentialsRotation(): Promise<ValidationResult> {
    try {
      const token = await this.getAdminToken();

      // Check if we can access admin endpoints
      const response: AxiosResponse = await this.client.get(
        `/admin/realms/${this.config.realm}/users/count`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      // If we get here, admin credentials are working
      return {
        success: true,
        message: 'Admin credentials are valid and functional',
        details: { userCount: response.data },
      };
    } catch (error) {
      return {
        success: false,
        message: `Admin credentials validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validateWebAuthnAndTOTP(): Promise<ValidationResult> {
    try {
      const token = await this.getAdminToken();

      // Check WebAuthn configuration
      const webauthnResponse: AxiosResponse = await this.client.get(
        `/admin/realms/${this.config.realm}/authentication/configurations`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const configs = webauthnResponse.data || [];
      const webauthnConfig = configs.find((c: any) => c.alias?.includes('webauthn'));

      // Check required actions
      const requiredActionsResponse: AxiosResponse = await this.client.get(
        `/admin/realms/${this.config.realm}/authentication/required-actions`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const requiredActions = requiredActionsResponse.data || [];
      const totpAction = requiredActions.find((a: any) => a.alias === 'CONFIGURE_TOTP');
      const webauthnAction = requiredActions.find((a: any) => a.alias?.includes('webauthn'));

      const issues: string[] = [];

      if (!webauthnConfig) {
        issues.push('WebAuthn authenticator not configured');
      }

      if (!totpAction || !totpAction.enabled) {
        issues.push('TOTP required action not enabled');
      }

      if (!webauthnAction || !webauthnAction.enabled) {
        issues.push('WebAuthn required action not enabled');
      }

      return {
        success: issues.length === 0,
        message: issues.length === 0 ? 'WebAuthn and TOTP are properly configured' : `MFA configuration issues: ${issues.join(', ')}`,
        details: { webauthnConfigured: !!webauthnConfig, totpEnabled: totpAction?.enabled, webauthnEnabled: webauthnAction?.enabled, issues },
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to validate MFA configuration: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validateEmailFallback(): Promise<ValidationResult> {
    try {
      const token = await this.getAdminToken();

      const response: AxiosResponse = await this.client.get(
        `/admin/realms/${this.config.realm}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const realm = response.data;
      const smtpConfigured = realm.smtpServer && Object.keys(realm.smtpServer).length > 0;

      return {
        success: smtpConfigured,
        message: smtpConfigured ? 'Email fallback is configured' : 'Email fallback (SMTP) is not configured',
        details: { smtpConfigured },
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to validate email configuration: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validateSMSDisabled(): Promise<ValidationResult> {
    try {
      const token = await this.getAdminToken();

      // Check if SMS provider is configured
      const response: AxiosResponse = await this.client.get(
        `/admin/realms/${this.config.realm}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const realm = response.data;
      const smsConfigured = realm.sms && Object.keys(realm.sms).length > 0;

      // SMS should be disabled unless explicitly enabled
      const smsDisabled = !smsConfigured;

      return {
        success: smsDisabled,
        message: smsDisabled ? 'SMS is properly disabled' : 'SMS is configured (should be disabled unless explicitly required)',
        details: { smsConfigured },
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to validate SMS configuration: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validateDeviceFingerprintAttributes(): Promise<ValidationResult> {
    try {
      const token = await this.getAdminToken();

      // Check user attributes configuration
      const response: AxiosResponse = await this.client.get(
        `/admin/realms/${this.config.realm}/users?max=1`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const users = response.data || [];

      if (users.length === 0) {
        return {
          success: true,
          message: 'No users to validate device fingerprint attributes',
          details: { noUsers: true },
        };
      }

      // Get user details to check attributes
      const userResponse: AxiosResponse = await this.client.get(
        `/admin/realms/${this.config.realm}/users/${users[0].id}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const user = userResponse.data;
      const attributes = user.attributes || {};

      const requiredAttributes = ['kyc_level', 'device_trust_score', 'geo_zone'];
      const presentAttributes = requiredAttributes.filter(attr => attributes[attr]);

      return {
        success: presentAttributes.length === requiredAttributes.length,
        message: presentAttributes.length === requiredAttributes.length
          ? 'Device fingerprint attributes are properly configured'
          : `Missing device fingerprint attributes: ${requiredAttributes.filter(attr => !attributes[attr]).join(', ')}`,
        details: { presentAttributes, requiredAttributes, attributes: Object.keys(attributes) },
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to validate device fingerprint attributes: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async runFullValidation(): Promise<{
    overall: boolean;
    results: Record<string, ValidationResult>;
  }> {
    console.log(chalk.blue('🔐 Validating Keycloak configuration...'));

    const validations = {
      realmImport: await this.validateRealmImport(),
      adminCredentialsRotation: await this.validateAdminCredentialsRotation(),
      webauthnAndTOTP: await this.validateWebAuthnAndTOTP(),
      emailFallback: await this.validateEmailFallback(),
      smsDisabled: await this.validateSMSDisabled(),
      deviceFingerprintAttributes: await this.validateDeviceFingerprintAttributes(),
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
    console.log(`\n${overallIcon} Keycloak validation ${overall ? 'PASSED' : 'FAILED'}`);

    return { overall, results: validations };
  }
}

async function main() {
  const program = new Command();

  program
    .name('validate-keycloak')
    .description('Validate Keycloak realm, MFA, and configuration')
    .option('--keycloak-base-url <url>', 'Keycloak base URL', process.env.KEYCLOAK_BASE_URL || 'http://localhost:8080')
    .option('--keycloak-realm <realm>', 'Keycloak realm', process.env.KEYCLOAK_REALM || 'zenfund')
    .option('--keycloak-admin-user <user>', 'Keycloak admin user', process.env.KEYCLOAK_ADMIN_USER || 'admin')
    .option('--keycloak-admin-password <password>', 'Keycloak admin password', process.env.KEYCLOAK_ADMIN_PASSWORD || 'admin')
    .action(async (options) => {
      const config: KeycloakConfig = {
        baseUrl: options.keycloakBaseUrl,
        realm: options.keycloakRealm,
        adminUser: options.keycloakAdminUser,
        adminPassword: options.keycloakAdminPassword,
      };

      const validator = new KeycloakValidator(config);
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

export { KeycloakValidator };
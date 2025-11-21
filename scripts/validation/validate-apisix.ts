#!/usr/bin/env node
import { Command } from 'commander';
import axios, { AxiosResponse } from 'axios';
import chalk from 'chalk';

interface APISIXConfig {
  baseUrl: string;
  adminUrl: string;
  adminKey?: string;
}

interface ValidationResult {
  success: boolean;
  message: string;
  details?: any;
}

class APISIXValidator {
  private client: axios.AxiosInstance;
  private adminClient: axios.AxiosInstance;
  private config: APISIXConfig;

  constructor(config: APISIXConfig) {
    this.config = config;
    this.client = axios.create({
      baseURL: config.baseUrl,
      timeout: 10000,
    });

    this.adminClient = axios.create({
      baseURL: config.adminUrl,
      headers: config.adminKey ? { 'X-API-Key': config.adminKey } : {},
      timeout: 10000,
    });
  }

  async validateHealthCheck(): Promise<ValidationResult> {
    try {
      const response: AxiosResponse = await this.client.get('/healthz');
      const isHealthy = response.status === 200;

      return {
        success: isHealthy,
        message: isHealthy ? 'APISIX health check passed' : 'APISIX health check failed',
        details: { status: response.status, response: response.data },
      };
    } catch (error) {
      return {
        success: false,
        message: `APISIX health check failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validateRoutes(): Promise<ValidationResult> {
    try {
      const response: AxiosResponse = await this.adminClient.get('/apisix/admin/routes');
      const routes = response.data?.data?.rows || [];

      const requiredRoutes = [
        '/api/console/*',
        '/api/landing/*',
        '/api/workflow-sync/*',
        '/healthz',
      ];

      const existingRoutes = routes.map((route: any) => route.uri || route.uris?.[0]);
      const missingRoutes = requiredRoutes.filter(route =>
        !existingRoutes.some((existing: string) => existing === route)
      );

      if (missingRoutes.length > 0) {
        return {
          success: false,
          message: `Missing required routes: ${missingRoutes.join(', ')}`,
          details: { missing: missingRoutes, existing: existingRoutes },
        };
      }

      return {
        success: true,
        message: `All required routes present: ${requiredRoutes.join(', ')}`,
        details: { routes: existingRoutes },
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to check routes: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validatePlugins(): Promise<ValidationResult> {
    try {
      const response: AxiosResponse = await this.adminClient.get('/apisix/admin/routes');
      const routes = response.data?.data?.rows || [];

      const routeValidations = routes.map((route: any) => {
        const uri = route.uri || route.uris?.[0];
        const plugins = route.plugins || {};

        const issues: string[] = [];

        // Check OIDC plugin for protected routes
        if (uri?.includes('/api/') && !uri?.includes('/healthz')) {
          if (!plugins['openid-connect']) {
            issues.push(`${uri}: missing openid-connect plugin`);
          }
          if (!plugins.opa) {
            issues.push(`${uri}: missing opa plugin`);
          }
        }

        // Check CORS plugin
        if (!plugins.cors) {
          issues.push(`${uri}: missing cors plugin`);
        }

        return { uri, issues };
      });

      const allIssues = routeValidations.flatMap(v => v.issues);

      if (allIssues.length > 0) {
        return {
          success: false,
          message: `Plugin validation issues found: ${allIssues.length} issues`,
          details: { issues: allIssues, validations: routeValidations },
        };
      }

      return {
        success: true,
        message: 'All routes have required plugins configured',
        details: { validations: routeValidations },
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to validate plugins: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validateOIDCConfiguration(): Promise<ValidationResult> {
    try {
      const response: AxiosResponse = await this.adminClient.get('/apisix/admin/routes');
      const routes = response.data?.data?.rows || [];

      const oidcIssues: string[] = [];

      routes.forEach((route: any) => {
        const uri = route.uri || route.uris?.[0];
        const oidcPlugin = route.plugins?.['openid-connect'];

        if (oidcPlugin) {
          // Check required OIDC fields
          const requiredFields = ['client_id', 'client_secret', 'discovery'];
          const missingFields = requiredFields.filter(field => !oidcPlugin[field]);

          if (missingFields.length > 0) {
            oidcIssues.push(`${uri}: missing OIDC fields: ${missingFields.join(', ')}`);
          }

          // Check discovery endpoint
          if (oidcPlugin.discovery && !oidcPlugin.discovery.includes('zenfund.zencoserve.com')) {
            oidcIssues.push(`${uri}: OIDC discovery endpoint may be incorrect`);
          }
        }
      });

      if (oidcIssues.length > 0) {
        return {
          success: false,
          message: `OIDC configuration issues: ${oidcIssues.length} issues`,
          details: { issues: oidcIssues },
        };
      }

      return {
        success: true,
        message: 'OIDC configuration is valid',
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to validate OIDC configuration: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validateOPAIntegration(): Promise<ValidationResult> {
    try {
      const response: AxiosResponse = await this.adminClient.get('/apisix/admin/routes');
      const routes = response.data?.data?.rows || [];

      const opaIssues: string[] = [];

      routes.forEach((route: any) => {
        const uri = route.uri || route.uris?.[0];
        const opaPlugin = route.plugins?.opa;

        if (opaPlugin) {
          // Check OPA configuration
          if (!opaPlugin.host || opaPlugin.host !== 'opa') {
            opaIssues.push(`${uri}: OPA host not configured correctly`);
          }
          if (opaPlugin.port !== 8181) {
            opaIssues.push(`${uri}: OPA port should be 8181`);
          }
          if (opaPlugin.policy !== 'authz') {
            opaIssues.push(`${uri}: OPA policy should be 'authz'`);
          }
        } else if (uri?.includes('/api/') && !uri?.includes('/healthz')) {
          opaIssues.push(`${uri}: missing OPA plugin for protected route`);
        }
      });

      if (opaIssues.length > 0) {
        return {
          success: false,
          message: `OPA integration issues: ${opaIssues.length} issues`,
          details: { issues: opaIssues },
        };
      }

      return {
        success: true,
        message: 'OPA integration is properly configured',
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to validate OPA integration: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validateDeviceGeoHeaders(): Promise<ValidationResult> {
    try {
      const response: AxiosResponse = await this.adminClient.get('/apisix/admin/routes');
      const routes = response.data?.data?.rows || [];

      const headerIssues: string[] = [];

      routes.forEach((route: any) => {
        const uri = route.uri || route.uris?.[0];
        const corsPlugin = route.plugins?.cors;

        if (corsPlugin && uri?.includes('/api/')) {
          const allowedHeaders = corsPlugin.allow_headers || [];

          const requiredHeaders = ['X-Device-Fingerprint', 'X-Geo-Location'];
          const missingHeaders = requiredHeaders.filter(header =>
            !allowedHeaders.some((allowed: string) =>
              allowed.toLowerCase().includes(header.toLowerCase())
            )
          );

          if (missingHeaders.length > 0) {
            headerIssues.push(`${uri}: missing device/geo headers in CORS: ${missingHeaders.join(', ')}`);
          }
        }
      });

      if (headerIssues.length > 0) {
        return {
          success: false,
          message: `Device/geo header configuration issues: ${headerIssues.length} issues`,
          details: { issues: headerIssues },
        };
      }

      return {
        success: true,
        message: 'Device and geo headers are properly configured in CORS',
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to validate device/geo headers: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async validateWAFAndRateLimiting(): Promise<ValidationResult> {
    try {
      const response: AxiosResponse = await this.adminClient.get('/apisix/admin/routes');
      const routes = response.data?.data?.rows || [];

      const securityIssues: string[] = [];

      routes.forEach((route: any) => {
        const uri = route.uri || route.uris?.[0];
        const plugins = route.plugins || {};

        // Check for WAF plugin (if configured)
        if (!plugins.waf && uri?.includes('/api/')) {
          // WAF might be optional, so we'll note it but not fail
          console.log(chalk.yellow(`⚠️  ${uri}: WAF plugin not configured`));
        }

        // Check for rate limiting
        if (!plugins['limit-req'] && !plugins['limit-count'] && uri?.includes('/api/')) {
          securityIssues.push(`${uri}: missing rate limiting plugin`);
        }
      });

      if (securityIssues.length > 0) {
        return {
          success: false,
          message: `Security plugin issues: ${securityIssues.length} issues`,
          details: { issues: securityIssues },
        };
      }

      return {
        success: true,
        message: 'Security plugins (WAF, rate limiting) are configured',
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to validate security plugins: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  async runFullValidation(): Promise<{
    overall: boolean;
    results: Record<string, ValidationResult>;
  }> {
    console.log(chalk.blue('🌐 Validating APISIX configuration...'));

    const validations = {
      healthCheck: await this.validateHealthCheck(),
      routes: await this.validateRoutes(),
      plugins: await this.validatePlugins(),
      oidcConfiguration: await this.validateOIDCConfiguration(),
      opaIntegration: await this.validateOPAIntegration(),
      deviceGeoHeaders: await this.validateDeviceGeoHeaders(),
      wafAndRateLimiting: await this.validateWAFAndRateLimiting(),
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
    console.log(`\n${overallIcon} APISIX validation ${overall ? 'PASSED' : 'FAILED'}`);

    return { overall, results: validations };
  }
}

async function main() {
  const program = new Command();

  program
    .name('validate-apisix')
    .description('Validate APISIX routes, plugins, and configuration')
    .option('--apisix-base-url <url>', 'APISIX base URL', process.env.APISIX_BASE_URL || 'http://localhost:9080')
    .option('--apisix-admin-url <url>', 'APISIX admin URL', process.env.APISIX_ADMIN_URL || 'http://localhost:9180')
    .option('--apisix-admin-key <key>', 'APISIX admin key', process.env.APISIX_ADMIN_KEY)
    .action(async (options) => {
      const config: APISIXConfig = {
        baseUrl: options.apisixBaseUrl,
        adminUrl: options.apisixAdminUrl,
        adminKey: options.apisixAdminKey,
      };

      const validator = new APISIXValidator(config);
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

export { APISIXValidator };
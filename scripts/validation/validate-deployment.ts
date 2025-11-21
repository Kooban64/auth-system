#!/usr/bin/env node
import { Command } from 'commander';
import { spawn } from 'child_process';
import chalk from 'chalk';
import path from 'path';

interface ValidationResult {
  success: boolean;
  message: string;
  details?: any;
}

class DeploymentValidator {
  private projectRoot: string;

  constructor(projectRoot: string = process.cwd()) {
    this.projectRoot = projectRoot;
  }

  private async runCommand(command: string, args: string[] = [], cwd?: string): Promise<{ success: boolean; output: string; error?: string }> {
    return new Promise((resolve) => {
      const child = spawn(command, args, {
        cwd: cwd || this.projectRoot,
        stdio: 'pipe',
        shell: true,
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        resolve({
          success: code === 0,
          output: stdout,
          error: stderr,
        });
      });

      child.on('error', (error) => {
        resolve({
          success: false,
          output: stdout,
          error: error.message,
        });
      });
    });
  }

  async validateTypeScriptCompilation(): Promise<ValidationResult> {
    console.log(chalk.blue('🔧 Checking TypeScript compilation...'));

    const results = [];

    // Check packages
    const packages = [
      'packages/audit-service',
      'packages/device-fingerprinting',
      'packages/policy-bundler',
      'apps/console',
      'services/workflow-sync',
      'scripts/bootstrap',
      'scripts/acme',
      'scripts/validation',
      'tests',
    ];

    for (const pkg of packages) {
      const pkgPath = path.join(this.projectRoot, pkg);
      const result = await this.runCommand('npm', ['run', 'type-check'], pkgPath);

      results.push({
        package: pkg,
        success: result.success,
        output: result.output,
        error: result.error,
      });

      if (!result.success) {
        console.log(chalk.red(`✗ ${pkg}: TypeScript compilation failed`));
        if (result.error) {
          console.log(chalk.gray(`   Error: ${result.error}`));
        }
      } else {
        console.log(chalk.green(`✓ ${pkg}: TypeScript compilation passed`));
      }
    }

    const failedPackages = results.filter(r => !r.success);

    return {
      success: failedPackages.length === 0,
      message: failedPackages.length === 0
        ? 'All TypeScript services compile successfully'
        : `${failedPackages.length} packages failed TypeScript compilation`,
      details: { results, failedCount: failedPackages.length },
    };
  }

  async validateVaultHealth(): Promise<ValidationResult> {
    console.log(chalk.blue('🔒 Checking Vault health...'));

    const result = await this.runCommand('npm', ['run', 'validate-vault'], path.join(this.projectRoot, 'scripts/validation'));

    return {
      success: result.success,
      message: result.success ? 'Vault validation passed' : 'Vault validation failed',
      details: { output: result.output, error: result.error },
    };
  }

  async validateAPISIXHealth(): Promise<ValidationResult> {
    console.log(chalk.blue('🌐 Checking APISIX health...'));

    const result = await this.runCommand('npm', ['run', 'validate-apisix'], path.join(this.projectRoot, 'scripts/validation'));

    return {
      success: result.success,
      message: result.success ? 'APISIX validation passed' : 'APISIX validation failed',
      details: { output: result.output, error: result.error },
    };
  }

  async validateKeycloakHealth(): Promise<ValidationResult> {
    console.log(chalk.blue('🔐 Checking Keycloak health...'));

    const result = await this.runCommand('npm', ['run', 'validate-keycloak'], path.join(this.projectRoot, 'scripts/validation'));

    return {
      success: result.success,
      message: result.success ? 'Keycloak validation passed' : 'Keycloak validation failed',
      details: { output: result.output, error: result.error },
    };
  }

  async validateMongoDBHealth(): Promise<ValidationResult> {
    console.log(chalk.blue('🗄️  Checking MongoDB health...'));

    const result = await this.runCommand('npm', ['run', 'validate-mongodb'], path.join(this.projectRoot, 'scripts/validation'));

    return {
      success: result.success,
      message: result.success ? 'MongoDB validation passed' : 'MongoDB validation failed',
      details: { output: result.output, error: result.error },
    };
  }

  async validateServiceHealth(): Promise<ValidationResult> {
    console.log(chalk.blue('🏥 Checking service health endpoints...'));

    const result = await this.runCommand('npm', ['run', 'validate-health'], path.join(this.projectRoot, 'scripts/validation'));

    return {
      success: result.success,
      message: result.success ? 'Service health checks passed' : 'Service health checks failed',
      details: { output: result.output, error: result.error },
    };
  }

  async validateIntegrationTests(): Promise<ValidationResult> {
    console.log(chalk.blue('🧪 Running integration tests...'));

    const result = await this.runCommand('npm', ['run', 'test:integration'], path.join(this.projectRoot, 'tests'));

    return {
      success: result.success,
      message: result.success ? 'Integration tests passed' : 'Integration tests failed',
      details: { output: result.output, error: result.error },
    };
  }

  async validateEnvironmentVariables(): Promise<ValidationResult> {
    console.log(chalk.blue('🔧 Checking environment variables...'));

    const result = await this.runCommand('npm', ['run', 'validate-bootstrap'], path.join(this.projectRoot, 'scripts/validation'));

    return {
      success: result.success,
      message: result.success ? 'Environment validation passed' : 'Environment validation failed',
      details: { output: result.output, error: result.error },
    };
  }

  async validateACMEConfiguration(): Promise<ValidationResult> {
    console.log(chalk.blue('🔒 Checking ACME certificate configuration...'));

    const result = await this.runCommand('npm', ['run', 'validate-acme'], path.join(this.projectRoot, 'scripts/validation'));

    return {
      success: result.success,
      message: result.success ? 'ACME validation passed' : 'ACME validation failed',
      details: { output: result.output, error: result.error },
    };
  }

  async runFullValidation(): Promise<{
    overall: boolean;
    results: Record<string, ValidationResult>;
  }> {
    console.log(chalk.bold.blue('🚀 Starting comprehensive deployment validation...\n'));

    const validations = {
      typescriptCompilation: await this.validateTypeScriptCompilation(),
      environmentVariables: await this.validateEnvironmentVariables(),
      vaultHealth: await this.validateVaultHealth(),
      apisixHealth: await this.validateAPISIXHealth(),
      keycloakHealth: await this.validateKeycloakHealth(),
      mongodbHealth: await this.validateMongoDBHealth(),
      serviceHealth: await this.validateServiceHealth(),
      acmeConfiguration: await this.validateACMEConfiguration(),
      integrationTests: await this.validateIntegrationTests(),
    };

    console.log(chalk.bold.blue('\n📊 Validation Summary:'));

    const overall = Object.values(validations).every(v => v.success);

    // Print results
    Object.entries(validations).forEach(([check, result]) => {
      const icon = result.success ? chalk.green('✓') : chalk.red('✗');
      console.log(`${icon} ${check}: ${result.message}`);
    });

    const overallIcon = overall ? chalk.green('✅') : chalk.red('❌');
    const statusText = overall ? 'PASSED' : 'FAILED';

    console.log(chalk.bold(`\n${overallIcon} DEPLOYMENT VALIDATION ${statusText}`));

    if (!overall) {
      console.log(chalk.yellow('\n🔍 Detailed error information:'));
      Object.entries(validations).forEach(([check, result]) => {
        if (!result.success && result.details?.error) {
          console.log(chalk.red(`\n${check} errors:`));
          console.log(chalk.gray(result.details.error));
        }
      });
    }

    return { overall, results: validations };
  }
}

async function main() {
  const program = new Command();

  program
    .name('validate-deployment')
    .description('Run comprehensive deployment validation checks')
    .option('--project-root <path>', 'Project root directory', process.cwd())
    .action(async (options) => {
      const validator = new DeploymentValidator(options.projectRoot);
      const { overall } = await validator.runFullValidation();

      process.exit(overall ? 0 : 1);
    });

  await program.parseAsync(process.argv);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(chalk.red('Deployment validation failed:'), error);
    process.exit(1);
  });
}

export { DeploymentValidator };
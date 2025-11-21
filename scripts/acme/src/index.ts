#!/usr/bin/env node
import chalk from "chalk";
import { Command } from "commander";
import { config } from "dotenv";

import { orchestrateAcme } from "./lib/orchestrate.js";

config();

const program = new Command();

program
  .name("acme-helper")
  .description("Issue and renew TLS certificates for zenfund.zencoserve.com via Let's Encrypt")
  .option("--domain <domain>", "Primary domain", process.env.PUBLIC_DOMAIN)
  .option("--email <email>", "Notification email", process.env.CERTBOT_CONTACT_EMAIL)
  .option("--staging", "Use Let's Encrypt staging endpoint", false)
  .action(async (options) => {
    try {
      await orchestrateAcme({
        domain: options.domain,
        email: options.email,
        staging: options.staging
      });
      console.log(chalk.green("ACME flow completed."));
    } catch (error) {
      console.error(chalk.red(`ACME flow failed: ${(error as Error).message}`));
      process.exit(1);
    }
  });

program.parse(process.argv);

#!/usr/bin/env node
import chalk from "chalk";
import { Command } from "commander";
import { config } from "dotenv";

import { ensureEnv } from "./lib/ensure-env.js";

config();

const program = new Command();

program
  .name("bootstrap")
  .description("Prepare environment variables and secrets for the auth stack")
  .option("-e, --env <path>", "Path to .env file", ".env")
  .action(async (options) => {
    try {
      ensureEnv(options.env);
      console.log(chalk.green("Environment file validated."));
    } catch (error) {
      console.error(chalk.red((error as Error).message));
      process.exit(1);
    }
  });

program.parse(process.argv);

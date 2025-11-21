import { Command } from "commander";
import { config } from "dotenv";
import { bundlePolicies } from "./lib/bundle.js";

config();

const program = new Command();

program
  .name("policy-bundler")
  .description("Package OPA policies into tar bundles")
  .option("-i, --input <path>", "Policy directory", "infrastructure/opa/policies")
  .option("-o, --output <path>", "Destination directory", "dist/policies")
  .option("-n, --name <string>", "Bundle base name", "authz")
  .action(async (options) => {
    await bundlePolicies(options.input, options.output, options.name);
  });

program.parse(process.argv);

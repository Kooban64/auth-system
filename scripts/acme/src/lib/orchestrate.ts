import fs from "node:fs";
import path from "node:path";

import chalk from "chalk";
import { execa } from "execa";

interface OrchestrateOptions {
  domain?: string;
  email?: string;
  staging?: boolean;
}

const ensureOption = (value: string | undefined, key: string): string => {
  if (!value) {
    throw new Error(`Missing required option: ${key}`);
  }
  return value;
};

const ensurePaths = (pathsToCheck: string[]): void => {
  pathsToCheck.forEach((p) => {
    if (!fs.existsSync(p)) {
      throw new Error(`Required path missing: ${p}`);
    }
  });
};

export const orchestrateAcme = async ({ domain, email, staging = false }: OrchestrateOptions): Promise<void> => {
  const targetDomain = ensureOption(domain, "domain");
  const contactEmail = ensureOption(email, "email");

  const challengeDir = path.resolve("infrastructure/security/ssl/public");
  ensurePaths([challengeDir]);

  console.log(chalk.blue(`\n==> Preparing ACME helper for ${targetDomain}`));

  await execa("docker", ["compose", "-f", "infrastructure/docker/compose.core.yml", "stop", "apisix"], {
    stdio: "inherit"
  });

  console.log(chalk.blue("Launching temporary nginx for ACME challenge"));
  await execa(
    "docker",
    [
      "run",
      "-d",
      "--rm",
      "--name",
      "acme-challenge",
      "-p",
      "80:80",
      "-v",
      `${challengeDir}:/usr/share/nginx/html/.well-known/acme-challenge`,
      "nginx:alpine"
    ],
    {
      stdio: "inherit"
    }
  );

  const certbotArgs = [
    "certonly",
    "--webroot",
    "-w",
    challengeDir,
    "-d",
    targetDomain,
    "--email",
    contactEmail,
    "--agree-tos",
    "--non-interactive",
    "--expand"
  ];

  if (staging) {
    certbotArgs.push("--staging");
  }

  console.log(chalk.blue("Requesting certificates via certbot"));
  await execa("certbot", certbotArgs, { stdio: "inherit" });

  console.log(chalk.blue("Copying certificates into APISIX directory"));
  const certDir = path.join("/etc/letsencrypt/live", targetDomain);
  const outputDir = path.join("infrastructure/security/ssl/public", targetDomain);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  await execa("cp", ["-L", path.join(certDir, "fullchain.pem"), path.join(outputDir, "server.crt")]);
  await execa("cp", ["-L", path.join(certDir, "privkey.pem"), path.join(outputDir, "server.key")]);

  console.log(chalk.blue("Stopping temporary nginx"));
  await execa("docker", ["stop", "acme-challenge"], { stdio: "inherit" }).catch(() => undefined);

  console.log(chalk.blue("Restarting APISIX"));
  await execa("docker", ["compose", "-f", "infrastructure/docker/compose.core.yml", "up", "-d", "apisix"], {
    stdio: "inherit"
  });
};

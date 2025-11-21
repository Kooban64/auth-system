import Fastify from "fastify";
import { config } from "dotenv";
import { register, collectDefaultMetrics } from "prom-client";
import { AuditService, type AuditServiceConfig } from "audit-service";
import { handleWebhook, initializeWebhookServices } from "./webhook.js";
import { WorkflowSyncConfig } from "./types.js";

config();

// Initialize audit service
const auditConfig: AuditServiceConfig = {
  mongodb: {
    uri: process.env.MONGODB_URI || "mongodb://localhost:27017",
    database: process.env.MONGODB_AUDIT_DATABASE || "audit",
    tls: {
      enabled: process.env.MONGODB_TLS_ENABLED === "true",
      caFile: process.env.MONGODB_CA_FILE,
      certFile: process.env.MONGODB_CERT_FILE,
      keyFile: process.env.MONGODB_KEY_FILE,
    },
    connection: {
      maxPoolSize: Number(process.env.MONGODB_MAX_POOL_SIZE) || 10,
      serverSelectionTimeoutMS: Number(process.env.MONGODB_SERVER_SELECTION_TIMEOUT) || 5000,
      socketTimeoutMS: Number(process.env.MONGODB_SOCKET_TIMEOUT) || 45000,
      maxIdleTimeMS: Number(process.env.MONGODB_MAX_IDLE_TIME) || 30000,
    },
  },
  vault: {
    addr: process.env.VAULT_ADDR || "http://vault:8200",
    token: process.env.VAULT_TOKEN || "",
    credsPath: process.env.VAULT_MONGODB_CREDS_PATH || "database/creds/mongodb-audit",
  },
  logging: {
    level: (process.env.LOG_LEVEL as any) || "info",
    format: (process.env.LOG_FORMAT as "json" | "simple") || "json",
  },
};

// Workflow sync service configuration
const workflowConfig: WorkflowSyncConfig = {
  port: Number(process.env.WORKFLOW_SYNC_PORT ?? 4000),
  keycloak: {
    baseUrl: process.env.KEYCLOAK_BASE_URL || "http://keycloak:8080",
    realm: process.env.KEYCLOAK_REALM || "zenfund",
    clientId: process.env.KEYCLOAK_CLIENT_ID || "workflow-sync-client",
    clientSecret: process.env.KEYCLOAK_CLIENT_SECRET || "",
  },
  vault: {
    addr: process.env.VAULT_ADDR || "http://vault:8200",
    token: process.env.VAULT_TOKEN || "",
    workflowSecretPath: process.env.VAULT_WORKFLOW_SECRET_PATH || "secret/data/workflow/jwt-secret",
    keycloakSecretPath: process.env.VAULT_KEYCLOAK_SECRET_PATH || "secret/data/keycloak/workflow-client",
  },
  audit: {
    mongodbUri: process.env.MONGODB_URI || "mongodb://localhost:27017",
    database: process.env.MONGODB_AUDIT_DATABASE || "audit",
  },
};

let auditService: AuditService;

async function initializeServices() {
  try {
    auditService = await AuditService.getInstance(auditConfig);
    console.log("Audit service initialized successfully");

    // Initialize webhook services with configuration
    initializeWebhookServices(workflowConfig, auditService);
    console.log("Webhook services initialized successfully");
  } catch (error) {
    console.error("Failed to initialize services:", error);
    process.exit(1);
  }
}

const server = Fastify({ logger: true });

// Enable default metrics collection
collectDefaultMetrics();

server.get("/metrics", async (request, reply) => {
  reply.type(register.contentType);
  return register.metrics();
});

server.post("/webhook/ballerine", handleWebhook);

// Graceful shutdown
async function shutdown() {
  console.log("Shutting down workflow sync service...");
  if (auditService) {
    await auditService.shutdown();
  }
  await server.close();
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

async function start() {
  await initializeServices();

  server
    .listen({ port: workflowConfig.port, host: "0.0.0.0" })
    .then(() => console.log(`Workflow sync listening on ${workflowConfig.port}`))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}

start();

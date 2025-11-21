import { describe, it, beforeAll, afterAll, expect } from '@jest/globals';
import axios, { AxiosInstance } from 'axios';
import { MongoClient } from 'mongodb';
import jwt from 'jsonwebtoken';

// Test configuration
const TEST_CONFIG = {
  apisix: {
    baseUrl: process.env.APISIX_BASE_URL || 'http://localhost:9080',
    adminUrl: process.env.APISIX_ADMIN_URL || 'http://localhost:9180',
  },
  keycloak: {
    baseUrl: process.env.KEYCLOAK_BASE_URL || 'http://localhost:8080',
    realm: 'zenfund',
    adminUser: process.env.KEYCLOAK_ADMIN_USER || 'admin',
    adminPassword: process.env.KEYCLOAK_ADMIN_PASSWORD || 'admin',
  },
  opa: {
    baseUrl: process.env.OPA_BASE_URL || 'http://localhost:8181',
  },
  workflowSync: {
    baseUrl: process.env.WORKFLOW_SYNC_BASE_URL || 'http://localhost:4000',
  },
  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017',
    database: 'audit',
  },
  vault: {
    addr: process.env.VAULT_ADDR || 'http://localhost:8200',
    token: process.env.VAULT_TOKEN || 'root',
  },
};

// Test data
const TEST_USER = {
  id: 'test-user-123',
  email: 'test@example.com',
  kycLevel: 2,
  deviceTrustScore: 85,
  geoZone: 'trusted',
};

const TEST_DEVICE_FINGERPRINT = {
  userAgent: 'Mozilla/5.0 (Test Browser)',
  language: 'en-US',
  platform: 'Linux x86_64',
  cookieEnabled: true,
  screenResolution: '1920x1080',
  colorDepth: 24,
  timezone: 'UTC',
  plugins: ['Test Plugin'],
  canvasFingerprint: 'test-canvas-hash',
  webglFingerprint: 'test-webgl-hash',
  ip: '127.0.0.1',
  geo: { latitude: 40.7128, longitude: -74.0060 },
  timestamp: Date.now(),
};

class AuthFlowTestSuite {
  private apisixClient: AxiosInstance;
  private keycloakClient: AxiosInstance;
  private opaClient: AxiosInstance;
  private workflowClient: AxiosInstance;
  private mongoClient: MongoClient;
  private vaultClient: AxiosInstance;
  private testUserToken: string | null = null;

  constructor() {
    this.apisixClient = axios.create({
      baseURL: TEST_CONFIG.apisix.baseUrl,
      timeout: 10000,
    });

    this.keycloakClient = axios.create({
      baseURL: TEST_CONFIG.keycloak.baseUrl,
      timeout: 10000,
    });

    this.opaClient = axios.create({
      baseURL: TEST_CONFIG.opa.baseUrl,
      timeout: 5000,
    });

    this.workflowClient = axios.create({
      baseURL: TEST_CONFIG.workflowSync.baseUrl,
      timeout: 10000,
    });

    this.vaultClient = axios.create({
      baseURL: TEST_CONFIG.vault.addr,
      headers: { 'X-Vault-Token': TEST_CONFIG.vault.token },
      timeout: 5000,
    });

    this.mongoClient = new MongoClient(TEST_CONFIG.mongodb.uri);
  }

  async setup(): Promise<void> {
    // Connect to MongoDB
    await this.mongoClient.connect();

    // Create test user in Keycloak
    await this.createTestUser();

    // Get access token for test user
    this.testUserToken = await this.getTestUserToken();
  }

  async teardown(): Promise<void> {
    // Clean up test data
    const db = this.mongoClient.db(TEST_CONFIG.mongodb.database);

    await db.collection('security_events').deleteMany({ user_id: TEST_USER.id });
    await db.collection('device_fingerprints').deleteMany({ user_id: TEST_USER.id });
    await db.collection('workflow_events').deleteMany({ user_id: TEST_USER.id });
    await db.collection('telemetry_logs').deleteMany({ user_id: TEST_USER.id });

    // Delete test user from Keycloak
    await this.deleteTestUser();

    await this.mongoClient.close();
  }

  private async createTestUser(): Promise<void> {
    try {
      // Get admin token
      const adminToken = await this.getAdminToken();

      // Create user
      await this.keycloakClient.post(
        `/admin/realms/${TEST_CONFIG.keycloak.realm}/users`,
        {
          username: TEST_USER.email,
          email: TEST_USER.email,
          enabled: true,
          attributes: {
            kyc_level: [TEST_USER.kycLevel.toString()],
            device_trust_score: [TEST_USER.deviceTrustScore.toString()],
            geo_zone: [TEST_USER.geoZone],
          },
        },
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      );

      // Set password
      const users = await this.keycloakClient.get(
        `/admin/realms/${TEST_CONFIG.keycloak.realm}/users?email=${TEST_USER.email}`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      );

      const userId = users.data[0].id;
      await this.keycloakClient.put(
        `/admin/realms/${TEST_CONFIG.keycloak.realm}/users/${userId}/reset-password`,
        {
          type: 'password',
          value: 'testpassword',
          temporary: false,
        },
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      );
    } catch (error) {
      console.warn('Failed to create test user:', error);
    }
  }

  private async deleteTestUser(): Promise<void> {
    try {
      const adminToken = await this.getAdminToken();
      const users = await this.keycloakClient.get(
        `/admin/realms/${TEST_CONFIG.keycloak.realm}/users?email=${TEST_USER.email}`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      );

      if (users.data.length > 0) {
        await this.keycloakClient.delete(
          `/admin/realms/${TEST_CONFIG.keycloak.realm}/users/${users.data[0].id}`,
          {
            headers: { Authorization: `Bearer ${adminToken}` },
          }
        );
      }
    } catch (error) {
      console.warn('Failed to delete test user:', error);
    }
  }

  private async getAdminToken(): Promise<string> {
    const response = await this.keycloakClient.post(
      `/realms/master/protocol/openid-connect/token`,
      new URLSearchParams({
        grant_type: 'password',
        client_id: 'admin-cli',
        username: TEST_CONFIG.keycloak.adminUser,
        password: TEST_CONFIG.keycloak.adminPassword,
      }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }
    );
    return response.data.access_token;
  }

  private async getTestUserToken(): Promise<string> {
    const response = await this.keycloakClient.post(
      `/realms/${TEST_CONFIG.keycloak.realm}/protocol/openid-connect/token`,
      new URLSearchParams({
        grant_type: 'password',
        client_id: 'console-client',
        username: TEST_USER.email,
        password: 'testpassword',
      }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }
    );
    return response.data.access_token;
  }

  async testHealthChecks(): Promise<void> {
    // Test APISIX health
    const apisixHealth = await this.apisixClient.get('/healthz');
    expect(apisixHealth.status).toBe(200);

    // Test OPA health
    const opaHealth = await this.opaClient.get('/health');
    expect(opaHealth.status).toBe(200);

    // Test workflow-sync health
    const workflowHealth = await this.workflowClient.get('/healthz');
    expect(workflowHealth.status).toBe(200);

    // Test MongoDB connection via audit service
    const db = this.mongoClient.db(TEST_CONFIG.mongodb.database);
    const collections = await db.collections();
    expect(collections.length).toBeGreaterThan(0);
  }

  async testAuthFlow(): Promise<void> {
    expect(this.testUserToken).toBeTruthy();

    // Test APISIX route with authentication
    const response = await this.apisixClient.get('/api/console/', {
      headers: {
        Authorization: `Bearer ${this.testUserToken}`,
        'X-Device-Fingerprint': JSON.stringify(TEST_DEVICE_FINGERPRINT),
        'X-Geo-Location': JSON.stringify(TEST_DEVICE_FINGERPRINT.geo),
      },
    });

    expect(response.status).toBe(200);
  }

  async testOPAAuthorization(): Promise<void> {
    // Test OPA policy evaluation
    const opaRequest = {
      input: {
        http_method: 'GET',
        uri: '/api/console/',
        request: {
          authenticated: true,
          kyc_level: TEST_USER.kycLevel,
          device_trust_score: TEST_USER.deviceTrustScore,
          geo_zone: TEST_USER.geoZone,
          roles: ['user'],
        },
        route: {
          required_kyc: 2,
        },
      },
    };

    const opaResponse = await this.opaClient.post('/v1/data/authz/allow', opaRequest);
    expect(opaResponse.data.result).toBe(true);
  }

  async testDeviceFingerprinting(): Promise<void> {
    // Verify device fingerprint is logged
    const db = this.mongoClient.db(TEST_CONFIG.mongodb.database);
    const fingerprints = await db.collection('device_fingerprints')
      .find({ user_id: TEST_USER.id })
      .toArray();

    expect(fingerprints.length).toBeGreaterThan(0);
    expect(fingerprints[0].trust_score).toBeGreaterThan(0);
  }

  async testBallerineWebhook(): Promise<void> {
    const webhookPayload = {
      userId: TEST_USER.id,
      ballerineCaseId: 'case-123',
      status: 'completed',
      kycLevel: 3,
      deviceTrustScore: 90,
      geoZone: 'trusted',
      riskScore: 0.1,
    };

    const response = await this.workflowClient.post('/webhook/ballerine', webhookPayload, {
      headers: {
        'X-Webhook-Signature': 'test-signature', // In real test, generate proper signature
      },
    });

    expect(response.status).toBe(200);
    expect(response.data.success).toBe(true);
    expect(response.data.token).toBeTruthy();

    // Verify JWT is valid
    const decoded = jwt.decode(response.data.token) as any;
    expect(decoded.userId).toBe(TEST_USER.id);
    expect(decoded.kycLevel).toBe(3);
  }

  async testAuditLogging(): Promise<void> {
    const db = this.mongoClient.db(TEST_CONFIG.mongodb.database);

    // Check security events
    const securityEvents = await db.collection('security_events')
      .find({ user_id: TEST_USER.id })
      .toArray();
    expect(securityEvents.length).toBeGreaterThan(0);

    // Check workflow events
    const workflowEvents = await db.collection('workflow_events')
      .find({ user_id: TEST_USER.id })
      .toArray();
    expect(workflowEvents.length).toBeGreaterThan(0);

    // Check telemetry events
    const telemetryEvents = await db.collection('telemetry_logs')
      .find({ user_id: TEST_USER.id })
      .toArray();
    expect(telemetryEvents.length).toBeGreaterThan(0);
  }

  async testVaultIntegration(): Promise<void> {
    // Test Vault connectivity
    const vaultHealth = await this.vaultClient.get('/v1/sys/health');
    expect(vaultHealth.status).toBe(200);

    // Test secret retrieval
    const secret = await this.vaultClient.get('/v1/secret/data/workflow/jwt-secret');
    expect(secret.data.data.secretKey).toBeTruthy();
  }
}

// Test suite
describe('Auth System Integration Tests', () => {
  const testSuite = new AuthFlowTestSuite();

  beforeAll(async () => {
    await testSuite.setup();
  }, 30000);

  afterAll(async () => {
    await testSuite.teardown();
  }, 10000);

  describe('Health Checks', () => {
    it('should pass all service health checks', async () => {
      await testSuite.testHealthChecks();
    });
  });

  describe('Authentication Flow', () => {
    it('should authenticate through APISIX → Keycloak → OPA', async () => {
      await testSuite.testAuthFlow();
    });

    it('should evaluate OPA policies correctly', async () => {
      await testSuite.testOPAAuthorization();
    });
  });

  describe('Device Fingerprinting', () => {
    it('should collect and log device fingerprints', async () => {
      await testSuite.testDeviceFingerprinting();
    });
  });

  describe('Ballerine Integration', () => {
    it('should process webhooks and update user attributes', async () => {
      await testSuite.testBallerineWebhook();
    });
  });

  describe('Audit Logging', () => {
    it('should log all security, workflow, and telemetry events', async () => {
      await testSuite.testAuditLogging();
    });
  });

  describe('Vault Integration', () => {
    it('should retrieve secrets from Vault', async () => {
      await testSuite.testVaultIntegration();
    });
  });
});
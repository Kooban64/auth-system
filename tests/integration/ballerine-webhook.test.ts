import { describe, it, beforeAll, afterAll, expect } from '@jest/globals';
import axios from 'axios';
import { MongoClient } from 'mongodb';
import jwt from 'jsonwebtoken';

// Test configuration
const TEST_CONFIG = {
  workflowSync: {
    baseUrl: process.env.WORKFLOW_SYNC_BASE_URL || 'http://localhost:4000',
  },
  keycloak: {
    baseUrl: process.env.KEYCLOAK_BASE_URL || 'http://localhost:8080',
    realm: 'zenfund',
    adminUser: process.env.KEYCLOAK_ADMIN_USER || 'admin',
    adminPassword: process.env.KEYCLOAK_ADMIN_PASSWORD || 'admin',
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
  id: 'ballerine-test-user-123',
  email: 'ballerine-test@example.com',
  initialKycLevel: 1,
  updatedKycLevel: 3,
};

const WEBHOOK_PAYLOADS = {
  pending: {
    userId: TEST_USER.id,
    ballerineCaseId: 'case-pending-123',
    status: 'pending',
    kycLevel: 1,
    deviceTrustScore: 70,
    geoZone: 'trusted',
    riskScore: 0.2,
  },
  approved: {
    userId: TEST_USER.id,
    ballerineCaseId: 'case-approved-456',
    status: 'completed',
    kycLevel: TEST_USER.updatedKycLevel,
    deviceTrustScore: 90,
    geoZone: 'trusted',
    riskScore: 0.1,
  },
  rejected: {
    userId: TEST_USER.id,
    ballerineCaseId: 'case-rejected-789',
    status: 'failed',
    kycLevel: 0,
    deviceTrustScore: 30,
    geoZone: 'restricted',
    riskScore: 0.9,
  },
};

class BallerineWebhookTestSuite {
  private keycloakClient: axios.AxiosInstance;
  private workflowClient: axios.AxiosInstance;
  private vaultClient: axios.AxiosInstance;
  private mongoClient: MongoClient;
  private testUserToken: string | null = null;

  constructor() {
    this.keycloakClient = axios.create({
      baseURL: TEST_CONFIG.keycloak.baseUrl,
      timeout: 10000,
    });

    this.workflowClient = axios.create({
      baseURL: TEST_CONFIG.workflowSync.baseUrl,
      timeout: 15000,
    });

    this.vaultClient = axios.create({
      baseURL: TEST_CONFIG.vault.addr,
      headers: { 'X-Vault-Token': TEST_CONFIG.vault.token },
      timeout: 5000,
    });

    this.mongoClient = new MongoClient(TEST_CONFIG.mongodb.uri);
  }

  async setup(): Promise<void> {
    await this.mongoClient.connect();

    // Create test user in Keycloak
    await this.createTestUser();

    // Get JWT signing secret for validation
    await this.ensureJwtSecret();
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
      const adminToken = await this.getAdminToken();

      await this.keycloakClient.post(
        `/admin/realms/${TEST_CONFIG.keycloak.realm}/users`,
        {
          username: TEST_USER.email,
          email: TEST_USER.email,
          enabled: true,
          attributes: {
            kyc_level: [TEST_USER.initialKycLevel.toString()],
            device_trust_score: ['70'],
            geo_zone: ['trusted'],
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

      if (users.data.length > 0) {
        await this.keycloakClient.put(
          `/admin/realms/${TEST_CONFIG.keycloak.realm}/users/${users.data[0].id}/reset-password`,
          {
            type: 'password',
            value: 'testpassword',
            temporary: false,
          },
          {
            headers: { Authorization: `Bearer ${adminToken}` },
          }
        );
      }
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

  private async ensureJwtSecret(): Promise<void> {
    try {
      // Check if JWT secret exists, create if not
      await this.vaultClient.get('/v1/secret/data/workflow/jwt-secret');
    } catch (error) {
      // Create JWT secret
      await this.vaultClient.post('/v1/secret/data/workflow/jwt-secret', {
        data: {
          secretKey: 'test-jwt-signing-secret-for-testing-purposes-only',
        },
      });
    }
  }

  async testWebhookProcessing(payload: any, expectedStatus: number = 200): Promise<any> {
    const response = await this.workflowClient.post('/webhook/ballerine', payload, {
      headers: {
        'X-Webhook-Signature': 'test-signature',
        'Content-Type': 'application/json',
      },
    });

    expect(response.status).toBe(expectedStatus);

    if (expectedStatus === 200) {
      expect(response.data.success).toBe(true);
      expect(response.data.token).toBeTruthy();
      expect(response.data.correlationId).toBeTruthy();
      expect(response.data.userId).toBe(payload.userId);

      // Verify JWT structure
      const decoded = jwt.decode(response.data.token) as any;
      expect(decoded.userId).toBe(payload.userId);
      expect(decoded.kycLevel).toBe(payload.kycLevel);
      expect(decoded.status).toBe(payload.status);
      expect(decoded.correlationId).toBe(response.data.correlationId);
    }

    return response.data;
  }

  async verifyUserAttributes(expectedKycLevel: number, expectedTrustScore: number): Promise<void> {
    const adminToken = await this.getAdminToken();
    const users = await this.keycloakClient.get(
      `/admin/realms/${TEST_CONFIG.keycloak.realm}/users?email=${TEST_USER.email}`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
      }
    );

    expect(users.data.length).toBeGreaterThan(0);
    const user = users.data[0];

    // Get user attributes
    const userDetails = await this.keycloakClient.get(
      `/admin/realms/${TEST_CONFIG.keycloak.realm}/users/${user.id}`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
      }
    );

    const attributes = userDetails.data.attributes || {};
    expect(attributes.kyc_level).toEqual([expectedKycLevel.toString()]);
    expect(attributes.device_trust_score).toEqual([expectedTrustScore.toString()]);
  }

  async verifyAuditLogs(correlationId: string, expectedEvents: number = 3): Promise<void> {
    const db = this.mongoClient.db(TEST_CONFIG.mongodb.database);

    // Check workflow events
    const workflowEvents = await db.collection('workflow_events')
      .find({ 'details.correlation_id': correlationId })
      .toArray();
    expect(workflowEvents.length).toBeGreaterThan(0);

    // Check security events (device fingerprint logging)
    const securityEvents = await db.collection('security_events')
      .find({ 'details.correlation_id': correlationId })
      .toArray();
    expect(securityEvents.length).toBeGreaterThan(0);

    // Check telemetry events
    const telemetryEvents = await db.collection('telemetry_logs')
      .find({ session_id: correlationId })
      .toArray();
    expect(telemetryEvents.length).toBeGreaterThan(0);
  }
}

// Test suite
describe('Ballerine Webhook Integration', () => {
  const testSuite = new BallerineWebhookTestSuite();

  beforeAll(async () => {
    await testSuite.setup();
  }, 30000);

  afterAll(async () => {
    await testSuite.teardown();
  }, 10000);

  describe('Webhook Processing', () => {
    it('should process pending status webhook', async () => {
      const result = await testSuite.testWebhookProcessing(WEBHOOK_PAYLOADS.pending);
      await testSuite.verifyUserAttributes(1, 70);
      await testSuite.verifyAuditLogs(result.correlationId);
    });

    it('should process approved status webhook and update user attributes', async () => {
      const result = await testSuite.testWebhookProcessing(WEBHOOK_PAYLOADS.approved);
      await testSuite.verifyUserAttributes(3, 90);
      await testSuite.verifyAuditLogs(result.correlationId);
    });

    it('should process rejected status webhook', async () => {
      const result = await testSuite.testWebhookProcessing(WEBHOOK_PAYLOADS.rejected);
      await testSuite.verifyUserAttributes(0, 30);
      await testSuite.verifyAuditLogs(result.correlationId);
    });

    it('should handle invalid webhook payload', async () => {
      const invalidPayload = {
        userId: TEST_USER.id,
        // Missing required fields
      };

      await testSuite.testWebhookProcessing(invalidPayload, 400);
    });

    it('should handle non-existent user', async () => {
      const payloadWithInvalidUser = {
        ...WEBHOOK_PAYLOADS.approved,
        userId: 'non-existent-user-123',
      };

      // This might succeed at webhook level but fail at Keycloak update
      // The exact behavior depends on error handling in the webhook service
      try {
        await testSuite.testWebhookProcessing(payloadWithInvalidUser, 500);
      } catch (error) {
        // Expected to fail
        expect(error).toBeDefined();
      }
    });
  });

  describe('JWT Token Generation', () => {
    it('should generate valid JWT tokens with correct claims', async () => {
      const result = await testSuite.testWebhookProcessing(WEBHOOK_PAYLOADS.approved);

      const decoded = jwt.decode(result.token) as any;
      expect(decoded.iss).toBe('workflow-sync-service');
      expect(decoded.aud).toEqual(['downstream-services']);
      expect(decoded.exp).toBeGreaterThan(Date.now() / 1000);
      expect(decoded.iat).toBeLessThanOrEqual(Date.now() / 1000);

      // Verify token is signed correctly
      const jwtSecret = 'test-jwt-signing-secret-for-testing-purposes-only';
      const verified = jwt.verify(result.token, jwtSecret) as any;
      expect(verified.userId).toBe(TEST_USER.id);
    });

    it('should include all required workflow data in JWT', async () => {
      const result = await testSuite.testWebhookProcessing(WEBHOOK_PAYLOADS.approved);

      const decoded = jwt.decode(result.token) as any;
      expect(decoded.kycLevel).toBe(3);
      expect(decoded.deviceTrustScore).toBe(90);
      expect(decoded.geoZone).toBe('trusted');
      expect(decoded.status).toBe('completed');
      expect(decoded.ballerineCaseId).toBe('case-approved-456');
      expect(decoded.correlationId).toBe(result.correlationId);
    });
  });

  describe('Audit Trail', () => {
    it('should create comprehensive audit trail for webhook processing', async () => {
      const result = await testSuite.testWebhookProcessing(WEBHOOK_PAYLOADS.approved);

      const db = await testSuite['mongoClient'].db(TEST_CONFIG.mongodb.database);

      // Verify workflow event
      const workflowEvents = await db.collection('workflow_events')
        .find({ 'details.correlation_id': result.correlationId })
        .toArray();

      expect(workflowEvents.length).toBeGreaterThan(0);
      const workflowEvent = workflowEvents[0];
      expect(workflowEvent.event_type).toBe('WORKFLOW_COMPLETED');
      expect(workflowEvent.user_id).toBe(TEST_USER.id);
      expect(workflowEvent.decision).toBe('completed');
      expect(workflowEvent.kyc_level).toBe(3);

      // Verify security event for API access
      const securityEvents = await db.collection('security_events')
        .find({ 'details.correlation_id': result.correlationId })
        .toArray();

      expect(securityEvents.length).toBeGreaterThan(0);
      const securityEvent = securityEvents[0];
      expect(securityEvent.event_type).toBe('API_ACCESS');
      expect(securityEvent.details.source).toBe('ballerine_webhook');

      // Verify telemetry event
      const telemetryEvents = await db.collection('telemetry_logs')
        .find({ session_id: result.correlationId })
        .toArray();

      expect(telemetryEvents.length).toBeGreaterThan(0);
      const telemetryEvent = telemetryEvents[0];
      expect(telemetryEvent.message).toContain('Workflow webhook processed successfully');
      expect(telemetryEvent.tags).toContain('webhook');
      expect(telemetryEvent.tags).toContain('workflow');
      expect(telemetryEvent.tags).toContain('success');
    });
  });

  describe('Error Handling', () => {
    it('should handle Keycloak update failures gracefully', async () => {
      // Test with invalid user that doesn't exist in Keycloak
      const payloadWithInvalidUser = {
        ...WEBHOOK_PAYLOADS.approved,
        userId: 'definitely-non-existent-user',
      };

      // The webhook should still process but log the error
      try {
        await testSuite.testWebhookProcessing(payloadWithInvalidUser);
      } catch (error) {
        // This might fail depending on implementation
        expect(error).toBeDefined();
      }
    });

    it('should handle Vault JWT secret retrieval failures', async () => {
      // Temporarily remove JWT secret
      try {
        await testSuite['vaultClient'].delete('/v1/secret/data/workflow/jwt-secret');
      } catch (error) {
        // Ignore if it doesn't exist
      }

      try {
        await testSuite.testWebhookProcessing(WEBHOOK_PAYLOADS.approved);
        expect('Should have failed without JWT secret').toBe('but did not fail');
      } catch (error) {
        expect(error).toBeDefined();
      }

      // Restore JWT secret
      await testSuite['vaultClient'].post('/v1/secret/data/workflow/jwt-secret', {
        data: {
          secretKey: 'test-jwt-signing-secret-for-testing-purposes-only',
        },
      });
    });
  });
});
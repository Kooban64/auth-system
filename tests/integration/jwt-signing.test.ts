import { describe, it, beforeAll, afterAll, expect } from '@jest/globals';
import jwt from 'jsonwebtoken';
import axios from 'axios';

// Test configuration
const TEST_CONFIG = {
  workflowSync: {
    baseUrl: process.env.WORKFLOW_SYNC_BASE_URL || 'http://localhost:4000',
  },
  vault: {
    addr: process.env.VAULT_ADDR || 'http://localhost:8200',
    token: process.env.VAULT_TOKEN || 'root',
  },
};

// Test data
const TEST_JWT_SECRETS = {
  valid: 'test-jwt-signing-secret-for-testing-purposes-only',
  invalid: 'wrong-secret',
  rotated: 'rotated-jwt-signing-secret-for-testing',
};

const TEST_PAYLOADS = {
  standard: {
    userId: 'test-user-123',
    kycLevel: 3,
    deviceTrustScore: 90,
    geoZone: 'trusted',
    status: 'completed',
    ballerineCaseId: 'case-123',
    correlationId: 'corr-123',
    issuedAt: new Date().toISOString(),
  },
  minimal: {
    userId: 'minimal-user',
    kycLevel: 1,
  },
  complex: {
    userId: 'complex-user-456',
    kycLevel: 4,
    deviceTrustScore: 95,
    geoZone: 'trusted',
    status: 'completed',
    ballerineCaseId: 'case-complex-789',
    correlationId: 'corr-complex-456',
    issuedAt: new Date().toISOString(),
    additionalData: {
      riskScore: 0.05,
      verificationMethods: ['document', 'biometric', 'address'],
      lastLogin: new Date(Date.now() - 3600000).toISOString(),
      sessionCount: 15,
    },
  },
};

class JWTSigningTestSuite {
  private workflowClient: axios.AxiosInstance;
  private vaultClient: axios.AxiosInstance;

  constructor() {
    this.workflowClient = axios.create({
      baseURL: TEST_CONFIG.workflowSync.baseUrl,
      timeout: 15000,
    });

    this.vaultClient = axios.create({
      baseURL: TEST_CONFIG.vault.addr,
      headers: { 'X-Vault-Token': TEST_CONFIG.vault.token },
      timeout: 5000,
    });
  }

  async setup(): Promise<void> {
    // Ensure JWT secret exists in Vault
    await this.ensureJwtSecret(TEST_JWT_SECRETS.valid);
  }

  async teardown(): Promise<void> {
    // Reset to original secret
    await this.ensureJwtSecret(TEST_JWT_SECRETS.valid);
  }

  private async ensureJwtSecret(secret: string): Promise<void> {
    try {
      await this.vaultClient.post('/v1/secret/data/workflow/jwt-secret', {
        data: { secretKey: secret },
      });
    } catch (error) {
      console.warn('Failed to set JWT secret:', error);
    }
  }

  async testWebhookAndJWT(payload: any): Promise<any> {
    const response = await this.workflowClient.post('/webhook/ballerine', payload, {
      headers: {
        'X-Webhook-Signature': 'test-signature',
        'Content-Type': 'application/json',
      },
    });

    expect(response.status).toBe(200);
    expect(response.data.token).toBeTruthy();

    return {
      response: response.data,
      token: response.data.token,
    };
  }

  async verifyJWTStructure(token: string, expectedPayload: any): Promise<jwt.JwtPayload> {
    // Decode without verification first to check structure
    const decoded = jwt.decode(token) as jwt.JwtPayload;
    expect(decoded).toBeTruthy();

    // Verify standard claims
    expect(decoded.iss).toBe('workflow-sync-service');
    expect(decoded.aud).toEqual(['downstream-services']);
    expect(decoded.exp).toBeGreaterThan(Date.now() / 1000);
    expect(decoded.iat).toBeLessThanOrEqual(Date.now() / 1000);
    expect(decoded.exp! - decoded.iat!).toBe(900); // 15 minutes

    // Verify custom claims
    expect(decoded.userId).toBe(expectedPayload.userId);
    expect(decoded.kycLevel).toBe(expectedPayload.kycLevel);
    if (expectedPayload.deviceTrustScore) {
      expect(decoded.deviceTrustScore).toBe(expectedPayload.deviceTrustScore);
    }
    if (expectedPayload.geoZone) {
      expect(decoded.geoZone).toBe(expectedPayload.geoZone);
    }
    if (expectedPayload.status) {
      expect(decoded.status).toBe(expectedPayload.status);
    }
    if (expectedPayload.ballerineCaseId) {
      expect(decoded.ballerineCaseId).toBe(expectedPayload.ballerineCaseId);
    }
    if (expectedPayload.correlationId) {
      expect(decoded.correlationId).toBe(expectedPayload.correlationId);
    }

    return decoded;
  }

  async verifyJWTSignature(token: string, secret: string): Promise<jwt.JwtPayload> {
    const verified = jwt.verify(token, secret) as jwt.JwtPayload;
    expect(verified).toBeTruthy();
    return verified;
  }
}

// Test suite
describe('JWT Signing Integration', () => {
  const testSuite = new JWTSigningTestSuite();

  beforeAll(async () => {
    await testSuite.setup();
  }, 30000);

  afterAll(async () => {
    await testSuite.teardown();
  }, 10000);

  describe('JWT Generation', () => {
    it('should generate valid JWT for standard webhook payload', async () => {
      const { token } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.standard);
      await testSuite.verifyJWTStructure(token, TEST_PAYLOADS.standard);
    });

    it('should generate valid JWT for minimal webhook payload', async () => {
      const { token } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.minimal);
      await testSuite.verifyJWTStructure(token, TEST_PAYLOADS.minimal);
    });

    it('should generate valid JWT for complex webhook payload', async () => {
      const { token } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.complex);
      const decoded = await testSuite.verifyJWTStructure(token, TEST_PAYLOADS.complex);

      // Verify additional data is included
      expect(decoded.additionalData).toEqual(TEST_PAYLOADS.complex.additionalData);
    });

    it('should include correlation ID from webhook response', async () => {
      const { response, token } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.standard);
      const decoded = jwt.decode(token) as jwt.JwtPayload;

      expect(decoded.correlationId).toBe(response.correlationId);
    });
  });

  describe('JWT Signature Verification', () => {
    it('should sign JWT with correct secret from Vault', async () => {
      const { token } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.standard);
      const verified = await testSuite.verifyJWTSignature(token, TEST_JWT_SECRETS.valid);

      expect(verified.userId).toBe(TEST_PAYLOADS.standard.userId);
    });

    it('should fail verification with wrong secret', async () => {
      const { token } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.standard);

      expect(() => {
        jwt.verify(token, TEST_JWT_SECRETS.invalid);
      }).toThrow();
    });

    it('should handle secret rotation correctly', async () => {
      // Generate token with current secret
      const { token: token1 } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.standard);
      await testSuite.verifyJWTSignature(token1, TEST_JWT_SECRETS.valid);

      // Rotate secret
      await testSuite['ensureJwtSecret'](TEST_JWT_SECRETS.rotated);

      // Generate new token with rotated secret
      const { token: token2 } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.standard);
      await testSuite.verifyJWTSignature(token2, TEST_JWT_SECRETS.rotated);

      // Old token should still be valid (until expiry)
      await testSuite.verifyJWTSignature(token1, TEST_JWT_SECRETS.valid);

      // New token should fail with old secret
      expect(() => {
        jwt.verify(token2, TEST_JWT_SECRETS.valid);
      }).toThrow();
    });
  });

  describe('JWT Claims and Structure', () => {
    it('should include all required standard JWT claims', async () => {
      const { token } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.standard);
      const decoded = jwt.decode(token) as jwt.JwtPayload;

      // Standard JWT claims
      expect(decoded.iss).toBe('workflow-sync-service');
      expect(decoded.aud).toEqual(['downstream-services']);
      expect(decoded.exp).toBeDefined();
      expect(decoded.iat).toBeDefined();
      expect(decoded.jti).toBeDefined(); // JWT ID
    });

    it('should set appropriate token expiry', async () => {
      const { token } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.standard);
      const decoded = jwt.decode(token) as jwt.JwtPayload;

      const now = Math.floor(Date.now() / 1000);
      const expiry = decoded.exp!;
      const issued = decoded.iat!;

      // Should expire in approximately 15 minutes (900 seconds)
      expect(expiry - issued).toBe(900);

      // Should not be expired yet
      expect(expiry).toBeGreaterThan(now);

      // Should expire in the future
      expect(expiry).toBeGreaterThan(now + 800); // At least 13 minutes from now
      expect(expiry).toBeLessThan(now + 1000); // At most 17 minutes from now
    });

    it('should include workflow-specific claims', async () => {
      const { token } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.complex);
      const decoded = jwt.decode(token) as jwt.JwtPayload;

      // Required workflow claims
      expect(decoded.userId).toBe(TEST_PAYLOADS.complex.userId);
      expect(decoded.kycLevel).toBe(TEST_PAYLOADS.complex.kycLevel);
      expect(decoded.deviceTrustScore).toBe(TEST_PAYLOADS.complex.deviceTrustScore);
      expect(decoded.geoZone).toBe(TEST_PAYLOADS.complex.geoZone);
      expect(decoded.status).toBe(TEST_PAYLOADS.complex.status);
      expect(decoded.ballerineCaseId).toBe(TEST_PAYLOADS.complex.ballerineCaseId);
      expect(decoded.correlationId).toBeDefined();
      expect(decoded.issuedAt).toBe(TEST_PAYLOADS.complex.issuedAt);

      // Additional data
      expect(decoded.additionalData).toEqual(TEST_PAYLOADS.complex.additionalData);
    });

    it('should generate unique JWT IDs', async () => {
      const { token: token1 } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.standard);
      const { token: token2 } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.standard);

      const decoded1 = jwt.decode(token1) as jwt.JwtPayload;
      const decoded2 = jwt.decode(token2) as jwt.JwtPayload;

      expect(decoded1.jti).not.toBe(decoded2.jti);
      expect(decoded1.jti).toBeDefined();
      expect(decoded2.jti).toBeDefined();
    });
  });

  describe('JWT Security Properties', () => {
    it('should use HS256 algorithm by default', async () => {
      const { token } = await testSuite.testWebhookAndJWT(TEST_PAYLOADS.standard);
      const decoded = jwt.decode(token, { complete: true }) as jwt.Jwt;

      expect(decoded.header.alg).toBe('HS256');
    });

    it('should not include sensitive information in JWT', async () => {
      const sensitivePayload = {
        ...TEST_PAYLOADS.standard,
        sensitiveData: {
          password: 'secret123',
          apiKey: 'sk-1234567890',
          privateKey: '-----BEGIN PRIVATE KEY-----...',
        },
      };

      const { token } = await testSuite.testWebhookAndJWT(sensitivePayload);
      const decoded = jwt.decode(token) as jwt.JwtPayload;

      // Sensitive data should not be in JWT (implementation should filter this)
      expect(decoded.sensitiveData).toBeUndefined();
    });

    it('should handle special characters in claims', async () => {
      const specialPayload = {
        ...TEST_PAYLOADS.standard,
        userId: 'user@domain.com',
        ballerineCaseId: 'case-123_456.789',
        correlationId: 'corr-特殊字符-123',
      };

      const { token } = await testSuite.testWebhookAndJWT(specialPayload);
      const decoded = jwt.decode(token) as jwt.JwtPayload;

      expect(decoded.userId).toBe(specialPayload.userId);
      expect(decoded.ballerineCaseId).toBe(specialPayload.ballerineCaseId);
      expect(decoded.correlationId).toBe(specialPayload.correlationId);
    });
  });

  describe('Error Handling', () => {
    it('should handle Vault unavailability gracefully', async () => {
      // This test would require mocking Vault unavailability
      // For now, we'll test that the service handles missing secrets appropriately
      // by ensuring the webhook still processes but may return errors

      try {
        // Try to delete the secret temporarily
        await testSuite['vaultClient'].delete('/v1/secret/data/workflow/jwt-secret');

        // Webhook should still attempt processing
        const response = await testSuite['workflowClient'].post('/webhook/ballerine', TEST_PAYLOADS.standard, {
          headers: {
            'X-Webhook-Signature': 'test-signature',
            'Content-Type': 'application/json',
          },
          validateStatus: () => true, // Don't throw on error status
        });

        // Should either succeed (if service has fallback) or fail gracefully
        expect([200, 500]).toContain(response.status);

        if (response.status === 500) {
          expect(response.data.success).toBe(false);
          expect(response.data.error).toBeDefined();
        }
      } finally {
        // Restore secret
        await testSuite['ensureJwtSecret'](TEST_JWT_SECRETS.valid);
      }
    });

    it('should handle malformed webhook payloads', async () => {
      const malformedPayload = {
        userId: TEST_PAYLOADS.standard.userId,
        kycLevel: 'invalid', // Should be number
      };

      const response = await testSuite['workflowClient'].post('/webhook/ballerine', malformedPayload, {
        headers: {
          'X-Webhook-Signature': 'test-signature',
          'Content-Type': 'application/json',
        },
        validateStatus: () => true,
      });

      expect(response.status).toBe(400);
      expect(response.data.success).toBe(false);
    });
  });
});
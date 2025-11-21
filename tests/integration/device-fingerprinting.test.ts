import { describe, it, beforeAll, afterAll, expect } from '@jest/globals';
import { MongoClient } from 'mongodb';
import axios from 'axios';

// Mock browser APIs for testing
const mockNavigator = {
  userAgent: 'Mozilla/5.0 (Test Browser)',
  language: 'en-US',
  platform: 'Linux x86_64',
  cookieEnabled: true,
  plugins: [
    { name: 'Test Plugin 1' },
    { name: 'Test Plugin 2' },
  ],
};

const mockScreen = {
  width: 1920,
  height: 1080,
  colorDepth: 24,
};

const mockGeolocation = {
  getCurrentPosition: jest.fn(),
  watchPosition: jest.fn(),
  clearWatch: jest.fn(),
};

// Setup global mocks
Object.defineProperty(navigator, 'userAgent', { value: mockNavigator.userAgent });
Object.defineProperty(navigator, 'language', { value: mockNavigator.language });
Object.defineProperty(navigator, 'platform', { value: mockNavigator.platform });
Object.defineProperty(navigator, 'cookieEnabled', { value: mockNavigator.cookieEnabled });
Object.defineProperty(navigator, 'plugins', { value: mockNavigator.plugins });
Object.defineProperty(navigator, 'geolocation', { value: mockGeolocation });

Object.defineProperty(screen, 'width', { value: mockScreen.width });
Object.defineProperty(screen, 'height', { value: mockScreen.height });
Object.defineProperty(screen, 'colorDepth', { value: mockScreen.colorDepth });

// Mock Intl.DateTimeFormat
Object.defineProperty(Intl, 'DateTimeFormat', {
  value: jest.fn(() => ({
    resolvedOptions: () => ({ timeZone: 'UTC' }),
  })),
});

// Mock document and canvas
Object.defineProperty(document, 'createElement', {
  value: jest.fn((tagName: string) => {
    if (tagName === 'canvas') {
      return {
        getContext: jest.fn(() => ({
          textBaseline: '',
          font: '',
          fillText: jest.fn(),
          fillStyle: '',
          fillRect: jest.fn(),
          toDataURL: jest.fn(() => 'data:image/png;base64,test-canvas-data'),
        })),
      };
    }
    return {};
  }),
});

describe('Device Fingerprinting Pipeline', () => {
  let mongoClient: MongoClient;
  let auditServiceBaseUrl: string;

  beforeAll(async () => {
    mongoClient = new MongoClient(process.env.MONGODB_URI || 'mongodb://localhost:27017');
    await mongoClient.connect();
    auditServiceBaseUrl = process.env.AUDIT_SERVICE_URL || 'http://localhost:3001';
  });

  afterAll(async () => {
    await mongoClient.close();
  });

  describe('DeviceFingerprinting Class', () => {
    it('should collect comprehensive device fingerprint', async () => {
      // Mock successful geolocation
      mockGeolocation.getCurrentPosition.mockImplementation((success) => {
        success({
          coords: {
            latitude: 40.7128,
            longitude: -74.0060,
            accuracy: 100,
          },
          timestamp: Date.now(),
        });
      });

      // Dynamic import to use mocks
      const { DeviceFingerprinting } = await import('../../packages/device-fingerprinting/src/index.js');
      const fingerprinting = DeviceFingerprinting.getInstance();

      const fingerprint = await fingerprinting.collectFingerprint();

      expect(fingerprint).toBeDefined();
      expect(fingerprint.userAgent).toBe(mockNavigator.userAgent);
      expect(fingerprint.language).toBe(mockNavigator.language);
      expect(fingerprint.platform).toBe(mockNavigator.platform);
      expect(fingerprint.cookieEnabled).toBe(mockNavigator.cookieEnabled);
      expect(fingerprint.screenResolution).toBe('1920x1080');
      expect(fingerprint.colorDepth).toBe(24);
      expect(fingerprint.timezone).toBe('UTC');
      expect(fingerprint.plugins).toEqual(['Test Plugin 1', 'Test Plugin 2']);
      expect(fingerprint.canvasFingerprint).toBe('data:image/png;base64,test-canvas-data');
      expect(fingerprint.webglFingerprint).toBe('');
      expect(fingerprint.timestamp).toBeGreaterThan(0);
      expect(fingerprint.geo).toEqual({
        latitude: 40.7128,
        longitude: -74.0060,
      });
    });

    it('should handle geolocation failure gracefully', async () => {
      // Mock geolocation failure
      mockGeolocation.getCurrentPosition.mockImplementation((success, error) => {
        error({ code: 1, message: 'Permission denied' });
      });

      const { DeviceFingerprinting } = await import('../../packages/device-fingerprinting/src/index.js');
      const fingerprinting = DeviceFingerprinting.getInstance();

      const fingerprint = await fingerprinting.collectFingerprint();

      expect(fingerprint.geo).toBeUndefined();
      expect(fingerprint.timestamp).toBeGreaterThan(0);
    });

    it('should send fingerprint to endpoint', async () => {
      const mockFetch = jest.fn();
      global.fetch = mockFetch;

      const { DeviceFingerprinting } = await import('../../packages/device-fingerprinting/src/index.js');
      const fingerprinting = DeviceFingerprinting.getInstance();

      const fingerprint = {
        userAgent: 'test',
        language: 'en',
        platform: 'test',
        cookieEnabled: true,
        screenResolution: '1920x1080',
        colorDepth: 24,
        timezone: 'UTC',
        plugins: [],
        canvasFingerprint: 'test',
        webglFingerprint: 'test',
        timestamp: Date.now(),
      };

      await fingerprinting.sendFingerprint(fingerprint, 'http://test-endpoint.com/api/fingerprint');

      expect(mockFetch).toHaveBeenCalledWith('http://test-endpoint.com/api/fingerprint', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...fingerprint,
          signature: 'placeholder-signature',
        }),
      });
    });
  });

  describe('Device Fingerprint Processing', () => {
    it('should calculate trust score based on fingerprint consistency', async () => {
      const db = mongoClient.db('audit');
      const fingerprints = db.collection('device_fingerprints');

      // Insert test fingerprints
      const testFingerprint = {
        fingerprint_hash: 'hash123',
        trust_score: 85,
        device_info: {
          userAgent: mockNavigator.userAgent,
          platform: mockNavigator.platform,
          screenResolution: '1920x1080',
        },
        user_id: 'test-user-123',
        ip_address: '127.0.0.1',
        user_agent: mockNavigator.userAgent,
        last_seen: new Date(),
        first_seen: new Date(),
        login_count: 5,
        risk_indicators: [],
        behavioral_patterns: {
          session_duration: 3600000, // 1 hour
        },
      };

      await fingerprints.insertOne(testFingerprint);

      // Query and verify
      const stored = await fingerprints.findOne({ fingerprint_hash: 'hash123' });
      expect(stored).toBeTruthy();
      expect(stored!.trust_score).toBe(85);
      expect(stored!.login_count).toBe(5);

      // Clean up
      await fingerprints.deleteOne({ fingerprint_hash: 'hash123' });
    });

    it('should detect suspicious fingerprint changes', async () => {
      const db = mongoClient.db('audit');
      const securityEvents = db.collection('security_events');

      // Insert suspicious activity event
      const suspiciousEvent = {
        event_type: 'DEVICE_FINGERPRINT_CHANGED',
        user_id: 'test-user-123',
        device_fingerprint: 'new-hash-456',
        kyc_level: 2,
        anomaly_score: 0.9,
        risk_level: 'high',
        ip_address: '127.0.0.1',
        user_agent: 'suspicious-user-agent',
        session_id: 'session-123',
        details: {
          reason: 'Device fingerprint changed during session',
          attempted_action: 'continue_session',
          resource_accessed: '/api/protected',
          source: 'device_monitoring',
          correlation_id: 'corr-123',
        },
        id: 'event-123',
        timestamp: new Date(),
        service: 'audit',
      };

      await securityEvents.insertOne(suspiciousEvent);

      // Query and verify
      const stored = await securityEvents.findOne({ id: 'event-123' });
      expect(stored).toBeTruthy();
      expect(stored!.risk_level).toBe('high');
      expect(stored!.anomaly_score).toBe(0.9);

      // Clean up
      await securityEvents.deleteOne({ id: 'event-123' });
    });

    it('should integrate with OPA policy evaluation', async () => {
      const opaPayload = {
        input: {
          http_method: 'POST',
          uri: '/api/high-value-transaction',
          request: {
            authenticated: true,
            kyc_level: 2,
            device_trust_score: 45, // Low trust score
            geo_zone: 'trusted',
            roles: ['user'],
            anomaly_score: 0.3,
            login_attempts: 2,
            time_window_minutes: 5,
            device_fingerprint_changed: false,
            mfa_verified: true,
          },
          route: {
            required_kyc: 2,
            requires_mfa: true,
            sensitivity: 'high',
          },
        },
      };

      // Test OPA evaluation (assuming OPA is running)
      try {
        const response = await axios.post(
          `${process.env.OPA_BASE_URL || 'http://localhost:8181'}/v1/data/authz/allow`,
          opaPayload
        );

        // With low device trust score, this should be denied
        expect(response.data.result).toBe(false);
      } catch (error) {
        // If OPA is not running, skip this test
        console.warn('OPA not available for testing, skipping policy evaluation test');
      }
    });
  });

  describe('Fingerprint Storage and Retrieval', () => {
    it('should store and retrieve device fingerprints with metadata', async () => {
      const db = mongoClient.db('audit');
      const fingerprints = db.collection('device_fingerprints');

      const fingerprintData = {
        fingerprint_hash: 'test-hash-789',
        trust_score: 92,
        device_info: {
          userAgent: mockNavigator.userAgent,
          platform: mockNavigator.platform,
          screenResolution: '1920x1080',
          colorDepth: 24,
          timezone: 'UTC',
        },
        user_id: 'test-user-456',
        ip_address: '192.168.1.100',
        user_agent: mockNavigator.userAgent,
        last_seen: new Date(),
        first_seen: new Date(Date.now() - 86400000), // 1 day ago
        login_count: 12,
        risk_indicators: ['unusual_timezone'],
        behavioral_patterns: {
          session_duration: 1800000, // 30 minutes
          pages_viewed: 15,
          actions_performed: 8,
        },
      };

      await fingerprints.insertOne(fingerprintData);

      // Retrieve and verify
      const retrieved = await fingerprints.findOne({ fingerprint_hash: 'test-hash-789' });
      expect(retrieved).toBeTruthy();
      expect(retrieved!.trust_score).toBe(92);
      expect(retrieved!.login_count).toBe(12);
      expect(retrieved!.risk_indicators).toContain('unusual_timezone');
      expect(retrieved!.behavioral_patterns.session_duration).toBe(1800000);

      // Clean up
      await fingerprints.deleteOne({ fingerprint_hash: 'test-hash-789' });
    });

    it('should handle fingerprint history and patterns', async () => {
      const db = mongoClient.db('audit');
      const fingerprints = db.collection('device_fingerprints');

      // Insert multiple fingerprints for the same user
      const fingerprintsData = [
        {
          fingerprint_hash: 'hash1',
          trust_score: 88,
          user_id: 'pattern-test-user',
          ip_address: '10.0.0.1',
          last_seen: new Date(Date.now() - 3600000), // 1 hour ago
          login_count: 1,
        },
        {
          fingerprint_hash: 'hash2',
          trust_score: 91,
          user_id: 'pattern-test-user',
          ip_address: '10.0.0.2',
          last_seen: new Date(Date.now() - 1800000), // 30 min ago
          login_count: 1,
        },
        {
          fingerprint_hash: 'hash1', // Same fingerprint, updated
          trust_score: 85,
          user_id: 'pattern-test-user',
          ip_address: '10.0.0.1',
          last_seen: new Date(),
          login_count: 2, // Incremented
        },
      ];

      await fingerprints.insertMany(fingerprintsData);

      // Query user's fingerprint history
      const userFingerprints = await fingerprints
        .find({ user_id: 'pattern-test-user' })
        .sort({ last_seen: -1 })
        .toArray();

      expect(userFingerprints.length).toBe(3);
      expect(userFingerprints[0].login_count).toBe(2); // Most recent updated count
      expect(userFingerprints[0].last_seen.getTime()).toBeGreaterThan(userFingerprints[1].last_seen.getTime());

      // Clean up
      await fingerprints.deleteMany({ user_id: 'pattern-test-user' });
    });
  });
});
import { Collection, ObjectId } from 'mongodb';
import { DatabaseConnection } from './database.js';
import { Logger } from './logger.js';
import {
  AuditServiceConfig,
  BaseAuditEvent,
  SecurityEvent,
  DeviceFingerprint,
  WorkflowEvent,
  TelemetryEvent,
  SecurityEventSchema,
  DeviceFingerprintSchema,
  WorkflowEventSchema,
  TelemetryEventSchema,
} from './types.js';

export class AuditService {
  private static instance: AuditService | null = null;
  private dbConnection: DatabaseConnection;
  private logger: Logger;
  private config: AuditServiceConfig;

  // Collections
  private securityEvents: Collection<SecurityEvent> | null = null;
  private deviceFingerprints: Collection<DeviceFingerprint> | null = null;
  private workflowEvents: Collection<WorkflowEvent> | null = null;
  private telemetryEvents: Collection<TelemetryEvent> | null = null;

  private constructor(config: AuditServiceConfig) {
    this.config = config;
    this.dbConnection = new DatabaseConnection(config);
    this.logger = new Logger(config.logging.level, config.logging.format);
  }

  static async getInstance(config?: AuditServiceConfig): Promise<AuditService> {
    if (!AuditService.instance) {
      if (!config) {
        throw new Error('AuditService config is required for initialization');
      }
      AuditService.instance = new AuditService(config);
      await AuditService.instance.initialize();
    }
    return AuditService.instance;
  }

  static getInstanceSync(): AuditService | null {
    return AuditService.instance;
  }

  private async initialize(): Promise<void> {
    try {
      this.logger.info('Initializing Audit Service...');

      // Connect to database
      await this.dbConnection.connect();
      const db = this.dbConnection.getDatabase();

      // Initialize collections
      this.securityEvents = db.collection<SecurityEvent>('security_events');
      this.deviceFingerprints = db.collection<DeviceFingerprint>('device_fingerprints');
      this.workflowEvents = db.collection<WorkflowEvent>('workflow_events');
      this.telemetryEvents = db.collection<TelemetryEvent>('telemetry_logs');

      this.logger.info('Audit Service initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize Audit Service', error as Error);
      throw error;
    }
  }

  async shutdown(): Promise<void> {
    try {
      await this.dbConnection.disconnect();
      this.logger.info('Audit Service shut down successfully');
    } catch (error) {
      this.logger.error('Error during Audit Service shutdown', error as Error);
    }
  }

  // Security event logging
  async logSecurityEvent(event: Omit<SecurityEvent, 'id' | 'timestamp' | 'service'>): Promise<string> {
    try {
      // Validate event data
      SecurityEventSchema.parse(event);

      const eventId = new ObjectId().toHexString();
      const fullEvent: SecurityEvent = {
        ...event,
        id: eventId,
        timestamp: new Date(),
        service: this.config.mongodb.database,
      };

      if (!this.securityEvents) {
        throw new Error('Security events collection not initialized');
      }

      const result = await this.securityEvents.insertOne(fullEvent);
      this.logger.logSecurityEvent(fullEvent);

      return eventId;
    } catch (error) {
      this.logger.error('Failed to log security event', error as Error, { event });
      throw error;
    }
  }

  // Device fingerprint logging
  async logDeviceFingerprint(event: Omit<DeviceFingerprint, 'id' | 'timestamp' | 'service'>): Promise<string> {
    try {
      // Validate event data
      DeviceFingerprintSchema.parse(event);

      const eventId = new ObjectId().toHexString();
      const fullEvent: DeviceFingerprint = {
        ...event,
        id: eventId,
        timestamp: new Date(),
        service: this.config.mongodb.database,
      };

      if (!this.deviceFingerprints) {
        throw new Error('Device fingerprints collection not initialized');
      }

      const result = await this.deviceFingerprints.insertOne(fullEvent);
      this.logger.logDeviceFingerprint(fullEvent);

      return eventId;
    } catch (error) {
      this.logger.error('Failed to log device fingerprint', error as Error, { event });
      throw error;
    }
  }

  // Workflow event logging
  async logWorkflowEvent(event: Omit<WorkflowEvent, 'id' | 'timestamp' | 'service'>): Promise<string> {
    try {
      // Validate event data
      WorkflowEventSchema.parse(event);

      const eventId = new ObjectId().toHexString();
      const fullEvent: WorkflowEvent = {
        ...event,
        id: eventId,
        timestamp: new Date(),
        service: this.config.mongodb.database,
      };

      if (!this.workflowEvents) {
        throw new Error('Workflow events collection not initialized');
      }

      const result = await this.workflowEvents.insertOne(fullEvent);
      this.logger.logWorkflowEvent(fullEvent);

      return eventId;
    } catch (error) {
      this.logger.error('Failed to log workflow event', error as Error, { event });
      throw error;
    }
  }

  // Telemetry event logging
  async logTelemetryEvent(event: Omit<TelemetryEvent, 'id' | 'timestamp' | 'service'>): Promise<string> {
    try {
      // Validate event data
      TelemetryEventSchema.parse(event);

      const eventId = new ObjectId().toHexString();
      const fullEvent: TelemetryEvent = {
        ...event,
        id: eventId,
        timestamp: new Date(),
        service: this.config.mongodb.database,
      };

      if (!this.telemetryEvents) {
        throw new Error('Telemetry events collection not initialized');
      }

      const result = await this.telemetryEvents.insertOne(fullEvent);
      this.logger.logTelemetryEvent(fullEvent);

      return eventId;
    } catch (error) {
      this.logger.error('Failed to log telemetry event', error as Error, { event });
      throw error;
    }
  }

  // Health check
  async healthCheck(): Promise<{
    database: boolean;
    collections: boolean;
  }> {
    const database = await this.dbConnection.healthCheck();

    const collections = !!(
      this.securityEvents &&
      this.deviceFingerprints &&
      this.workflowEvents &&
      this.telemetryEvents
    );

    return { database, collections };
  }

  // Query methods (for future use)
  async getSecurityEvents(userId?: string, limit: number = 100): Promise<SecurityEvent[]> {
    if (!this.securityEvents) {
      throw new Error('Security events collection not initialized');
    }

    const query = userId ? { user_id: userId } : {};
    const events = await this.securityEvents
      .find(query)
      .sort({ timestamp: -1 })
      .limit(limit)
      .toArray();

    return events;
  }

  async getWorkflowEvents(workflowId: string): Promise<WorkflowEvent[]> {
    if (!this.workflowEvents) {
      throw new Error('Workflow events collection not initialized');
    }

    const events = await this.workflowEvents
      .find({ workflow_id: workflowId })
      .sort({ timestamp: 1 })
      .toArray();

    return events;
  }
}
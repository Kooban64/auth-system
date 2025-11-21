import { z } from 'zod';

// Base audit event interface
export interface BaseAuditEvent {
  id?: string;
  timestamp: Date;
  service: string;
  user_id?: string;
  tenant_id?: string;
  session_id?: string;
  ip_address?: string;
  user_agent?: string;
  geo_location?: {
    country?: string;
    region?: string;
    city?: string;
    coordinates?: [number, number];
  };
  metadata?: Record<string, any>;
}

// Security event types
export enum SecurityEventType {
  LOGIN_SUCCESS = 'login_success',
  LOGIN_FAILURE = 'login_failure',
  LOGOUT = 'logout',
  PASSWORD_CHANGE = 'password_change',
  PASSWORD_RESET = 'password_reset',
  MFA_CHALLENGE = 'mfa_challenge',
  MFA_SUCCESS = 'mfa_success',
  MFA_FAILURE = 'mfa_failure',
  SUSPICIOUS_ACTIVITY = 'suspicious_activity',
  ACCOUNT_LOCKOUT = 'account_lockout',
  SESSION_EXPIRED = 'session_expired',
  PERMISSION_DENIED = 'permission_denied',
  API_ACCESS = 'api_access',
  DATA_ACCESS = 'data_access'
}

export interface SecurityEvent extends BaseAuditEvent {
  event_type: SecurityEventType;
  device_fingerprint?: string;
  kyc_level?: number;
  anomaly_score?: number;
  risk_level?: 'low' | 'medium' | 'high' | 'critical';
  details: {
    reason?: string;
    attempted_action?: string;
    resource_accessed?: string;
    failure_reason?: string;
    mfa_method?: string;
    [key: string]: any;
  };
}

// Device fingerprint types
export interface DeviceFingerprint extends BaseAuditEvent {
  fingerprint_hash: string;
  trust_score: number;
  device_info: {
    browser?: string;
    browser_version?: string;
    os?: string;
    os_version?: string;
    device_type?: string;
    screen_resolution?: string;
    timezone?: string;
    language?: string;
    platform?: string;
  };
  behavioral_patterns?: {
    typing_speed?: number;
    mouse_movements?: number[];
    session_duration?: number;
    login_frequency?: number;
  };
  last_seen: Date;
  first_seen: Date;
  login_count: number;
  risk_indicators?: string[];
}

// Workflow event types
export enum WorkflowEventType {
  WORKFLOW_STARTED = 'workflow_started',
  WORKFLOW_COMPLETED = 'workflow_completed',
  WORKFLOW_FAILED = 'workflow_failed',
  WORKFLOW_CANCELLED = 'workflow_cancelled',
  STEP_COMPLETED = 'step_completed',
  STEP_FAILED = 'step_failed',
  DECISION_MADE = 'decision_made',
  DOCUMENT_UPLOADED = 'document_uploaded',
  DOCUMENT_VERIFIED = 'document_verified',
  RISK_ASSESSMENT = 'risk_assessment',
  COMPLIANCE_CHECK = 'compliance_check'
}

export interface WorkflowEvent extends BaseAuditEvent {
  event_type: WorkflowEventType;
  workflow_id: string;
  ballerine_case_id?: string;
  step_id?: string;
  step_name?: string;
  decision?: string;
  risk_score?: number;
  kyc_level?: number;
  status: string;
  duration_ms?: number;
  details: {
    workflow_definition?: any;
    step_data?: any;
    decision_reason?: string;
    compliance_result?: any;
    [key: string]: any;
  };
}

// Telemetry event types
export enum TelemetryLevel {
  DEBUG = 'debug',
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error',
  CRITICAL = 'critical'
}

export interface TelemetryEvent extends BaseAuditEvent {
  level: TelemetryLevel;
  message: string;
  error?: {
    name: string;
    message: string;
    stack?: string;
    code?: string;
  };
  performance?: {
    operation: string;
    duration_ms: number;
    memory_usage?: number;
    cpu_usage?: number;
  };
  request?: {
    method: string;
    url: string;
    status_code?: number;
    response_time_ms?: number;
    request_size_bytes?: number;
    response_size_bytes?: number;
  };
  tags?: string[];
}

// Zod schemas for validation
export const SecurityEventSchema = z.object({
  event_type: z.nativeEnum(SecurityEventType),
  device_fingerprint: z.string().optional(),
  kyc_level: z.number().optional(),
  anomaly_score: z.number().optional(),
  risk_level: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  details: z.record(z.any())
});

export const DeviceFingerprintSchema = z.object({
  fingerprint_hash: z.string(),
  trust_score: z.number(),
  device_info: z.object({
    browser: z.string().optional(),
    browser_version: z.string().optional(),
    os: z.string().optional(),
    os_version: z.string().optional(),
    device_type: z.string().optional(),
    screen_resolution: z.string().optional(),
    timezone: z.string().optional(),
    language: z.string().optional(),
    platform: z.string().optional()
  }),
  behavioral_patterns: z.object({
    typing_speed: z.number().optional(),
    mouse_movements: z.array(z.number()).optional(),
    session_duration: z.number().optional(),
    login_frequency: z.number().optional()
  }).optional(),
  last_seen: z.date(),
  first_seen: z.date(),
  login_count: z.number(),
  risk_indicators: z.array(z.string()).optional()
});

export const WorkflowEventSchema = z.object({
  event_type: z.nativeEnum(WorkflowEventType),
  workflow_id: z.string(),
  ballerine_case_id: z.string().optional(),
  step_id: z.string().optional(),
  step_name: z.string().optional(),
  decision: z.string().optional(),
  risk_score: z.number().optional(),
  kyc_level: z.number().optional(),
  status: z.string(),
  duration_ms: z.number().optional(),
  details: z.record(z.any())
});

export const TelemetryEventSchema = z.object({
  level: z.nativeEnum(TelemetryLevel),
  message: z.string(),
  error: z.object({
    name: z.string(),
    message: z.string(),
    stack: z.string().optional(),
    code: z.string().optional()
  }).optional(),
  performance: z.object({
    operation: z.string(),
    duration_ms: z.number(),
    memory_usage: z.number().optional(),
    cpu_usage: z.number().optional()
  }).optional(),
  request: z.object({
    method: z.string(),
    url: z.string(),
    status_code: z.number().optional(),
    response_time_ms: z.number().optional(),
    request_size_bytes: z.number().optional(),
    response_size_bytes: z.number().optional()
  }).optional(),
  tags: z.array(z.string()).optional()
});

// Audit service configuration
export interface AuditServiceConfig {
  mongodb: {
    uri: string;
    database: string;
    tls: {
      enabled: boolean;
      caFile?: string;
      certFile?: string;
      keyFile?: string;
    };
    connection: {
      maxPoolSize: number;
      serverSelectionTimeoutMS: number;
      socketTimeoutMS: number;
      maxIdleTimeMS: number;
    };
  };
  vault: {
    addr: string;
    token: string;
    credsPath: string;
  };
  logging: {
    level: TelemetryLevel;
    format: 'json' | 'simple';
  };
}
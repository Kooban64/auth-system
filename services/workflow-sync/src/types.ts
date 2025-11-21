import { z } from 'zod';

// Webhook payload from Ballerine
export const WorkflowPayloadSchema = z.object({
  userId: z.string().uuid('Invalid user ID format'),
  kycLevel: z.number().int().min(0).max(4, 'KYC level must be between 0-4'),
  deviceTrustScore: z.number().min(0).max(100, 'Device trust score must be between 0-100'),
  geoZone: z.string().min(1, 'Geo zone is required'),
  status: z.enum(['approved', 'rejected', 'pending', 'failed'], {
    errorMap: () => ({ message: 'Status must be approved, rejected, pending, or failed' })
  }),
  // Optional additional fields from Ballerine
  ballerineCaseId: z.string().optional(),
  riskScore: z.number().optional(),
  deviceFingerprint: z.string().optional(),
  ipAddress: z.string().optional(),
  userAgent: z.string().optional(),
});

export type WorkflowPayload = z.infer<typeof WorkflowPayloadSchema>;

// Keycloak service account token response
export const KeycloakTokenResponseSchema = z.object({
  access_token: z.string(),
  expires_in: z.number(),
  refresh_expires_in: z.number().optional(),
  refresh_token: z.string().optional(),
  token_type: z.string(),
  scope: z.string().optional(),
});

export type KeycloakTokenResponse = z.infer<typeof KeycloakTokenResponseSchema>;

// Vault secret response
export const VaultSecretResponseSchema = z.object({
  data: z.object({
    secretKey: z.string(),
  }),
});

export type VaultSecretResponse = z.infer<typeof VaultSecretResponseSchema>;

// Service configuration
export interface WorkflowSyncConfig {
  port: number;
  keycloak: {
    baseUrl: string;
    realm: string;
    clientId: string;
    clientSecret: string;
  };
  vault: {
    addr: string;
    token: string;
    workflowSecretPath: string;
    keycloakSecretPath: string;
  };
  audit: {
    mongodbUri: string;
    database: string;
  };
}

// Error types
export class WorkflowSyncError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 500,
    public details?: any
  ) {
    super(message);
    this.name = 'WorkflowSyncError';
  }
}

export class ValidationError extends WorkflowSyncError {
  constructor(message: string, details?: any) {
    super(message, 'VALIDATION_ERROR', 400, details);
    this.name = 'ValidationError';
  }
}

export class AuthenticationError extends WorkflowSyncError {
  constructor(message: string, details?: any) {
    super(message, 'AUTHENTICATION_ERROR', 401, details);
    this.name = 'AuthenticationError';
  }
}

export class KeycloakError extends WorkflowSyncError {
  constructor(message: string, details?: any) {
    super(message, 'KEYCLOAK_ERROR', 502, details);
    this.name = 'KeycloakError';
  }
}

export class VaultError extends WorkflowSyncError {
  constructor(message: string, details?: any) {
    super(message, 'VAULT_ERROR', 502, details);
    this.name = 'VaultError';
  }
}
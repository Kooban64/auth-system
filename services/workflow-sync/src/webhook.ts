import type { FastifyRequest, FastifyReply } from "fastify";
import jwt from "jsonwebtoken";
import { AuditService, WorkflowEventType, SecurityEventType } from "audit-service";
import {
  WorkflowPayload,
  WorkflowPayloadSchema,
  WorkflowSyncConfig,
  ValidationError,
  WorkflowSyncError,
} from "./types.js";
import { AuthService } from "./auth.js";
import { extractDeviceFingerprint, generateCorrelationId, getClientIP } from "./utils.js";

interface WebhookRequest extends FastifyRequest {
  body: any;
  headers: any;
}

let authService: AuthService;
let auditService: AuditService;

/**
 * Initialize services - called once during startup
 */
export function initializeWebhookServices(config: WorkflowSyncConfig, auditSvc: AuditService): void {
  authService = new AuthService(config);
  auditService = auditSvc;
}

export const handleWebhook = async (
  request: WebhookRequest,
  reply: FastifyReply
): Promise<void> => {
  const startTime = Date.now();
  const correlationId = generateCorrelationId();
  const clientIP = getClientIP(request);

  try {
    // Validate request payload
    const rawPayload = request.body;
    const payload = WorkflowPayloadSchema.parse(rawPayload);

    // Extract device fingerprint
    const deviceFingerprint = extractDeviceFingerprint(request.headers, payload, clientIP);

    // Log security event for webhook access
    if (auditService) {
      await auditService.logSecurityEvent({
        event_type: SecurityEventType.API_ACCESS,
        user_id: payload.userId,
        device_fingerprint: deviceFingerprint.fingerprint,
        kyc_level: payload.kycLevel,
        anomaly_score: 100 - deviceFingerprint.trustScore, // Convert trust score to anomaly score
        risk_level: deviceFingerprint.trustScore < 30 ? 'high' :
                   deviceFingerprint.trustScore < 60 ? 'medium' : 'low',
        ip_address: clientIP,
        user_agent: request.headers['user-agent'],
        session_id: correlationId,
        details: {
          reason: 'Ballerine webhook access',
          attempted_action: 'process_workflow_event',
          resource_accessed: '/webhook/ballerine',
          source: 'ballerine_webhook',
          correlation_id: correlationId,
        },
      });

      // Log device fingerprint
      await auditService.logDeviceFingerprint({
        fingerprint_hash: deviceFingerprint.fingerprint,
        trust_score: deviceFingerprint.trustScore,
        device_info: deviceFingerprint.deviceInfo,
        user_id: payload.userId,
        ip_address: clientIP,
        user_agent: request.headers['user-agent'],
        last_seen: new Date(),
        first_seen: new Date(), // In production, check if fingerprint exists
        login_count: 1, // In production, increment based on existing data
        risk_indicators: deviceFingerprint.trustScore < 50 ? ['low_trust_score'] : [],
        behavioral_patterns: {
          session_duration: 0, // Will be updated on session end
        },
      });
    }

    // Log incoming workflow event
    if (auditService) {
      await auditService.logWorkflowEvent({
        event_type: WorkflowEventType.WORKFLOW_COMPLETED,
        workflow_id: `ballerine-${payload.ballerineCaseId || payload.userId}-${Date.now()}`,
        ballerine_case_id: payload.ballerineCaseId || payload.userId,
        user_id: payload.userId,
        step_name: "webhook_received",
        decision: payload.status,
        risk_score: payload.riskScore || payload.deviceTrustScore,
        kyc_level: payload.kycLevel,
        status: payload.status,
        duration_ms: 0, // Will be updated
        details: {
          geo_zone: payload.geoZone,
          source: "ballerine_webhook",
          device_fingerprint: deviceFingerprint.fingerprint,
          correlation_id: correlationId,
          ip_address: clientIP,
          payload: payload,
        },
      });
    }

    // Update Keycloak user with service account authentication
    await authService.updateKeycloakUser(payload.userId, {
      kyc_level: payload.kycLevel.toString(),
      device_trust_score: payload.deviceTrustScore.toString(),
      geo_zone: payload.geoZone,
      last_workflow_update: new Date().toISOString(),
      ballerine_case_id: payload.ballerineCaseId || payload.userId,
      workflow_status: payload.status,
    });

    // Get JWT signing secret from Vault
    const jwtSecret = await authService.getJwtSigningSecret();

    // Create JWT for downstream services
    const downstreamToken = jwt.sign({
      userId: payload.userId,
      kycLevel: payload.kycLevel,
      deviceTrustScore: payload.deviceTrustScore,
      geoZone: payload.geoZone,
      status: payload.status,
      ballerineCaseId: payload.ballerineCaseId,
      correlationId,
      issuedAt: new Date().toISOString(),
    }, jwtSecret, {
      expiresIn: "15m", // Extended expiry for downstream processing
      issuer: "workflow-sync-service",
      audience: ["downstream-services"],
    });

    const processingTime = Date.now() - startTime;

    // Log successful processing
    if (auditService) {
      await auditService.logTelemetryEvent({
        level: "info" as any,
        message: "Workflow webhook processed successfully",
        user_id: payload.userId,
        session_id: correlationId,
        ip_address: clientIP,
        user_agent: request.headers['user-agent'],
        performance: {
          operation: "webhook_processing",
          duration_ms: processingTime,
        },
        request: {
          method: "POST",
          url: "/webhook/ballerine",
          status_code: 200,
          response_time_ms: processingTime,
        },
        tags: ["webhook", "workflow", "success", "keycloak_updated", "jwt_signed"],
      });
    }

    reply.status(200).send({
      success: true,
      token: downstreamToken,
      correlationId,
      processingTimeMs: processingTime,
      userId: payload.userId,
      status: payload.status,
    });

  } catch (error) {
    const processingTime = Date.now() - startTime;
    const errorPayload = request.body as Partial<WorkflowPayload>;

    // Determine error type and log appropriately
    let statusCode = 500;
    let errorCode = 'INTERNAL_ERROR';
    let logLevel: 'error' | 'warn' = 'error';

    if (error instanceof ValidationError) {
      statusCode = error.statusCode;
      errorCode = error.code;
      logLevel = 'warn';
    } else if (error instanceof WorkflowSyncError) {
      statusCode = error.statusCode;
      errorCode = error.code;
    }

    // Log error event
    if (auditService) {
      await auditService.logTelemetryEvent({
        level: logLevel as any,
        message: `Workflow webhook processing failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        user_id: errorPayload?.userId,
        session_id: correlationId,
        ip_address: clientIP,
        user_agent: request.headers['user-agent'],
        error: {
          name: error instanceof Error ? error.name : 'UnknownError',
          message: error instanceof Error ? error.message : 'Unknown error occurred',
          stack: error instanceof Error ? error.stack : undefined,
          code: errorCode,
        },
        request: {
          method: "POST",
          url: "/webhook/ballerine",
          status_code: statusCode,
          response_time_ms: processingTime,
        },
        tags: ["webhook", "workflow", "error", errorCode.toLowerCase()],
      });
    }

    // Log security event for failed access if it's a security-related error
    if (error instanceof ValidationError && auditService) {
      await auditService.logSecurityEvent({
        event_type: SecurityEventType.PERMISSION_DENIED,
        user_id: errorPayload?.userId,
        ip_address: clientIP,
        user_agent: request.headers['user-agent'],
        session_id: correlationId,
        risk_level: 'medium',
        details: {
          reason: 'Invalid webhook payload',
          attempted_action: 'process_workflow_event',
          resource_accessed: '/webhook/ballerine',
          failure_reason: error.message,
          correlation_id: correlationId,
        },
      });
    }

    console.error(`[${correlationId}] Webhook processing failed:`, {
      error: error instanceof Error ? error.message : 'Unknown error',
      code: errorCode,
      userId: errorPayload?.userId,
      processingTimeMs: processingTime,
    });

    reply.status(statusCode).send({
      success: false,
      error: {
        code: errorCode,
        message: error instanceof Error ? error.message : 'Internal server error',
        correlationId,
      },
    });
  }
};

import winston from 'winston';
import { TelemetryLevel } from './types.js';

export class Logger {
  private logger: winston.Logger;

  constructor(level: TelemetryLevel = TelemetryLevel.INFO, format: 'json' | 'simple' = 'json') {
    const logFormat = format === 'json'
      ? winston.format.json()
      : winston.format.combine(
          winston.format.colorize(),
          winston.format.timestamp(),
          winston.format.printf(({ timestamp, level, message, ...meta }) => {
            const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
            return `${timestamp} [${level}]: ${message}${metaStr}`;
          })
        );

    this.logger = winston.createLogger({
      level: this.mapLevel(level),
      format: winston.format.combine(
        winston.format.timestamp(),
        logFormat
      ),
      transports: [
        new winston.transports.Console({
          handleExceptions: true,
          handleRejections: true,
        }),
      ],
    });
  }

  private mapLevel(level: TelemetryLevel): string {
    switch (level) {
      case TelemetryLevel.DEBUG:
        return 'debug';
      case TelemetryLevel.INFO:
        return 'info';
      case TelemetryLevel.WARN:
        return 'warn';
      case TelemetryLevel.ERROR:
        return 'error';
      case TelemetryLevel.CRITICAL:
        return 'error'; // Winston doesn't have 'critical', map to 'error'
      default:
        return 'info';
    }
  }

  debug(message: string, meta?: any): void {
    this.logger.debug(message, meta);
  }

  info(message: string, meta?: any): void {
    this.logger.info(message, meta);
  }

  warn(message: string, meta?: any): void {
    this.logger.warn(message, meta);
  }

  error(message: string, error?: Error, meta?: any): void {
    const errorMeta = error ? {
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
      },
      ...meta,
    } : meta;

    this.logger.error(message, errorMeta);
  }

  critical(message: string, error?: Error, meta?: any): void {
    this.error(`CRITICAL: ${message}`, error, meta);
  }

  // Structured logging methods for audit events
  logSecurityEvent(event: any): void {
    this.info('Security event logged', { event_type: 'security', ...event });
  }

  logDeviceFingerprint(event: any): void {
    this.info('Device fingerprint logged', { event_type: 'device', ...event });
  }

  logWorkflowEvent(event: any): void {
    this.info('Workflow event logged', { event_type: 'workflow', ...event });
  }

  logTelemetryEvent(event: any): void {
    const level = this.mapLevel(event.level);
    this.logger.log(level, 'Telemetry event logged', { event_type: 'telemetry', ...event });
  }

  // Performance logging
  logPerformance(operation: string, durationMs: number, meta?: any): void {
    this.info(`Performance: ${operation}`, {
      performance: {
        operation,
        duration_ms: durationMs,
      },
      ...meta,
    });
  }

  // Request logging
  logRequest(method: string, url: string, statusCode?: number, responseTimeMs?: number, meta?: any): void {
    this.info(`Request: ${method} ${url}`, {
      request: {
        method,
        url,
        status_code: statusCode,
        response_time_ms: responseTimeMs,
      },
      ...meta,
    });
  }
}
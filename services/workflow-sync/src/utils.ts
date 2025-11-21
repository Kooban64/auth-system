import crypto from 'crypto';

/**
 * Extract device fingerprint from request headers and payload
 */
export function extractDeviceFingerprint(
  headers: any,
  payload: any,
  ipAddress?: string
): {
  fingerprint: string;
  deviceInfo: {
    browser?: string;
    browserVersion?: string;
    os?: string;
    osVersion?: string;
    deviceType?: string;
    screenResolution?: string;
    timezone?: string;
    language?: string;
    platform?: string;
  };
  trustScore: number;
} {
  const userAgent = headers['user-agent'] || '';
  const acceptLanguage = headers['accept-language'] || '';
  const acceptEncoding = headers['accept-encoding'] || '';
  const dnt = headers['dnt'] || '';
  const upgradeInsecureRequests = headers['upgrade-insecure-requests'] || '';

  // Parse User-Agent for device info
  const deviceInfo = parseUserAgent(userAgent);

  // Create fingerprint from stable device characteristics
  const fingerprintData = {
    userAgent: userAgent.split(' ').slice(0, 5).join(' '), // First 5 parts to avoid version changes
    acceptLanguage: acceptLanguage.split(',')[0], // Primary language
    timezone: payload?.timezone || 'unknown',
    screenResolution: payload?.screenResolution || 'unknown',
    platform: deviceInfo.platform || 'unknown',
    ipAddress: ipAddress ? ipAddress.split('.').slice(0, 3).join('.') : 'unknown', // Partial IP for fingerprinting
  };

  const fingerprintString = JSON.stringify(fingerprintData);
  const fingerprint = crypto.createHash('sha256').update(fingerprintString).digest('hex');

  // Calculate trust score based on device characteristics
  let trustScore = 50; // Base score

  // Increase score for known good indicators
  if (deviceInfo.browser && ['chrome', 'firefox', 'safari', 'edge'].includes(deviceInfo.browser.toLowerCase())) {
    trustScore += 10;
  }

  // Decrease score for suspicious indicators
  if (dnt === '1') trustScore += 5; // Do Not Track enabled is generally positive
  if (upgradeInsecureRequests === '1') trustScore += 5; // HTTPS upgrade requested

  // Cap between 0-100
  trustScore = Math.max(0, Math.min(100, trustScore));

  return {
    fingerprint,
    deviceInfo,
    trustScore,
  };
}

/**
 * Parse User-Agent string to extract device information
 */
function parseUserAgent(userAgent: string): {
  browser?: string;
  browserVersion?: string;
  os?: string;
  osVersion?: string;
  deviceType?: string;
  platform?: string;
} {
  const info: any = {};

  // Simple User-Agent parsing (in production, consider using a library like ua-parser-js)
  const ua = userAgent.toLowerCase();

  // Browser detection
  if (ua.includes('chrome') && !ua.includes('edg')) {
    info.browser = 'Chrome';
    const match = ua.match(/chrome\/([\d.]+)/);
    if (match) info.browserVersion = match[1];
  } else if (ua.includes('firefox')) {
    info.browser = 'Firefox';
    const match = ua.match(/firefox\/([\d.]+)/);
    if (match) info.browserVersion = match[1];
  } else if (ua.includes('safari') && !ua.includes('chrome')) {
    info.browser = 'Safari';
    const match = ua.match(/version\/([\d.]+)/);
    if (match) info.browserVersion = match[1];
  } else if (ua.includes('edg')) {
    info.browser = 'Edge';
    const match = ua.match(/edg\/([\d.]+)/);
    if (match) info.browserVersion = match[1];
  }

  // OS detection
  if (ua.includes('windows')) {
    info.os = 'Windows';
    const match = ua.match(/windows nt ([\d.]+)/);
    if (match) info.osVersion = match[1];
  } else if (ua.includes('mac os x')) {
    info.os = 'macOS';
    const match = ua.match(/mac os x ([\d_]+)/);
    if (match) info.osVersion = match[1].replace(/_/g, '.');
  } else if (ua.includes('linux')) {
    info.os = 'Linux';
  } else if (ua.includes('android')) {
    info.os = 'Android';
    const match = ua.match(/android ([\d.]+)/);
    if (match) info.osVersion = match[1];
  } else if (ua.includes('ios') || ua.includes('iphone') || ua.includes('ipad')) {
    info.os = 'iOS';
    const match = ua.match(/os ([\d_]+)/);
    if (match) info.osVersion = match[1].replace(/_/g, '.');
  }

  // Device type
  if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) {
    info.deviceType = 'mobile';
  } else if (ua.includes('tablet') || ua.includes('ipad')) {
    info.deviceType = 'tablet';
  } else {
    info.deviceType = 'desktop';
  }

  // Platform
  info.platform = ua.includes('win') ? 'Windows' :
                  ua.includes('mac') ? 'Mac' :
                  ua.includes('linux') ? 'Linux' :
                  ua.includes('android') ? 'Android' :
                  ua.includes('ios') ? 'iOS' : 'Unknown';

  return info;
}

/**
 * Generate correlation ID for request tracking
 */
export function generateCorrelationId(): string {
  return `req_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

/**
 * Extract client IP from request
 */
export function getClientIP(request: any): string | undefined {
  return request.ip ||
         request.headers['x-forwarded-for']?.split(',')[0] ||
         request.headers['x-real-ip'] ||
         request.connection?.remoteAddress ||
         request.socket?.remoteAddress;
}
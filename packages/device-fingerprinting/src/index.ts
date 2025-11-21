export interface DeviceFingerprint {
  userAgent: string;
  language: string;
  platform: string;
  cookieEnabled: boolean;
  screenResolution: string;
  colorDepth: number;
  timezone: string;
  plugins: string[];
  canvasFingerprint: string;
  webglFingerprint: string;
  ip?: string;
  geo?: {
    latitude: number;
    longitude: number;
  };
  timestamp: number;
}

export class DeviceFingerprinting {
  private static instance: DeviceFingerprinting;

  static getInstance(): DeviceFingerprinting {
    if (!DeviceFingerprinting.instance) {
      DeviceFingerprinting.instance = new DeviceFingerprinting();
    }
    return DeviceFingerprinting.instance;
  }

  async collectFingerprint(): Promise<DeviceFingerprint> {
    const fingerprint: DeviceFingerprint = {
      userAgent: navigator.userAgent,
      language: navigator.language,
      platform: navigator.platform,
      cookieEnabled: navigator.cookieEnabled,
      screenResolution: `${screen.width}x${screen.height}`,
      colorDepth: screen.colorDepth,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      plugins: this.getPlugins(),
      canvasFingerprint: this.getCanvasFingerprint(),
      webglFingerprint: this.getWebGLFingerprint(),
      timestamp: Date.now(),
    };

    // Try to get geolocation
    try {
      const position = await this.getGeolocation();
      fingerprint.geo = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
    } catch (error) {
      console.warn('Geolocation not available:', error);
    }

    return fingerprint;
  }

  private getPlugins(): string[] {
    const plugins: string[] = [];
    for (let i = 0; i < navigator.plugins.length; i++) {
      plugins.push(navigator.plugins[i].name);
    }
    return plugins;
  }

  private getCanvasFingerprint(): string {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillText('Device Fingerprint', 2, 2);
    ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
    ctx.fillRect(100, 5, 80, 20);

    return canvas.toDataURL();
  }

  private getWebGLFingerprint(): string {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return '';

    const webglContext = gl as WebGLRenderingContext;
    const debugInfo = webglContext.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      return webglContext.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '';
    }
    return '';
  }

  private getGeolocation(): Promise<GeolocationPosition> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation not supported'));
        return;
      }

      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 5000,
        maximumAge: 300000, // 5 minutes
      });
    });
  }

  async sendFingerprint(fingerprint: DeviceFingerprint, endpoint: string): Promise<void> {
    // Sign the payload (placeholder - implement actual signing)
    const signedPayload = {
      ...fingerprint,
      signature: 'placeholder-signature',
    };

    await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(signedPayload),
    });
  }
}

export default DeviceFingerprinting;
import Keycloak from 'keycloak-js';

const keycloakConfig = {
  url: process.env.NEXT_PUBLIC_KEYCLOAK_URL || 'http://localhost:8080',
  realm: process.env.NEXT_PUBLIC_KEYCLOAK_REALM || 'master',
  clientId: process.env.NEXT_PUBLIC_KEYCLOAK_CLIENT_ID || 'console',
};

class KeycloakAdapter {
  private keycloak: Keycloak | null = null;
  private initPromise: Promise<Keycloak> | null = null;

  async init(): Promise<Keycloak> {
    if (this.keycloak) {
      return this.keycloak;
    }

    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this.initializeKeycloak();
    return this.initPromise;
  }

  private async initializeKeycloak(): Promise<Keycloak> {
    this.keycloak = new Keycloak(keycloakConfig);

    // Configure for PKCE and memory storage
    await this.keycloak.init({
      onLoad: 'check-sso',
      silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
      checkLoginIframe: false, // Disable iframe for better security
      pkceMethod: 'S256',
      flow: 'standard',
    });

    // Set up token refresh
    this.keycloak.onTokenExpired = () => {
      this.keycloak?.updateToken(70).catch(() => {
        this.keycloak?.login();
      });
    };

    // Silent refresh
    this.keycloak.onAuthRefreshSuccess = () => {
      console.log('Token refreshed successfully');
    };

    this.keycloak.onAuthRefreshError = () => {
      console.error('Token refresh failed');
      this.keycloak?.login();
    };

    return this.keycloak;
  }

  get instance(): Keycloak | null {
    return this.keycloak;
  }

  async login(): Promise<void> {
    if (!this.keycloak) await this.init();
    this.keycloak?.login();
  }

  async logout(): Promise<void> {
    if (!this.keycloak) await this.init();
    this.keycloak?.logout();
  }

  get token(): string | undefined {
    return this.keycloak?.token;
  }

  get refreshToken(): string | undefined {
    return this.keycloak?.refreshToken;
  }

  get userInfo(): any {
    return this.keycloak?.userInfo;
  }

  get authenticated(): boolean {
    return this.keycloak?.authenticated || false;
  }

  get roles(): string[] {
    return this.keycloak?.realmAccess?.roles || [];
  }

  async loadUserInfo(): Promise<any> {
    if (!this.keycloak) await this.init();
    return this.keycloak?.loadUserInfo();
  }
}

export const keycloakAdapter = new KeycloakAdapter();
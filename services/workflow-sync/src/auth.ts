import axios, { AxiosResponse } from 'axios';
import {
  KeycloakTokenResponse,
  KeycloakTokenResponseSchema,
  VaultSecretResponse,
  VaultSecretResponseSchema,
  WorkflowSyncConfig,
  KeycloakError,
  VaultError,
  AuthenticationError,
} from './types.js';

export class AuthService {
  private config: WorkflowSyncConfig;
  private keycloakToken: string | null = null;
  private tokenExpiry: Date | null = null;

  constructor(config: WorkflowSyncConfig) {
    this.config = config;
  }

  /**
   * Get Keycloak service account access token
   * Implements client credentials flow for service account authentication
   */
  async getKeycloakToken(): Promise<string> {
    // Check if we have a valid cached token
    if (this.keycloakToken && this.tokenExpiry && this.tokenExpiry > new Date()) {
      return this.keycloakToken;
    }

    try {
      const tokenEndpoint = `${this.config.keycloak.baseUrl}/realms/${this.config.keycloak.realm}/protocol/openid-connect/token`;

      const params = new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: this.config.keycloak.clientId,
        client_secret: this.config.keycloak.clientSecret,
      });

      const response: AxiosResponse<KeycloakTokenResponse> = await axios.post(
        tokenEndpoint,
        params,
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          timeout: 10000, // 10 second timeout
        }
      );

      // Validate response
      const validatedResponse = KeycloakTokenResponseSchema.parse(response.data);

      this.keycloakToken = validatedResponse.access_token;
      // Set expiry to 5 minutes before actual expiry for safety
      this.tokenExpiry = new Date(Date.now() + (validatedResponse.expires_in - 300) * 1000);

      return this.keycloakToken;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new KeycloakError(
          `Failed to authenticate with Keycloak: ${error.response?.data?.error_description || error.message}`,
          {
            status: error.response?.status,
            data: error.response?.data,
          }
        );
      }
      throw new KeycloakError(`Keycloak authentication failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get JWT signing secret from Vault
   */
  async getJwtSigningSecret(): Promise<string> {
    try {
      const response = await axios.get(
        `${this.config.vault.addr}/v1/${this.config.vault.workflowSecretPath}`,
        {
          headers: {
            'X-Vault-Token': this.config.vault.token,
          },
          timeout: 5000,
        }
      );

      const validatedResponse = VaultSecretResponseSchema.parse(response.data);
      return validatedResponse.data.secretKey;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new VaultError(
          `Failed to retrieve JWT signing secret from Vault: ${error.response?.data?.errors?.join(', ') || error.message}`,
          {
            status: error.response?.status,
            path: this.config.vault.workflowSecretPath,
          }
        );
      }
      throw new VaultError(`Vault secret retrieval failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Update Keycloak user attributes using service account
   */
  async updateKeycloakUser(
    userId: string,
    attributes: Record<string, any>
  ): Promise<void> {
    try {
      const token = await this.getKeycloakToken();
      const userEndpoint = `${this.config.keycloak.baseUrl}/admin/realms/${this.config.keycloak.realm}/users/${userId}`;

      await axios.put(
        userEndpoint,
        { attributes },
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );
    } catch (error) {
      if (error instanceof KeycloakError) {
        throw error;
      }

      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) {
          throw new AuthenticationError('Keycloak authentication failed during user update');
        }
        throw new KeycloakError(
          `Failed to update Keycloak user: ${error.response?.data?.errorMessage || error.message}`,
          {
            status: error.response?.status,
            userId,
            attributes,
          }
        );
      }
      throw new KeycloakError(`Keycloak user update failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Health check for authentication services
   */
  async healthCheck(): Promise<{
    keycloak: boolean;
    vault: boolean;
  }> {
    const results = {
      keycloak: false,
      vault: false,
    };

    // Check Keycloak connectivity
    try {
      await this.getKeycloakToken();
      results.keycloak = true;
    } catch (error) {
      console.warn('Keycloak health check failed:', error instanceof Error ? error.message : 'Unknown error');
    }

    // Check Vault connectivity
    try {
      await this.getJwtSigningSecret();
      results.vault = true;
    } catch (error) {
      console.warn('Vault health check failed:', error instanceof Error ? error.message : 'Unknown error');
    }

    return results;
  }
}
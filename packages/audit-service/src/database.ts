import { MongoClient, Db } from 'mongodb';
import axios from 'axios';
import { AuditServiceConfig } from './types.js';

export class DatabaseConnection {
  private client: MongoClient | null = null;
  private db: Db | null = null;
  private config: AuditServiceConfig;

  constructor(config: AuditServiceConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    try {
      // Get MongoDB credentials from Vault
      const creds = await this.getVaultCredentials();

      // Build MongoDB connection URI
      const uri = this.buildConnectionUri(creds);

      // Create MongoDB client with TLS configuration
      this.client = new MongoClient(uri, {
        maxPoolSize: this.config.mongodb.connection.maxPoolSize,
        serverSelectionTimeoutMS: this.config.mongodb.connection.serverSelectionTimeoutMS,
        socketTimeoutMS: this.config.mongodb.connection.socketTimeoutMS,
        maxIdleTimeMS: this.config.mongodb.connection.maxIdleTimeMS,
        tls: this.config.mongodb.tls.enabled,
        tlsCAFile: this.config.mongodb.tls.caFile,
        tlsCertificateKeyFile: this.config.mongodb.tls.certFile,
        tlsCertificateKeyFilePassword: undefined, // Add if needed
      });

      // Connect to MongoDB
      await this.client.connect();

      // Get database reference
      this.db = this.client.db(this.config.mongodb.database);

      // Test the connection
      await this.db.admin().ping();

    } catch (error) {
      throw new Error(`Failed to connect to MongoDB: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async getVaultCredentials(): Promise<{ username: string; password: string }> {
    try {
      const response = await axios.get(
        `${this.config.vault.addr}/v1/${this.config.vault.credsPath}`,
        {
          headers: {
            'X-Vault-Token': this.config.vault.token,
          },
        }
      );

      return {
        username: response.data.data.username,
        password: response.data.data.password,
      };
    } catch (error) {
      throw new Error(`Failed to retrieve MongoDB credentials from Vault: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private buildConnectionUri(creds: { username: string; password: string }): string {
    const { uri } = this.config.mongodb;
    const url = new URL(uri);

    // Add authentication
    url.username = encodeURIComponent(creds.username);
    url.password = encodeURIComponent(creds.password);

    return url.toString();
  }

  getDatabase(): Db {
    if (!this.db) {
      throw new Error('Database not connected. Call connect() first.');
    }
    return this.db;
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.client = null;
      this.db = null;
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      if (!this.db) return false;
      await this.db.admin().ping();
      return true;
    } catch {
      return false;
    }
  }
}
#!/usr/bin/env node
import { Command } from 'commander';
import { MongoClient, Db } from 'mongodb';
import chalk from 'chalk';

interface MongoDBConfig {
  uri: string;
  database: string;
}

interface ValidationResult {
  success: boolean;
  message: string;
  details?: any;
}

class MongoDBValidator {
  private client: MongoClient;
  private config: MongoDBConfig;

  constructor(config: MongoDBConfig) {
    this.config = config;
    this.client = new MongoClient(config.uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      maxIdleTimeMS: 30000,
    });
  }

  async validateConnection(): Promise<ValidationResult> {
    try {
      await this.client.connect();
      const db = this.client.db(this.config.database);

      // Test basic operations
      const collections = await db.collections();
      const stats = await db.stats();

      return {
        success: true,
        message: 'MongoDB connection successful',
        details: {
          collectionsCount: collections.length,
          dbSize: stats.dataSize,
          indexesCount: stats.indexesCount,
        },
      };
    } catch (error) {
      return {
        success: false,
        message: `MongoDB connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    } finally {
      await this.client.close();
    }
  }

  async validateReplicaSet(): Promise<ValidationResult> {
    try {
      await this.client.connect();
      const adminDb = this.client.db('admin');

      const replSetStatus = await adminDb.command({ replSetGetStatus: 1 });
      const isReplicaSet = replSetStatus.ok === 1;

      if (!isReplicaSet) {
        return {
          success: false,
          message: 'MongoDB is not running as a replica set',
        };
      }

      const members = replSetStatus.members || [];
      const primaryCount = members.filter((m: any) => m.stateStr === 'PRIMARY').length;
      const healthyCount = members.filter((m: any) => m.health === 1).length;

      return {
        success: primaryCount === 1 && healthyCount === members.length,
        message: primaryCount === 1 && healthyCount === members.length
          ? 'Replica set is properly configured and healthy'
          : `Replica set issues: ${primaryCount} primaries, ${healthyCount}/${members.length} healthy members`,
        details: {
          membersCount: members.length,
          primaryCount,
          healthyCount,
          setName: replSetStatus.set,
        },
      };
    } catch (error) {
      return {
        success: false,
        message: `Replica set validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    } finally {
      await this.client.close();
    }
  }

  async validateAuditCollections(): Promise<ValidationResult> {
    try {
      await this.client.connect();
      const db = this.client.db(this.config.database);

      const requiredCollections = [
        'security_events',
        'device_fingerprints',
        'workflow_events',
        'telemetry_logs',
      ];

      const existingCollections = await db.listCollections().toArray();
      const existingNames = existingCollections.map(col => col.name);

      const missingCollections = requiredCollections.filter(col => !existingNames.includes(col));

      if (missingCollections.length > 0) {
        return {
          success: false,
          message: `Missing audit collections: ${missingCollections.join(', ')}`,
          details: { missing: missingCollections, existing: existingNames },
        };
      }

      // Check collection indexes
      const indexIssues: string[] = [];

      for (const collectionName of requiredCollections) {
        const collection = db.collection(collectionName);
        const indexes = await collection.listIndexes().toArray();

        // Check for timestamp index
        const hasTimestampIndex = indexes.some(idx => idx.name?.includes('timestamp'));
        if (!hasTimestampIndex) {
          indexIssues.push(`${collectionName}: missing timestamp index`);
        }

        // Check for user_id index
        const hasUserIdIndex = indexes.some(idx => idx.key?.user_id);
        if (!hasUserIdIndex) {
          indexIssues.push(`${collectionName}: missing user_id index`);
        }
      }

      return {
        success: indexIssues.length === 0,
        message: indexIssues.length === 0
          ? 'All audit collections and indexes are present'
          : `Index issues: ${indexIssues.join(', ')}`,
        details: { collections: existingNames, indexIssues },
      };
    } catch (error) {
      return {
        success: false,
        message: `Audit collections validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    } finally {
      await this.client.close();
    }
  }

  async validateServiceConnections(): Promise<ValidationResult> {
    try {
      await this.client.connect();
      const db = this.client.db(this.config.database);

      // Test audit service collections access
      const collections = ['security_events', 'device_fingerprints', 'workflow_events', 'telemetry_logs'];

      for (const collectionName of collections) {
        const collection = db.collection(collectionName);

        // Try to count documents (tests read access)
        await collection.countDocuments({}, { limit: 1 });

        // Try to insert a test document (tests write access)
        const testDoc = {
          _id: `test-${Date.now()}-${Math.random()}`,
          test: true,
          timestamp: new Date(),
        };

        await collection.insertOne(testDoc);

        // Clean up test document
        await collection.deleteOne({ _id: testDoc._id });
      }

      return {
        success: true,
        message: 'Service connections to MongoDB are working correctly',
        details: { testedCollections: collections.length },
      };
    } catch (error) {
      return {
        success: false,
        message: `Service connection validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    } finally {
      await this.client.close();
    }
  }

  async validateSampleAuditEvents(): Promise<ValidationResult> {
    try {
      await this.client.connect();
      const db = this.client.db(this.config.database);

      // Check for recent audit events
      const oneHourAgo = new Date(Date.now() - 3600000);

      const collections = ['security_events', 'device_fingerprints', 'workflow_events', 'telemetry_logs'];
      const eventCounts: Record<string, number> = {};

      for (const collectionName of collections) {
        const collection = db.collection(collectionName);
        const count = await collection.countDocuments({
          timestamp: { $gte: oneHourAgo }
        });
        eventCounts[collectionName] = count;
      }

      const totalEvents = Object.values(eventCounts).reduce((sum, count) => sum + count, 0);

      return {
        success: totalEvents > 0,
        message: totalEvents > 0
          ? `Found ${totalEvents} audit events in the last hour`
          : 'No recent audit events found',
        details: { eventCounts, totalEvents, timeWindow: '1 hour' },
      };
    } catch (error) {
      return {
        success: false,
        message: `Sample audit events validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    } finally {
      await this.client.close();
    }
  }

  async runFullValidation(): Promise<{
    overall: boolean;
    results: Record<string, ValidationResult>;
  }> {
    console.log(chalk.blue('🗄️  Validating MongoDB configuration...'));

    const validations = {
      connection: await this.validateConnection(),
      replicaSet: await this.validateReplicaSet(),
      auditCollections: await this.validateAuditCollections(),
      serviceConnections: await this.validateServiceConnections(),
      sampleAuditEvents: await this.validateSampleAuditEvents(),
    };

    const overall = Object.values(validations).every(v => v.success);

    // Print results
    Object.entries(validations).forEach(([check, result]) => {
      const icon = result.success ? chalk.green('✓') : chalk.red('✗');
      console.log(`${icon} ${check}: ${result.message}`);

      if (result.details && !result.success) {
        console.log(chalk.gray(`   Details: ${JSON.stringify(result.details, null, 2)}`));
      }
    });

    const overallIcon = overall ? chalk.green('✓') : chalk.red('✗');
    console.log(`\n${overallIcon} MongoDB validation ${overall ? 'PASSED' : 'FAILED'}`);

    return { overall, results: validations };
  }
}

async function main() {
  const program = new Command();

  program
    .name('validate-mongodb')
    .description('Validate MongoDB replica set, audit collections, and connectivity')
    .option('--mongodb-uri <uri>', 'MongoDB connection URI', process.env.MONGODB_URI || 'mongodb://localhost:27017')
    .option('--mongodb-database <db>', 'MongoDB database name', process.env.MONGODB_AUDIT_DATABASE || 'audit')
    .action(async (options) => {
      const config: MongoDBConfig = {
        uri: options.mongodbUri,
        database: options.mongodbDatabase,
      };

      const validator = new MongoDBValidator(config);
      const { overall } = await validator.runFullValidation();

      process.exit(overall ? 0 : 1);
    });

  await program.parseAsync(process.argv);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(chalk.red('Validation failed:'), error);
    process.exit(1);
  });
}

export { MongoDBValidator };
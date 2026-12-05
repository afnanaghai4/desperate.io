import { randomBytes } from 'node:crypto';
import { ConfigModule } from '@nestjs/config';
import { DataSource, MigrationInterface, QueryRunner } from 'typeorm';
import { InitialSchema1796400000000 } from '../src/migrations/active/1796400000000-InitialSchema';
import { Analysis } from '../src/entities/analysis.entity';
import { AuthAccount } from '../src/entities/auth-account.entity';
import { Job } from '../src/entities/job.entity';
import { OAuthLoginAttempt } from '../src/entities/oauth-login-attempt.entity';
import { PasswordCredential } from '../src/entities/password-credential.entity';
import { ProjectRecommendation } from '../src/entities/project-recommendation.entity';
import { User } from '../src/entities/user.entity';
import { InputType } from '../src/common/enums/input-type.enum';

class AddTestField1796400000001 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      'ALTER TABLE users ADD COLUMN "migrationMarker" varchar',
    );
  }
  down(): Promise<void> {
    throw new Error('Test-only migration');
  }
}
class FailTestMigration1796400000002 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query('CREATE TABLE migration_probe (id integer)');
    throw new Error('Expected migration failure');
  }
  down(): Promise<void> {
    throw new Error('Test-only migration');
  }
}

describe('Database migrations (e2e)', () => {
  const schema = `migration_test_${randomBytes(6).toString('hex')}`;
  let source: DataSource;
  async function connect(
    migrations: (new () => MigrationInterface)[] = [InitialSchema1796400000000],
  ) {
    if (source?.isInitialized) await source.destroy();
    source = new DataSource({
      type: 'postgres',
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      schema,
      synchronize: false,
      entities: [
        User,
        Job,
        Analysis,
        ProjectRecommendation,
        PasswordCredential,
        AuthAccount,
        OAuthLoginAttempt,
      ],
      migrations,
      extra: { max: 1, options: `-c search_path=${schema}` },
    });
    await source.initialize();
  }
  beforeAll(async () => {
    await ConfigModule.forRoot({ envFilePath: '.env.test' });
    if (process.env.NODE_ENV !== 'test')
      throw new Error('Requires NODE_ENV=test');
    await connect();
    await source.query(`CREATE SCHEMA "${schema}"`);
    const applied = await source.runMigrations({ transaction: 'all' });
    expect(applied.map(({ name }) => name)).toEqual([
      'InitialSchema1796400000000',
    ]);
  }, 30000);
  afterAll(async () => {
    if (source?.isInitialized) {
      await source.query(`DROP SCHEMA "${schema}" CASCADE`);
      await source.destroy();
    }
  });

  it('creates the full entity schema, including the hidden legacy column', async () => {
    const changes = await source.driver.createSchemaBuilder().log();
    expect(changes.upQueries.map(({ query }) => query)).toEqual([]);
    const runner = source.createQueryRunner();
    try {
      const table = await runner.getTable(`${schema}.analyses`);
      expect(table?.findColumnByName('fullResponse')).toMatchObject({
        type: 'jsonb',
        isNullable: true,
      });
    } finally {
      await runner.release();
    }
  });

  it('enforces account uniqueness and cascades credential deletion', async () => {
    const user = await source.getRepository(User).save({
      username: 'migration-user',
      email: 'migration-user@example.com',
    });
    expect(user.role).toBe('USER');
    await expect(
      source.getRepository(User).insert({
        username: 'different-user',
        email: user.email,
      }),
    ).rejects.toMatchObject({ driverError: { code: '23505' } });
    const credentials = source.getRepository(PasswordCredential);
    await credentials.insert({
      userId: user.userId,
      passwordHash: 'test-hash',
    });
    await expect(
      credentials.insert({ userId: user.userId, passwordHash: 'test-hash' }),
    ).rejects.toMatchObject({ driverError: { code: '23505' } });
    const account = {
      userId: user.userId,
      provider: 'google',
      providerUserId: 'test-provider-id',
      providerEmail: user.email,
    };
    await source.getRepository(AuthAccount).insert(account);
    await expect(
      source.getRepository(AuthAccount).insert(account),
    ).rejects.toMatchObject({ driverError: { code: '23505' } });
    await source.getRepository(User).delete(user.userId);
    expect(await credentials.count()).toBe(0);
    expect(await source.getRepository(AuthAccount).count()).toBe(0);
  });

  it('enforces job rules and keeps fullResponse out of normal reads', async () => {
    const user = await source.getRepository(User).save({
      username: 'job-user',
      email: 'job-user@example.com',
    });
    const jobs = source.getRepository(Job);
    await expect(
      jobs.insert({ userId: user.userId, inputType: InputType.TEXT }),
    ).rejects.toMatchObject({ driverError: { code: '23514' } });
    await expect(
      jobs.insert({ userId: -1, inputType: InputType.TEXT, jobText: 'Test' }),
    ).rejects.toMatchObject({ driverError: { code: '23503' } });
    const job = await jobs.save({
      userId: user.userId,
      inputType: InputType.TEXT,
      jobText: 'Test',
    });
    const analyses = source.getRepository(Analysis);
    const analysis = await analyses.save({
      jobId: job.jobId,
      jobTitle: 'Test',
      baselineInterviewChancePercent: 50,
      fullResponse: { retained: true },
    });
    expect(analysis.skills).toEqual([]);
    expect(
      await analyses.findOneByOrFail({ analysisId: analysis.analysisId }),
    ).not.toHaveProperty('fullResponse');
    const stored = await analyses
      .createQueryBuilder('analysis')
      .addSelect('analysis.fullResponse')
      .where('analysis.analysisId = :id', { id: analysis.analysisId })
      .getOneOrFail();
    expect(stored.fullResponse).toEqual({ retained: true });
  });

  it('skips applied migrations and preserves records through a later change', async () => {
    expect(await source.runMigrations()).toHaveLength(0);
    const before = await source.getRepository(User).find();
    await connect([InitialSchema1796400000000, AddTestField1796400000001]);
    expect((await source.runMigrations()).map(({ name }) => name)).toEqual([
      'AddTestField1796400000001',
    ]);
    expect(await source.getRepository(User).find()).toEqual(before);
    expect(await source.runMigrations()).toHaveLength(0);
  });

  it('rolls back failed changes and does not record them as applied', async () => {
    const before = await source.getRepository(User).find();
    await connect([
      InitialSchema1796400000000,
      AddTestField1796400000001,
      FailTestMigration1796400000002,
    ]);
    await expect(source.runMigrations({ transaction: 'all' })).rejects.toThrow(
      'Expected migration failure',
    );
    expect(await source.getRepository(User).find()).toEqual(before);
    const runner = source.createQueryRunner();
    try {
      expect(await runner.hasTable(`${schema}.migration_probe`)).toBe(false);
    } finally {
      await runner.release();
    }
    const history = await source.query<{ name: string }[]>(
      `SELECT name FROM "${schema}".migrations ORDER BY id`,
    );
    expect(history.map(({ name }) => name)).toEqual([
      'InitialSchema1796400000000',
      'AddTestField1796400000001',
    ]);
  });
});

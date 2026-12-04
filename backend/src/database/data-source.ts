import { join } from 'node:path';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

// TypeORM's CLI supports an exported Promise<DataSource>.
export default ConfigModule.forRoot({
  envFilePath: process.env.NODE_ENV === 'test' ? '.env.test' : '.env',
}).then(() => {
  const config = new ConfigService();
  return new DataSource({
    type: 'postgres',
    host: config.getOrThrow<string>('DB_HOST'),
    port: Number(config.getOrThrow<string>('DB_PORT')),
    username: config.getOrThrow<string>('DB_USERNAME'),
    password: config.getOrThrow<string>('DB_PASSWORD'),
    database: config.getOrThrow<string>('DB_NAME'),
    entities: [join(__dirname, '../entities/*.entity.js')],
    // Historical migrations outside active/ belong to the old, incomplete chain.
    migrations: [join(__dirname, '../migrations/active/*.js')],
    migrationsTableName: 'migrations',
    synchronize: false,
    migrationsRun: false,
  });
});

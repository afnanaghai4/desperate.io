import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1796400000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      readFileSync(
        resolve(__dirname, '../../../database/001-initial-schema.sql'),
        'utf8',
      ),
    );
  }

  down(): Promise<void> {
    throw new Error(
      'Initial schema rollback is disabled; use a reviewed recovery plan.',
    );
  }
}

import migrationSource from './data-source';

async function migrate(): Promise<void> {
  const source = await migrationSource;
  await source.initialize();
  const lock = source.createQueryRunner();
  try {
    await lock.connect();
    const [result] = (await lock.query(
      'SELECT pg_try_advisory_lock(1796400000) AS locked',
    )) as { locked: boolean }[];
    if (!result.locked)
      throw new Error('Another migration process is running.');
    try {
      const applied = await source.runMigrations({ transaction: 'all' });
      console.log(`${applied.length} migration(s) applied.`);
    } finally {
      await lock.query('SELECT pg_advisory_unlock(1796400000)');
    }
  } finally {
    await lock.release();
    await source.destroy();
  }
}

void migrate().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Database migration failed.',
  );
  process.exitCode = 1;
});

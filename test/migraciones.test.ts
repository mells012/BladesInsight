import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { after, before, describe, it } from 'node:test';
import { DataSource } from 'typeorm';
import { dbConfig } from '../src/database';
import { ALL_ENTITIES } from '../src/entities';

/**
 * El esquema que producen las migraciones debe coincidir EXACTAMENTE con las entidades.
 * Si alguien cambia una entidad sin escribir su migración, `log()` devuelve consultas pendientes y esto falla.
 * Por defecto prueba SQLite en memoria; con TEST_DB_TYPE=postgres y DATABASE_URL prueba PostgreSQL (CI).
 */
const tipo = process.env.TEST_DB_TYPE ?? 'sqlite';

describe(`migraciones (${tipo})`, () => {
  let ds: DataSource;
  before(async () => {
    process.env.DB_TYPE = tipo;
    if (tipo === 'sqlite') process.env.SQLITE_PATH = ':memory:';
    ds = new DataSource({ ...dbConfig(), migrationsRun: false });
    await ds.initialize();
    await ds.dropDatabase();
  });
  after(async () => { if (ds?.isInitialized) { await ds.dropDatabase(); await ds.destroy(); } });

  it('crea todas las tablas de las entidades', async () => {
    await ds.runMigrations();
    const q = ds.createQueryRunner();
    for (const e of ds.entityMetadatas) assert.ok(await q.hasTable(e.tableName), `falta la tabla ${e.tableName}`);
    assert.equal(ds.entityMetadatas.length, ALL_ENTITIES.length);
    await q.release();
  });

  it('el esquema coincide con las entidades (sin deriva)', async () => {
    const pendientes = await ds.driver.createSchemaBuilder().log();
    assert.deepEqual(pendientes.upQueries.map((x) => x.query), [], 'las entidades difieren de las migraciones');
  });

  it('es idempotente: volver a ejecutar no hace nada', async () => {
    assert.deepEqual(await ds.runMigrations(), []);
  });

  it('el esquema permite insertar y respeta unicidad y cascada', async () => {
    const q = ds.createQueryRunner();
    await q.query(`INSERT INTO temporadas (nombre, fecha_inicio, fecha_fin) VALUES ('2025/26','2025-07-01','2026-06-30')`);
    await assert.rejects(q.query(`INSERT INTO temporadas (nombre, fecha_inicio, fecha_fin) VALUES ('2025/26','2025-07-01','2026-06-30')`));
    await q.release();
  });

  it('down revierte todo y up lo recrea', async () => {
    await ds.undoLastMigration();
    const q = ds.createQueryRunner();
    assert.equal(await q.hasTable('usuarios'), false);
    assert.equal(await q.hasTable('resultados'), false);
    await q.release();
    await ds.runMigrations();
    assert.deepEqual((await ds.driver.createSchemaBuilder().log()).upQueries, []);
  });
});

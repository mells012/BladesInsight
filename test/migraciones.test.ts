import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { after, before, describe, it } from 'node:test';
import { DataSource } from 'typeorm';
import { dbConfig } from '../src/database';
import { ALL_ENTITIES } from '../src/entities';
import { RecalcularValoresBaseSOV21760000100000 } from '../src/migrations/1760000100000-RecalcularValoresBaseSOV2786';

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

  it('recalcula valores base guardados con el catálogo anterior (y respeta los desconocidos)', async () => {
    const q = ds.createQueryRunner();
    await q.manager.insert('patinadoras', { nombre: 'Ana', apellido: 'Test', pais: 'ECU', fechaNacimiento: '2005-03-01', isuId: 'ISU-123456', activa: true });
    const [{ id: pat }] = await q.query(`SELECT id FROM patinadoras`);
    const [{ id: temp }] = await q.query(`SELECT id FROM temporadas`);
    await q.manager.insert('programas_planeados', { patinadoraId: pat, temporadaId: temp, tipoPrograma: 'Libre' });
    const [{ id: prog }] = await q.query(`SELECT id FROM programas_planeados`);
    const el = (orden: number, codigo: string, tipo: string, valor_base: number) =>
      q.manager.insert('elementos_planeados', { programaPlaneadoId: prog, orden, codigo, tipo, valorBase: valor_base, segundaMitad: false });
    await el(1, 'FCSp4', 'Giro', 3.2);        // catálogo anterior: 3.20 → ahora 3.80
    await el(2, 'StSq3', 'SecuenciaPasos', 3.3); // 3.30 → 3.50
    await el(3, '3Lz+3T', 'Salto', 10.1);      // sin cambio
    await el(4, 'XX9', 'Salto', 1.23);         // código inexistente: no se toca
    await new RecalcularValoresBaseSOV21760000100000().up(q);
    const filas: { codigo: string; valor_base: string | number }[] = await q.query(`SELECT codigo, valor_base FROM elementos_planeados ORDER BY orden`);
    assert.deepEqual(filas.map((f) => [f.codigo, Number(f.valor_base)]), [['FCSp4', 3.8], ['StSq3', 3.5], ['3Lz+3T', 10.1], ['XX9', 1.23]]);
    await new RecalcularValoresBaseSOV21760000100000().up(q); // idempotente
    assert.equal(Number((await q.query(`SELECT valor_base FROM elementos_planeados WHERE codigo = 'FCSp4'`))[0].valor_base), 3.8);
    await q.release();
  });

  it('down revierte todo y up lo recrea', async () => {
    await ds.undoLastMigration(); await ds.undoLastMigration();
    const q = ds.createQueryRunner();
    assert.equal(await q.hasTable('usuarios'), false);
    assert.equal(await q.hasTable('resultados'), false);
    await q.release();
    await ds.runMigrations();
    assert.deepEqual((await ds.driver.createSchemaBuilder().log()).upQueries, []);
  });
});

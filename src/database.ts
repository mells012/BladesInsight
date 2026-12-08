import { mkdirSync } from 'fs';
import { dirname } from 'path';
import { DataSourceOptions } from 'typeorm';
import { ALL_ENTITIES } from './entities';
import { MIGRATIONS } from './migrations';

/**
 * Configuración única de base de datos (la usan la app y la CLI de migraciones).
 * El esquema lo gestionan SIEMPRE las migraciones (`migrationsRun`); `synchronize` está apagado
 * para que ningún cambio de entidad toque datos reales sin una migración revisada.
 */
export function dbConfig(): DataSourceOptions {
  const comunes = { entities: ALL_ENTITIES, migrations: MIGRATIONS, migrationsRun: true, synchronize: false };
  const tipo = process.env.DB_TYPE ?? 'mssql';
  if (tipo === 'sqlite') {
    const database = process.env.SQLITE_PATH ?? 'data/dev.sqlite';
    if (database !== ':memory:') mkdirSync(dirname(database), { recursive: true });
    return { type: 'better-sqlite3', database, ...comunes };
  }
  if (tipo === 'postgres') {
    // Render entrega DATABASE_URL; la conexión interna no requiere SSL (DB_SSL=true para la externa).
    return {
      type: 'postgres', url: process.env.DATABASE_URL, ...comunes,
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
    };
  }
  return {
    type: 'mssql',
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 1433),
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME ?? 'bladesinsight',
    ...comunes,
    options: { encrypt: process.env.DB_ENCRYPT === 'true', trustServerCertificate: process.env.DB_TRUST_CERT !== 'false' },
  };
}

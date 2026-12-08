import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { dbConfig } from './database';

/** DataSource para la CLI de TypeORM (`npm run migration:*`). La app usa la misma configuración. */
export default new DataSource({ ...dbConfig(), migrationsRun: false });

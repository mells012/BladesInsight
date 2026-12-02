import { MigrationInterface, QueryRunner, Table, TableColumnOptions, TableForeignKey } from 'typeorm';

/**
 * Esquema inicial. Se escribe con la API de esquema de TypeORM (no SQL a mano) para que sea válido en
 * SQL Server, PostgreSQL y SQLite. Es IDEMPOTENTE: las instalaciones anteriores (creadas con `synchronize`)
 * ya tienen tablas y aquí solo se crean las que falten.
 */
const col = (name: string, type: string, extra: Partial<TableColumnOptions> = {}): TableColumnOptions => ({ name, type, ...extra });
const vc = (name: string, length: number, extra: Partial<TableColumnOptions> = {}) => col(name, 'varchar', { length: String(length), ...extra });
const dec = (name: string, precision: number, scale: number, extra: Partial<TableColumnOptions> = {}) =>
  col(name, 'decimal', { precision, scale, ...extra });
const fk = (columnNames: string[], referencedTableName: string, onDelete?: 'CASCADE') =>
  new TableForeignKey({ columnNames, referencedTableName, referencedColumnNames: ['id'], onDelete });

export class InitialSchema1760000000000 implements MigrationInterface {
  name = 'InitialSchema1760000000000';

  async up(q: QueryRunner): Promise<void> {
    // SQLite exige `integer` (no `int`) en la clave autoincremental; SQL Server no admite `integer`.
    const INT = q.connection.options.type === 'better-sqlite3' ? 'integer' : 'int';
    const id: TableColumnOptions = { name: 'id', type: INT, isPrimary: true, isGenerated: true, generationStrategy: 'increment' };
    // Booleano con default: la expresión literal cambia según el motor.
    const bool = (v: boolean) => (q.connection.options.type === 'postgres' ? String(v) : v ? '1' : '0');
    const crear = async (t: Table) => { if (!(await q.hasTable(t.name))) await q.createTable(t, false, true, true); };

    await crear(new Table({ name: 'usuarios', columns: [
      id, vc('email', 150, { isUnique: true }), vc('password_hash', 100), vc('nombre', 100), vc('rol', 20, { default: "'Aficionado'" }),
    ] }));
    await crear(new Table({ name: 'temporadas', columns: [
      id, vc('nombre', 7, { isUnique: true }), col('fecha_inicio', 'date'), col('fecha_fin', 'date'),
    ] }));
    await crear(new Table({ name: 'competencias', columns: [
      id, vc('nombre', 150), vc('tipo', 30), vc('sede', 120), col('fecha_inicio', 'date'), col('fecha_fin', 'date'), col('temporada_id', INT),
    ], foreignKeys: [fk(['temporada_id'], 'temporadas')] }));
    await crear(new Table({ name: 'patinadoras', columns: [
      id, vc('nombre', 60), vc('apellido', 60), vc('pais', 3), col('fecha_nacimiento', 'date'),
      vc('isu_id', 10, { isUnique: true }), col('activa', 'boolean', { default: bool(true) }),
    ] }));
    await crear(new Table({ name: 'inscripciones', columns: [
      id, col('competencia_id', INT), col('patinadora_id', INT),
    ], uniques: [{ columnNames: ['competencia_id', 'patinadora_id'] }],
    foreignKeys: [fk(['competencia_id'], 'competencias'), fk(['patinadora_id'], 'patinadoras')] }));
    await crear(new Table({ name: 'programas_planeados', columns: [
      id, col('patinadora_id', INT), col('temporada_id', INT), vc('tipo_programa', 10),
    ], uniques: [{ columnNames: ['patinadora_id', 'temporada_id', 'tipo_programa'] }],
    foreignKeys: [fk(['patinadora_id'], 'patinadoras'), fk(['temporada_id'], 'temporadas')] }));
    await crear(new Table({ name: 'elementos_planeados', columns: [
      id, col('programa_planeado_id', INT), col('orden', INT), vc('codigo', 30), vc('tipo', 30),
      dec('valor_base', 5, 2), col('segunda_mitad', 'boolean', { default: bool(false) }),
    ], uniques: [{ columnNames: ['programa_planeado_id', 'orden'] }],
    foreignKeys: [fk(['programa_planeado_id'], 'programas_planeados', 'CASCADE')] }));
    await crear(new Table({ name: 'resultados', columns: [
      id, col('competencia_id', INT), col('patinadora_id', INT), vc('tipo_programa', 10),
      dec('tes', 6, 2), dec('pcs', 6, 2), dec('deducciones', 5, 2, { default: '0' }), dec('total', 6, 2),
    ], uniques: [{ columnNames: ['competencia_id', 'patinadora_id', 'tipo_programa'] }],
    foreignKeys: [fk(['competencia_id'], 'competencias'), fk(['patinadora_id'], 'patinadoras')] }));
    await crear(new Table({ name: 'sesiones', columns: [
      vc('id', 36, { isPrimary: true }), col('usuario_id', INT), col('expira', 'bigint'),
    ] }));
    await crear(new Table({ name: 'login_intentos', columns: [
      vc('clave', 80, { isPrimary: true }), col('n', INT), col('hasta', 'bigint'),
    ] }));
  }

  async down(q: QueryRunner): Promise<void> {
    // Orden inverso por las claves foráneas.
    for (const t of ['login_intentos', 'sesiones', 'resultados', 'elementos_planeados', 'programas_planeados',
      'inscripciones', 'patinadoras', 'competencias', 'temporadas', 'usuarios']) {
      if (await q.hasTable(t)) await q.dropTable(t, true, true, true);
    }
  }
}

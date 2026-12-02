import { MigrationInterface, QueryRunner } from 'typeorm';
import { resolverElemento } from '../common/isu-sov';

/**
 * El valor base de cada elemento planeado se guardó al crearlo con el catálogo ISU de entonces. Al adoptar la
 * Communication 2786 (vigente desde 2026-07-01) esos valores quedaron desactualizados (giros, secuencias, etc.).
 * Esta migración los recalcula a partir del código; los códigos que ya no existan se dejan intactos.
 * `down` no puede restaurar los valores anteriores (no se conservan): es un no-op deliberado.
 */
export class RecalcularValoresBaseSOV21760000100000 implements MigrationInterface {
  name = 'RecalcularValoresBaseSOV21760000100000';

  async up(q: QueryRunner): Promise<void> {
    const filas: { id: number; codigo: string; tipo: string; valor_base: string | number }[] = await q.query(
      'SELECT id, codigo, tipo, valor_base FROM elementos_planeados',
    );
    for (const f of filas) {
      const info = resolverElemento(f.codigo);
      if (!info || (Number(f.valor_base) === info.base && f.tipo === info.tipo)) continue;
      // SQL crudo y parametrizado (la migración no depende de las entidades, que pueden cambiar con el tiempo).
      const ph = (i: number) => { const t = q.connection.options.type; return t === 'postgres' ? `$${i + 1}` : t === 'mssql' ? `@${i}` : '?'; };
      await q.query(`UPDATE elementos_planeados SET valor_base = ${ph(0)}, tipo = ${ph(1)} WHERE id = ${ph(2)}`, [info.base, info.tipo, f.id]);
    }
  }

  async down(): Promise<void> { /* no reversible: no se conservan los valores anteriores */ }
}

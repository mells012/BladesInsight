import { SelectQueryBuilder } from 'typeorm';
import { parseId, str } from './validators';

export const TAMANOS = [10, 25, 50, 100];
export const TAMANO_DEFECTO = 25;
const MAX_PAGINA = 100_000;

export interface ListaQuery { q: string; page: number; size: number; skip: number }

/** Normaliza los parámetros de la URL (nunca confía en ellos: tamaños fuera de la lista y páginas absurdas se corrigen). */
export function parseLista(raw: { q?: unknown; page?: unknown; size?: unknown }): ListaQuery {
  const size = TAMANOS.includes(Number(raw.size)) ? Number(raw.size) : TAMANO_DEFECTO;
  const page = Math.min(parseId(raw.page) ?? 1, MAX_PAGINA);
  return { q: str(raw.q).slice(0, 100), page, size, skip: (page - 1) * size };
}

/** Escapa los comodines de LIKE para que «50%» o «a_b» se busquen literalmente. */
export const escaparLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

/**
 * Búsqueda por palabras: TODAS deben aparecer (AND) en alguna de las columnas (OR), sin distinguir mayúsculas.
 * Usa LOWER(..) LIKE con parámetros: portable a SQL Server, PostgreSQL y SQLite, y a prueba de inyección.
 * `extra` permite añadir condiciones por palabra (p. ej. nombres de país que se guardan como código).
 */
export function aplicarBusqueda<T extends object>(
  qb: SelectQueryBuilder<T>, columnas: string[], q: string,
  extra?: (palabra: string, i: number) => { sql: string; params: Record<string, unknown> } | null,
): SelectQueryBuilder<T> {
  const palabras = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5);
  palabras.forEach((p, i) => {
    const partes = columnas.map((c) => `LOWER(${c}) LIKE :t${i} ESCAPE '\\'`);
    const params: Record<string, unknown> = { [`t${i}`]: `%${escaparLike(p)}%` };
    const e = extra?.(p, i);
    if (e) { partes.push(e.sql); Object.assign(params, e.params); }
    qb.andWhere(`(${partes.join(' OR ')})`, params);
  });
  return qb;
}

/** Ejecuta la consulta ya filtrada y ordenada con la página pedida. */
export async function consultarPagina<T extends object>(qb: SelectQueryBuilder<T>, l: ListaQuery) {
  const [rows, total] = await qb.skip(l.skip).take(l.size).getManyAndCount();
  return { rows, total };
}

export const totalPaginas = (total: number, size: number) => Math.max(1, Math.ceil(total / size));

/** Números de página a mostrar: primera, última y ±2 de la actual; `null` = hueco («…»). */
export function ventanaPaginas(page: number, totalPags: number): (number | null)[] {
  const visibles = new Set([1, totalPags]);
  for (let p = page - 2; p <= page + 2; p++) if (p >= 1 && p <= totalPags) visibles.add(p);
  const orden = [...visibles].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  orden.forEach((p, i) => { if (i > 0 && p - orden[i - 1] > 1) out.push(null); out.push(p); });
  return out;
}

import { rotaciones, saltosDe } from './isu-sov';
import { TOPE_BONUS } from './reglas-programa';
import { redondear2 } from './validators';

export interface FilaResultado { tes: number; pcs: number; deducciones: number; total: number }
export interface ResumenSegmento {
  n: number; tesPromedio: number; pcsPromedio: number; deduccionesPromedio: number;
  totalPromedio: number; totalMejor: number;
}

/** Estadísticos de un conjunto de resultados (insumo directo del estimador). null si no hay datos. */
export function resumir(filas: FilaResultado[]): ResumenSegmento | null {
  if (!filas.length) return null;
  const avg = (f: (r: FilaResultado) => number) => redondear2(filas.reduce((a, r) => a + f(r), 0) / filas.length);
  return {
    n: filas.length,
    tesPromedio: avg((r) => r.tes), pcsPromedio: avg((r) => r.pcs),
    deduccionesPromedio: avg((r) => r.deducciones), totalPromedio: avg((r) => r.total),
    totalMejor: Math.max(...filas.map((r) => r.total)),
  };
}

export const BONUS_SEGUNDA_MITAD = 1.1;
/** «+REP» (ISU 2786 / TPH): el segundo de dos saltos repetidos, ambos individuales, vale el 80 % de su valor. */
export const FACTOR_REPETICION = 0.8;

export interface ElementoValorable { codigo?: string; orden?: number; valorBase: number; segundaMitad: boolean }

/**
 * Valor base total del programa (TES esperado sin GOE): suma de valores base con
 *  · ×1.1 en saltos de segunda mitad (ISU Sports Rules 2026, Rule 353 1.h.iii; al valor base, no al GOE). Con `tipoPrograma`
 *    solo reciben el bonus los ÚLTIMOS marcados: 1 en el corto, 3 en el libre (como hace el panel técnico), y
 *  · ×0.8 (+REP) en el segundo de dos saltos triples/cuádruples/quíntuples repetidos si ambos son individuales.
 * Cada valor se redondea a 2 decimales en cada paso. Con `codigo` y `orden` se detecta la repetición.
 */
export function valorBasePrograma(elementos: ElementoValorable[], tipoPrograma?: string): number {
  return redondear2(detalleValores(elementos, tipoPrograma).reduce((a, d) => a + d.valor, 0));
}

export interface DetalleValor { valor: number; bonus: boolean; repetido: boolean }

/** Valor que aporta cada elemento (mismas reglas que `valorBasePrograma`), ordenado por `orden`. */
export function detalleValores(elementos: ElementoValorable[], tipoPrograma?: string): DetalleValor[] {
  const ordenados = [...elementos].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
  const tope = TOPE_BONUS[tipoPrograma as 'Corto' | 'Libre'];
  const esSaltoPlan = (e: ElementoValorable) => e.codigo === undefined || saltosDe(e.codigo).length > 0;
  const conBonus = tope === undefined ? null : new Set(ordenados.filter((e) => e.segundaMitad && esSaltoPlan(e)).slice(-tope));
  // Saltos individuales (sin «+») con 3 o más rotaciones ya vistos: el segundo recibe +REP.
  const vistos = new Set<string>();
  // Un salto que aparece también dentro de una combinación NO cumple «ambas ejecuciones individuales».
  const enCombinacion = new Set<string>();
  for (const e of ordenados) if (e.codigo?.includes('+')) saltosDe(e.codigo).forEach((s) => enCombinacion.add(s));
  return ordenados.map((e) => {
    let v = e.valorBase;
    let repetido = false;
    if (e.codigo && !e.codigo.includes('+') && rotaciones(e.codigo) >= 3 && !enCombinacion.has(e.codigo)) {
      if (vistos.has(e.codigo)) { v = redondear2(v * FACTOR_REPETICION); repetido = true; }
      vistos.add(e.codigo);
    }
    const bonus = conBonus ? conBonus.has(e) : e.segundaMitad;
    if (bonus) v = redondear2(v * BONUS_SEGUNDA_MITAD);
    return { valor: redondear2(v), bonus, repetido };
  });
}

export interface Estimacion {
  n: number;
  tes: number; pcs: number; deducciones: number; total: number;
  /** total ± desviación ponderada; null con menos de 2 resultados (no hay dispersión que medir). */
  rango: { bajo: number; alto: number } | null;
  confianza: 'baja' | 'media' | 'alta';
}

/**
 * Estimación sencilla y explicable: promedio con decaimiento exponencial (el más reciente pesa 1, el anterior `decay`, …).
 * `filas` debe venir ordenado del más reciente al más antiguo. Devuelve null sin historial.
 * Es una línea base estadística, no un modelo predictivo: ignora el plan de elementos y el GOE.
 */
export function estimar(filas: FilaResultado[], decay = 0.8): Estimacion | null {
  if (!filas.length) return null;
  const w = filas.map((_, i) => Math.pow(decay, i));
  const sw = w.reduce((a, b) => a + b, 0);
  const media = (f: (r: FilaResultado) => number) => filas.reduce((a, r, i) => a + f(r) * w[i], 0) / sw;
  const total = media((r) => r.total);
  const sigma = Math.sqrt(filas.reduce((a, r, i) => a + w[i] * (r.total - total) ** 2, 0) / sw);
  return {
    n: filas.length,
    tes: redondear2(media((r) => r.tes)), pcs: redondear2(media((r) => r.pcs)),
    deducciones: redondear2(media((r) => r.deducciones)), total: redondear2(total),
    rango: filas.length < 2 ? null : { bajo: redondear2(total - sigma), alto: redondear2(total + sigma) },
    confianza: filas.length < 3 ? 'baja' : filas.length < 6 ? 'media' : 'alta',
  };
}

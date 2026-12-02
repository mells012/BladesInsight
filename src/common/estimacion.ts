import { rotaciones, saltosDe } from './isu-sov';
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
/** «+REP» (ISU 2786): el segundo de dos saltos repetidos, ambos individuales, vale el 80 % de su valor. */
export const FACTOR_REPETICION = 0.8;

export interface ElementoValorable { codigo?: string; orden?: number; valorBase: number; segundaMitad: boolean }

/**
 * Valor base total del programa (TES esperado sin GOE): suma de valores base con
 *  · ×1.1 en saltos de segunda mitad (bonus; regla del programa libre, NO figura en la Communication 2786), y
 *  · ×0.8 (+REP) en el segundo de dos saltos triples/cuádruples/quíntuples repetidos si ambos son individuales.
 * Cada elemento se redondea a 2 decimales antes de sumar. Con `codigo` y `orden` se detecta la repetición.
 */
export function valorBasePrograma(elementos: ElementoValorable[]): number {
  const ordenados = [...elementos].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
  // Saltos individuales (sin «+») con 3 o más rotaciones ya vistos: el segundo recibe +REP.
  const vistos = new Set<string>();
  // Un salto que aparece también dentro de una combinación NO cumple «ambas ejecuciones individuales».
  const enCombinacion = new Set<string>();
  for (const e of ordenados) if (e.codigo?.includes('+')) saltosDe(e.codigo).forEach((s) => enCombinacion.add(s));
  let total = 0;
  for (const e of ordenados) {
    let v = e.valorBase;
    if (e.codigo && !e.codigo.includes('+') && rotaciones(e.codigo) >= 3 && !enCombinacion.has(e.codigo)) {
      if (vistos.has(e.codigo)) v *= FACTOR_REPETICION;
      vistos.add(e.codigo);
    }
    if (e.segundaMitad) v *= BONUS_SEGUNDA_MITAD;
    total += redondear2(v);
  }
  return redondear2(total);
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

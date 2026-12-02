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

/** Valor base total del programa (TES esperado sin GOE): suma de valores base, con ×1.1 en saltos de 2ª mitad. */
export function valorBasePrograma(elementos: { valorBase: number; segundaMitad: boolean }[]): number {
  return redondear2(elementos.reduce((a, e) => a + e.valorBase * (e.segundaMitad ? BONUS_SEGUNDA_MITAD : 1), 0));
}

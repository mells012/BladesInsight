import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { resumir, valorBasePrograma } from '../src/common/estimacion';

describe('resumir', () => {
  it('sin datos devuelve null', () => assert.equal(resumir([]), null));
  it('promedios y mejor total', () => {
    const r = resumir([
      { tes: 40, pcs: 30, deducciones: 0, total: 70 },
      { tes: 45.5, pcs: 33.25, deducciones: 1, total: 77.75 },
    ])!;
    assert.deepEqual(r, { n: 2, tesPromedio: 42.75, pcsPromedio: 31.63, deduccionesPromedio: 0.5, totalPromedio: 73.88, totalMejor: 77.75 });
  });
});

describe('valorBasePrograma', () => {
  it('suma valores base', () => assert.equal(valorBasePrograma([{ valorBase: 10.1, segundaMitad: false }, { valorBase: 3.3, segundaMitad: false }]), 13.4));
  it('aplica ×1.1 a los de segunda mitad sin error de flotante', () => {
    assert.equal(valorBasePrograma([{ valorBase: 5.9, segundaMitad: true }]), 6.49);
    assert.equal(valorBasePrograma([{ valorBase: 10.1, segundaMitad: true }, { valorBase: 3.2, segundaMitad: false }]), 14.31);
  });
  it('vacío = 0', () => assert.equal(valorBasePrograma([]), 0));
  it('+REP: el segundo de dos saltos individuales repetidos vale el 80 %', () => {
    const e = (orden: number, codigo: string, valorBase: number, segundaMitad = false) => ({ orden, codigo, valorBase, segundaMitad });
    assert.equal(valorBasePrograma([e(1, '3Lz', 5.9), e(5, '3Lz', 5.9)]), 10.62); // 5.90 + 4.72
    assert.equal(valorBasePrograma([e(5, '3Lz', 5.9), e(1, '3Lz', 5.9)]), 10.62); // el orden lo da `orden`, no la posición
  });
  it('+REP no aplica si una de las ejecuciones va en combinación', () => {
    const e = (orden: number, codigo: string, valorBase: number) => ({ orden, codigo, valorBase, segundaMitad: false });
    assert.equal(valorBasePrograma([e(1, '3Lz', 5.9), e(2, '3Lz+3T', 10.1)]), 16.0);
  });
  it('con tipo de programa solo reciben el bonus los últimos marcados (corto 1, libre 3)', () => {
    const e = (orden: number, codigo: string, valorBase: number, segundaMitad: boolean) => ({ orden, codigo, valorBase, segundaMitad });
    const saltos = [e(1, '3T', 4.2, true), e(2, '3S', 4.3, true), e(3, '3Lo', 4.9, true), e(4, '3F', 5.3, true), e(5, '3A', 8.0, false)];
    // libre: solo los 3 últimos marcados (orden 2, 3, 4) → 4.20 + 4.73 + 5.39 + 5.83 + 8.00
    assert.equal(valorBasePrograma(saltos, 'Libre'), 28.15);
    // corto: solo el último marcado (orden 4) → 4.20 + 4.30 + 4.90 + 5.83 + 8.00
    assert.equal(valorBasePrograma(saltos, 'Corto'), 27.23);
    // sin tipo de programa: se respetan todas las marcas (comportamiento anterior)
    assert.equal(valorBasePrograma(saltos), 4.62 + 4.73 + 5.39 + 5.83 + 8.0);
  });
  it('el bonus no se aplica a un giro marcado por error cuando se conoce el programa', () => {
    const e = (orden: number, codigo: string, valorBase: number, segundaMitad: boolean) => ({ orden, codigo, valorBase, segundaMitad });
    assert.equal(valorBasePrograma([e(1, '3Lz', 5.9, true), e(2, 'FCSp4', 3.8, true)], 'Libre'), 6.49 + 3.8);
  });
  it('+REP no aplica a dobles y se combina con el bonus de segunda mitad', () => {
    const e = (orden: number, codigo: string, valorBase: number, segundaMitad = false) => ({ orden, codigo, valorBase, segundaMitad });
    assert.equal(valorBasePrograma([e(1, '2A', 3.3), e(2, '2A', 3.3)]), 6.6);
    assert.equal(valorBasePrograma([e(1, '3F', 5.3), e(2, '3F', 5.3, true)]), 5.3 + 4.66); // 5.3×0.8×1.1 = 4.664
  });
});

import { estimar } from '../src/common/estimacion';
const f = (tes: number, pcs: number, ded = 0) => ({ tes, pcs, deducciones: ded, total: Math.round((tes + pcs - ded) * 100) / 100 });

describe('estimar', () => {
  it('sin historial = null', () => assert.equal(estimar([]), null));
  it('un solo resultado: igual al resultado, sin rango, confianza baja', () => {
    const e = estimar([f(40, 30, 1)])!;
    assert.deepEqual([e.tes, e.pcs, e.deducciones, e.total, e.rango, e.confianza], [40, 30, 1, 69, null, 'baja']);
  });
  it('el resultado más reciente pesa más', () => {
    const e = estimar([f(50, 40), f(30, 20)])!; // totales 90 (reciente) y 50
    assert.ok(e.total > 70 && e.total < 90, String(e.total)); // más cerca de 90 que del promedio simple (70)
    assert.equal(e.total, 72.22);
  });
  it('resultados idénticos: rango degenerado', () => {
    const e = estimar([f(40, 30), f(40, 30), f(40, 30)])!;
    assert.deepEqual(e.rango, { bajo: 70, alto: 70 });
    assert.equal(e.confianza, 'media');
  });
  it('la confianza sube con el historial', () => {
    assert.equal(estimar(Array(6).fill(f(40, 30)))!.confianza, 'alta');
  });
  it('rango simétrico alrededor del total', () => {
    const e = estimar([f(50, 40), f(30, 20)])!;
    assert.ok(Math.abs((e.total - e.rango!.bajo) - (e.rango!.alto - e.total)) <= 0.011); // tolerancia de redondeo
  });
});

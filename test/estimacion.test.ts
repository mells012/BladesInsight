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
});

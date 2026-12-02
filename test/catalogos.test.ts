import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { OTROS_BASE, resolverElemento, SALTOS_BASE } from '../src/common/catalogos';

describe('resolverElemento', () => {
  it('salto simple', () => assert.deepEqual(resolverElemento('3Lz'), { tipo: 'Salto', base: 5.9 }));
  it('combinación suma los valores base (3Lz+3T = 10.10)', () => assert.deepEqual(resolverElemento('3Lz+3T'), { tipo: 'Salto', base: 10.1 }));
  it('combinación de tres saltos sin error de flotante', () => assert.equal(resolverElemento('3F+2T+2Lo')!.base, 8.3));
  it('giros y secuencias', () => {
    assert.deepEqual(resolverElemento('FCSp4'), { tipo: 'Giro', base: 3.2 });
    assert.equal(resolverElemento('StSq3')!.tipo, 'SecuenciaPasos');
    assert.equal(resolverElemento('ChSq1')!.tipo, 'SecuenciaCoreografica');
  });
  it('rechaza códigos desconocidos o malformados', () => {
    for (const c of ['', '9Z', '3Lz+', '+3T', '3Lz+XX', '3lz', 'FCSp9', '__proto__', 'constructor']) {
      assert.equal(resolverElemento(c), null, c);
    }
  });
  it('todo el catálogo se resuelve a sí mismo', () => {
    for (const k of Object.keys(SALTOS_BASE)) assert.equal(resolverElemento(k)!.base, SALTOS_BASE[k]);
    for (const k of Object.keys(OTROS_BASE)) assert.deepEqual(resolverElemento(k), OTROS_BASE[k]);
  });
  it('los valores base crecen con las revoluciones', () => {
    for (const j of ['T', 'S', 'Lo', 'F', 'Lz', 'A']) {
      for (const n of [1, 2, 3]) assert.ok(SALTOS_BASE[`${n}${j}`] < SALTOS_BASE[`${n + 1}${j}`], `${n}${j}`);
    }
  });
});

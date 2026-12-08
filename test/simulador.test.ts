import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { listarCatalogo } from '../src/common/isu-sov';
import { calcularPrograma, catalogoAgrupado, EntradaInvalida, MAX_ENTRADA } from '../src/common/simulador';

const els = (...codigos: string[]) => codigos.map((codigo) => ({ codigo }));

describe('simulador · cálculo', () => {
  it('programa vacío: total 0 y todo por completar', () => {
    const r = calcularPrograma('Corto', []);
    assert.equal(r.total, 0);
    assert.equal(r.max, 7);
    assert.equal(r.faltantes.length, 7);
    assert.equal(r.completo, false);
  });
  it('corto válido completo', () => {
    const r = calcularPrograma('Corto', els('2A', '3Lz', '3F+3T', 'FCSp4', 'LSp4', 'CCoSp4', 'StSq4'));
    assert.equal(r.completo, true);
    assert.deepEqual(r.errores, []);
  });
  it('aplica bonus de segunda mitad y +REP, y el total es la suma del detalle', () => {
    const r = calcularPrograma('Libre', [{ codigo: '3Lz' }, { codigo: '3Lz', segundaMitad: true }]);
    assert.equal(r.elementos[0].valor, 5.9);
    assert.equal(r.elementos[1].repetido, true);
    assert.equal(r.elementos[1].bonus, true);
    assert.equal(r.elementos[1].valor, 5.19); // 5.90 × 0.8 = 4.72; × 1.1 = 5.19
    assert.equal(r.total, 11.09);
  });
  it('suma el GOE al valor base; ni el bonus ni el +REP cambian el GOE', () => {
    const r = calcularPrograma('Libre', [{ codigo: '3Lz', goe: 2 }, { codigo: '3Lz', segundaMitad: true, goe: 2 }, { codigo: 'ChSq1', goe: -1 }]);
    assert.deepEqual(r.elementos.map((e) => e.puntosGoe), [1.18, 1.18, -0.5]);
    assert.deepEqual(r.elementos.map((e) => e.puntaje), [7.08, 6.37, 3]);
    assert.equal(r.total, 14.59);
    assert.equal(r.totalGoe, 1.86);
    assert.equal(r.puntaje, 16.45);
  });
  it('rechaza un GOE que no sea un entero entre −5 y +5', () => {
    for (const goe of [6, -6, 1.5, '2', NaN]) assert.throws(() => calcularPrograma('Corto', [{ codigo: '2A', goe }]), EntradaInvalida);
  });
  it('ignora valores y tipos enviados por el cliente, y el bonus fuera de saltos', () => {
    const r = calcularPrograma('Corto', [{ codigo: 'StSq4', valorBase: 99, tipo: 'Salto', segundaMitad: true }]);
    assert.equal(r.total, 4.1);
    assert.equal(r.elementos[0].segundaMitad, false);
  });
  it('avisa de quíntuple en el corto y de exceso de elementos sin bloquear', () => {
    assert.ok(calcularPrograma('Corto', els('5T')).errores.some((e) => /quíntuple/.test(e)));
    assert.ok(calcularPrograma('Corto', els(...Array(8).fill('2A'))).errores.some((e) => /máximo 7/.test(e)));
  });
  it('rechaza entradas inválidas', () => {
    const malas: [unknown, unknown][] = [
      ['Medio', []], ['Corto', 'x'], ['Corto', els('9Z')], ['Corto', [null]], ['Corto', els('3T+3T+3T+3T+3T+3T+3T+3T+3T+3T+3T')],
      ['Corto', els(...Array(MAX_ENTRADA + 1).fill('2A'))],
    ];
    for (const [t, e] of malas) assert.throws(() => calcularPrograma(t, e), EntradaInvalida);
  });
});

describe('simulador · catálogo agrupado', () => {
  it('contiene cada elemento del catálogo exactamente una vez', () => {
    const agrupado = catalogoAgrupado().flatMap((c) => c.grupos).flatMap((g) => g.opciones).map((o) => o.codigo);
    assert.deepEqual(agrupado.sort(), listarCatalogo().map((e) => e.codigo).sort());
  });
  it('todos los grupos tienen nombre', () => {
    for (const g of catalogoAgrupado().flatMap((c) => c.grupos)) assert.ok(g.nombre, g.id);
  });
});

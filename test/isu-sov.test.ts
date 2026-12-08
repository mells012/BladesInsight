import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
  FACTORES_PCS, FUENTE_SOV, listarCatalogo, reglasElemento, resolverElemento, validarRepeticiones, valorEjecutado,
} from '../src/common/isu-sov';

/**
 * Valores transcritos de la ISU Communication 2786 (Scale of Values 2026/27), páginas 2-9 y 14.
 * Si cambia el catálogo, estos números deben seguir coincidiendo con el documento OFICIAL vigente.
 */
const base = (c: string) => resolverElemento(c)?.base;

describe('fuente', () => {
  it('cita la Communication 2786 vigente desde 2026-07-01', () => {
    assert.equal(FUENTE_SOV.comunicacion, 2786);
    assert.equal(FUENTE_SOV.vigenteDesde, '2026-07-01');
    assert.equal(FUENTE_SOV.reemplaza, 2707);
  });
  it('factores PCS de mujeres', () => assert.deepEqual(FACTORES_PCS.Mujeres, { Corto: 1.33, Libre: 2.67 }));
});

describe('saltos limpios (páginas 2-5)', () => {
  const tabla: Record<string, number> = {
    '1T': 0.4, '1S': 0.4, '1Lo': 0.5, '1F': 0.5, '1Lz': 0.6, '1A': 1.1,
    '2T': 1.3, '2S': 1.3, '2Lo': 1.7, '2F': 1.8, '2Lz': 2.1, '2A': 3.3,
    '3T': 4.2, '3S': 4.3, '3Lo': 4.9, '3F': 5.3, '3Lz': 5.9, '3A': 8.0,
    '4T': 9.5, '4S': 9.7, '4Lo': 10.5, '4F': 11.0, '4Lz': 11.5, '4A': 12.5,
    '5T': 14, '5S': 14, '5Lo': 14, '5F': 14, '5Lz': 14,
  };
  for (const [c, v] of Object.entries(tabla)) it(`${c} = ${v.toFixed(2)}`, () => assert.deepEqual(resolverElemento(c), { tipo: 'Salto', base: v }));
  it('no existe el quíntuple Axel', () => assert.equal(resolverElemento('5A'), null));
});

describe('combinaciones', () => {
  it('suman valores base (3Lz+3T = 10.10)', () => assert.equal(base('3Lz+3T'), 10.1));
  it('tres saltos sin error de flotante', () => assert.equal(base('3F+2T+2Lo'), 8.3));
  it('Euler entre dos saltos vale 0', () => assert.equal(base('3F+Eu+3S'), 9.6));
  it('Euler no puede ir al inicio ni al final', () => {
    for (const c of ['Eu+3S', '3F+Eu', 'Eu', '3F+Eu+Eu']) assert.equal(resolverElemento(c), null, c);
  });
  it('rechaza partes que no son saltos', () => {
    for (const c of ['3Lz+', '+3T', '3Lz+XX', '3Lz+FCSp4', '3Lz+3T<']) assert.equal(resolverElemento(c), null, c);
  });
});

describe('giros (páginas 6-9, Communication 2786)', () => {
  const tabla: Record<string, number> = {
    // una posición, sin cambio de pie
    USpB: 1.2, USp4: 2.9, LSpB: 1.4, LSp3: 2.9, LSp4: 3.2, CSp1: 1.7, CSp4: 3.1, SSp2: 1.9, SSp4: 3.0,
    // volantes
    FUSpB: 1.8, FUSp4: 3.5, FLSp2: 2.9, FLSp4: 3.8, FCSpB: 1.9, FCSp3: 3.4, FCSp4: 3.8, FSSp3: 3.1, FSSp4: 3.6,
    // con cambio de pie
    CUSp4: 3.5, FCUSp1: 2.0, CLSp4: 3.8, FCLSp3: 3.5, CCSp3: 3.4, FCCSp4: 3.8, CSSp4: 3.6, FCSSp2: 2.8,
    // combinaciones
    CoSpB: 1.8, CoSp3: 3.0, CoSp4: 3.6, FCoSp4: 3.6, CCoSpB: 2.0, CCoSp3: 3.6, CCoSp4: 4.2, FCCoSp4: 4.2,
    // versiones «V» (valor reducido) tal como aparecen impresas
    FUSpBV: 1.35, FUSp1V: 1.5, FUSp3V: 2.18, FUSp4V: 2.63, FLSp4V: 2.85, FCSpBV: 1.43, FCSp1V: 1.73, FCSp4V: 2.85,
    FSSp3V: 2.33, FSSp4V: 2.7, CSSp3V: 2.33, CoSp3V: 2.25, CoSp4V: 2.7, CCoSp1V: 1.8, CCoSp3V: 2.7, CCoSp4V: 3.15,
    // secuencias
    StSqB: 1.6, StSq1: 1.9, StSq2: 2.7, StSq3: 3.5, StSq4: 4.1, ChSq1: 3.5,
  };
  for (const [c, v] of Object.entries(tabla)) it(`${c} = ${v.toFixed(2)}`, () => assert.equal(base(c), v));
  it('tipos', () => {
    assert.equal(resolverElemento('FCSp4')!.tipo, 'Giro');
    assert.equal(resolverElemento('StSq3')!.tipo, 'SecuenciaPasos');
    assert.equal(resolverElemento('ChSq1')!.tipo, 'SecuenciaCoreografica');
  });
  it('los giros sin «V» en el documento no la tienen (USp, LSp, CSp, SSp)', () => {
    for (const c of ['USp4V', 'LSp4V', 'CSp4V', 'SSp4V']) assert.equal(resolverElemento(c), null, c);
  });
  it('los valores crecen con el nivel y la versión V es menor', () => {
    for (const g of ['FUSp', 'FCSp', 'CCoSp', 'CoSp', 'LSp']) {
      const v = ['B', '1', '2', '3', '4'].map((n) => base(`${g}${n}`)!);
      for (let i = 1; i < v.length; i++) assert.ok(v[i] > v[i - 1], `${g} nivel ${i}`);
    }
    assert.ok(base('CCoSp4V')! < base('CCoSp4')!);
  });
});

describe('rechaza lo que no existe', () => {
  it('códigos desconocidos, mal escritos o heredados del prototipo', () => {
    for (const c of ['', '9Z', '3lz', 'FCSp9', 'FCSp', '__proto__', 'constructor', 'toString', 'hasOwnProperty', '3Lz<', 'StSq5', 'ChSq2', 'Eu'])
      assert.equal(resolverElemento(c), null, c);
  });
  it('el catálogo es coherente: cada código se resuelve a sí mismo', () => {
    const todos = listarCatalogo();
    assert.ok(todos.length > 150);
    for (const e of todos) assert.deepEqual(resolverElemento(e.codigo), { tipo: e.tipo, base: e.base }, e.codigo);
  });
});

describe('valorEjecutado: marcas oficiales (páginas 2-5)', () => {
  const tabla: Record<string, number> = {
    // bajorrotado «<» = 80 %
    '1T<': 0.32, '1Lz<': 0.48, '2A<': 2.64, '2Lo<': 1.36, '3T<': 3.36, '3S<': 3.44, '3Lo<': 3.92, '3F<': 4.24, '3Lz<': 4.72,
    '3A<': 6.4, '4T<': 7.6, '4S<': 7.76, '4Lo<': 8.4, '4F<': 8.8, '4Lz<': 9.2, '4A<': 10.0, '5T<': 11.2,
    // degradado «<<» = salto con una rotación menos (1 rotación → 0; 5 rotaciones → 9.50)
    '1T<<': 0, '1A<<': 0, '2T<<': 0.4, '2A<<': 1.1, '3T<<': 1.3, '3Lz<<': 2.1, '3A<<': 3.3, '4T<<': 4.2, '4Lz<<': 5.9, '4A<<': 8.0,
    '5T<<': 9.5, '5Lz<<': 9.5,
    // filo erróneo «e» = 80 %; «e<» = 60 %; «e<<» = 80 % del degradado
    '1Fe': 0.4, '1Fe<': 0.3, '1Lze': 0.48, '1Lze<': 0.36, '1Fe<<': 0, '2Fe': 1.44, '2Fe<': 1.08, '2Fe<<': 0.4, '2Lze<': 1.26, '2Lze<<': 0.48,
    '3Fe': 4.24, '3Fe<': 3.18, '3Fe<<': 1.44, '3Lze': 4.72, '3Lze<': 3.54, '3Lze<<': 1.68, '4Fe': 8.8, '4Fe<': 6.6, '4Fe<<': 4.24,
    '4Lze': 9.2, '4Lze<': 6.9, '4Lze<<': 4.72, '5Fe': 11.2, '5Fe<': 8.4, '5Fe<<': 7.6, '5Lze<<': 7.6,
    // filo dudoso «!» sin reducción; «!<» = 80 %; «!<<» = degradado
    '1F!': 0.5, '2F!': 1.8, '3F!': 5.3, '3Lz!': 5.9, '4F!': 11.0, '1F!<': 0.4, '2F!<': 1.44, '3F!<': 4.24, '3Lz!<': 4.72, '4F!<': 8.8,
    '2F!<<': 0.5, '3F!<<': 1.8, '3Lz!<<': 2.1, '4F!<<': 5.3, '5F!<': 11.2, '5F!<<': 9.5,
    // caído en el cuarto «q» sin reducción; «eq» = 80 %
    '3Tq': 4.2, '2Aq': 3.3, '3Lzq': 5.9, '4Aq': 12.5, '3F!q': 5.3, '2Feq': 1.44, '3Feq': 4.24, '3Lzeq': 4.72, '4Feq': 8.8,
  };
  for (const [c, v] of Object.entries(tabla)) it(`${c} = ${v.toFixed(2)}`, () => assert.equal(valorEjecutado(c), v));
  it('rechaza combinaciones de marcas que la tabla no contempla', () => {
    for (const c of ['3Te', '3A!', '3Fe!', '3Tq<', '3Tq<<', '5A', '6T', '3Tb', '3lz<', 'FCSp4<', '3T<<<', '3Lz+3T<']) assert.equal(valorEjecutado(c), null, c);
  });
});

describe('reglas de quíntuples (página 14)', () => {
  it('no se permiten en el programa corto', () => assert.match(reglasElemento('5T', 'Corto')!, /programa corto/));
  it('en el libre solo como salto individual', () => {
    assert.equal(reglasElemento('5T', 'Libre'), null);
    assert.match(reglasElemento('5T+3T', 'Libre')!, /individual/);
    assert.match(reglasElemento('3Lz+5S', 'Libre')!, /individual/);
  });
  it('no afecta a saltos normales ni a otros elementos', () => {
    for (const c of ['3Lz+3T', '4T', 'FCSp4', 'StSq3']) for (const p of ['Corto', 'Libre']) assert.equal(reglasElemento(c, p), null);
  });
});

describe('repetición de saltos en el libre (página 14)', () => {
  it('sin repeticiones o con una sola, bien', () => {
    assert.equal(validarRepeticiones(['3A', '4T', '3Lz+3T', '3F', '2A']), null);
    assert.equal(validarRepeticiones(['3Lz+3T', '3Lz']), null);
  });
  it('ningún salto más de dos veces (también dentro de combinaciones)', () => {
    assert.match(validarRepeticiones(['3Lz', '3Lz', '3Lz+3T'])!, /3Lz.*más de dos veces/);
  });
  it('solo dos saltos distintos pueden repetirse', () => {
    assert.equal(validarRepeticiones(['3Lz', '3Lz', '3F', '3F']), null);
    assert.match(validarRepeticiones(['3Lz', '3Lz', '3F', '3F', '3S', '3S'])!, /Solo dos saltos/);
  });
  it('de las dos repeticiones solo una puede ser cuádruple/quíntuple', () => {
    assert.equal(validarRepeticiones(['4T', '4T', '3Lz', '3Lz']), null);
    assert.match(validarRepeticiones(['4T', '4T', '4S', '4S'])!, /solo una puede ser un salto cu/);
    assert.match(validarRepeticiones(['5T', '5T', '4S', '4S'])!, /solo una puede ser un salto cu/);
  });
  it('un triple y un cuádruple del mismo nombre son saltos distintos', () => assert.equal(validarRepeticiones(['3T', '4T', '3T', '4T']), null));
  it('dobles y simples no cuentan', () => assert.equal(validarRepeticiones(['2A', '2A', '2A', '1T', '1T', '1T']), null));
});

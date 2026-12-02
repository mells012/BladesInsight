import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { resolverElemento } from '../src/common/isu-sov';
import { analizarPrograma, ElementoPlan, MAX_ELEMENTOS } from '../src/common/reglas-programa';

/** Construye elementos usando el catálogo para obtener el tipo (como hace el servidor). */
const plan = (...codigos: string[]): ElementoPlan[] => codigos.map((codigo) => {
  const i = resolverElemento(codigo);
  assert.ok(i, `código inválido en el test: ${codigo}`);
  return { codigo, tipo: i!.tipo };
});
const corto = (...c: string[]) => analizarPrograma('Corto', plan(...c));
const libre = (...c: string[]) => analizarPrograma('Libre', plan(...c));
const conMensaje = (a: { errores: string[] }, re: RegExp) => assert.ok(a.errores.some((e) => re.test(e)), `esperaba error ${re}, hay: ${JSON.stringify(a.errores)}`);

describe('límites', () => {
  it('corto 7 elementos, libre 11 (6 saltos + 3 giros + pasos + coreográfica)', () => assert.deepEqual(MAX_ELEMENTOS, { Corto: 7, Libre: 11 }));
});

describe('programa CORTO — Mujeres Senior (TPH 2026/27, pág. 15 y 27-28)', () => {
  const valido = ['2A', '3Lz', '3F+3T', 'FCSp4', 'LSp4', 'CCoSp4', 'StSq4'];
  it('un programa corto completo y válido', () => {
    const a = corto(...valido);
    assert.deepEqual(a, { errores: [], faltantes: [], completo: true });
  });
  it('3A como Axel individual, y combinación doble+triple en cualquier orden', () => {
    assert.equal(corto('3A', '3Lz', '2T+3T', 'FSSp4', 'LSp3', 'CCoSp3', 'StSq3').completo, true);
    assert.equal(corto('2A', '3F', '3T+2T', 'FUSp4', 'SSp4', 'CCoSp4V', 'StSq1').completo, true);
  });
  it('plan vacío: faltan todos los elementos obligatorios', () => {
    const a = corto();
    assert.equal(a.errores.length, 0);
    assert.equal(a.faltantes.length, 7);
  });
  it('plan parcial: solo señala lo que falta', () => {
    const a = corto('2A', '3Lz');
    assert.deepEqual(a.errores, []);
    assert.equal(a.faltantes.length, 5); // combinación, volante, una posición, combinación de giro, pasos
  });
  it('sin Axel individual / sin segundo triple', () => {
    assert.ok(corto('3Lz', '3F', '3F+3T').faltantes.some((f) => /Axel/.test(f)));
    assert.ok(corto('2A', '3F+3T').faltantes.some((f) => /segundo salto individual/.test(f)));
    assert.ok(corto('3A').faltantes.some((f) => /segundo salto individual/.test(f)));
  });
  it('la combinación no puede ser dos dobles ni tener tres saltos ni Euler', () => {
    conMensaje(corto('2A', '3Lz', '2T+2T'), /doble\+triple o dos triples/);
    conMensaje(corto('2A', '3Lz', '3F+2T+2Lo'), /exactamente dos saltos/);
    conMensaje(corto('2A', '3Lz', '3F+Eu+3S'), /exactamente dos saltos/);
  });
  it('sin cuádruples ni quíntuples', () => {
    conMensaje(corto('2A', '4T', '3F+3T'), /solo se permiten saltos dobles y triples/);
    conMensaje(corto('2A', '3Lz', '4T+3T'), /solo se permiten saltos dobles y triples/);
  });
  it('el segundo individual debe ser triple (o el Axel)', () => {
    conMensaje(corto('2A', '2F', '3Lz+3T'), /no es válido en el programa corto/);
  });
  it('máximo 2 individuales y 1 combinación; sin secuencia de saltos', () => {
    conMensaje(corto('2A', '3Lz', '3F'), /solo 2 saltos individuales/);
    conMensaje(corto('2A', '3Lz+3T', '3F+3T'), /una sola combinación/);
    conMensaje(corto('2A', '3T+2A+Seq'), /secuencia de saltos no forma parte/);
  });
  it('un salto no puede repetirse entre individual y combinación (sí con otras rotaciones)', () => {
    conMensaje(corto('2A', '3Lz', '3Lz+3T'), /se repite en la combinación/);
    assert.equal(corto('2A', '3Lz', '2Lz+3T', 'FCSp4', 'LSp4', 'CCoSp4', 'StSq4').errores.length, 0);
  });
  it('dos individuales idénticos no valen; la combinación sí puede tener dos iguales', () => {
    conMensaje(corto('3Lz', '3Lz'), /repetido como salto individual/);
    assert.equal(corto('2A', '3Lz', '3F+3F', 'FCSp4', 'LSp4', 'CCoSp4', 'StSq4').errores.length, 0);
  });
  it('giros: la posición de caída del volante debe diferir del giro en una posición', () => {
    conMensaje(corto('FCSp4', 'CSp4'), /distinta del giro en una posición/);
    conMensaje(corto('FSSp3', 'SSp2'), /distinta del giro en una posición/);
    conMensaje(corto('FLSp4', 'LSp4'), /distinta del giro en una posición/);
    assert.equal(corto('FUSp4', 'LSp4').errores.length, 0);
  });
  it('giros no permitidos en el corto: upright, con cambio de pie, combinación sin cambio, volante combinado, coreográfico', () => {
    for (const g of ['USp3', 'CCSp3', 'CoSp3', 'FCCoSp4', 'CUSp2']) conMensaje(corto(g), /no es válido en el programa corto/);
    conMensaje(corto('ChSp1'), /giro coreográfico no forma parte/);
  });
  it('un solo giro de cada categoría', () => {
    conMensaje(corto('FCSp4', 'FLSp4'), /un solo giro volante/);
    conMensaje(corto('LSp4', 'CSp4'), /un solo giro en una posición/);
    conMensaje(corto('CCoSp4', 'CCoSp3'), /una sola combinación de giro/);
  });
  it('pasos: una; sin secuencia coreográfica', () => {
    conMensaje(corto('StSq4', 'StSq3'), /una sola secuencia de pasos/);
    conMensaje(corto('ChSq1'), /secuencia coreográfica no forma parte/);
  });
});

describe('programa LIBRE — Senior (TPH 2026/27, pág. 8, 12-13, 14-15, 27-29, 32-33)', () => {
  const saltos = ['4T', '3A', '3Lz+3T', '3F', '3S+2T', '3Lo'];
  const resto = ['FCCoSp4', 'FSSp4', 'ChSp1', 'StSq4', 'ChSq1'];
  it('un programa libre completo y válido (6 saltos + 3 giros + pasos + coreográfica = 11)', () => {
    const a = libre(...saltos, ...resto);
    assert.deepEqual(a, { errores: [], faltantes: [], completo: true });
  });
  it('plan vacío: falta todo', () => {
    const a = libre();
    assert.equal(a.errores.length, 0);
    assert.ok(a.faltantes.length >= 7);
    assert.ok(a.faltantes.some((f) => /Faltan 6 elemento/.test(f)));
  });
  it('seis elementos de salto máximo; sin Axel queda incompleto', () => {
    conMensaje(libre(...saltos, '2A'), /lleva 6 elementos de salto/);
    assert.ok(libre('4T', '3F', '3Lo', '3S', '3Lz', '3T').faltantes.some((f) => /Axel/.test(f)));
    assert.ok(!libre('4T', '3F', '3Lo', '3S', '3Lz', '3A').faltantes.some((f) => /Axel/.test(f)));
  });
  it('combinaciones y secuencias (ejemplos del manual, pág. 32-33)', () => {
    assert.equal(libre('3S+2T+2T', '3T+2A+2A+Seq').errores.length, 1); // dos unidades de tres saltos
    conMensaje(libre('3S+2T+2T', '3T+2A+2A+Seq'), /Solo una combinación o secuencia puede llevar tres saltos/);
    assert.equal(libre('3S+2T+2T', '3T+2A').errores.length, 0);                 // 3 + 2 saltos: válido
    assert.equal(libre('3S+2A+Seq', '3A+3F').errores.length, 0);                // secuencia + combinación sin Euler
    conMensaje(libre('3S+2A+Seq', '3A+Eu+3F+3T'), /no puede llevar Euler/);      // ejemplo del manual
    conMensaje(libre('3S+2A+Seq', '3T+2A+Seq'), /una secuencia de saltos/);      // dos secuencias
    conMensaje(libre('3S+2T', '3F+3T', '3Lz+3T'), /hasta dos combinaciones/);    // tres combinaciones
    conMensaje(libre('3S+2T+2T+2Lo'), /como máximo tres saltos/);
  });
  it('el Euler solo una vez en el programa', () => {
    assert.equal(libre('3F+Eu+3S').errores.length, 0);
    conMensaje(libre('4T+Eu+3S', '3A+Eu+3F'), /Euler solo puede usarse una vez/);
    conMensaje(libre('3T+Eu+3S+Eu+2F'), /Euler solo puede usarse una vez/);
  });
  it('una secuencia necesita Axel como 2.º y/o 3.er salto (si no, no es un código válido)', () => {
    assert.equal(resolverElemento('3T+2A+Seq')!.base, 7.5); // 4.20 + 3.30: los saltos de una secuencia valen completo
    assert.equal(resolverElemento('3T+2T+Seq'), null);
    assert.equal(resolverElemento('3T+Seq'), null);
    assert.equal(resolverElemento('Seq'), null);
  });
  it('el mismo tipo de salto como máximo tres veces, con cualquier rotación', () => {
    assert.equal(libre('4Lz', '3Lz+3T', '2Lz').errores.length, 0);   // Lz ×3 es el límite…
  });
  it('…y la cuarta ya no', () => {
    conMensaje(libre('4Lz', '3Lz+3T', '2Lz+2T', '1Lz'), /tipo de salto \(Lz\).*tres veces/);
  });
  it('un doble no puede repetirse más de dos veces', () => {
    conMensaje(libre('2A', '2A+3T', '2A+2T'), /doble 2A no puede incluirse más de dos veces/);
  });
  it('repetición de triples/cuádruples (reglas de la 2786)', () => {
    conMensaje(libre('3Lz', '3Lz', '3Lz+3T'), /3Lz no puede intentarse más de dos veces/);
    conMensaje(libre('4T', '4T', '4S', '4S'), /solo una puede ser un salto cu/);
    assert.equal(libre('4T', '4T', '3Lz', '3Lz').errores.length, 0);
  });
  it('giros: máximo 3 y de distinto carácter', () => {
    conMensaje(libre('FCCoSp4', 'FSSp4', 'ChSp1', 'LSp4'), /como máximo 3 giros/);
    conMensaje(libre('FCSp4', 'FCSp3'), /FCSp se repite/);
    conMensaje(libre('ChSp1', 'ChSp1'), /ChSp se repite/);
  });
  it('giros obligatorios: combinación, volante y coreográfico', () => {
    const a = libre('LSp4');
    for (const re of [/combinación de giro/, /giro volante/, /giro coreográfico/]) assert.ok(a.faltantes.some((f) => re.test(f)), String(re));
    assert.ok(!libre('CCoSp4', 'FLSp3', 'ChSp1').faltantes.some((f) => /giro/.test(f)));
  });
  it('pasos y coreográfica: una de cada', () => {
    conMensaje(libre('StSq4', 'StSq2'), /una sola secuencia de pasos/);
    conMensaje(libre('ChSq1', 'ChSq1'), /una sola secuencia coreográfica/);
    assert.ok(libre().faltantes.some((f) => /ChSq1/.test(f)));
  });
});

/** Plan con orden (posición) y marca de segunda mitad, como lo guarda la base de datos. */
const conBonus = (...items: [string, boolean][]): ElementoPlan[] =>
  items.map(([codigo, segundaMitad], i) => ({ codigo, tipo: resolverElemento(codigo)!.tipo, orden: i + 1, segundaMitad }));

describe('bonus ×1.1 de segunda mitad (ISU Sports Rules 2026, Rule 353 1.h.iii)', () => {
  it('corto: solo el último elemento de salto', () => {
    const ok = analizarPrograma('Corto', conBonus(['2A', false], ['3Lz', false], ['3F+3T', true]));
    assert.deepEqual(ok.errores, []);
    conMensaje(analizarPrograma('Corto', conBonus(['2A', false], ['3Lz', true], ['3F+3T', true])), /último elemento de salto del programa corto/);
  });
  it('libre: como máximo los tres últimos elementos de salto', () => {
    const base = ['4T', '3A', '3Lz+3T', '3F', '3S+2T', '3Lo'];
    const tres = analizarPrograma('Libre', conBonus(...base.map((c, i): [string, boolean] => [c, i >= 3])));
    assert.ok(!tres.errores.some((e) => /bonus/.test(e)), JSON.stringify(tres.errores));
    const cuatro = analizarPrograma('Libre', conBonus(...base.map((c, i): [string, boolean] => [c, i >= 2])));
    conMensaje(cuatro, /los 3 últimos elementos de salto del programa libre/);
  });
  it('los saltos con bonus deben ser los últimos: ningún salto sin bonus después de uno con bonus', () => {
    conMensaje(analizarPrograma('Libre', conBonus(['4T', false], ['3A', true], ['3F', false])), /últimos elementos de salto del programa/);
    assert.ok(!analizarPrograma('Libre', conBonus(['4T', false], ['3A', true], ['3F', true])).errores.some((e) => /bonus/.test(e)));
  });
  it('el orden lo da `orden`, no la posición en la lista', () => {
    const items = conBonus(['4T', false], ['3A', true], ['3F', true]).reverse();
    assert.ok(!analizarPrograma('Libre', items).errores.some((e) => /bonus/.test(e)));
  });
  it('los giros y secuencias no llevan bonus', () => {
    const items = conBonus(['4T', false], ['FCSp4', true]);
    conMensaje(analizarPrograma('Libre', items), /solo aplica a elementos de salto/);
  });
  it('sin marcas, no hay nada que validar', () => assert.ok(!analizarPrograma('Libre', conBonus(['4T', false], ['3A', false])).errores.some((e) => /bonus/.test(e))));
});

describe('otros', () => {
  it('ChSp1 existe en el catálogo (3.50, giro) — SOV 2786 pág. 14', () => assert.deepEqual(resolverElemento('ChSp1'), { tipo: 'Giro', base: 3.5 }));
  it('tipo de programa desconocido: sin reglas', () => assert.deepEqual(analizarPrograma('X', plan('3Lz')), { errores: [], faltantes: [], completo: true }));
});

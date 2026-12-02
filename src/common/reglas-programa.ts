import { esAxel, letraSalto, rotaciones, saltosDe, validarRepeticiones } from './isu-sov';

/**
 * Estructura del programa planeado — Mujeres SENIOR, temporada 2026/27.
 * FUENTE: ISU Technical Panel Handbook Single Skating 2026-2027 (15-jul-2026), «Jump Elements» (pág. 27-29, 32-33),
 * «Spins» (pág. 14-15), «Step Sequence» (pág. 8), «Choreographic Sequence/Spin» (pág. 12-13) y ISU Communication 2786.
 * NOTA: dos reglas del corto son INTERPRETACIONES del texto del handbook, confirmadas por la titular del proyecto (2-dic-2026):
 * (1) sin saltos cuádruples en el corto femenino («any triple jump» / combinaciones doble+triple o dos triples) y
 * (2) sin combinación de giro con entrada volante (FCCoSp) en el corto («except flying spins, spins cannot be commenced with a jump»).
 * Las reglas se aplican al PLAN: `errores` = el plan incumple una regla (no puede ser válido);
 * `faltantes` = al plan aún le falta algo obligatorio (sigue incompleto).
 */
export const MAX_ELEMENTOS = { Corto: 7, Libre: 11 } as const; // libre: 6 saltos + 3 giros + 1 pasos + 1 coreográfica
export const SALTOS_LIBRE = 6;
export const MAX_GIROS_LIBRE = 3;

/** `orden` y `segundaMitad` permiten validar el bonus ×1.1 (opcionales: sin ellos solo se validan las reglas de estructura). */
export interface ElementoPlan { codigo: string; tipo: string; orden?: number; segundaMitad?: boolean }

/** ISU Sports Rules 2026, Rule 353 1.h.iii: elementos de salto que reciben el ×1.1 (los ÚLTIMOS de la segunda mitad). */
export const TOPE_BONUS = { Corto: 1, Libre: 3 } as const;
export interface Analisis { errores: string[]; faltantes: string[]; completo: boolean }

type ClaseSalto = 'solo' | 'combinacion' | 'secuencia';
interface UnidadSalto { codigo: string; clase: ClaseSalto; saltos: string[]; euler: number }

function unidad(codigo: string): UnidadSalto {
  const partes = codigo.split('+');
  const secuencia = partes.length > 1 && partes[partes.length - 1] === 'Seq';
  return {
    codigo, saltos: saltosDe(codigo), euler: partes.filter((p) => p === 'Eu').length,
    clase: secuencia ? 'secuencia' : partes.length === 1 ? 'solo' : 'combinacion',
  };
}

const FAMILIA_GIRO = /^([A-Za-z]+Sp)(B|[1-4])V?$/;
/** «FCCoSp4V» → «FCCoSp». */
export const familiaGiro = (codigo: string) => FAMILIA_GIRO.exec(codigo)?.[1] ?? null;

const VOLANTES = ['FUSp', 'FLSp', 'FCSp', 'FSSp'];                 // volante: aterrizan en U/L/C/S
const UNA_POSICION_CORTO = ['LSp', 'CSp', 'SSp'];                    // layback/sideways, camel o sit sin cambio de pie
const COMBINACIONES = ['CoSp', 'FCoSp', 'CCoSp', 'FCCoSp'];
const posicion = (familia: string) => familia.replace(/^F/, '')[0]; // FCSp→C, FSSp→S, FLSp→L, FUSp→U; CSp→C, SSp→S, LSp→L

const repetidos = (items: string[]) => items.filter((x, i) => items.indexOf(x) !== i);

export function analizarPrograma(tipoPrograma: string, elementos: ElementoPlan[]): Analisis {
  const errores: string[] = [];
  const faltantes: string[] = [];
  const err = (m: string) => { if (!errores.includes(m)) errores.push(m); };
  const falta = (m: string) => faltantes.push(m);

  const saltos = elementos.filter((e) => e.tipo === 'Salto').map((e) => unidad(e.codigo));
  const giros = elementos.filter((e) => e.tipo === 'Giro').map((e) => e.codigo);
  const pasos = elementos.filter((e) => e.tipo === 'SecuenciaPasos').length;
  const coreoSq = elementos.filter((e) => e.tipo === 'SecuenciaCoreografica').length;
  const familias = giros.map((g) => familiaGiro(g) ?? g);
  const solos = saltos.filter((u) => u.clase === 'solo');
  const combos = saltos.filter((u) => u.clase === 'combinacion');
  const secuencias = saltos.filter((u) => u.clase === 'secuencia');

  if (tipoPrograma === 'Corto') {
    // ---- Saltos: Axel individual + triple individual + combinación de dos saltos
    if (saltos.some((u) => u.saltos.some((s) => rotaciones(s) >= 4)))
      err('En el programa corto de Mujeres Senior solo se permiten saltos dobles y triples (ISU TPH 2026/27).');
    if (secuencias.length) err('La secuencia de saltos no forma parte del programa corto.');
    if (solos.length > 2) err('El programa corto lleva solo 2 saltos individuales: un Axel (doble o triple) y un triple.');
    if (combos.length > 1) err('El programa corto lleva una sola combinación de saltos.');
    for (const u of solos) {
      const s = u.saltos[0];
      if (!(s === '2A' || s === '3A' || rotaciones(s) === 3))
        err(`El salto individual ${u.codigo} no es válido en el programa corto: debe ser Axel doble/triple o un salto triple.`);
    }
    for (const u of combos) {
      if (u.saltos.length !== 2 || u.euler)
        err('La combinación del programa corto lleva exactamente dos saltos y no admite Euler.');
      else if (u.saltos.some((s) => rotaciones(s) < 2))
        err('La combinación del programa corto se forma con saltos dobles o triples.');
      else if (!u.saltos.some((s) => rotaciones(s) === 3))
        err('La combinación del programa corto debe ser doble+triple o dos triples (no dos dobles).');
    }
    // Un salto repetido (mismo nombre y rotaciones) entre individuales o con la combinación no cuenta; solo la combinación puede llevar dos iguales.
    const soloCodigos = solos.map((u) => u.saltos[0]);
    for (const s of repetidos(soloCodigos)) err(`El salto ${s} está repetido como salto individual.`);
    for (const s of new Set(combos.flatMap((u) => u.saltos).filter((s) => soloCodigos.includes(s))))
      err(`El salto ${s} del individual se repite en la combinación: deben ser saltos distintos.`);

    const axel = solos.find((u) => u.codigo === '2A' || u.codigo === '3A');
    if (!axel) falta('Falta el salto individual Axel (2A o 3A).');
    if (!solos.some((u) => rotaciones(u.saltos[0]) === 3 && u !== axel)) falta('Falta el segundo salto individual (un triple).');
    if (!combos.length) falta('Falta la combinación de dos saltos (doble+triple o dos triples).');

    // ---- Giros: volante, giro en una posición sin cambio de pie, combinación con cambio de pie
    const cat = { volante: [] as string[], unaPosicion: [] as string[], combinacion: [] as string[] };
    for (const g of giros) {
      const f = familiaGiro(g) ?? '';
      if (VOLANTES.includes(f)) cat.volante.push(f);
      else if (UNA_POSICION_CORTO.includes(f)) cat.unaPosicion.push(f);
      else if (f === 'CCoSp') cat.combinacion.push(f);
      else err(`El giro ${g} no es válido en el programa corto de Mujeres Senior (volante, layback/sideways/camel/sit sin cambio de pie, o combinación con cambio de pie).`);
    }
    if (cat.volante.length > 1) err('El programa corto lleva un solo giro volante.');
    if (cat.unaPosicion.length > 1) err('El programa corto lleva un solo giro en una posición.');
    if (cat.combinacion.length > 1) err('El programa corto lleva una sola combinación de giro.');
    for (const v of cat.volante) for (const u of cat.unaPosicion)
      if (posicion(v) === posicion(u)) err(`La posición de caída del volante (${v}) debe ser distinta del giro en una posición (${u}).`);
    if (!cat.volante.length) falta('Falta el giro volante (FUSp, FLSp, FCSp o FSSp).');
    if (!cat.unaPosicion.length) falta('Falta el giro en una posición (layback/sideways, camel o sit, sin cambio de pie).');
    if (!cat.combinacion.length) falta('Falta la combinación de giro con un cambio de pie (CCoSp).');

    // ---- Secuencia de pasos
    if (pasos > 1) err('El programa corto lleva una sola secuencia de pasos.');
    if (!pasos) falta('Falta la secuencia de pasos.');
    if (coreoSq) err('La secuencia coreográfica no forma parte del programa corto.');
    if (familias.includes('ChSp')) err('El giro coreográfico no forma parte del programa corto.');
  }
  validarBonus(tipoPrograma, elementos, err);

  if (tipoPrograma === 'Libre') {
    // ---- Saltos: 6 elementos, uno tipo Axel; combinaciones/secuencias limitadas
    if (saltos.length > SALTOS_LIBRE) err(`El programa libre lleva ${SALTOS_LIBRE} elementos de salto (ISU TPH 2026/27).`);
    if (secuencias.length > 1) err('Solo se permite una secuencia de saltos en el programa libre.');
    if (combos.length + secuencias.length > 2)
      err('Se permiten hasta dos combinaciones, o una combinación sin Euler y una secuencia de saltos.');
    if (secuencias.length && combos.some((u) => u.euler)) err('Con una secuencia de saltos, la combinación no puede llevar Euler.');
    const unidades = [...combos, ...secuencias];
    if (unidades.some((u) => u.saltos.length > 3)) err('Una combinación o secuencia lleva como máximo tres saltos.');
    if (unidades.filter((u) => u.saltos.length === 3).length > 1) err('Solo una combinación o secuencia puede llevar tres saltos; la otra, hasta dos.');
    if (saltos.reduce((n, u) => n + u.euler, 0) > 1) err('El Euler solo puede usarse una vez en el programa libre.');

    const todos = saltos.flatMap((u) => u.saltos);
    const porLetra = new Map<string, number>();
    for (const s of todos) porLetra.set(letraSalto(s), (porLetra.get(letraSalto(s)) ?? 0) + 1);
    for (const [l, n] of porLetra) if (n > 3) err(`El mismo tipo de salto (${l}) no puede incluirse más de tres veces en el programa libre, sea cual sea el número de rotaciones.`);
    for (const d of new Set(todos.filter((s) => rotaciones(s) === 2)))
      if (todos.filter((s) => s === d).length > 2) err(`El salto doble ${d} no puede incluirse más de dos veces en el programa libre.`);
    const rep = validarRepeticiones(saltos.map((u) => u.codigo));
    if (rep) err(rep);

    if (saltos.length < SALTOS_LIBRE) falta(`Faltan ${SALTOS_LIBRE - saltos.length} elemento(s) de salto (el programa libre lleva ${SALTOS_LIBRE}).`);
    if (!todos.some(esAxel)) falta('Falta al menos un salto tipo Axel (individual, en combinación o en secuencia).');

    // ---- Giros: máximo 3 — combinación, volante (sin cambio de pie ni de posición) y coreográfico; de distinto carácter
    if (giros.length > MAX_GIROS_LIBRE) err(`El programa libre lleva como máximo ${MAX_GIROS_LIBRE} giros (combinación, volante y coreográfico).`);
    for (const f of new Set(repetidos(familias))) err(`El giro ${f} se repite: todos los giros deben ser de distinto carácter (el repetido no cuenta).`);
    if (!familias.some((f) => COMBINACIONES.includes(f))) falta('Falta una combinación de giro (CoSp, FCoSp, CCoSp o FCCoSp).');
    if (!familias.some((f) => VOLANTES.includes(f))) falta('Falta el giro volante sin cambio de pie ni de posición (FUSp, FLSp, FCSp o FSSp).');
    if (!familias.includes('ChSp')) falta('Falta el giro coreográfico (ChSp1).');

    // ---- Secuencias
    if (pasos > 1) err('El programa libre lleva una sola secuencia de pasos.');
    if (!pasos) falta('Falta la secuencia de pasos.');
    if (coreoSq > 1) err('El programa libre lleva una sola secuencia coreográfica.');
    if (!coreoSq) falta('Falta la secuencia coreográfica (ChSq1).');
  }
  return { errores, faltantes, completo: errores.length === 0 && faltantes.length === 0 };
}

/**
 * Bonus ×1.1 de segunda mitad (ISU Sports Rules 2026, Rule 353 1.h.iii): se aplica al valor base de saltos iniciados en la
 * segunda mitad; solo cuenta el ÚLTIMO elemento de salto en el corto y los TRES últimos en el libre. En el plan, los saltos
 * marcados deben ser, por tanto, los últimos del programa (sin un salto sin bonus después de uno con bonus) y no pasar del tope.
 */
function validarBonus(tipoPrograma: string, elementos: ElementoPlan[], err: (m: string) => void) {
  const marcados = elementos.filter((e) => e.segundaMitad);
  if (!marcados.length) return;
  if (marcados.some((e) => e.tipo !== 'Salto')) err('El bonus ×1.1 de segunda mitad solo aplica a elementos de salto.');
  const tope = TOPE_BONUS[tipoPrograma as 'Corto' | 'Libre'];
  if (tope === undefined) return;
  const saltos = elementos.filter((e) => e.tipo === 'Salto').sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
  if (saltos.filter((e) => e.segundaMitad).length > tope)
    err(`El bonus ×1.1 de segunda mitad solo cuenta para ${tope === 1 ? 'el último elemento de salto' : `los ${tope} últimos elementos de salto`} del programa ${tipoPrograma === 'Corto' ? 'corto' : 'libre'} (Rule 353, 1.h.iii).`);
  const primero = saltos.findIndex((e) => e.segundaMitad);
  if (primero >= 0 && saltos.slice(primero).some((e) => !e.segundaMitad))
    err('El bonus ×1.1 de segunda mitad debe aplicarse a los últimos elementos de salto del programa: no puede haber un salto sin bonus después de uno con bonus.');
}

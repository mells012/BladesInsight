/**
 * Catálogo de valores base ISU (Scale of Values) — SINGLES.
 *
 * FUENTE ÚNICA: ISU Communication No. 2786, «Single & Pair Skating – Scale of Values and Program Components
 * Factors», válida desde el 1-jul-2026 (actualizada el 2-jun-2026; reemplaza a la Communication 2707).
 * Para actualizar el catálogo: cambie las tablas de abajo con la nueva comunicación, actualice FUENTE_SOV y
 * ajuste test/isu-sov.test.ts (que contiene valores transcritos del documento) y la migración de recálculo.
 *
 * Todos los importes se manejan en CENTAVOS enteros para evitar errores de coma flotante.
 */
export const FUENTE_SOV = {
  comunicacion: 2786,
  vigenteDesde: '2026-07-01',
  actualizada: '2026-06-02',
  reemplaza: 2707,
  url: 'https://www.isu.org/isu-communications/',
} as const;

/** Factores de componentes de programa (PCS) de la Communication 2786, categoría senior/junior. */
export const FACTORES_PCS = {
  Hombres: { Corto: 1.67, Libre: 3.33 },
  Mujeres: { Corto: 1.33, Libre: 2.67 },
  Parejas: { Corto: 1.33, Libre: 2.67 },
} as const;

/**
 * Tope teórico del PCS (puntaje de componentes YA multiplicado por el factor) de Mujeres:
 * 3 componentes × 10.00 puntos × factor del segmento (ISU 2786: corto 1.33, libre 2.67).
 * · El factor viene de la Communication 2786. · «3 componentes» lo confirmó la titular del proyecto (no figura en los
 * documentos cargados). · 10.00 es el máximo de la escala de componentes de la ISU.
 */
export const COMPONENTES_PCS = 3;
export const MAX_PUNTOS_COMPONENTE = 10;
export const PCS_MAXIMO = {
  Corto: Math.round(COMPONENTES_PCS * MAX_PUNTOS_COMPONENTE * FACTORES_PCS.Mujeres.Corto * 100) / 100, // 39.90
  Libre: Math.round(COMPONENTES_PCS * MAX_PUNTOS_COMPONENTE * FACTORES_PCS.Mujeres.Libre * 100) / 100, // 80.10
} as const;

export type TipoElemento = 'Salto' | 'Giro' | 'SecuenciaPasos' | 'SecuenciaCoreografica';
export interface InfoElemento { tipo: TipoElemento; base: number }

const centavos = (n: number) => Math.round(n * 100);
const aValor = (c: number) => c / 100;
/** Porcentaje entero de un importe en centavos, redondeado a centavo (mitades hacia arriba, como la tabla oficial). */
const pct = (c: number, p: number) => Math.round((c * p) / 100);

// ---------------------------------------------------------------- Saltos (rotaciones 1..5; el Axel no tiene 5)
const SALTOS: Record<string, number[]> = {
  T: [0.4, 1.3, 4.2, 9.5, 14.0],
  S: [0.4, 1.3, 4.3, 9.7, 14.0],
  Lo: [0.5, 1.7, 4.9, 10.5, 14.0],
  F: [0.5, 1.8, 5.3, 11.0, 14.0],
  Lz: [0.6, 2.1, 5.9, 11.5, 14.0],
  A: [1.1, 3.3, 8.0, 12.5],
};

// ---------------------------------------------------------------- Giros: niveles B, 1, 2, 3, 4. `v` = existe versión «V»
const GIROS: { nombres: string[]; valores: number[]; v: boolean }[] = [
  // Un solo tipo de posición, sin cambio de pie
  { nombres: ['USp'], valores: [1.2, 1.4, 1.8, 2.3, 2.9], v: false },
  { nombres: ['LSp'], valores: [1.4, 1.8, 2.3, 2.9, 3.2], v: false },
  { nombres: ['CSp'], valores: [1.3, 1.7, 2.2, 2.8, 3.1], v: false },
  { nombres: ['SSp'], valores: [1.3, 1.6, 1.9, 2.5, 3.0], v: false },
  // Volantes (flying), cualquier posición
  { nombres: ['FUSp'], valores: [1.8, 2.0, 2.4, 2.9, 3.5], v: true },
  { nombres: ['FLSp'], valores: [2.0, 2.4, 2.9, 3.5, 3.8], v: true },
  { nombres: ['FCSp'], valores: [1.9, 2.3, 2.8, 3.4, 3.8], v: true },
  { nombres: ['FSSp'], valores: [2.0, 2.4, 2.8, 3.1, 3.6], v: true },
  // Con cambio de pie
  { nombres: ['CUSp', 'FCUSp'], valores: [1.8, 2.0, 2.4, 2.9, 3.5], v: true },
  { nombres: ['CLSp', 'FCLSp'], valores: [2.0, 2.4, 2.9, 3.5, 3.8], v: true },
  { nombres: ['CCSp', 'FCCSp'], valores: [2.0, 2.4, 2.8, 3.4, 3.8], v: true },
  { nombres: ['CSSp', 'FCSSp'], valores: [1.9, 2.3, 2.8, 3.1, 3.6], v: true },
  // Combinaciones: cambio de posición sin cambio de pie / con cambio de pie
  { nombres: ['CoSp', 'FCoSp'], valores: [1.8, 2.0, 2.4, 3.0, 3.6], v: true },
  { nombres: ['CCoSp', 'FCCoSp'], valores: [2.0, 2.4, 3.0, 3.6, 4.2], v: true },
];
const NIVELES = ['B', '1', '2', '3', '4'];
/** «V» = valor reducido en giros: 75 % del valor del nivel (verificado fila por fila contra la tabla oficial). */
const PORCENTAJE_V = 75;

// ---------------------------------------------------------------- Secuencias
const PASOS = [1.6, 1.9, 2.7, 3.5, 4.1]; // StSqB, StSq1..StSq4
const CHSQ1 = 3.5;
const CHSP1 = 3.5;

// ---------------------------------------------------------------- Construcción del catálogo (Map: sin claves heredadas del prototipo)
const CATALOGO = new Map<string, InfoElemento>();
const ROTACION = new Map<string, number>(); // saltos limpios: código -> rotaciones
for (const [tipo, vals] of Object.entries(SALTOS)) {
  vals.forEach((v, i) => { CATALOGO.set(`${i + 1}${tipo}`, { tipo: 'Salto', base: v }); ROTACION.set(`${i + 1}${tipo}`, i + 1); });
}
for (const g of GIROS) {
  for (const nombre of g.nombres) {
    NIVELES.forEach((n, i) => {
      CATALOGO.set(`${nombre}${n}`, { tipo: 'Giro', base: g.valores[i] });
      if (g.v) CATALOGO.set(`${nombre}${n}V`, { tipo: 'Giro', base: aValor(pct(centavos(g.valores[i]), PORCENTAJE_V)) });
    });
  }
}
NIVELES.forEach((n, i) => CATALOGO.set(`StSq${n}`, { tipo: 'SecuenciaPasos', base: PASOS[i] }));
CATALOGO.set('ChSq1', { tipo: 'SecuenciaCoreografica', base: CHSQ1 });
CATALOGO.set('ChSp1', { tipo: 'Giro', base: CHSP1 }); // giro coreográfico (cuenta como uno de los 3 giros del libre)

/** Lista completa de elementos válidos (para exponer el catálogo y para pruebas). */
export const listarCatalogo = () => [...CATALOGO].map(([codigo, i]) => ({ codigo, ...i }));

const esSalto = (c: string) => ROTACION.has(c);
export const rotaciones = (saltoLimpio: string) => ROTACION.get(saltoLimpio) ?? 0;
/** Letra del salto sin las rotaciones: «3Lz» → «Lz». */
export const letraSalto = (salto: string) => salto.replace(/^\d/, '');
export const esAxel = (salto: string) => esSalto(salto) && letraSalto(salto) === 'A';

/**
 * Tipo y valor base de un elemento PLANEADO (sin marcas de ejecución). Admite combinaciones de saltos
 * «3Lz+3T» (suma de valores; el «Eu» intermedio vale 0) y secuencias de saltos del programa libre
 * «3T+2A+Seq» (mismo valor que la suma: «los saltos de una secuencia reciben su valor completo»; el 2.º y/o 3.er
 * salto debe ser tipo Axel). Devuelve null si el código no existe.
 */
export function resolverElemento(codigo: string): InfoElemento | null {
  let partes = codigo.split('+');
  const secuencia = partes.length > 1 && partes[partes.length - 1] === 'Seq';
  if (secuencia) partes = partes.slice(0, -1);
  if (partes.length > 1 || secuencia) {
    if (partes.length < 2) return null;
    let total = 0;
    for (let i = 0; i < partes.length; i++) {
      const p = partes[i];
      if (p === 'Eu' && i > 0 && i < partes.length - 1) continue; // Euler: solo entre dos saltos, 0.00
      if (!esSalto(p)) return null;
      total += centavos(CATALOGO.get(p)!.base);
    }
    if (secuencia && !partes.slice(1).some(esAxel)) return null; // en la secuencia el 2.º y/o 3.º es Axel
    return { tipo: 'Salto', base: aValor(total) };
  }
  return CATALOGO.get(codigo) ?? null;
}

/** Partes saltadoras (sin Eu) de un código de salto o combinación. */
export const saltosDe = (codigo: string) => codigo.split('+').filter((p) => esSalto(p));

export const GOE_MAXIMO = 5;
const CHOREOS = ['ChSq1', 'ChSp1'];
const PASO_GOE_CHOREO = 50; // centavos por cada punto de GOE en los elementos coreográficos

/**
 * Puntos que suma o resta un GOE (−5..+5) a un elemento limpio, según la Communication 2786:
 * cada paso es el 10 % del valor base del catálogo (en los coreográficos, 0.50 fijos) y en combinaciones y secuencias
 * de saltos se usa solo el salto de mayor valor. Ni el bonus de segunda mitad ni el «+REP» cambian el GOE
 * (observación 5 de la tabla), por eso se parte siempre del valor del catálogo. Devuelve 0 si el código no existe.
 */
export function valorGoe(codigo: string, goe: number): number {
  let paso: number;
  if (CHOREOS.includes(codigo)) paso = PASO_GOE_CHOREO * Math.abs(goe);
  else {
    const saltos = saltosDe(codigo);
    const base = saltos.length ? Math.max(...saltos.map((s) => centavos(CATALOGO.get(s)!.base))) : centavos(CATALOGO.get(codigo)?.base ?? 0);
    paso = pct(base, 10 * Math.abs(goe));
  }
  return aValor(Math.sign(goe) * paso) || 0; // «|| 0» evita el −0
}

/**
 * Reglas de la Communication 2786 sobre quíntuples: no se permiten en el programa corto; en el libre solo
 * como saltos individuales (no en combinación ni secuencia). Devuelve el mensaje de error o null.
 */
export function reglasElemento(codigo: string, tipoPrograma: string): string | null {
  const quint = saltosDe(codigo).some((s) => rotaciones(s) === 5);
  if (!quint) return null;
  if (tipoPrograma === 'Corto') return 'Los saltos quíntuples no están permitidos en el programa corto (ISU 2786).';
  if (codigo.includes('+')) return 'Un salto quíntuple solo puede ejecutarse como salto individual, no en combinación o secuencia (ISU 2786).';
  return null;
}

/**
 * Repetición de saltos en el programa libre (ISU 2786): de todos los saltos triples, cuádruples y quíntuples solo
 * dos pueden ejecutarse dos veces; de esas dos repeticiones solo una puede ser cuádruple o quíntuple; ninguno puede
 * intentarse más de dos veces. Un triple y un cuádruple del mismo nombre cuentan como saltos distintos.
 * `codigos` = códigos de todos los elementos de salto del programa (con combinaciones). Devuelve error o null.
 */
export function validarRepeticiones(codigos: string[]): string | null {
  const veces = new Map<string, number>();
  for (const c of codigos) for (const s of saltosDe(c)) if (rotaciones(s) >= 3) veces.set(s, (veces.get(s) ?? 0) + 1);
  const repetidos = [...veces].filter(([, n]) => n >= 2);
  const triple = [...veces].find(([, n]) => n > 2);
  if (triple) return `El salto ${triple[0]} no puede intentarse más de dos veces.`;
  if (repetidos.length > 2) return 'Solo dos saltos triples, cuádruples o quíntuples pueden repetirse en el programa libre.';
  if (repetidos.filter(([s]) => rotaciones(s) >= 4).length > 1) return 'De las dos repeticiones permitidas, solo una puede ser un salto cuádruple o quíntuple.';
  return null;
}

/**
 * Valor de un salto individual EJECUTADO con marcas (tabla oficial): `<` bajorrotado (−20 %), `<<` degradado
 * (valor del salto con una rotación menos; los de 5 rotaciones degradados valen 9.50), `e` filo erróneo (−20 %,
 * solo F y Lz), `!` filo dudoso y `q` caído en el cuarto (sin reducción). Combinaciones válidas: e, e<, e<<, !, !<,
 * !<<, eq, !q, q, <, <<. Devuelve null si el código no es un salto marcado válido.
 */
export function valorEjecutado(codigo: string): number | null {
  const m = /^([1-5])(Lo|Lz|A|T|S|F)(e)?(!)?(q)?(<<|<)?$/.exec(codigo);
  if (!m) return null;
  const [, rot, tipo, e, dudoso, q, baja] = m;
  const limpio = CATALOGO.get(`${rot}${tipo}`);
  if (!limpio) return null;
  if ((e || dudoso) && tipo !== 'F' && tipo !== 'Lz') return null;
  if (e && dudoso) return null;
  if (q && baja) return null;
  let base = centavos(limpio.base);
  if (baja === '<<') {
    const n = Number(rot);
    base = n === 5 ? centavos(9.5) : n === 1 ? 0 : centavos(CATALOGO.get(`${n - 1}${tipo}`)!.base);
    return aValor(e ? pct(base, 80) : base);
  }
  const reduccion = (e ? 20 : 0) + (baja === '<' ? 20 : 0);
  return aValor(pct(base, 100 - reduccion));
}

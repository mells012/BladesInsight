import { rotaciones, saltosDe } from './isu-sov';

/** Ayudas del simulador para quien no conoce los códigos: nombres, explicaciones sin jerga y tiempo orientativo. */

export const NOMBRE_SALTO: Record<string, string> = { T: 'Toe loop', S: 'Salchow', Lo: 'Loop', F: 'Flip', Lz: 'Lutz', A: 'Axel' };
export const NOMBRE_ROTACION = ['', 'simple', 'doble', 'triple', 'cuádruple', 'quíntuple'];
export const NOMBRE_GIRO: Record<string, string> = {
  USp: 'De pie (upright)', LSp: 'Layback / sideways', CSp: 'Camel', SSp: 'Sit',
  FUSp: 'Volante de pie', FLSp: 'Volante layback', FCSp: 'Volante camel', FSSp: 'Volante sit',
  CUSp: 'Con cambio de pie, de pie', CLSp: 'Con cambio de pie, layback', CCSp: 'Con cambio de pie, camel', CSSp: 'Con cambio de pie, sit',
  FCUSp: 'Volante con cambio de pie, de pie', FCLSp: 'Volante con cambio de pie, layback',
  FCCSp: 'Volante con cambio de pie, camel', FCSSp: 'Volante con cambio de pie, sit',
  CoSp: 'Combinación', FCoSp: 'Combinación volante', CCoSp: 'Combinación con cambio de pie', FCCoSp: 'Combinación volante con cambio de pie',
};
export const nombreNivel = (n: string) => (n === 'B' ? 'nivel básico' : `nivel ${n}`);

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const GIRO = /^([A-Za-z]+Sp)(B|[1-4])(V?)$/;

/** «3F+3T» → «Triple Flip + triple Toe loop»; «FCSp4» → «Giro volante camel, nivel 4». */
export function nombreElemento(codigo: string): string {
  if (codigo === 'ChSq1') return 'Secuencia coreográfica';
  if (codigo === 'ChSp1') return 'Giro coreográfico';
  if (codigo.startsWith('StSq')) return `Secuencia de pasos, ${nombreNivel(codigo.slice(4))}`;
  const giro = GIRO.exec(codigo);
  if (giro) {
    const [, familia, nivel, v] = giro;
    const tipo = NOMBRE_GIRO[familia] ?? familia;
    const base = tipo.startsWith('Combinación') ? tipo.replace('Combinación', 'Combinación de giros') : `Giro ${tipo.charAt(0).toLowerCase()}${tipo.slice(1)}`;
    return `${base}, ${nombreNivel(nivel)}${v ? ', valor reducido' : ''}`;
  }
  const partes = codigo.split('+');
  const secuencia = partes[partes.length - 1] === 'Seq';
  const saltos = (secuencia ? partes.slice(0, -1) : partes)
    .map((p) => (p === 'Eu' ? 'Euler' : `${NOMBRE_ROTACION[rotaciones(p)]} ${NOMBRE_SALTO[p.slice(1)]}`));
  return mayuscula(saltos.join(' + ')) + (secuencia ? ' (secuencia)' : '');
}

// ---------------------------------------------------------------- Tiempo
/** Duración del programa de Mujeres Senior, en segundos (se admiten ±TOLERANCIA). */
export const DURACION = { Corto: 160, Libre: 240 } as const;
export const TOLERANCIA = 10;

/**
 * Segundos que ocupa cada elemento, CONTANDO su preparación. NO son reglas ISU (el reglamento no fija tiempos):
 * son supuestos de este proyecto para dar una idea de cuánto «cabe» en un programa.
 */
export const SEGUNDOS = { salto: 15, combinacion: 18, giro: 20, combinacionGiro: 25, giroCoreografico: 15, pasos: 35, coreografica: 30 };

export function segundosElemento(codigo: string): number {
  if (codigo === 'ChSq1') return SEGUNDOS.coreografica;
  if (codigo === 'ChSp1') return SEGUNDOS.giroCoreografico;
  if (codigo.startsWith('StSq')) return SEGUNDOS.pasos;
  const giro = GIRO.exec(codigo);
  if (giro) return giro[1].includes('Co') ? SEGUNDOS.combinacionGiro : SEGUNDOS.giro;
  return saltosDe(codigo).length > 1 ? SEGUNDOS.combinacion : SEGUNDOS.salto;
}

// ---------------------------------------------------------------- Explicaciones
/** El primer patrón que coincide con el aviso gana: van de lo más específico a lo más general. */
const EXPLICACIONES: [RegExp, string][] = [
  [/bonus/i, 'Los saltos hechos al final, cuando ya hay cansancio, valen un 10 % más. Solo cuentan los últimos: 1 en el corto y 3 en el libre.'],
  [/quíntuple|cuádruple|dobles y triples/i, 'Los números de un código de salto son las vueltas en el aire. En el programa corto solo se usan saltos de dos o tres vueltas.'],
  [/giro.*se repite/i, 'Cada giro del programa debe ser de un tipo distinto: el repetido no cuenta.'],
  [/máximo \d+ giros/i, 'El libre admite tres giros: una combinación de giros, un giro volante y el giro coreográfico.'],
  [/posición de caída/i, 'El giro volante y el giro de una sola postura deben hacerse en posturas distintas (por ejemplo, uno camel y otro sit).'],
  [/El giro \S+ no es válido/, 'El corto pide tres giros concretos: uno volante, uno en una sola postura y una combinación con cambio de pie.'],
  [/giro en una (sola )?posición/i, 'Es un giro que mantiene la misma postura (camel, sit o layback) y no cambia de pie.'],
  [/Falta.*Axel/, 'El Axel es el salto que despega de frente y da media vuelta más. Es obligatorio incluir uno.'],
  [/saltos? individual(es)?/i, 'El corto lleva tres elementos de salto: un Axel solo, un triple solo y una combinación de dos saltos.'],
  [/Euler/, 'El Euler es un salto pequeño de enlace entre dos saltos de una combinación. No suma puntos.'],
  [/máximo \d+ elementos/i, 'Cada programa tiene un número limitado de casillas. Quita algún elemento para volver al límite.'],
  [/coreográfic/i, 'Los elementos coreográficos son de expresión libre y solo existen en el programa libre, uno de cada tipo.'],
  [/secuencia de pasos/i, 'La secuencia de pasos es un recorrido por la pista con giros y pasos sobre el hielo, sin saltos. Cada programa lleva una.'],
  [/giro volante|volante/i, 'Un giro volante empieza con un pequeño salto para entrar ya girando. En los códigos se reconoce por la F inicial.'],
  [/combinación de giro|combinación con cambio de pie|CoSp/i, 'Una combinación de giros cambia de postura (de pie, sentado, avión) sin detenerse. «Con cambio de pie» además gira sobre ambos pies.'],
  [/giro/i, 'Cada giro del programa debe ser de un tipo distinto: si se repite o no es el que toca, no cuenta.'],
  [/secuencia de saltos|combinación o secuencia|combinaciones/i, 'Una combinación encadena saltos sin pasos entre ellos; una secuencia une un salto con un Axel. Hay un límite de cuántas puedes hacer.'],
  [/Axel/, 'El Axel es el salto que despega de frente y da media vuelta más. Es obligatorio incluir uno.'],
  [/repet|más de (dos|tres) veces/i, 'No se puede repetir sin límite el mismo salto: el reglamento pide variedad.'],
  [/combinación/i, 'Una combinación son dos o más saltos seguidos, sin pasos en medio. Se escribe con un «+».'],
  [/salto/i, 'Los saltos del programa tienen que cumplir un reparto concreto de tipos y vueltas.'],
];

export const explicar = (aviso: string): string => EXPLICACIONES.find(([patron]) => patron.test(aviso))?.[1] ?? '';

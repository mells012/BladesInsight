import { detalleValores } from './estimacion';
import { GOE_MAXIMO, listarCatalogo, reglasElemento, resolverElemento, valorGoe } from './isu-sov';
import { analizarPrograma, MAX_ELEMENTOS } from './reglas-programa';
import { redondear2 } from './validators';

/** Lógica del simulador público: sin estado y sin base de datos. */
export const MAX_ENTRADA = 20;      // más que cualquier programa válido; acota el trabajo por petición
const MAX_LARGO_CODIGO = 30;

export class EntradaInvalida extends Error {}

type Segmento = keyof typeof MAX_ELEMENTOS;

/**
 * Valida la entrada del navegador y calcula el programa. Del cliente solo se aceptan segmento, códigos, la marca de
 * segunda mitad y el GOE hipotético: tipos y valores salen siempre del catálogo. El orden es el de la lista.
 */
export function calcularPrograma(tipoPrograma: unknown, elementos: unknown) {
  if (tipoPrograma !== 'Corto' && tipoPrograma !== 'Libre') throw new EntradaInvalida('Elija programa corto o libre.');
  const segmento: Segmento = tipoPrograma;
  if (!Array.isArray(elementos) || elementos.length > MAX_ENTRADA)
    throw new EntradaInvalida(`La lista de elementos no es válida (máximo ${MAX_ENTRADA}).`);

  const plan = elementos.map((e: any, i) => {
    const codigo = typeof e?.codigo === 'string' ? e.codigo : '';
    const info = codigo.length <= MAX_LARGO_CODIGO ? resolverElemento(codigo) : null;
    if (!info) throw new EntradaInvalida(`«${codigo.slice(0, MAX_LARGO_CODIGO)}» no es un elemento del catálogo ISU.`);
    const goe = e.goe ?? 0;
    if (!Number.isInteger(goe) || Math.abs(goe) > GOE_MAXIMO)
      throw new EntradaInvalida(`El GOE de ${codigo} debe ser un entero entre −${GOE_MAXIMO} y +${GOE_MAXIMO}.`);
    // El bonus solo existe en saltos: una marca en otro elemento se ignora.
    return { codigo, tipo: info.tipo, valorBase: info.base, orden: i + 1, segundaMitad: e.segundaMitad === true && info.tipo === 'Salto', goe: goe as number };
  });

  const detalle = detalleValores(plan, segmento);
  const analisis = analizarPrograma(segmento, plan);
  const max = MAX_ELEMENTOS[segmento];
  const errores = [...new Set([
    ...(plan.length > max ? [`El programa ${segmento.toLowerCase()} admite como máximo ${max} elementos.`] : []),
    ...plan.map((e) => reglasElemento(e.codigo, segmento)).filter((m): m is string => m !== null),
    ...analisis.errores,
  ])];

  const filas = plan.map((e, i) => {
    const puntosGoe = valorGoe(e.codigo, e.goe);
    return {
      codigo: e.codigo, tipo: e.tipo, valorBase: e.valorBase, segundaMitad: e.segundaMitad, ...detalle[i],
      goe: e.goe, puntosGoe, puntaje: redondear2(detalle[i].valor + puntosGoe),
    };
  });
  const sumar = (f: (x: (typeof filas)[number]) => number) => redondear2(filas.reduce((a, x) => a + f(x), 0));

  return {
    elementos: filas,
    total: sumar((x) => x.valor),
    totalGoe: sumar((x) => x.puntosGoe),
    puntaje: sumar((x) => x.puntaje),
    max,
    errores,
    faltantes: analisis.faltantes,
    completo: errores.length === 0 && analisis.faltantes.length === 0,
  };
}

const NOMBRE_SALTO: Record<string, string> = { T: 'Toe loop', S: 'Salchow', Lo: 'Loop', F: 'Flip', Lz: 'Lutz', A: 'Axel' };
const NOMBRE_ROTACION = ['', 'simple', 'doble', 'triple', 'cuádruple', 'quíntuple'];
const NOMBRE_GIRO: Record<string, string> = {
  USp: 'De pie (upright)', LSp: 'Layback / sideways', CSp: 'Camel', SSp: 'Sit',
  FUSp: 'Volante de pie', FLSp: 'Volante layback', FCSp: 'Volante camel', FSSp: 'Volante sit',
  CUSp: 'Con cambio de pie, de pie', CLSp: 'Con cambio de pie, layback', CCSp: 'Con cambio de pie, camel', CSSp: 'Con cambio de pie, sit',
  FCUSp: 'Volante con cambio de pie, de pie', FCLSp: 'Volante con cambio de pie, layback',
  FCCSp: 'Volante con cambio de pie, camel', FCSSp: 'Volante con cambio de pie, sit',
  CoSp: 'Combinación', FCoSp: 'Combinación volante', CCoSp: 'Combinación con cambio de pie', FCCoSp: 'Combinación volante con cambio de pie',
};

export interface Opcion { codigo: string; nombre: string; valor: number }
export interface Grupo { id: string; nombre: string; opciones: Opcion[] }
export interface Categoria { id: string; nombre: string; grupos: Grupo[] }

const nivel = (n: string) => (n === 'B' ? 'Nivel básico' : `Nivel ${n}`);

/** Catálogo agrupado para los dropdowns en cascada: categoría → elemento → rotaciones o nivel. */
export function catalogoAgrupado(): Categoria[] {
  const categorias: Categoria[] = [
    { id: 'salto', nombre: 'Salto', grupos: [] },
    { id: 'giro', nombre: 'Giro', grupos: [] },
    { id: 'secuencia', nombre: 'Secuencia', grupos: [] },
  ];
  const agregar = (cat: number, id: string, nombreGrupo: string, opcion: Opcion) => {
    let g = categorias[cat].grupos.find((x) => x.id === id);
    if (!g) categorias[cat].grupos.push((g = { id, nombre: nombreGrupo, opciones: [] }));
    g.opciones.push(opcion);
  };
  for (const { codigo, tipo, base } of listarCatalogo()) {
    if (tipo === 'Salto') {
      const [, rot, letra] = /^(\d)(.+)$/.exec(codigo)!;
      agregar(0, letra, NOMBRE_SALTO[letra], { codigo, nombre: `${codigo} · ${NOMBRE_ROTACION[Number(rot)]}`, valor: base });
    } else if (codigo === 'ChSp1') {
      agregar(1, 'ChSp', 'Coreográfico', { codigo, nombre: codigo, valor: base });
    } else if (codigo === 'ChSq1') {
      agregar(2, 'ChSq', 'Secuencia coreográfica', { codigo, nombre: codigo, valor: base });
    } else if (tipo === 'SecuenciaPasos') {
      agregar(2, 'StSq', 'Secuencia de pasos', { codigo, nombre: `${codigo} · ${nivel(codigo.slice(4))}`, valor: base });
    } else {
      const [, familia, n, v] = /^(.+Sp)(B|[1-4])(V?)$/.exec(codigo)!;
      agregar(1, familia, NOMBRE_GIRO[familia] ?? familia, { codigo, nombre: `${codigo} · ${nivel(n)}${v ? ', valor reducido' : ''}`, valor: base });
    }
  }
  return categorias;
}

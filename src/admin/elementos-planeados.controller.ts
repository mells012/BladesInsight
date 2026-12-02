import { Controller } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PAISES } from '../common/catalogos';
import { reglasElemento, resolverElemento } from '../common/isu-sov';
import { analizarPrograma, MAX_ELEMENTOS } from '../common/reglas-programa';
import { CrudController, Field } from '../common/crud.controller';
import { aplicarBusqueda, consultarPagina, ListaQuery } from '../common/paginacion';
import { FormError, parseId, str } from '../common/validators';
import { ElementoPlaneado, ProgramaPlaneado } from '../entities';


@Controller('admin/elementos-planeados')
export class ElementosPlaneadosController extends CrudController {
  slug = 'elementos-planeados';
  title = 'Elementos planeados';
  singular = 'elemento planeado';
  columns = [
    { key: 'programa', label: 'Programa' },
    { key: 'orden', label: '#' },
    { key: 'codigo', label: 'Código' },
    { key: 'tipo', label: 'Tipo' },
    { key: 'valorBase', label: 'Valor base' },
    { key: 'segunda', label: '2ª mitad' },
  ];
  constructor(
    @InjectRepository(ElementoPlaneado) private repo: Repository<ElementoPlaneado>,
    @InjectRepository(ProgramaPlaneado) private programas: Repository<ProgramaPlaneado>,
  ) { super(); }

  async rows(l: ListaQuery) {
    const qb = this.repo.createQueryBuilder('e')
      .leftJoinAndSelect('e.programaPlaneado', 'prog').leftJoinAndSelect('prog.patinadora', 'patinadora').leftJoinAndSelect('prog.temporada', 'temporada')
      .orderBy('e.programaPlaneadoId', 'ASC').addOrderBy('e.orden', 'ASC');
    const { rows, total } = await consultarPagina(
      aplicarBusqueda(qb, ['e.codigo', 'e.tipo', 'patinadora.nombre', 'patinadora.apellido', 'temporada.nombre', 'prog.tipoPrograma'], l.q), l);
    return {
      total, rows: rows.map((x) => ({
        id: x.id, orden: x.orden, codigo: x.codigo, tipo: x.tipo, valorBase: x.valorBase.toFixed(2),
        segunda: x.segundaMitad ? 'Sí' : 'No',
        programa: `${x.programaPlaneado.patinadora.apellido} · ${x.programaPlaneado.temporada.nombre} · ${x.programaPlaneado.tipoPrograma}`,
      })),
    };
  }
  find(id: number) {
    return this.repo.findOne({ where: { id }, relations: { programaPlaneado: { patinadora: true } } });
  }
  remove(id: number) { return this.repo.delete(id).then(() => undefined); }

  async fields(e: any, b: any): Promise<Field[]> {
    const patId = b?.patinadoraId ?? e?.programaPlaneado?.patinadoraId ?? '';
    return [
      // Cascada de 3 niveles: País -> Patinadora -> Programa planeado
      { name: 'pais', label: 'País', type: 'select', helper: true, required: true,
        value: b?.pais ?? e?.programaPlaneado?.patinadora?.pais ?? '',
        options: Object.entries(PAISES).map(([value, label]) => ({ value, label })) },
      { name: 'patinadoraId', label: 'Patinadora', type: 'select', helper: true, required: true, value: patId,
        dependsOn: 'pais', url: '/admin/api/patinadoras', param: 'pais' },
      { name: 'programaPlaneadoId', label: 'Programa planeado', type: 'select', required: true,
        value: this.v(e, b, 'programaPlaneadoId'),
        dependsOn: 'patinadoraId', url: '/admin/api/programas-planeados', param: 'patinadoraId' },
      { name: 'orden', label: 'Orden en el programa', type: 'number', required: true, value: this.v(e, b, 'orden') },
      { name: 'codigo', label: 'Código del elemento', type: 'text', required: true, value: this.v(e, b, 'codigo'),
        hint: 'Ej.: 3Lz+3T, 2A, FCSp4, StSq3, CCoSp4V, ChSq1. El tipo y el valor base los calcula el servidor (ISU Communication 2786).' },
      { name: 'segundaMitad', label: 'Segunda mitad (bonus ×1.1 al valor base del salto; corto: solo el último salto, libre: los tres últimos)', type: 'checkbox',
        value: b ? b.segundaMitad === 'on' : (e?.segundaMitad ?? false) },
    ];
  }

  async save(id: number | null, body: any) {
    const errors: Record<string, string> = {};
    const progId = parseId(body.programaPlaneadoId);
    const prog = progId ? await this.programas.findOneBy({ id: progId }) : null;
    if (!prog) errors.programaPlaneadoId = 'Seleccione un programa planeado.';

    // Validación de dato sensible para el estimador: el valor base NUNCA se acepta del cliente.
    const codigo = str(body.codigo);
    const info = resolverElemento(codigo);
    if (!info) errors.codigo = 'Código de elemento no reconocido en el catálogo ISU (Communication 2786).';
    // Reglas de la Communication 2786: quíntuples (no en corto; solo individuales en libre).
    if (info && prog && !errors.codigo) {
      const regla = reglasElemento(codigo, prog.tipoPrograma);
      if (regla) errors.codigo = regla;
    }

    const orden = Number(str(body.orden));
    if (!Number.isInteger(orden) || orden < 1 || orden > 12) errors.orden = 'El orden debe ser un entero entre 1 y 12.';
    const segunda = body.segundaMitad === 'on';
    if (segunda && info && info.tipo !== 'Salto') errors.segundaMitad = 'El bonus de segunda mitad solo aplica a saltos.';

    if (prog && !errors.orden) {
      const max = MAX_ELEMENTOS[prog.tipoPrograma as 'Corto' | 'Libre'];
      if (orden > max) errors.orden = `El programa ${prog.tipoPrograma.toLowerCase()} admite como máximo ${max} elementos.`;
      const dup = await this.repo.findOneBy({ programaPlaneadoId: prog.id, orden });
      if (dup && dup.id !== id) errors.orden = 'Ya existe un elemento con ese orden en el programa.';
    }
    // Estructura del programa (Mujeres Senior 2026/27, ISU TPH): se bloquea solo lo que el elemento NUEVO introduce,
    // para no impedir editar planes que ya tuvieran incumplimientos anteriores.
    if (info && prog && !errors.codigo) {
      const otros = (await this.repo.find({ where: { programaPlaneadoId: prog.id } })).filter((o) => o.id !== id);
      const antes = analizarPrograma(prog.tipoPrograma, otros).errores;
      const nuevos = analizarPrograma(prog.tipoPrograma, [...otros, { codigo, tipo: info.tipo, orden, segundaMitad: segunda }]).errores.filter((e) => !antes.includes(e));
      if (nuevos.length) { if (/bonus/i.test(nuevos[0])) errors.segundaMitad = nuevos[0]; else errors.codigo = nuevos[0]; }
    }
    if (Object.keys(errors).length) throw new FormError(errors);
    await this.repo.save({
      id: id ?? undefined, programaPlaneadoId: prog!.id, orden, codigo,
      tipo: info!.tipo, valorBase: info!.base, segundaMitad: segunda,
    });
  }
}

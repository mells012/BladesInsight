import { Controller } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PAISES, TIPOS_PROGRAMA } from '../common/catalogos';
import { CrudController, Field } from '../common/crud.controller';
import { aplicarBusqueda, consultarPagina, ListaQuery } from '../common/paginacion';
import { FormError, parseId, str } from '../common/validators';
import { ElementoPlaneado, Patinadora, ProgramaPlaneado, Temporada } from '../entities';

@Controller('admin/programas-planeados')
export class ProgramasPlaneadosController extends CrudController {
  slug = 'programas-planeados';
  title = 'Programas planeados';
  singular = 'programa planeado';
  columns = [
    { key: 'patinadora', label: 'Patinadora' },
    { key: 'temporada', label: 'Temporada' },
    { key: 'tipoPrograma', label: 'Segmento' },
    { key: 'elementos', label: 'Elementos' },
  ];
  constructor(
    @InjectRepository(ProgramaPlaneado) private repo: Repository<ProgramaPlaneado>,
    @InjectRepository(Patinadora) private patinadoras: Repository<Patinadora>,
    @InjectRepository(Temporada) private temporadas: Repository<Temporada>,
  ) { super(); }

  async rows(l: ListaQuery) {
    const qb = this.repo.createQueryBuilder('pp')
      .leftJoinAndSelect('pp.patinadora', 'patinadora').leftJoinAndSelect('pp.temporada', 'temporada').orderBy('pp.id', 'DESC');
    const { rows, total } = await consultarPagina(
      aplicarBusqueda(qb, ['patinadora.nombre', 'patinadora.apellido', 'temporada.nombre', 'pp.tipoPrograma'], l.q), l);
    // Conteo de elementos solo de los programas de esta página.
    const ids = rows.map((r) => r.id);
    const counts = ids.length
      ? await this.repo.manager.createQueryBuilder().select('e.programaPlaneadoId', 'id').addSelect('COUNT(*)', 'n')
        .from(ElementoPlaneado, 'e').where('e.programaPlaneadoId IN (:...ids)', { ids }).groupBy('e.programaPlaneadoId').getRawMany()
      : [];
    const byId = new Map<number, number>(counts.map((c: any) => [Number(c.id), Number(c.n)]));
    return {
      total, rows: rows.map((p) => ({
        id: p.id, patinadora: `${p.patinadora.apellido}, ${p.patinadora.nombre}`, temporada: p.temporada.nombre,
        tipoPrograma: p.tipoPrograma, elementos: byId.get(p.id) ?? 0,
      })),
    };
  }
  find(id: number) { return this.repo.findOne({ where: { id }, relations: { patinadora: true } }); }
  remove(id: number) { return this.repo.delete(id).then(() => undefined); }

  async fields(e: any, b: any): Promise<Field[]> {
    const ts = await this.temporadas.find({ order: { fechaInicio: 'DESC' } });
    return [
      // Cascada: País -> Patinadora
      { name: 'pais', label: 'País', type: 'select', helper: true, required: true,
        value: b?.pais ?? e?.patinadora?.pais ?? '',
        options: Object.entries(PAISES).map(([value, label]) => ({ value, label })) },
      { name: 'patinadoraId', label: 'Patinadora', type: 'select', required: true,
        value: this.v(e, b, 'patinadoraId'), dependsOn: 'pais', url: '/admin/api/patinadoras', param: 'pais' },
      { name: 'temporadaId', label: 'Temporada', type: 'select', required: true, value: this.v(e, b, 'temporadaId'),
        options: ts.map((t) => ({ value: t.id, label: t.nombre })) },
      { name: 'tipoPrograma', label: 'Segmento', type: 'select', required: true, value: this.v(e, b, 'tipoPrograma'),
        options: TIPOS_PROGRAMA.map((t) => ({ value: t, label: t })) },
    ];
  }

  async save(id: number | null, body: any) {
    const errors: Record<string, string> = {};
    const patinadoraId = parseId(body.patinadoraId);
    const temporadaId = parseId(body.temporadaId);
    const pat = patinadoraId ? await this.patinadoras.findOneBy({ id: patinadoraId }) : null;
    const temp = temporadaId ? await this.temporadas.findOneBy({ id: temporadaId }) : null;
    if (!pat) errors.patinadoraId = 'Seleccione una patinadora.';
    if (pat && body.pais && pat.pais !== String(body.pais)) errors.patinadoraId = 'La patinadora no pertenece al país elegido.';
    if (!temp) errors.temporadaId = 'Seleccione una temporada.';
    const tipo = str(body.tipoPrograma);
    if (!TIPOS_PROGRAMA.includes(tipo)) errors.tipoPrograma = 'Segmento inválido.';
    if (pat && temp && !errors.tipoPrograma) {
      const dup = await this.repo.findOneBy({ patinadoraId: pat.id, temporadaId: temp.id, tipoPrograma: tipo });
      if (dup && dup.id !== id) errors.tipoPrograma = 'Ya existe ese programa planeado para la patinadora en la temporada.';
    }
    if (Object.keys(errors).length) throw new FormError(errors);
    await this.repo.save({ id: id ?? undefined, patinadoraId: pat!.id, temporadaId: temp!.id, tipoPrograma: tipo });
  }
}

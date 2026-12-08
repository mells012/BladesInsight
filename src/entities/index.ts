import {
  Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, PrimaryGeneratedColumn, Unique,
} from 'typeorm';

const num = { to: (v?: number) => v, from: (v: string | number) => (v == null ? v : Number(v)) };

@Entity('usuarios')
export class Usuario {
  @PrimaryGeneratedColumn() id: number;
  @Column({ length: 150, unique: true }) email: string;
  @Column({ name: 'password_hash', length: 100 }) passwordHash: string;
  @Column({ length: 100 }) nombre: string;
  @Column({ length: 20, default: 'Aficionado' }) rol: 'Admin' | 'Aficionado';
}

/** Sesión activa (jti del JWT): permite revocar el acceso al cerrar sesión. */
@Entity('sesiones')
export class Sesion {
  @PrimaryColumn({ length: 36 }) id: string;
  @Column({ name: 'usuario_id' }) usuarioId: number;
  @Column('bigint', { transformer: num }) expira: number; // epoch ms
}

/** Intentos fallidos de login por clave (IP): persistente, válido con varias instancias. */
@Entity('login_intentos')
export class IntentoLogin {
  @PrimaryColumn({ length: 80 }) clave: string;
  @Column() n: number;
  @Column('bigint', { transformer: num }) hasta: number; // epoch ms
}

@Entity('temporadas')
export class Temporada {
  @PrimaryGeneratedColumn() id: number;
  @Column({ length: 7, unique: true }) nombre: string; // 2026/27
  @Column({ type: 'date', name: 'fecha_inicio' }) fechaInicio: string;
  @Column({ type: 'date', name: 'fecha_fin' }) fechaFin: string;
}

@Entity('competencias')
export class Competencia {
  @PrimaryGeneratedColumn() id: number;
  @Column({ length: 150 }) nombre: string;
  @Column({ length: 30 }) tipo: string;
  @Column({ length: 120 }) sede: string;
  @Column({ type: 'date', name: 'fecha_inicio' }) fechaInicio: string;
  @Column({ type: 'date', name: 'fecha_fin' }) fechaFin: string;
  @ManyToOne(() => Temporada) @JoinColumn({ name: 'temporada_id' }) temporada: Temporada;
  @Column({ name: 'temporada_id' }) temporadaId: number;
}

@Entity('patinadoras')
export class Patinadora {
  @PrimaryGeneratedColumn() id: number;
  @Column({ length: 60 }) nombre: string;
  @Column({ length: 60 }) apellido: string;
  @Column({ length: 3 }) pais: string;
  @Column({ type: 'date', name: 'fecha_nacimiento' }) fechaNacimiento: string;
  /** Dato sensible: identificador único con el que el proceso de carga enlaza resultados. */
  @Column({ name: 'isu_id', length: 10, unique: true }) isuId: string;
  @Column({ default: true }) activa: boolean;
}

@Entity('inscripciones')
@Unique(['competenciaId', 'patinadoraId'])
export class Inscripcion {
  @PrimaryGeneratedColumn() id: number;
  @ManyToOne(() => Competencia) @JoinColumn({ name: 'competencia_id' }) competencia: Competencia;
  @Column({ name: 'competencia_id' }) competenciaId: number;
  @ManyToOne(() => Patinadora) @JoinColumn({ name: 'patinadora_id' }) patinadora: Patinadora;
  @Column({ name: 'patinadora_id' }) patinadoraId: number;
}

@Entity('programas_planeados')
@Unique(['patinadoraId', 'temporadaId', 'tipoPrograma'])
export class ProgramaPlaneado {
  @PrimaryGeneratedColumn() id: number;
  @ManyToOne(() => Patinadora) @JoinColumn({ name: 'patinadora_id' }) patinadora: Patinadora;
  @Column({ name: 'patinadora_id' }) patinadoraId: number;
  @ManyToOne(() => Temporada) @JoinColumn({ name: 'temporada_id' }) temporada: Temporada;
  @Column({ name: 'temporada_id' }) temporadaId: number;
  @Column({ name: 'tipo_programa', length: 10 }) tipoPrograma: string; // Corto | Libre
}

@Entity('elementos_planeados')
@Unique(['programaPlaneadoId', 'orden'])
export class ElementoPlaneado {
  @PrimaryGeneratedColumn() id: number;
  @ManyToOne(() => ProgramaPlaneado, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'programa_planeado_id' }) programaPlaneado: ProgramaPlaneado;
  @Column({ name: 'programa_planeado_id' }) programaPlaneadoId: number;
  @Column() orden: number;
  @Column({ length: 30 }) codigo: string;
  @Column({ length: 30 }) tipo: string; // Salto | Giro | SecuenciaPasos | SecuenciaCoreografica
  @Column('decimal', { name: 'valor_base', precision: 5, scale: 2, transformer: num }) valorBase: number;
  @Column({ name: 'segunda_mitad', default: false }) segundaMitad: boolean;
}

/** Resultado histórico de una patinadora en un segmento: base de datos real del estimador y del análisis de brecha. */
@Entity('resultados')
@Unique(['competenciaId', 'patinadoraId', 'tipoPrograma'])
export class Resultado {
  @PrimaryGeneratedColumn() id: number;
  @ManyToOne(() => Competencia) @JoinColumn({ name: 'competencia_id' }) competencia: Competencia;
  @Column({ name: 'competencia_id' }) competenciaId: number;
  @ManyToOne(() => Patinadora) @JoinColumn({ name: 'patinadora_id' }) patinadora: Patinadora;
  @Column({ name: 'patinadora_id' }) patinadoraId: number;
  @Column({ name: 'tipo_programa', length: 10 }) tipoPrograma: string; // Corto | Libre
  @Column('decimal', { precision: 6, scale: 2, transformer: num }) tes: number;
  @Column('decimal', { precision: 6, scale: 2, transformer: num }) pcs: number;
  @Column('decimal', { precision: 5, scale: 2, default: 0, transformer: num }) deducciones: number;
  /** Calculado en el servidor: TES + PCS − deducciones. Nunca se acepta del cliente. */
  @Column('decimal', { precision: 6, scale: 2, transformer: num }) total: number;
}

export const ALL_ENTITIES = [
  Usuario, Temporada, Competencia, Patinadora, Inscripcion, ProgramaPlaneado, ElementoPlaneado, Resultado, Sesion, IntentoLogin,
];

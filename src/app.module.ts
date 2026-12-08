import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminGuard, AuthController, SeedService } from './auth/auth';
import { CsrfGuard } from './auth/csrf';
import { dbConfig } from './database';
import { ALL_ENTITIES } from './entities';
import { ApiController, DashboardController } from './admin/misc.controllers';
import { TemporadasController } from './admin/temporadas.controller';
import { CompetenciasController } from './admin/competencias.controller';
import { PatinadorasController } from './admin/patinadoras.controller';
import { InscripcionesController } from './admin/inscripciones.controller';
import { ProgramasPlaneadosController } from './admin/programas-planeados.controller';
import { ElementosPlaneadosController } from './admin/elementos-planeados.controller';
import { ResultadosController } from './admin/resultados.controller';
import { SimuladorController } from './simulador/simulador.controller';

@Module({
  imports: [TypeOrmModule.forRoot(dbConfig()), TypeOrmModule.forFeature(ALL_ENTITIES)],
  controllers: [
    AuthController, DashboardController, ApiController,
    TemporadasController, CompetenciasController, PatinadorasController,
    InscripcionesController, ProgramasPlaneadosController, ElementosPlaneadosController,
    ResultadosController, SimuladorController,
  ],
  // Orden: primero autenticación, luego CSRF.
  providers: [SeedService, { provide: APP_GUARD, useClass: AdminGuard }, { provide: APP_GUARD, useClass: CsrfGuard }],
})
export class AppModule {}

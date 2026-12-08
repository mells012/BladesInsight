import { BadRequestException, Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import { calcularPrograma, catalogoAgrupado, EntradaInvalida } from '../common/simulador';

/** Simulador público (sin cuenta). No lee ni escribe en la base de datos. El POST sigue exigiendo CSRF. */
@Controller('simulador')
export class SimuladorController {
  @Get()
  pagina(@Res() res: any) { res.render('simulador', { layout: false }); }

  @Get('catalogo')
  catalogo() { return catalogoAgrupado(); }

  @Post('calcular')
  @HttpCode(200)
  calcular(@Body() body: any) {
    try {
      return calcularPrograma(body?.tipoPrograma, body?.elementos);
    } catch (e) {
      if (e instanceof EntradaInvalida) throw new BadRequestException(e.message);
      throw e;
    }
  }
}

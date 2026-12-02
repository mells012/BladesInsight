import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import hbs from 'hbs';
import { join } from 'path';
import { AppModule } from './app.module';
import { PROD } from './auth/config';
import { csrfMiddleware } from './auth/csrf';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: {
      // Sin JS/estilos en línea: todo viene de 'self'. upgrade-insecure-requests solo en producción (https).
      directives: { 'default-src': ["'self'"], 'script-src': ["'self'"], 'style-src': ["'self'"], 'form-action': ["'self'"],
        'frame-ancestors': ["'none'"], 'upgrade-insecure-requests': PROD ? [] : null },
    },
  }));
  app.use(cookieParser());
  app.use(csrfMiddleware);
  app.useStaticAssets(join(__dirname, '..', 'public'));
  app.setBaseViewsDir(join(__dirname, '..', 'views'));
  app.setViewEngine('hbs');
  hbs.registerHelper('eq', (a: unknown, b: unknown) => a === b);
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`BladesInsight Admin en http://localhost:${port}`);
}
bootstrap();

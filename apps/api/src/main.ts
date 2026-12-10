// Must stay the first import: Sentry patches modules as they load.
import './instrument';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Behind the host nginx / Render's proxy: take the client IP from X-Forwarded-For
  // (the rate limiter keys on it). One hop only, so clients can't spoof it.
  app.set('trust proxy', 1);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  const port = process.env.PORT || 4700;
  await app.listen(port);
  console.log(`API running on port ${port}`);
}
bootstrap();

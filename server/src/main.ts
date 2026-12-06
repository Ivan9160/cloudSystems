import "reflect-metadata";
import "dotenv/config";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import helmet from "helmet";
import { AppModule } from "./app.module.js";
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

async function bootstrap() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters");
  }

  const certDir = resolve(process.cwd(), '../certs');

  const app = await NestFactory.create(AppModule, {
    httpsOptions: {
      key: readFileSync(resolve(certDir, 'localhost-key.pem')),
      cert: readFileSync(resolve(certDir, 'localhost.pem'))
    }
  });
  app.use(helmet());
  app.getHttpAdapter().getInstance().set("trust proxy", 1);
  app.setGlobalPrefix(process.env.API_PREFIX ?? "api");
  app.enableCors({
    origin: (process.env.WEB_ORIGIN ?? "https://localhost:5173").split(",").map((value) => value.trim()),
    methods: ["GET", "POST", "PUT", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["Content-Length"]
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  await app.listen(Number(process.env.PORT ?? 3000), "127.0.0.1");
}

bootstrap();

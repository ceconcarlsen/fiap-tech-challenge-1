import { execSync } from 'node:child_process';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { setupApp } from '../../src/app.setup';
import { PrismaService } from '../../src/shared/infrastructure/database/prisma.service';

export const ADMIN = { email: 'admin@test.com', password: 'Secret@123' };

export interface TestContext {
  app: INestApplication;
  prisma: PrismaService;
  http: () => ReturnType<typeof request>;
  token: () => Promise<string>;
  close: () => Promise<void>;
}

/**
 * Starts a disposable PostgreSQL container, applies the real migrations and boots the
 * whole Nest application with the same HTTP pipeline used in production.
 */
export async function startTestApp(): Promise<TestContext> {
  const container: StartedPostgreSqlContainer = await new PostgreSqlContainer('postgres:17-alpine')
    .withDatabase('oficina_test')
    .start();

  const databaseUrl = `${container.getConnectionUri()}?schema=public`;
  process.env.DATABASE_URL = databaseUrl;
  process.env.JWT_SECRET = 'integration-test-secret';
  process.env.JWT_EXPIRES_IN = '5m';
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: 'ignore',
  });

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  setupApp(app);
  await app.init();

  const prisma = app.get(PrismaService);
  await prisma.root.user.create({
    data: {
      name: 'Admin',
      email: ADMIN.email,
      passwordHash: await bcrypt.hash(ADMIN.password, 10),
    },
  });

  const http = () => request(app.getHttpServer());
  let cachedToken: string | undefined;
  const token = async (): Promise<string> => {
    if (!cachedToken) {
      const res = await http().post('/api/auth/login').send(ADMIN).expect(200);
      cachedToken = res.body.accessToken as string;
    }
    return cachedToken;
  };

  return {
    app,
    prisma,
    http,
    token,
    close: async () => {
      await app.close();
      await container.stop();
    },
  };
}

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { DomainExceptionFilter } from './shared/infrastructure/http/domain-exception.filter';

/**
 * HTTP pipeline shared by the real application (main.ts) and the integration tests,
 * so both run with exactly the same configuration.
 */
export function setupApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new DomainExceptionFilter());

  const config = new DocumentBuilder()
    .setTitle('Auto Repair Shop API')
    .setDescription(
      'MVP of the Integrated Service Management System for an auto repair shop. ' +
        'Routes under /api/admin/** require a JWT (get one at POST /api/auth/login). ' +
        'Routes under /api/public/** are used by customers to track their service order.',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);
}

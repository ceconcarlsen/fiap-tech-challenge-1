import { Global, Module } from '@nestjs/common';
import { EventPublisher } from '../application/event-publisher';
import { TransactionManager } from '../application/transaction-manager';
import { PrismaTransactionManager } from './database/prisma-transaction-manager';
import { PrismaService } from './database/prisma.service';
import { LoggingEventPublisher } from './events/logging-event-publisher';
import { HealthController } from './http/health.controller';

@Global()
@Module({
  controllers: [HealthController],
  providers: [
    PrismaService,
    { provide: TransactionManager, useClass: PrismaTransactionManager },
    { provide: EventPublisher, useClass: LoggingEventPublisher },
  ],
  exports: [PrismaService, TransactionManager, EventPublisher],
})
export class SharedModule {}

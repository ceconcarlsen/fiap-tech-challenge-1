import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

/**
 * Prisma client plus an ambient transaction context.
 *
 * Repositories always use `prisma.client`: inside `runInTransaction` it resolves to the
 * transaction client, so every repository call made by a use case joins the same transaction
 * without the domain or application layers knowing about Prisma.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly transactionContext = new AsyncLocalStorage<Prisma.TransactionClient>();

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  get client(): Prisma.TransactionClient {
    return this.transactionContext.getStore() ?? this;
  }

  runInTransaction<T>(work: () => Promise<T>): Promise<T> {
    if (this.transactionContext.getStore()) {
      return work(); // already inside a transaction: join it
    }
    return this.$transaction((tx) => this.transactionContext.run(tx, work));
  }
}

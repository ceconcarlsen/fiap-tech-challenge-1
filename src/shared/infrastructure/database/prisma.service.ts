import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

/**
 * Owns the Prisma client and an ambient transaction context.
 *
 * Repositories always use `prisma.client`: inside `runInTransaction` it resolves to the
 * transaction client, so every repository call made by a use case joins the same transaction
 * without the domain or application layers knowing about Prisma.
 *
 * Composition (instead of `extends PrismaClient`) is intentional: PrismaClient returns a
 * proxy from its constructor, which breaks getters declared on subclasses.
 */
@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  readonly root = new PrismaClient();
  private readonly transactionContext = new AsyncLocalStorage<Prisma.TransactionClient>();

  async onModuleInit(): Promise<void> {
    await this.root.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.root.$disconnect();
  }

  get client(): Prisma.TransactionClient {
    return this.transactionContext.getStore() ?? this.root;
  }

  runInTransaction<T>(work: () => Promise<T>): Promise<T> {
    if (this.transactionContext.getStore()) {
      return work(); // already inside a transaction: join it
    }
    return this.root.$transaction((tx) => this.transactionContext.run(tx, work));
  }
}

import { Prisma } from '@prisma/client';
import { ConflictError } from '../../domain/errors';

/**
 * Translates database constraint violations into domain conflicts.
 * P2002 = unique constraint, P2003 = foreign key constraint.
 */
export async function withConstraintTranslation<T>(
  operation: () => Promise<T>,
  messages: { unique?: string; foreignKey?: string },
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002' && messages.unique) {
        throw new ConflictError(messages.unique);
      }
      if (error.code === 'P2003' && messages.foreignKey) {
        throw new ConflictError(messages.foreignKey);
      }
    }
    throw error;
  }
}

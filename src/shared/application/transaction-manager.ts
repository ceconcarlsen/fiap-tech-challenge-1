/**
 * Port for transactional boundaries. Use cases wrap their work in `run` so that every
 * repository call inside it is committed or rolled back atomically.
 */
export abstract class TransactionManager {
  abstract run<T>(work: () => Promise<T>): Promise<T>;
}

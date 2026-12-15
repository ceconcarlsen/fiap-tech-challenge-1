import { Part } from './part';
import { RepairService } from './repair-service';

export abstract class RepairServiceRepository {
  abstract save(service: RepairService): Promise<void>;
  abstract findById(id: string): Promise<RepairService | null>;
  abstract findByName(name: string): Promise<RepairService | null>;
  abstract list(filter?: { onlyActive?: boolean }): Promise<RepairService[]>;
  abstract delete(id: string): Promise<void>;
}

export abstract class PartRepository {
  /**
   * Persists the part using optimistic locking: throws ConflictError when the stored
   * version differs from `part.version` (someone else changed the stock meanwhile).
   */
  abstract save(part: Part): Promise<void>;
  abstract findById(id: string): Promise<Part | null>;
  abstract findBySku(sku: string): Promise<Part | null>;
  abstract list(filter?: { belowMinimum?: boolean }): Promise<Part[]>;
  abstract delete(id: string): Promise<void>;
}

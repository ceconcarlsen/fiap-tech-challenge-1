import { ConflictError } from '../../../shared/domain/errors';
import { Part } from '../domain/part';
import { RepairService } from '../domain/repair-service';
import { PartRepository, RepairServiceRepository } from '../domain/repositories';

export class InMemoryRepairServiceRepository extends RepairServiceRepository {
  readonly items = new Map<string, RepairService>();

  async save(service: RepairService): Promise<void> {
    this.items.set(service.id, service);
  }
  async findById(id: string): Promise<RepairService | null> {
    return this.items.get(id) ?? null;
  }
  async findByName(name: string): Promise<RepairService | null> {
    return (
      [...this.items.values()].find((s) => s.name.toLowerCase() === name.toLowerCase()) ?? null
    );
  }
  async list(filter?: { onlyActive?: boolean }): Promise<RepairService[]> {
    return [...this.items.values()].filter((s) => !filter?.onlyActive || s.active);
  }
  async delete(id: string): Promise<void> {
    this.items.delete(id);
  }
}

/** Simulates optimistic locking the same way the Prisma adapter does. */
export class InMemoryPartRepository extends PartRepository {
  private readonly rows = new Map<string, { part: Part; version: number }>();

  async save(part: Part): Promise<void> {
    const stored = this.rows.get(part.id);
    if (stored && stored.version !== part.version) {
      throw new ConflictError(`Part ${part.sku} was modified by another operation`);
    }
    const version = stored ? part.version + 1 : part.version;
    if (stored) {
      part.markPersisted(version);
    }
    this.rows.set(part.id, { part: this.copy(part), version });
  }
  async findById(id: string): Promise<Part | null> {
    const row = this.rows.get(id);
    return row ? this.copy(row.part, row.version) : null;
  }
  async findBySku(sku: string): Promise<Part | null> {
    const row = [...this.rows.values()].find((r) => r.part.sku === sku);
    return row ? this.copy(row.part, row.version) : null;
  }
  async list(filter?: { belowMinimum?: boolean }): Promise<Part[]> {
    return [...this.rows.values()]
      .map((r) => this.copy(r.part, r.version))
      .filter((p) => !filter?.belowMinimum || p.isBelowMinimum);
  }
  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }

  private copy(part: Part, version = part.version): Part {
    return Part.restore({
      id: part.id,
      sku: part.sku,
      name: part.name,
      type: part.type,
      price: part.price,
      stockQuantity: part.stockQuantity,
      minimumStock: part.minimumStock,
      version,
    });
  }
}

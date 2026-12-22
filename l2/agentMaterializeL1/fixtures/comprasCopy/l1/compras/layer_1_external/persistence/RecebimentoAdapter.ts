/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/RecebimentoAdapter.ts" enhancement="_blank"/>
import type { RecebimentoPort } from '/_102047_/l1/compras/layer_2_application/ports/RecebimentoPort.js';
import type { Recebimento } from '/_102047_/l1/compras/layer_3_domain/entities/Recebimento.js';
import type { ITableRepository } from '/_102034_/l1/server/layer_1_external/data/moduleDataRuntime.js';
import { type RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import { tableDefinition } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/persistence/RecebimentoTable.js';

export class RecebimentoAdapter implements RecebimentoPort {
  readonly table = tableDefinition;

  constructor(private readonly repo: ITableRepository<Recebimento>, private readonly ctx: RequestContext) {}

  async create(record: { dataRecebimento: string; details: { quantidadeRecebida: number }; pedidoCompraId: string }): Promise<Recebimento> {
    const created: Recebimento = {
      id: crypto.randomUUID(),
      version: 1,
      dataRecebimento: record.dataRecebimento,
      details: { quantidadeRecebida: record.details.quantidadeRecebida },
      pedidoCompraId: record.pedidoCompraId,
    };
    await this.repo.insert({ record: created });
    return created;
  }

  async read_byId(id: string): Promise<Recebimento | null> {
    return this.repo.findOne({ where: { id } });
  }

  async listByForeignKey(field: "pedidoCompraId", value: string): Promise<Recebimento[]> {
    return this.repo.findMany({ where: { [field]: value } });
  }

  async locate_byColumn(where: { id?: string; pedidoCompraId?: string; dataRecebimento?: string }, orderBy?: { field: "id" | "pedidoCompraId" | "dataRecebimento"; direction: "asc" | "desc" }, limit?: number, offset?: number): Promise<{ items: Recebimento[]; pageSize: number }> {
    const pageSize = Math.min(limit ?? 20, 200);
    const items = await this.repo.findMany({ where, orderBy, limit: pageSize, offset });
    return { items, pageSize };
  }

  private tablePatch(existing: Recebimento, patch: { [key: string]: unknown }): Partial<Recebimento> {
    const mergeObject = (storedValue: unknown, brought: { [key: string]: unknown }): { [key: string]: unknown } => {
      const stored = storedValue && typeof storedValue === 'object' && !Array.isArray(storedValue)
        ? { ...(storedValue as { [key: string]: unknown }) }
        : {};
      for (const key of Object.keys(brought)) {
        const value = brought[key];
        if (value === undefined) continue;
        if (value === null) { delete stored[key]; continue; }
        if (Array.isArray(value) || typeof value !== 'object') { stored[key] = value; continue; }
        stored[key] = mergeObject(stored[key], value as { [key: string]: unknown });
      }
      return stored;
    };
    const source = patch as { [key: string]: unknown };
    const storedRecord = existing as unknown as { [key: string]: unknown };
    const next: { [key: string]: unknown } = {};
    for (const key of Object.keys(source)) {
      if (key === 'details') continue;
      const value = source[key];
      if (value !== undefined) next[key] = value;
    }
    if (Object.prototype.hasOwnProperty.call(source, 'details') && source.details !== undefined) {
      if (source.details === null) next.details = null;
      else if (source.details && typeof source.details === 'object' && !Array.isArray(source.details)) {
        next.details = mergeObject(storedRecord.details, source.details as { [key: string]: unknown });
      }
    }
    // The joined patch is complete for repo.update. The port patch carries null, which Partial<Record> rejects; the cast is this boundary, not any.
    return next as Partial<Recebimento>;
  }

}

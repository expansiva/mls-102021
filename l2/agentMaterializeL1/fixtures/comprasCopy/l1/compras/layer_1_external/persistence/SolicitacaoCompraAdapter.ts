/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/SolicitacaoCompraAdapter.ts" enhancement="_blank"/>
import type { SolicitacaoCompraPort } from '/_102047_/l1/compras/layer_2_application/ports/SolicitacaoCompraPort.js';
import type { Produto } from '/_102047_/l1/compras/layer_3_domain/entities/Produto.js';
import type { SolicitacaoCompra } from '/_102047_/l1/compras/layer_3_domain/entities/SolicitacaoCompra.js';
import type { ITableRepository } from '/_102034_/l1/server/layer_1_external/data/moduleDataRuntime.js';
import { AppError, type RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import type { MdmEntityReadResult } from '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js';
import { tableDefinition } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/persistence/SolicitacaoCompraTable.js';

export class SolicitacaoCompraAdapter implements SolicitacaoCompraPort {
  readonly table = tableDefinition;

  constructor(private readonly repo: ITableRepository<SolicitacaoCompra>, private readonly ctx: RequestContext) {}

  private fromMdmProduto(read: MdmEntityReadResult): Produto {
    const flat = read.details;
    const identification_name = this.mdmKey(flat, 'name');
    const product_sku = this.mdmKey(flat, 'sku');
    const product_unitOfMeasure = this.mdmKey(flat, 'unitOfMeasure');
    const product_isInventoried = this.mdmKey(flat, 'isInventoried');
    return {
      id: read.mdmId,
      version: read.version,
      details: {
        identification: {
          name: typeof identification_name === 'string' ? identification_name : this.missing('name'),
        },
        product: {
          ...(typeof product_sku === 'string' ? { sku: product_sku } : {}),
          ...(typeof product_unitOfMeasure === 'string' ? { unitOfMeasure: product_unitOfMeasure } : {}),
          ...(typeof product_isInventoried === 'boolean' ? { isInventoried: product_isInventoried } : {}),
        },
      },
    };
  }

  private hasRoleProduto(read: MdmEntityReadResult): boolean {
    const tags = [...(read.details.tags ?? []), ...(read.index.tags ?? [])];
    return tags.includes('compras.Produto');
  }
  private assertRoleProduto(read: MdmEntityReadResult): void {
    if (!this.hasRoleProduto(read)) throw new AppError('NOT_FOUND', 'the record does not carry the role tag', 404);
  }

  private mdmKey(details: MdmEntityReadResult['details'], key: string): unknown {
    return (details as { [key: string]: unknown })[key];
  }
  private mdmBlock(value: unknown): { [key: string]: unknown } {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return value as { [key: string]: unknown };
  }
  private missing(key: string): never {
    throw new AppError('MDM_RECORD_SHAPE', `the mdm record has no ${key}`, 500);
  }

  async read_byId(id: string): Promise<SolicitacaoCompra | null> {
    return this.repo.findOne({ where: { id } });
  }

  async locate_byColumn(where: { id?: string; numero?: string; status?: "rascunho" | "aguardandoAutorizacao" | "autorizada" | "rejeitada"; produtoId?: string; opcaoEscolhidaId?: string; dataNecessaria?: string }, orderBy?: { field: "id" | "numero" | "status" | "produtoId" | "opcaoEscolhidaId" | "dataNecessaria"; direction: "asc" | "desc" }, limit?: number, offset?: number): Promise<{ items: SolicitacaoCompra[]; pageSize: number }> {
    const pageSize = Math.min(limit ?? 20, 200);
    const rows = await this.repo.findMany({ where, orderBy, limit: pageSize, offset });
    return {
      items: rows.map(row => ({
        ...row,
        opcaoEscolhidaId: row.opcaoEscolhidaId ?? undefined,
        details: {
          ...row.details,
          motivoRejeicao: row.details.motivoRejeicao ?? undefined
        }
      })),
      pageSize
    };
  }

  async count(where: { id?: string; numero?: string; status?: "rascunho" | "aguardandoAutorizacao" | "autorizada" | "rejeitada"; produtoId?: string; opcaoEscolhidaId?: string; dataNecessaria?: string }): Promise<number> {
    return this.repo.count({ where });
  }

  async listByForeignKey(field: "produtoId" | "opcaoEscolhidaId", value: string): Promise<SolicitacaoCompra[]> {
    return this.repo.findMany({ where: { [field]: value } });
  }

  async create(record: { dataNecessaria: string; details: { justificativa: string; motivoRejeicao?: string; quantidade: number }; numero: string; opcaoEscolhidaId?: string; produtoId: string; status: "rascunho" | "aguardandoAutorizacao" | "autorizada" | "rejeitada" }): Promise<SolicitacaoCompra> {
    const row: SolicitacaoCompra = { ...record, id: crypto.randomUUID(), version: 1 };
    await this.repo.insert({ record: row });
    return row;
  }

  async update(id: string, expectedVersion: number, patch: { dataNecessaria?: string; details?: { justificativa?: string; motivoRejeicao?: string | null; quantidade?: number }; numero?: string; opcaoEscolhidaId?: string | null; produtoId?: string; status?: "rascunho" | "aguardandoAutorizacao" | "autorizada" | "rejeitada" }): Promise<SolicitacaoCompra> {
    const existing = await this.repo.findOne({ where: { id } });
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Purchase request not found', 404);
    }
    await this.repo.update({
      where: { id, version: expectedVersion },
      patch: this.tablePatch(existing, patch),
    });
    const updated = await this.repo.findOne({ where: { id } });
    if (!updated) {
      throw new AppError('NOT_FOUND', 'Purchase request not found', 404);
    }
    return updated;
  }

  async transition(id: string, status: "rascunho" | "aguardandoAutorizacao" | "autorizada" | "rejeitada"): Promise<SolicitacaoCompra> {
    throw new AppError('PLATFORM_TRANSITION_UNAVAILABLE', 'The transition cannot be performed without writable fields and an expected version', 501);
  }

  async read_mdmRecord(produtoId: string): Promise<Produto | null> {
    const [read] = await this.ctx.mdm.collection.getMany({ mdmIds: [produtoId] });
    if (!read || !this.hasRoleProduto(read)) return null;
    return this.fromMdmProduto(read);
  }

  async sequence_next(scope?: string): Promise<string> {
    return this.ctx.mdm.sequence.next({
      entityType: 'SolicitacaoCompra',
      scope: scope ?? 'global',
    });
  }

  private tablePatch(existing: SolicitacaoCompra, patch: { [key: string]: unknown }): Partial<SolicitacaoCompra> {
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
    return next as Partial<SolicitacaoCompra>;
  }

}

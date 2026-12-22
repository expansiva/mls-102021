/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/PedidoCompraAdapter.ts" enhancement="_blank"/>
import type { PedidoCompraPort } from '/_102047_/l1/compras/layer_2_application/ports/PedidoCompraPort.js';
import type { Fornecedor } from '/_102047_/l1/compras/layer_3_domain/entities/Fornecedor.js';
import type { PedidoCompra } from '/_102047_/l1/compras/layer_3_domain/entities/PedidoCompra.js';
import type { Produto } from '/_102047_/l1/compras/layer_3_domain/entities/Produto.js';
import type { ITableRepository } from '/_102034_/l1/server/layer_1_external/data/moduleDataRuntime.js';
import { AppError, type RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import type { MdmEntityReadResult } from '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js';
import { tableDefinition } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/persistence/PedidoCompraTable.js';

export class PedidoCompraAdapter implements PedidoCompraPort {
  readonly table = tableDefinition;

  constructor(private readonly repo: ITableRepository<PedidoCompra>, private readonly ctx: RequestContext) {}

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

  private fromMdmFornecedor(read: MdmEntityReadResult): Fornecedor {
    const flat = read.details;
    const identification_name = this.mdmKey(flat, 'name');
    const identification_docType = this.mdmKey(flat, 'docType');
    const identification_docId = this.mdmKey(flat, 'docId');
    const identification_countryCode = this.mdmKey(flat, 'countryCode');
    const extra_identification_status = read.details.status;
    const extra_identification_tags = this.mdmBlock(this.mdmKey(flat, 'identification')).tags;
    const base_contacts = this.mdmKey(flat, 'contacts');
    const base_relationshipRefs = this.mdmKey(flat, 'relationshipRefs');
    const company_legalName = this.mdmKey(flat, 'legalName');
    const compras_precos = this.mdmBlock(this.mdmKey(flat, 'compras')).precos;
    return {
      id: read.mdmId,
      version: read.version,
      details: {
        identification: {
          name: typeof identification_name === 'string' ? identification_name : this.missing('name'),
          docType: identification_docType === 'CNPJ' ? identification_docType : this.missing('docType'),
          docId: typeof identification_docId === 'string' ? identification_docId : this.missing('docId'),
          countryCode: typeof identification_countryCode === 'string' ? identification_countryCode : this.missing('countryCode'),
          status: extra_identification_status === 'Active' || extra_identification_status === 'Inactive' || extra_identification_status === 'Merged' || extra_identification_status === 'Blocked' ? extra_identification_status : this.missing('status'),
          tags: Array.isArray(extra_identification_tags) ? extra_identification_tags.filter((item): item is string => typeof item === 'string') : this.missing('tags'),
        },
        base: {
          // The value passed the list or object guard. The cast is this boundary, not any.
          contacts: Array.isArray(base_contacts) ? base_contacts as NonNullable<NonNullable<Fornecedor['details']>['base']>['contacts'] : this.missing('contacts'),
          // The value passed the list or object guard. The cast is this boundary, not any.
          relationshipRefs: base_relationshipRefs !== null && typeof base_relationshipRefs === 'object' && !Array.isArray(base_relationshipRefs) ? base_relationshipRefs as NonNullable<NonNullable<Fornecedor['details']>['base']>['relationshipRefs'] : this.missing('relationshipRefs'),
        },
        company: {
          legalName: typeof company_legalName === 'string' ? company_legalName : this.missing('legalName'),
        },
        compras: {
          // The value passed the list or object guard. The cast is this boundary, not any.
          ...(Array.isArray(compras_precos) ? { precos: compras_precos as NonNullable<NonNullable<Fornecedor['details']>['compras']>['precos'] } : {}),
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

  private hasRoleFornecedor(read: MdmEntityReadResult): boolean {
    const tags = [...(read.details.tags ?? []), ...(read.index.tags ?? [])];
    return tags.includes('compras.Fornecedor');
  }
  private assertRoleFornecedor(read: MdmEntityReadResult): void {
    if (!this.hasRoleFornecedor(read)) throw new AppError('NOT_FOUND', 'the record does not carry the role tag', 404);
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

  async read_byId(id: string): Promise<PedidoCompra | null> {
    return this.repo.findOne({ where: { id } });
  }

  async locate_byColumn(where: { id?: string; numero?: string; solicitacaoCompraId?: string; produtoId?: string; fornecedorId?: string; status?: "open" | "received"; dataEmissao?: string; dataPrevistaEntrega?: string }, orderBy?: { field: "id" | "numero" | "solicitacaoCompraId" | "produtoId" | "fornecedorId" | "status" | "dataEmissao" | "dataPrevistaEntrega"; direction: "asc" | "desc" }, limit?: number, offset?: number): Promise<{ items: PedidoCompra[]; pageSize: number }> {
    const pageSize = Math.min(limit ?? 20, 200);
    const items = await this.repo.findMany({ where, orderBy, limit: pageSize, offset });
    return { items, pageSize };
  }

  async locate_byText(text: string): Promise<PedidoCompra[]> {
    return this.repo.findMany({ ilike: { numero: text } });
  }

  async count(where: { id?: string; numero?: string; solicitacaoCompraId?: string; produtoId?: string; fornecedorId?: string; status?: "open" | "received"; dataEmissao?: string; dataPrevistaEntrega?: string }): Promise<number> {
    return this.repo.count({ where });
  }

  async listByForeignKey(field: "solicitacaoCompraId" | "produtoId" | "fornecedorId", value: string): Promise<PedidoCompra[]> {
    return this.repo.findMany({ where: { [field]: value } });
  }

  async create(record: { dataEmissao: string; dataPrevistaEntrega: string; details: { moeda: string; precoUnitario: string; quantidade: number }; fornecedorId: string; numero: string; produtoId: string; solicitacaoCompraId: string; status: "open" | "received" }): Promise<PedidoCompra> {
    const created: PedidoCompra = {
      id: crypto.randomUUID(),
      version: 1,
      dataEmissao: record.dataEmissao,
      dataPrevistaEntrega: record.dataPrevistaEntrega,
      details: {
        moeda: record.details.moeda,
        precoUnitario: record.details.precoUnitario,
        quantidade: record.details.quantidade
      },
      fornecedorId: record.fornecedorId,
      numero: record.numero,
      produtoId: record.produtoId,
      solicitacaoCompraId: record.solicitacaoCompraId,
      status: record.status
    };
    await this.repo.insert({ record: created });
    return created;
  }

  async update(id: string, expectedVersion: number, patch: { dataEmissao?: string; dataPrevistaEntrega?: string; details?: { moeda?: string; precoUnitario?: string; quantidade?: number }; fornecedorId?: string; numero?: string; produtoId?: string; solicitacaoCompraId?: string; status?: "open" | "received" }): Promise<PedidoCompra> {
    const existing = await this.repo.findOne({ where: { id } });
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Purchase order not found', 404);
    }
    await this.repo.update({
      where: { id, version: expectedVersion },
      patch: this.tablePatch(existing, patch),
    });
    const updated = await this.repo.findOne({ where: { id } });
    if (!updated) {
      throw new AppError('NOT_FOUND', 'Purchase order not found', 404);
    }
    return updated;
  }

  async transition(id: string, status: "open" | "received"): Promise<PedidoCompra> {
    throw new AppError('L4_NO_TRANSITION_CONFIG', 'The L4 does not specify transition rules or writable fields, and the port does not provide an expected version', 400);
  }

  async sequence_next(scope?: string): Promise<string> {
    return this.ctx.mdm.sequence.next({ entityType: 'PedidoCompra', scope: scope ?? 'global' });
  }

  async read_mdmRecord(field: "produtoId" | "fornecedorId", value: string): Promise<Produto | Fornecedor | null> {
    const reads = await this.ctx.mdm.collection.getMany({ mdmIds: [value] });
    const read = reads[0] ?? null;
    if (!read) return null;
    if (field === "produtoId") {
      return this.hasRoleProduto(read) ? this.fromMdmProduto(read) : null;
    }
    return this.hasRoleFornecedor(read) ? this.fromMdmFornecedor(read) : null;
  }

  private tablePatch(existing: PedidoCompra, patch: { [key: string]: unknown }): Partial<PedidoCompra> {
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
    return next as Partial<PedidoCompra>;
  }

}

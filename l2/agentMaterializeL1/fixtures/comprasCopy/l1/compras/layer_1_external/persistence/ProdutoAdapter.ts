/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/ProdutoAdapter.ts" enhancement="_blank"/>
import type { ProdutoPort } from '/_102047_/l1/compras/layer_2_application/ports/ProdutoPort.js';
import type { Produto } from '/_102047_/l1/compras/layer_3_domain/entities/Produto.js';
import { AppError, type RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import type { MdmEntityCreateDetails, MdmEntityReadResult } from '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js';

export class ProdutoAdapter implements ProdutoPort {
  constructor(private readonly ctx: RequestContext) {}

  private fromMdm(read: MdmEntityReadResult): Produto {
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

  private toMdmDetails(input: Produto): MdmEntityCreateDetails {
    const identification_name = input.details?.identification?.name;
    const product_sku = input.details?.product?.sku;
    const product_unitOfMeasure = input.details?.product?.unitOfMeasure;
    const product_isInventoried = input.details?.product?.isInventoried;
    return {
      subtype: 'Product',
      name: identification_name ?? this.missing('identification.name'),
      ...(product_sku !== undefined ? { sku: product_sku } : {}),
      ...(product_unitOfMeasure !== undefined ? { unitOfMeasure: product_unitOfMeasure } : {}),
      ...(product_isInventoried !== undefined ? { isInventoried: product_isInventoried } : {}),
    };
  }

  private toMdmPatch(patch: { identification?: Partial<Produto['details']['identification']>; product?: { sku?: string | null; unitOfMeasure?: string | null; isInventoried?: boolean | null } }, read: MdmEntityReadResult): Partial<MdmEntityCreateDetails> {
    return {
      ...(patch?.identification?.name !== undefined ? { name: patch?.identification?.name } : {}),
      ...(patch?.product?.sku !== undefined ? { sku: patch?.product?.sku } : {}),
      ...(patch?.product?.unitOfMeasure !== undefined ? { unitOfMeasure: patch?.product?.unitOfMeasure } : {}),
      ...(patch?.product?.isInventoried !== undefined ? { isInventoried: patch?.product?.isInventoried } : {}),
    };
  }

  private patchedBlock(read: MdmEntityReadResult, name: string, leaves: { [key: string]: unknown }): { [key: string]: unknown } {
    const keys = Object.keys(leaves);
    if (keys.length === 0) return {};
    const block = { ...this.mdmBlock(this.mdmKey(read.details, name)) };
    for (const key of keys) {
      const value = leaves[key];
      if (value === null) delete block[key];
      else block[key] = value;
    }
    return { [name]: block };
  }

  private hasRole(read: MdmEntityReadResult): boolean {
    const tags = [...(read.details.tags ?? []), ...(read.index.tags ?? [])];
    return tags.includes('compras.Produto');
  }
  private assertRole(read: MdmEntityReadResult): void {
    if (!this.hasRole(read)) throw new AppError('NOT_FOUND', 'the record does not carry the role tag', 404);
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

  async read_byId(mdmId: string): Promise<Produto | null> {
    const reads = await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] });
    const read = reads[0] ?? null;
    if (!read || !this.hasRole(read)) return null;
    return this.fromMdm(read);
  }

  async locate_byName(name: string): Promise<Produto[]> {
    const produtos: Produto[] = [];
    let page = 1;

    while (true) {
      const result = await this.ctx.mdm.collection.listByType({
        type: 'compras.Produto',
        subtype: 'Product',
        tags: ['compras.Produto'],
        name,
        page,
      });

      if (result.items.length > 0) {
        const reads = await this.ctx.mdm.collection.getMany({
          mdmIds: result.items.map(item => item.mdmId),
        });
        for (const read of reads) {
          if (this.hasRole(read)) {
            produtos.push(this.fromMdm(read));
          }
        }
      }

      if (result.items.length === 0 || result.page * result.pageSize >= result.total) {
        break;
      }
      page = result.page + 1;
    }

    return produtos;
  }

  async listLinks(mdmId: string): Promise<Produto[]> {
    const related = await this.ctx.mdm.collection.relatedOfMany({ mdmIds: [mdmId] });
    const ids = (related[mdmId] ?? []).map(ref => ref.mdmId);
    if (ids.length === 0) return [];
    const reads = await this.ctx.mdm.collection.getMany({ mdmIds: ids });
    return reads.filter(read => this.hasRole(read)).map(read => this.fromMdm(read));
  }

}

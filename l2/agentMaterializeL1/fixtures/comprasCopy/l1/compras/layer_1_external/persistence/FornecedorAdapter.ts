/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/FornecedorAdapter.ts" enhancement="_blank"/>
import type { FornecedorPort } from '/_102047_/l1/compras/layer_2_application/ports/FornecedorPort.js';
import type { Fornecedor } from '/_102047_/l1/compras/layer_3_domain/entities/Fornecedor.js';
import { AppError, type RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import type { MdmEntityCreateDetails, MdmEntityReadResult } from '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js';

export class FornecedorAdapter implements FornecedorPort {
  constructor(private readonly ctx: RequestContext) {}

  private fromMdm(read: MdmEntityReadResult): Fornecedor {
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

  private toMdmDetails(input: Fornecedor): MdmEntityCreateDetails {
    const identification_name = input.details?.identification?.name;
    const identification_docType = input.details?.identification?.docType;
    const identification_docId = input.details?.identification?.docId;
    const identification_countryCode = input.details?.identification?.countryCode;
    const company_legalName = input.details?.company?.legalName;
    const compras_precos = input.details?.compras?.precos;
    return {
      subtype: 'Company',
      name: identification_name ?? this.missing('identification.name'),
      docType: identification_docType ?? this.missing('identification.docType'),
      docId: identification_docId ?? this.missing('identification.docId'),
      countryCode: identification_countryCode ?? this.missing('identification.countryCode'),
      legalName: company_legalName ?? this.missing('company.legalName'),
      ...(compras_precos !== undefined ? { compras: { precos: compras_precos } } : {}),
    };
  }

  private toMdmPatch(patch: { identification?: Partial<Fornecedor['details']['identification']>; company?: Partial<Fornecedor['details']['company']>; compras?: { precos?: NonNullable<NonNullable<Fornecedor['details']>['compras']>['precos'] | null } }, read: MdmEntityReadResult): Partial<MdmEntityCreateDetails> {
    return {
      ...(patch?.identification?.name !== undefined ? { name: patch?.identification?.name } : {}),
      ...(patch?.identification?.docType !== undefined ? { docType: patch?.identification?.docType } : {}),
      ...(patch?.identification?.docId !== undefined ? { docId: patch?.identification?.docId } : {}),
      ...(patch?.identification?.countryCode !== undefined ? { countryCode: patch?.identification?.countryCode } : {}),
      ...(patch?.company?.legalName !== undefined ? { legalName: patch?.company?.legalName } : {}),
      ...this.patchedBlock(read, 'compras', {
        ...(patch?.compras?.precos !== undefined ? { precos: patch?.compras?.precos } : {}),
      }),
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
    return tags.includes('compras.Fornecedor');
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

  async read_byId(mdmId: string): Promise<Fornecedor | null> {
    const reads = await this.ctx.mdm.collection.getMany({ mdmIds: [mdmId] });
    const read = reads[0] ?? null;
    if (!read || !this.hasRole(read)) return null;
    return this.fromMdm(read);
  }

  async locate_byName(name: string): Promise<Fornecedor[]> {
    const records: Fornecedor[] = [];
    let page = 1;

    while (true) {
      const result = await this.ctx.mdm.collection.listByType({
        type: 'compras.Fornecedor',
        subtype: 'Company',
        tags: ['compras.Fornecedor'],
        name,
        page,
      });

      if (result.items.length > 0) {
        const reads = await this.ctx.mdm.collection.getMany({
          mdmIds: result.items.map(item => item.mdmId),
        });
        records.push(...reads.filter(read => this.hasRole(read)).map(read => this.fromMdm(read)));
      }

      if (result.items.length === 0 || page * result.pageSize >= result.total) break;
      page++;
    }

    return records;
  }

  async locate_byDocument(docType: "SSN" | "EIN" | "Passport" | "DriversLicense" | "NationalId" | "CPF" | "CNPJ" | "VAT" | "Other", docId: string): Promise<Fornecedor | null> {
    const read = await this.ctx.mdm.entity.findByDocument(docType, docId);
    if (!read || !this.hasRole(read)) return null;
    return this.fromMdm(read);
  }

  async register_createOrAttach(company: { legalName: string }, identification: { countryCode: string; docId: string; docType: "CNPJ"; name: string }): Promise<Fornecedor> {
    const input = { details: { company, identification } } as Fornecedor;
    const created = await this.ctx.mdm.entity.create({
      details: this.toMdmDetails(input),
    });
    const attached = await this.ctx.mdm.entity.attachRole(created.mdmId, 'compras.Fornecedor');
    return this.fromMdm(attached);
  }

  async edit_moduleNamespace(mdmId: string, patch: { details: { compras?: { precos?: NonNullable<Fornecedor['details']['compras']>['precos'] | null } } }): Promise<Fornecedor> {
    const read = await this.ctx.mdm.entity.get({ mdmId });
    this.assertRole(read);
    const result = await this.ctx.mdm.entity.update({
      mdmId,
      expectedVersion: read.version,
      patch: this.toMdmPatch({ compras: patch.details.compras }, read),
    });
    return this.fromMdm(result);
  }

  async edit_platformFields(mdmId: string, patch: { company?: { legalName?: string }; identification?: { countryCode?: string; docId?: string; docType?: "CNPJ"; name?: string } }): Promise<Fornecedor> {
    const read = await this.ctx.mdm.entity.get({ mdmId });
    this.assertRole(read);
    const result = await this.ctx.mdm.entity.update({
      mdmId,
      expectedVersion: read.version,
      patch: this.toMdmPatch(patch, read),
    });
    return this.fromMdm(result);
  }

  async link(from: string, to: string, type: string, role: string): Promise<void> {
    throw new AppError('LINK_NOT_SUPPORTED', 'This adapter cannot create relationships', 501);
  }

  async link_contact(mdmId: string, value: string): Promise<Fornecedor> {
    throw new AppError('PLATFORM_CONTACT_LINK_UNAVAILABLE', 'Contact linking is not available through this capability', 501);
  }

  async inactivate(mdmId: string): Promise<Fornecedor> {
    const read = await this.ctx.mdm.entity.get({ mdmId });
    this.assertRole(read);
    const result = await this.ctx.mdm.entity.inactivate({
      mdmId,
      expectedVersion: read.version,
    });
    return this.fromMdm(result);
  }

  async listLinks(mdmId: string): Promise<Fornecedor[]> {
    const related = await this.ctx.mdm.collection.relatedOfMany({ mdmIds: [mdmId] });
    const ids = [...new Set((related[mdmId] ?? []).map(ref => ref.mdmId))];
    if (ids.length === 0) return [];
    const records = await this.ctx.mdm.collection.getMany({ mdmIds: ids });
    return records.map(read => this.fromMdm(read));
  }

}

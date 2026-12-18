/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/ports/VeiculoPort.ts" enhancement="_blank"/>

import type { Veiculo } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.js';
export interface VeiculoPort {
  /**
   * Finds records whose name contains the typed text, anywhere in the string · listByType narrows by subtype and status in the index table and then matches the name in memory; aliases are not consulted and there is no default page size · anyone looking a record up · platform: partial
   */
  locate_byName(name: string): Promise<Veiculo[]>;
  /**
   * Finds every record carrying a given label — which is how a secondary key works here · mdm.tag.findByTag, over the index idx_mdm_tag_lookup on (entityType, tag, module); the `namespace` column keeps one key space apart from another, and the login e-mail of locate.byLogin is nothing but the namespace 'login' · a module that has to find a record by a code of its own, such as a chart or a badge number · platform: ready
   */
  locate_byRole(): Promise<Veiculo[]>;
  /**
   * Reads one record, or a handful at once, when the id is already known · get, getMany and hydrateMany over the index plus the document store, O(1) each · any screen that already holds the mdmId, and every list that has to fill in the records it points at · platform: ready
   */
  read_byId(mdmId: string): Promise<Veiculo | null>;
  /**
   * Creates the record when it does not exist and, either way, marks it with the module role · locate.byDocument, create when absent, then attachRole writes details[moduleId], the tag, the audit row and the recomputed compact refs · whoever registers · platform: ready
   */
  register_createOrAttach(assetVehicle: { model: string; plate: string; year: number }, identification: { countryCode: string; name: string }): Promise<Veiculo>;
  /**
   * Changes the name, document, addresses, consent and the other fields the platform owns · entity.update; touching an identification field also rewrites the index row · whoever maintains the record · platform: partial
   */
  edit_platformFields(mdmId: string, patch: { assetVehicle?: { model?: string; plate?: string; year?: number }; identification?: { countryCode?: string; name?: string } }): Promise<Veiculo>;
  /**
   * Changes only details[moduleId], which is what this module knows about the record · attachRole or update carrying the module key; any other module key is refused · the module itself · platform: ready
   */
  edit_moduleNamespace(mdmId: string, patch: { details: { manutencaoFrota?: { motoristaId?: string | null } } }): Promise<Veiculo>;
  /**
   * Takes the record out of use without deleting it · status Active to Inactive, and reactivate undoes it · whoever maintains the record · platform: partial
   */
  inactivate(mdmId: string): Promise<Veiculo>;
}

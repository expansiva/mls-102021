/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/ports/MotoristaPort.ts" enhancement="_blank"/>

import type { Motorista } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Motorista.js';
export interface MotoristaPort {
  /**
   * Lists people who already have a platform login · ctx.mdm.identity.listUsers({ name?, status?, roleTag?, roleTagMode?, pageSize?, cursor? }) filters a folded literal name, status Active by default or Inactive, Merged, Blocked or all, and one role tag with or without that tag; pages of 1 to 100, default 20, ordered by mdmId in UTF-8 byte order and continued by nextCursor, which is navigation and not a snapshot · the MDM is the one shared by the organization and the VM, with no project filter · ctx.mdm.identity.getLoginEmail(mdmId) reads the login of one person · platform: ready, proved in memory and on PostgreSQL
   */
  locate_users(name?: string, status?: "Active" | "Inactive" | "Merged" | "Blocked" | "all", roleTag?: string, roleTagMode?: "with" | "without", pageSize?: number, cursor?: string): Promise<{ items: Motorista[]; nextCursor?: string }>;
  /**
   * Reads one record, or a handful at once, when the id is already known · get, getMany and hydrateMany over the index plus the document store, O(1) each · any screen that already holds the mdmId, and every list that has to fill in the records it points at · platform: ready
   */
  read_byId(mdmId: string): Promise<Motorista | null>;
  /**
   * Changes only details[moduleId], which is what this module knows about the record · attachRole or update carrying the module key; any other module key is refused · the module itself · platform: ready
   */
  edit_moduleNamespace(mdmId: string, assign: boolean): Promise<Motorista>;
}

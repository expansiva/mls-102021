/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/ports/PlanoManutencaoPort.ts" enhancement="_blank"/>

import type { PlanoManutencao } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/PlanoManutencao.js';
import type { Veiculo } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.js';
export interface PlanoManutencaoPort {
  /**
   * Writes a new row, born with version: 1 · insert({ record }); upsert when the same key may arrive twice · whoever performs the operation
   */
  create(record: { details: { kmProximaPreventiva?: number; periodicidade: { intervalo: number; tipo: "km" | "months" } }; veiculoId: string }): Promise<PlanoManutencao>;
  /**
   * Reads one row when the id is already known · findOne({ where: { id } }) on the repository of the table · any screen that already holds the id
   */
  read_byId(id: string): Promise<PlanoManutencao | null>;
  /**
   * Lists rows filtered by equality on indexed columns, ordered and paged · findMany({ where, orderBy, limit, offset }); the page is 20 by default and is cut at 200, and the envelope declares the size actually used · any list screen
   */
  locate_byColumn(where: { id?: string; veiculoId?: string }, orderBy?: { field: "id" | "veiculoId"; direction: "asc" | "desc" }, limit?: number, offset?: number): Promise<{ items: PlanoManutencao[]; pageSize: number }>;
  /**
   * Lists the rows that point at one record, or at many records at once · findMany({ where: { <fk> } }), and findManyByValues({ field, values }) to fill a whole list without one query per line · a record screen showing its movements
   */
  listByForeignKey(field: "veiculoId", value: string): Promise<PlanoManutencao[]>;
  /**
   * Changes part of a row · the write filters by the version that was read and increments the version; a stale version returns 409 · whoever maintains the movement
   */
  update(id: string, expectedVersion: number, patch: { details?: { kmProximaPreventiva?: number | null; periodicidade?: { intervalo?: number; tipo?: "km" | "months" } }; veiculoId?: string }): Promise<PlanoManutencao>;
  /**
   * Removes the row physically · delete({ where }) · an administrator · nothing blocks it: unlike the master record, a module table has no relationship check before a delete
   */
  delete(id: string): Promise<void>;
  /**
   * Reads the master record a column of this table points at · ctx.mdm.entity.get({ mdmId }), and collection.getMany to hydrate a whole list at once · every screen that shows the name of the customer, the professional or the product behind a movement
   */
  read_mdmRecord(veiculoId: string): Promise<Veiculo | null>;
}

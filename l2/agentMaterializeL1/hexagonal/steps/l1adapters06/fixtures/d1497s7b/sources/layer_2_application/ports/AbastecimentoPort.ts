/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/ports/AbastecimentoPort.ts" enhancement="_blank"/>

import type { Abastecimento } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Abastecimento.js';
import type { Veiculo } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.js';
export interface AbastecimentoPort {
  /**
   * Writes a new row, born with version: 1 · insert({ record }); upsert when the same key may arrive twice · whoever performs the operation
   */
  create(record: { data: string; details: { kmPainel: number; litros: number; valor: string }; veiculoId: string }): Promise<Abastecimento>;
  /**
   * Reads one row when the id is already known · findOne({ where: { id } }) on the repository of the table · any screen that already holds the id
   */
  read_byId(id: string): Promise<Abastecimento | null>;
  /**
   * Lists rows filtered by equality on indexed columns, ordered and paged · findMany({ where, orderBy, limit, offset }); the page is 20 by default and is cut at 200, and the envelope declares the size actually used · any list screen
   */
  locate_byColumn(where: { id?: string; veiculoId?: string; data?: string }, orderBy?: { field: "id" | "veiculoId" | "data"; direction: "asc" | "desc" }, limit?: number, offset?: number): Promise<{ items: Abastecimento[]; pageSize: number }>;
  /**
   * Lists the rows that point at one record, or at many records at once · findMany({ where: { <fk> } }), and findManyByValues({ field, values }) to fill a whole list without one query per line · a record screen showing its movements
   */
  listByForeignKey(field: "veiculoId", value: string): Promise<Abastecimento[]>;
  /**
   * Reads the master record a column of this table points at · ctx.mdm.entity.get({ mdmId }), and collection.getMany to hydrate a whole list at once · every screen that shows the name of the customer, the professional or the product behind a movement
   */
  read_mdmRecord(veiculoId: string): Promise<Veiculo | null>;
  /**
   * Counts the rows a filter matches, ignoring the page · count(), the same WHERE as findMany · a total on a list header or a badge
   */
  count(where: { id?: string; veiculoId?: string; data?: string }): Promise<number>;
}

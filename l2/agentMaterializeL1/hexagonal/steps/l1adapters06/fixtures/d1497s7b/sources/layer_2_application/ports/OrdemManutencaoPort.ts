/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/ports/OrdemManutencaoPort.ts" enhancement="_blank"/>

import type { OrdemManutencao } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/OrdemManutencao.js';
import type { Veiculo } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.js';
export interface OrdemManutencaoPort {
  /**
   * Reads one row when the id is already known · findOne({ where: { id } }) on the repository of the table · any screen that already holds the id
   */
  read_byId(id: string): Promise<OrdemManutencao | null>;
  /**
   * Lists rows filtered by equality on indexed columns, ordered and paged · findMany({ where, orderBy, limit, offset }); the page is 20 by default and is cut at 200, and the envelope declares the size actually used · any list screen
   */
  locate_byColumn(where: { id?: string; veiculoId?: string; planoManutencaoId?: string; motivo?: "preventivaVencida" | "defeito"; dataEntrada?: string; dataSaida?: string }, orderBy?: { field: "id" | "veiculoId" | "planoManutencaoId" | "motivo" | "dataEntrada" | "dataSaida"; direction: "asc" | "desc" }, limit?: number, offset?: number): Promise<{ items: OrdemManutencao[]; pageSize: number }>;
  /**
   * Finds rows whose column contains the typed text, anywhere in the string · findMany({ ilike }), one case-insensitive substring per column, ILIKE in Postgres · a search box over a list · no index serves a leading wildcard, so it reads the table
   */
  locate_byText(text: string): Promise<OrdemManutencao[]>;
  /**
   * Counts the rows a filter matches, ignoring the page · count(), the same WHERE as findMany · a total on a list header or a badge
   */
  count(where: { id?: string; veiculoId?: string; planoManutencaoId?: string; motivo?: "preventivaVencida" | "defeito"; dataEntrada?: string; dataSaida?: string }): Promise<number>;
  /**
   * Lists the rows that point at one record, or at many records at once · findMany({ where: { <fk> } }), and findManyByValues({ field, values }) to fill a whole list without one query per line · a record screen showing its movements
   */
  listByForeignKey(field: "veiculoId" | "planoManutencaoId", value: string): Promise<OrdemManutencao[]>;
  /**
   * Writes a new row, born with version: 1 · insert({ record }); upsert when the same key may arrive twice · whoever performs the operation
   */
  create(record: { dataEntrada: string; dataSaida?: string; details: { custo?: string; descricao: string; oficina: string }; motivo: "preventivaVencida" | "defeito"; planoManutencaoId?: string; veiculoId: string }): Promise<OrdemManutencao>;
  /**
   * Changes part of a row · the write filters by the version that was read and increments the version; a stale version returns 409 · whoever maintains the movement
   */
  update(id: string, expectedVersion: number, patch: { dataEntrada?: string; dataSaida?: string | null; details?: { custo?: string | null; descricao?: string; oficina?: string }; motivo?: "preventivaVencida" | "defeito"; planoManutencaoId?: string | null; veiculoId?: string }): Promise<OrdemManutencao>;
  /**
   * Reads the master record a column of this table points at · ctx.mdm.entity.get({ mdmId }), and collection.getMany to hydrate a whole list at once · every screen that shows the name of the customer, the professional or the product behind a movement
   */
  read_mdmRecord(veiculoId: string): Promise<Veiculo | null>;
}

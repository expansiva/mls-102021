/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/usecases50ContractsAst.ts" enhancement="_blank"/>

interface D1ContractField {
  name: string;
  type: string;
  optional: boolean;
}

interface D1ContractSymbol {
  name: string;
  fields: D1ContractField[];
  /** `array` when the exported type is an array. The element fields stay the contracted item. */
  shape: 'object' | 'array';
  /** Element symbol when an array alias points at another type. Empty when the fields are inline. */
  element: string;
}

export interface D1ContractAst {
  symbols: D1ContractSymbol[];
  /**
   * Exported declarations this reader could see but not close.
   * Callers surface each entry as `CONTRACT_UNPARSED`. Empty on a file this reader finished.
   */
  unparsed: string[];
}

import type { Inputs, TaxSystem, TaxSystemId } from '../types';
import { DK } from './dk';
import { makeFlat } from './flat';

export const TAX_SYSTEM_NAMES: Record<TaxSystemId, string> = {
  dk: DK.name,
  flat: 'Generic country (plain assumptions)',
};

/** The rules of a country (by default the one you live in today), with the inputs they depend on. */
export function getTaxSystem(inp: Inputs, id: TaxSystemId = inp.taxSystem): TaxSystem {
  switch (id) {
    case 'flat': return makeFlat(inp.flatIncome, inp.flatGains, inp.flatProperty ?? 0.005, inp.flatBuyCost ?? 0);
    case 'dk':
    default: return DK;
  }
}

import type { Inputs, TaxSystem, TaxSystemId } from '../types';
import { DK } from './dk';
import { makeFlat } from './flat';

export const TAX_SYSTEM_NAMES: Record<TaxSystemId, string> = {
  dk: DK.name,
  flat: 'Simple flat rates',
};

export function getTaxSystem(inp: Inputs): TaxSystem {
  switch (inp.taxSystem) {
    case 'flat': return makeFlat(inp.flatIncome, inp.flatGains);
    case 'dk':
    default: return DK;
  }
}

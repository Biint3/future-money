// Names of the taxes as the plan's years have them: AM-bidrag is Danish, other countries have social
// contributions (Spain's Seguridad Social, the US FICA, Swiss AHV). A plan that moves is named by every country
// it lives in, so a year abroad is never called AM-bidrag. Pure, unit-tested.
import { TAX_SYSTEM_NAMES, type TaxSystemId, type YearRow } from '../engine';

/** Where the plan's years are lived: only in Denmark, only abroad, or both. */
export type CountryMix = 'dk' | 'abroad' | 'both';
export function countryMix(years: Pick<YearRow, 'country'>[]): CountryMix {
  const dk = years.some(r => r.country === 'dk'), other = years.some(r => r.country !== 'dk');
  return dk && other ? 'both' : other ? 'abroad' : 'dk';
}

/** The series of contributions on salary. */
export const socialName = (m: CountryMix): string =>
  m === 'dk' ? 'AM-bidrag (labour market contribution)' : m === 'abroad' ? 'Social contributions' : 'Social contributions (AM-bidrag in Denmark)';

/** Income tax with those contributions, in one series. */
export const incomeTaxName = (m: CountryMix): string => (m === 'dk' ? 'Income tax & AM-bidrag' : 'Income tax & social contributions');

/** A country's short name: "Spain", "Denmark", "Other country". */
export const countryShort = (id: TaxSystemId): string => (id === 'flat' ? 'Other country' : TAX_SYSTEM_NAMES[id].replace(/ \(.*\)$/, ''));

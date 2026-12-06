import { describe, expect, it } from 'vitest';
import { countryMix, countryShort, incomeTaxName, socialName } from '../src/ui/taxNames';

describe('tax names follow the countries the plan lives in', () => {
  it('Denmark only: AM-bidrag', () => {
    const m = countryMix([{ country: 'dk' }, { country: 'dk' }]);
    expect(m).toBe('dk');
    expect(socialName(m)).toBe('AM-bidrag (labour market contribution)');
    expect(incomeTaxName(m)).toBe('Income tax & AM-bidrag');
  });
  it('a move to Spain: never AM-bidrag alone', () => {
    const m = countryMix([{ country: 'dk' }, { country: 'es' }]);
    expect(m).toBe('both');
    expect(socialName(m)).toBe('Social contributions (AM-bidrag in Denmark)');
    expect(incomeTaxName(m)).toBe('Income tax & social contributions');
  });
  it('abroad all along: social contributions', () => {
    expect(socialName(countryMix([{ country: 'es' }]))).toBe('Social contributions');
    expect(countryShort('es')).toBe('Spain');
    expect(countryShort('flat')).toBe('Other country');
  });
});

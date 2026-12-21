// What the page says about which rules it uses: the rules year line and the ASK cap note.
import { describe, expect, it } from 'vitest';
import { rulesAsOf } from '../src/ui/format';
import { ASK_CAP_PENDING, FIELD_BY_KEY, helpOf } from '../src/ui/schema';
import { EXAMPLE_DEFAULTS, RULES_YEAR, rulesYearOf, type Inputs } from '../src/engine';

describe('rules as of', () => {
  it('names the rules year while the plan starts in it', () => {
    expect(rulesAsOf(2026, 2026)).toEqual({ text: 'Tax rules: 2026.', behind: false });
  });
  it('names both years while the newest rules are for next year', () => {
    expect(rulesAsOf(2026, 2027)).toEqual({ text: 'Tax rules: 2026 and 2027.', behind: false });
  });
  it('says so when the plan starts after the newest built-in rules', () => {
    const r = rulesAsOf(2027, 2026);
    expect(r.behind).toBe(true);
    expect(r.text).toContain('2027 are not in the app yet');
    expect(r.text).toContain("2026's amounts");
  });
  it('the engine names a rules year', () => {
    expect(RULES_YEAR).toBe(2026);
    expect(rulesYearOf('dk')).toBe(2027);
    expect(rulesYearOf('es')).toBe(2026);
  });
});

describe('ASK cap note', () => {
  const ask = FIELD_BY_KEY.get('ask')!;
  it('shows under the ASK for a plan living in Denmark', () => {
    expect(helpOf<Inputs>(ask, { ...EXAMPLE_DEFAULTS, taxSystem: 'dk' } as Inputs)).toBe(ASK_CAP_PENDING);
    expect(ASK_CAP_PENDING).toContain('not law yet');
  });
  it('stays hidden for another country', () => {
    expect(helpOf<Inputs>(ask, { ...EXAMPLE_DEFAULTS, taxSystem: 'us' } as Inputs)).toBe('');
  });
});

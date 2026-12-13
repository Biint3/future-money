import { describe, expect, it } from 'vitest';
import { readHomeLink, homeLinkData } from '../src/ui/homeLink';
import { EXAMPLE_DEFAULTS, HOME_DEFAULTS } from '../src/engine/defaults';
import type { Inputs } from '../src/engine/types';

const I: Inputs = { ...EXAMPLE_DEFAULTS, startDate: '2027-03-01', homes: [] };
const b64url = (t: string) => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const link = (payload: unknown) => '#home=' + b64url(JSON.stringify(payload));

describe('home link (#home=)', () => {
  it('reads a home sent by the apartment analyzer, with Danish letters', () => {
    const L = readHomeLink(link({ v: 1, from: 'apartment-analyzer', rent: 12500, home: {
      name: 'Prøvevej 12', price: 3_100_000, downPct: 0.135, mortgagePct: 0.8, rateType: 'variable', resetYears: 3,
      mortgageRate: 0.0324, rateLater: 0.0324, bidrag: 0.0075, ownerCosts: 2100, utilities: 400, evsYear: 7000, grundYear: 2500,
      buyDate: '2027-06-01', sell: true, sellDate: '2037-06-01', sellCostPct: 0.016, appreciation: 0.03, otherClosing: 30000,
    } }), I);
    expect(L).not.toBe('none'); expect(L).not.toBe('bad');
    if (typeof L === 'string') return;
    expect(L.home.name).toBe('Prøvevej 12');
    expect(L.home.price).toBe(3_100_000);
    expect(L.home.rateType).toBe('variable');
    expect(L.home.evsYear).toBe(7000);
    expect(L.home.sellDate).toBe('2037-06-01');
    expect(L.home.id).toBeUndefined();
    expect(L.from).toBe('the apartment analyzer');
    expect(L.rent).toBe(12500);
    // fields not sent are a new home's
    expect(L.home.bankTerm).toBe(HOME_DEFAULTS.bankTerm);
  });

  it('drops bad values and unknown keys, and keeps dates ahead', () => {
    const L = readHomeLink(link({ v: 1, home: { price: -5, bidrag: 9, hack: '<script>', ownedNow: true, buyDate: '2020-01-01', sell: true, sellDate: '2019-01-01' } }), I);
    if (typeof L === 'string') throw new Error(L);
    expect(L.home.price).toBe(HOME_DEFAULTS.price);
    expect(L.home.bidrag).toBe(HOME_DEFAULTS.bidrag);
    expect('hack' in L.home).toBe(false);
    expect(L.home.ownedNow).toBe(false);
    expect(L.home.buyDate >= I.startDate).toBe(true);
    expect(L.home.sell).toBe(false);
    expect(L.from).toBe('a link');
    expect(L.rent).toBeNull();
  });

  it('tells no home from a broken one', () => {
    expect(readHomeLink('', I)).toBe('none');
    expect(readHomeLink('#plans', I)).toBe('none');
    expect(readHomeLink('#home=@@@', I)).toBe('bad');
    expect(readHomeLink('#home=' + b64url('not json'), I)).toBe('bad');
    expect(readHomeLink(link({ v: 2, home: {} }), I)).toBe('bad');
    expect(homeLinkData('#home=abc_-')).toBe('abc_-');
  });
});

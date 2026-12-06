import { describe, expect, it } from 'vitest';
import { pngName } from '../src/ui/png';

describe('chart file names', () => {
  it('slugs the card title and adds the date', () => {
    expect(pngName('Net worth by account', '2026-12-06')).toBe('future-money-net-worth-by-account-2026-12-06.png');
    expect(pngName("Where each year's income goes", '2026-12-06')).toBe('future-money-where-each-years-income-goes-2026-12-06.png');
    expect(pngName('Skat på løn & bolig', '2026-12-06')).toBe('future-money-skat-paa-loen-bolig-2026-12-06.png');
    expect(pngName('???', '2026-12-06')).toBe('future-money-chart-2026-12-06.png');
  });
});

// Line patterns for plans compared on the net worth chart, one per plan (kept while others are ticked
// or unticked: compare.ts assignSlots): dashed, dotted, dash-dot, long dash. All in the ink colour, so they never clash with the account colours.

export const DASHES: { dash: number[]; round: boolean }[] = [
  { dash: [6, 4], round: false },
  { dash: [1.5, 3.5], round: true },
  { dash: [10, 3, 2, 3], round: false },
  { dash: [12, 4], round: false },
];

/** A small sample of a pattern for keys, labels and table headers (decorative). */
export const dashSwatch = (i: number, w = 26): string => {
  const d = DASHES[i % DASHES.length];
  return `<svg class="dashsw" width="${w}" height="6" aria-hidden="true"><line x1="1" y1="3" x2="${w - 1}" y2="3" stroke="currentColor" stroke-width="2" stroke-dasharray="${d.dash.join(' ')}"${d.round ? ' stroke-linecap="round"' : ''}></line></svg>`;
};

/** A solid sample: the plan shown (its total line), or `mute` for the plan without an event. */
export const solidSwatch = (w = 26, mute = false): string =>
  `<svg class="dashsw${mute ? ' mute' : ''}" width="${w}" height="6" aria-hidden="true"><line x1="1" y1="3" x2="${w - 1}" y2="3" stroke="currentColor" stroke-width="${mute ? 2 : 3}"></line></svg>`;

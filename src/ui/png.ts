// A chart as a PNG file: the chart drawn at twice its size with the card's title above it and the date
// and basis below, on the page's background, so it reads on its own. The file name is pure and tested.

/** "future-money-net-worth-by-account-2026-12-06.png" from the card title and today's date. */
export function pngName(title: string, today: string): string {
  const slug = title.toLowerCase().replace(/['’]/g, '').replace(/æ/g, 'ae').replace(/ø/g, 'oe').replace(/å/g, 'aa')
    .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
  return `future-money-${slug || 'chart'}-${today}.png`;
}

interface Pictured { getDataURL(o: { type: 'png'; pixelRatio: number; backgroundColor: string; excludeComponents?: string[] }): string }

/** The chart with a title line and a footer line, as a PNG blob. */
export async function chartPng(chart: Pictured, title: string, footer: string): Promise<Blob> {
  const css = getComputedStyle(document.body);
  const bg = css.backgroundColor || '#ffffff', ink = css.color || '#000000';
  const font = css.fontFamily || 'sans-serif';
  const r = 2, img = new Image();
  img.src = chart.getDataURL({ type: 'png', pixelRatio: r, backgroundColor: bg, excludeComponents: ['dataZoom', 'toolbox'] });
  await img.decode();
  const pad = 16 * r, top = 44 * r, bottom = 30 * r;
  const c = document.createElement('canvas');
  c.width = img.width + 2 * pad; c.height = img.height + top + bottom;
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = ink; g.textBaseline = 'alphabetic';
  g.font = `600 ${20 * r}px ${font}`; g.fillText(title, pad, 30 * r);
  g.drawImage(img, pad, top);
  g.globalAlpha = 0.7; g.font = `${12 * r}px ${font}`; g.fillText(footer, pad, c.height - 10 * r);
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
}

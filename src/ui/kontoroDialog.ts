// "Update from Kontoro": a balances snapshot (src/ui/kontoro.ts) opened with Import a file. Lists each account
// with where it goes, remembers the choices on this device, then updates today's balances (the baseline's, as
// "Update my balances" does) and records check-ins: today's and, if the file has them, past month-ends.
import { S, editBaseline, pushHistory, save } from './state';
import { esc, fmtDate, fmtMoneyExact } from './format';
import { balancesToday, newId, upsertCheckIn, type Balances } from './tracking';
import { BUCKETS, bucketOf, checkInBalances, formBalances, pastBalances, readMapping, toDkk, totals, type Bucket, type Mapping, type Snapshot } from './kontoro';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const MAP_KEY = 'nw-proj-kontoro-map';
const loadMap = (): Mapping => { try { return readMapping(JSON.parse(localStorage.getItem(MAP_KEY) ?? '{}')); } catch { return {}; } };
const storeMap = (m: Mapping) => { try { localStorage.setItem(MAP_KEY, JSON.stringify({ ...loadMap(), ...m })); } catch { /* blocked: chosen again next time */ } };

let snap: Snapshot | null = null, map: Mapping = {};
const fx = () => ({ eurDkk: S.inp.eurDkk, usdDkk: S.inp.usdDkk, chfDkk: S.inp.chfDkk });
const money = (dkk: number) => fmtMoneyExact(dkk, S.cur, S.inp.eurDkk);
const FORM_KEYS: [keyof Balances & ('cash' | 'ask' | 'depot' | 'pension'), string][] = [['cash', 'Cash'], ['ask', 'ASK'], ['depot', 'Free account'], ['pension', 'Pension']];

function rows(): void {
  if (!snap) return;
  byId('kontoroRows').innerHTML = snap.accounts.map((a, i) => {
    const v = toDkk(a.balance, a.currency, a.dkk, fx());
    const shown = v === null ? `${a.balance.toLocaleString('da-DK')} ${esc(a.currency)}` : money(v);
    const b = bucketOf(a, map);
    return `<tr><td><label for="kb${i}">${esc(a.name)}</label><span class="src">${esc([a.group, a.currency !== 'DKK' ? a.currency : '', a.archived ? 'archived' : ''].filter(Boolean).join(' · '))}</span></td>
      <td class="num">${shown}${v === null ? '<span class="src">no rate: left out</span>' : ''}</td>
      <td><select id="kb${i}" data-acc="${esc(a.id)}">${BUCKETS.map(([k, n]) => `<option value="${k}"${k === b ? ' selected' : ''}>${n}</option>`).join('')}</select></td></tr>`;
  }).join('');
  summary();
}

function summary(): void {
  if (!snap) return;
  const { b } = totals(snap, map, fx()), f = formBalances(b), now = S.base;
  const line = FORM_KEYS.map(([k, n]) => `<li>${n}: <span class="src">${esc(money(now[k]))} →</span> <b>${esc(money(f[k]))}</b></li>`).join('');
  const neg = f.negative.length ? `<p class="note">${f.negative.map(k => FORM_KEYS.find(x => x[0] === k)![1]).join(', ')} add up below zero: counted as 0.</p>` : '';
  const c = checkInBalances(b, snap, map, balancesToday(S.base));
  const src = (from: 'kontoro' | 'cards') => (from === 'kontoro' ? 'from Kontoro' : 'from your home cards');
  const loans = `<p class="note">For the check-in, home value ${esc(money(c.home))} ${src(c.homeFrom)} and loans ${esc(money(c.debt))} ${src(c.debtFrom)}; the home cards themselves stay as they are.</p>`;
  byId('kontoroSum').innerHTML = `<ul class="ksum">${line}</ul>${neg}${loans}`;
  const past = pastBalances(snap, map, fx()).length;
  byId('kontoroPastBox').hidden = past === 0;
  byId('kontoroPastN').textContent = `${past} earlier date${past === 1 ? '' : 's'}`;
}

/** Opens the dialog for a snapshot. */
export function openKontoro(s: Snapshot): void {
  snap = s; map = loadMap();
  byId('kontoroFrom').textContent = `Balances at the end of ${fmtDate(s.asOf)}, ${s.accounts.length} account${s.accounts.length === 1 ? '' : 's'}. Choose where each one goes in the plan; your choices are remembered on this device. The file stays on this device.`;
  rows();
  byId<HTMLDialogElement>('kontoroDlg').showModal();
}

/** Wires the dialog once. `done` redraws the page and says what happened. */
export function initKontoro(done: (msg: string) => void): void {
  const dlg = byId<HTMLDialogElement>('kontoroDlg');
  byId('kontoroRows').addEventListener('change', e => {
    const el = e.target as HTMLSelectElement;
    if (el.dataset.acc) { map = { ...map, [el.dataset.acc]: el.value as Bucket }; summary(); }
  });
  dlg.addEventListener('close', () => {
    if (dlg.returnValue !== 'apply' || !snap) return;
    const s = snap, mine = Object.fromEntries(s.accounts.map(a => [a.id, bucketOf(a, map)])) as Mapping;
    storeMap(mine);
    const { b, skipped } = totals(s, mine, fx()), f = formBalances(b);
    pushHistory('the Kontoro update', false, true);
    editBaseline(base => ({ ...base, cash: f.cash, ask: f.ask, depot: f.depot, pension: f.pension }));
    // homes and loans: Kontoro's when an account goes there, else the home cards' (today's values, also for past dates)
    const cards = balancesToday(S.base);
    const checkIn = (date: string, x: Balances, past: boolean) => {
      const { homeFrom, debtFrom, ...c } = checkInBalances(x, s, mine, cards);
      const approx = past && (homeFrom === 'cards' || debtFrom === 'cards') && (c.home || c.debt) ? '; homes at today\'s values' : '';
      S.track = upsertCheckIn(S.track, { id: newId(), date, ...c, note: `From Kontoro${approx}` });
    };
    checkIn(s.asOf, b, false);
    const past = byId<HTMLInputElement>('kontoroPast').checked ? pastBalances(s, mine, fx()) : [];
    for (const p of past) checkIn(p.date, p.b, true);
    save();
    const left = skipped.length ? ` Left out (no exchange rate): ${skipped.map(a => a.name).join(', ')}.` : '';
    done(`Updated your balances from Kontoro (${fmtDate(s.asOf)}) and recorded ${1 + past.length} check-in${past.length ? 's' : ''}; Undo brings yours back.${left}`);
    snap = null;
  });
}

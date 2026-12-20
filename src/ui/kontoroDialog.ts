// "Update from Kontoro": a balances snapshot (src/ui/kontoro.ts) opened with Import a file. Lists each account
// with where it goes, remembers the choices on this device, then updates today's balances (the baseline's, as
// "Update my balances" does) and records check-ins: today's and, if the file has them, past month-ends.
import { S, editBaseline, pushHistory, save } from './state';
import { esc, fmtDate, fmtMoneyExact, formatInput, inputToEngine, parseNumber, unitSymbol } from './format';
import { balancesToday, newId, upsertCheckIn, type Balances } from './tracking';
import { BUCKETS, askShare, bucketOf, checkInBalances, formBalances, pastBalances, readMapping, readSplits, thingsFromSnapshot, toDkk, totals, type Bucket, type Mapping, type Snapshot, type Splits } from './kontoro';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const MAP_KEY = 'nw-proj-kontoro-map';
const loadMap = (): Mapping => { try { return readMapping(JSON.parse(localStorage.getItem(MAP_KEY) ?? '{}')); } catch { return {}; } };
const storeMap = (m: Mapping) => { try { localStorage.setItem(MAP_KEY, JSON.stringify({ ...loadMap(), ...m })); } catch { /* blocked: chosen again next time */ } };
// accounts split between ASK and the investment account: the share in ASK, so next month's file starts from it
const SPLIT_KEY = 'nw-proj-kontoro-split';
const loadSplits = (): Splits => { try { return readSplits(JSON.parse(localStorage.getItem(SPLIT_KEY) ?? '{}')); } catch { return {}; } };
const storeSplits = (sp: Splits) => { try { localStorage.setItem(SPLIT_KEY, JSON.stringify({ ...loadSplits(), ...sp })); } catch { /* blocked */ } };

let snap: Snapshot | null = null, map: Mapping = {}, splits: Splits = {};
const fx = () => ({ eurDkk: S.inp.eurDkk, usdDkk: S.inp.usdDkk, chfDkk: S.inp.chfDkk });
const money = (dkk: number) => fmtMoneyExact(dkk, S.cur, S.inp.eurDkk);
const FORM_KEYS: [keyof Balances & ('cash' | 'ask' | 'depot' | 'pension'), string][] = [['cash', 'Cash'], ['ask', 'ASK'], ['depot', 'Investment account'], ['pension', 'Pension']];

function rows(): void {
  if (!snap) return;
  byId('kontoroRows').innerHTML = snap.accounts.map((a, i) => {
    const v = toDkk(a.balance, a.currency, a.dkk, fx());
    const shown = v === null ? `${a.balance.toLocaleString('da-DK')} ${esc(a.currency)}` : money(v);
    const b = bucketOf(a, map);
    // one broker account with both: today's amount in ASK, the rest in the investment account
    const split = b === 'split' && v !== null ? `<div class="ksplit"><label for="ks${i}">Of which in ASK</label><span class="inu"><input id="ks${i}" data-split="${esc(a.id)}" data-i="${i}" inputmode="decimal" class="hasu" value="${formatInput(v * (splits[a.id] ?? 0), 'money', S.cur, S.inp.eurDkk)}" aria-describedby="ksr${i}"><span class="u" aria-hidden="true">${unitSymbol(S.cur)}</span></span><span class="src" id="ksr${i}">${splitRest(v, splits[a.id] ?? 0)}</span></div>` : '';
    return `<tr><td><label for="kb${i}">${esc(a.name)}</label><span class="src">${esc([a.group, a.currency !== 'DKK' ? a.currency : '', a.archived ? 'archived' : ''].filter(Boolean).join(' · '))}</span></td>
      <td class="num">${shown}${v === null ? '<span class="src">no rate: left out</span>' : ''}</td>
      <td><select id="kb${i}" data-acc="${esc(a.id)}">${BUCKETS.map(([k, n]) => `<option value="${k}"${k === b ? ' selected' : ''}>${n}</option>`).join('')}</select>${split}</td></tr>`;
  }).join('');
  summary();
}

const splitRest = (v: number, share: number) => `The rest, ${esc(money(v * (1 - share)))}, in the investment account. Earlier balances are split in the same proportion.`;

function summary(): void {
  if (!snap) return;
  const { b } = totals(snap, map, fx(), splits), f = formBalances(b), now = S.base;
  const line = FORM_KEYS.map(([k, n]) => `<li>${n}: <span class="src">${esc(money(now[k]))} →</span> <b>${esc(money(f[k]))}</b></li>`).join('');
  const neg = f.negative.length ? `<p class="note">${f.negative.map(k => FORM_KEYS.find(x => x[0] === k)![1]).join(', ')} add up below zero: counted as 0.</p>` : '';
  const c = checkInBalances(b, snap, map, balancesToday(S.base));
  const src = (from: 'kontoro' | 'cards') => (from === 'kontoro' ? 'from Kontoro' : 'from your home cards');
  const loans = `<p class="note">For the check-in, home value ${esc(money(c.home))} ${src(c.homeFrom)} and loans ${esc(money(c.debt))} ${src(c.debtFrom)}; the home cards themselves stay as they are.</p>`;
  // things you own: one card each under Savings & investing, replacing those this file made before
  const T = thingsFromSnapshot(snap, map, fx(), S.base.things, S.base.startDate), n = T.filter(t => snap!.accounts.some(a => a.id === t.id)).length;
  const things = n || T.length !== S.base.things.length ? `<li>Things you own: <span class="src">${esc(money(S.base.things.reduce((x, t) => x + t.value, 0)))} →</span> <b>${esc(money(T.reduce((x, t) => x + t.value, 0)))}</b> <span class="src">(${n} from Kontoro, each with how its value changes)</span></li>` : '';
  byId('kontoroSum').innerHTML = `<ul class="ksum">${line}${things}</ul>${neg}${loans}`;
  const past = pastBalances(snap, map, fx(), splits).length;
  byId('kontoroPastBox').hidden = past === 0;
  byId('kontoroPastN').textContent = `${past} earlier date${past === 1 ? '' : 's'}`;
}

/** Opens the dialog for a snapshot. */
export function openKontoro(s: Snapshot): void {
  snap = s; map = loadMap(); splits = loadSplits();
  byId('kontoroFrom').textContent = `Balances at the end of ${fmtDate(s.asOf)}, ${s.accounts.length} account${s.accounts.length === 1 ? '' : 's'}. Choose where each one goes in the plan; your choices are remembered on this device. The file stays on this device.`;
  rows();
  byId<HTMLDialogElement>('kontoroDlg').showModal();
}

/** Wires the dialog once. `done` redraws the page and says what happened. */
export function initKontoro(done: (msg: string) => void): void {
  const dlg = byId<HTMLDialogElement>('kontoroDlg');
  byId('kontoroRows').addEventListener('change', e => {
    const el = e.target as HTMLSelectElement | HTMLInputElement;
    if (el.dataset.acc && snap) {
      const id = el.dataset.acc, a = snap.accounts.find(x => x.id === id);
      map = { ...map, [id]: el.value as Bucket };
      // first split: the plan's ASK today (at most the whole account) as the starting amount
      if (el.value === 'split' && splits[id] === undefined && a) {
        const v = toDkk(a.balance, a.currency, a.dkk, fx());
        if (v !== null) splits = { ...splits, [id]: askShare(S.base.ask, v) };
      }
      rows();
      byId(el.id)?.focus();
      if (el.value === 'split') byId(`ks${el.id.slice(2)}`)?.focus();
      return;
    }
    if (el.dataset.split && snap) setSplit(el as HTMLInputElement);
  });
  // Enter in the amount takes it, without closing the dialog
  byId('kontoroRows').addEventListener('keydown', e => {
    const el = e.target as HTMLInputElement;
    if (e.key === 'Enter' && el.dataset.split) { e.preventDefault(); setSplit(el); }
  });
  function setSplit(el: HTMLInputElement): void {
    const a = snap?.accounts.find(x => x.id === el.dataset.split), v = a ? toDkk(a.balance, a.currency, a.dkk, fx()) : null;
    if (!a || v === null) return;
    const n = parseNumber(el.value, 'money'), share = Number.isFinite(n) ? askShare(inputToEngine(n, 'money', S.cur, S.inp.eurDkk), v) : splits[a.id] ?? 0;
    splits = { ...splits, [a.id]: share };
    el.value = formatInput(v * share, 'money', S.cur, S.inp.eurDkk);
    byId(`ksr${el.dataset.i}`).innerHTML = splitRest(v, share);
    summary();
  }
  dlg.addEventListener('close', () => {
    if (dlg.returnValue !== 'apply' || !snap) return;
    const s = snap, mine = Object.fromEntries(s.accounts.map(a => [a.id, bucketOf(a, map)])) as Mapping;
    storeMap(mine);
    const sp = Object.fromEntries(s.accounts.filter(a => mine[a.id] === 'split').map(a => [a.id, splits[a.id] ?? 0])) as Splits;
    storeSplits(sp);
    const { b, skipped } = totals(s, mine, fx(), sp), f = formBalances(b);
    pushHistory('the Kontoro update', false, true);
    editBaseline(base => ({ ...base, cash: f.cash, ask: f.ask, depot: f.depot, pension: f.pension, things: thingsFromSnapshot(s, mine, fx(), base.things, base.startDate) }));
    // homes, loans and things: Kontoro's when an account goes there, else the plan's (today's values, also for past dates)
    const cards = balancesToday(S.base);
    const checkIn = (date: string, x: Balances, past: boolean) => {
      const { homeFrom, debtFrom, thingsFrom, ...c } = checkInBalances(x, s, mine, cards);
      const homesNow = (homeFrom === 'cards' || debtFrom === 'cards') && (c.home || c.debt), thingsNow = thingsFrom === 'cards' && c.things > 0;
      const approx = past && (homesNow || thingsNow) ? `; ${homesNow && thingsNow ? 'homes and things' : homesNow ? 'homes' : 'things'} at today's values` : '';
      S.track = upsertCheckIn(S.track, { id: newId(), date, ...c, note: `From Kontoro${approx}` });
    };
    checkIn(s.asOf, b, false);
    const past = byId<HTMLInputElement>('kontoroPast').checked ? pastBalances(s, mine, fx(), sp) : [];
    for (const p of past) checkIn(p.date, p.b, true);
    save();
    const left = skipped.length ? ` Left out (no exchange rate): ${skipped.map(a => a.name).join(', ')}.` : '';
    const nt = S.base.things.filter(t => s.accounts.some(a => a.id === t.id)).length;
    done(`Updated your balances${nt ? ` and ${nt} thing${nt === 1 ? '' : 's'} you own` : ''} from Kontoro (${fmtDate(s.asOf)}) and recorded ${1 + past.length} check-in${past.length ? 's' : ''}; Undo brings yours back.${left}`);
    snap = null;
  });
}

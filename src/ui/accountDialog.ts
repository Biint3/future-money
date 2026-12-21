// The account dialog of plan.kontoro.app: sign up or sign in with an email code, choose between two plans when the
// account and this browser hold different ones, and, signed in, sign out or delete the account.
import { checkKey, codeMessage, deleteAccount, sendCode, signOut, verify, verifyMessage } from './account';
import type { Cloud } from './cloud';
import { esc } from './format';
import { prepareCheck, takeToken } from './humanCheck';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
type View = 'email' | 'code' | 'choose' | 'account' | 'delete';
const when = (ms: number) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

let email = '';
let chosen: ((c: 'account' | 'browser') => void) | null = null;

function show(v: View): void {
  for (const p of byId('acctDlg').querySelectorAll<HTMLElement>('[data-v]')) p.hidden = p.dataset.v !== v;
  say('');
  const first = byId('acctDlg').querySelector<HTMLElement>(`[data-v="${v}"] input, [data-v="${v}"] .btn.primary`);
  first?.focus();
  // (its box sits under both steps, as a new code needs a new check)
  byId('acctHuman').hidden = v !== 'email' && v !== 'code';
  if (v === 'email' && checkKey) void prepareCheck(byId('acctHuman'), checkKey, () => say('Tick the box below to show you are a person.'));
}
const say = (t: string) => { byId('acctMsg').textContent = t; };
function busy(b: HTMLButtonElement, on: boolean, label?: string): void {
  b.disabled = on;
  if (label) b.textContent = label;
}

/** Opens the dialog: the sign-in steps when signed out, the account when signed in. */
export function openAccount(cloud: Cloud): void {
  const dlg = byId<HTMLDialogElement>('acctDlg');
  if (cloud.status.via === 'site' && cloud.status.email) {
    byId('acctWho').innerHTML = `Signed in as <b>${esc(cloud.status.email)}</b>. Your plan, scenarios and check-ins are saved to this account as you work, and open on any device you sign in on.`;
    show('account');
  } else show('email');
  if (!dlg.open) dlg.showModal();
  dlg.querySelector<HTMLElement>(':not([hidden]) > input, :not([hidden]) > .btn.primary')?.focus();
}

/** Wires the dialog once. */
export function wireAccount(cloud: Cloud): void {
  const dlg = byId<HTMLDialogElement>('acctDlg');
  const emailIn = byId<HTMLInputElement>('acctEmail'), codeIn = byId<HTMLInputElement>('acctCode');
  const send = byId<HTMLButtonElement>('acctSend'), check = byId<HTMLButtonElement>('acctCheck');

  async function ask(): Promise<void> {
    email = emailIn.value.trim();
    if (!emailIn.checkValidity() || !email) { say(codeMessage('email')); emailIn.focus(); return; }
    busy(send, true, 'Sending…');
    const a = await sendCode(email, checkKey ? await takeToken() : '');
    busy(send, false, 'Send me a code');
    if (a !== 'sent') { say(codeMessage(a)); return; }
    byId('acctSent').innerHTML = `We sent a 6-digit code to <b>${esc(email)}</b>. It works for 10 minutes. Not there? Look in the spam folder.`;
    codeIn.value = '';
    show('code');
  }
  async function signIn(): Promise<void> {
    const code = codeIn.value.replace(/\D/g, '');
    if (code.length !== 6) { say('The code has 6 digits.'); codeIn.focus(); return; }
    busy(check, true, 'Signing in…');
    const a = await verify(email, code);
    busy(check, false, 'Sign in');
    if (!a.ok) { say(verifyMessage(a)); codeIn.select(); return; }
    await cloud.signedIn(a.email, accountAt => new Promise(res => {
      byId('acctBoth').textContent = `Your account already has a plan, last saved on ${when(accountAt)}, and this browser has a different one. Which one do you want to keep?`;
      chosen = res;
      show('choose');
    }));
    if (dlg.open) {
      openAccount(cloud);
      say(cloud.status.state === 'error' ? 'Signed in, but the plan could not be saved just now; it will try again on your next change.' : a.isNew ? 'Account made. Your plan is saved to it.' : 'Signed in. Your plan is saved to your account.');
    }
  }

  send.onclick = () => { void ask(); };
  emailIn.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); void ask(); } };
  check.onclick = () => { void signIn(); };
  codeIn.oninput = () => { if (codeIn.value.replace(/\D/g, '').length === 6) void signIn(); };
  codeIn.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); void signIn(); } };
  byId('acctOther').onclick = () => show('email');
  byId('acctResend').onclick = () => { void ask(); };
  byId('acctUseAccount').onclick = () => { chosen?.('account'); chosen = null; };
  byId('acctUseBrowser').onclick = () => { chosen?.('browser'); chosen = null; };
  byId('acctOut').onclick = async () => {
    if (!await signOut()) { say('Could not reach the server. Try again.'); return; }
    cloud.signedOut();
    dlg.close();
  };
  byId('acctDel').onclick = () => show('delete');
  byId('acctDelNo').onclick = () => openAccount(cloud);
  byId('acctDelYes').onclick = async () => {
    if (!await deleteAccount()) { say('Could not reach the server. Nothing was deleted; try again.'); return; }
    cloud.signedOut();
    show('email');
    say('Your account and the plan saved in it are deleted. The copy in this browser stays.');
  };
  for (const b of dlg.querySelectorAll<HTMLButtonElement>('[data-close]')) b.onclick = () => dlg.close();
  // while choosing, Escape doesn't close: one of the two plans has to be picked
  dlg.addEventListener('cancel', e => { if (chosen) e.preventDefault(); });
  dlg.addEventListener('close', () => { if (chosen) { chosen('account'); chosen = null; } });
}

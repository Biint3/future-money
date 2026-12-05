// @ts-nocheck  -- ported from the v1 single-file page; typing it is a roadmap item
import * as echarts from 'echarts';
import * as E from '../engine';
import type { Inputs } from '../engine';

const FIELDS = [
 ['Timeline', [
  ['startYear','Start year','int'],['startAge','Age at start','int'],['retireAge','Retirement age','int'],['endAge','Plan until age','int']]],
 ['Income & pension', [
  ['salary','Gross salary per year','money'],['salaryGrowth','Salary growth per year','pct'],
  ['pensionOwn','Own pension contribution','pct'],['pensionEmployer','Employer pension contribution','pct'],
  ['payoutAge','Pension payout starts at age','int'],['payoutYears','Payout period (years)','int'],
  ['statePension','State pension (folkepension) per month, today\'s money','money'],['statePensionAge','State pension age','int']]],
 ['Spending', [
  ['living','Living costs per month (excl. housing)','money'],['yearly','Yearly costs (travel, sport)','money'],
  ['rent','Rent + utilities per month (before buying)','money'],['retireSpend','Spending in retirement vs. now','pct']]],
 ['Savings & investing', [
  ['cash','Cash today','money'],['ask','ASK (aktiesparekonto, share savings account) today','money'],['depot','Free investment account (frie midler) today','money'],['pension','Pension savings today','money'],
  ['invest','Monthly investing','money'],['investGrowth','Increase in monthly investing per year','pct'],
  ['bufferMonths','Cash buffer (months of spending)','num'],['sweep','Invest cash above the buffer','bool'],
  ['depotMode','Free account taxed as','sel',[['lager','Yearly on gains (ETFs, lagerbeskatning)'],['realisation','When sold (shares, realisation)']]]]],
 ['Home purchase', [
  ['buy','Buy a home','bool'],['buyYear','Purchase year','int'],['price','Price','money'],['downPct','Down payment','pct'],
  ['mortgagePct','Realkredit loan (mortgage credit) share','pct'],['mortgageRate','Mortgage interest','pct'],['bidrag','Bidragssats (lender margin)','pct'],
  ['mortgageTerm','Mortgage term (years)','int'],['ioYears','Interest-only years','int'],
  ['bankRate','Bank loan interest','pct'],['bankTerm','Bank loan term (years)','int'],['appreciation','Home price growth per year','pct'],
  ['ownerCosts','Fællesudgifter (association charges) + insurance per month','money'],['utilities','Utilities per month after buying','money'],
  ['maintenance','Maintenance per year (% of value)','pct'],['landShare','Land share of value','pct'],['grundPromille','Grundskyld (land tax) ‰ of land value','num'],['otherClosing','Other buying costs (lawyer, fees)','money']]],
 ['Markets', [
  ['inflation','Inflation','pct'],['eqReturn','Stock return per year','pct'],['eqVol','Stock volatility','pct'],
  ['penReturn','Pension return per year','pct'],['penVol','Pension volatility','pct'],['cashRate','Cash interest','pct'],['swr','Safe withdrawal rate','pct'],['eurDkk','DKK per €','num']]],
 ['Tax', [
  ['kommune','Kommuneskat (municipal tax)','pct'],['kirke','Kirkeskat (church tax)','pct'],['thresholdIndex','Yearly indexation of tax thresholds','pct'],
  ['flatIncome','Flat system: income tax','pct'],['flatGains','Flat system: tax on gains','pct']]],
];
const KEY = 'nw-proj-v1';
let S: { cur: 'EUR'|'DKK'; real: boolean; inp: Inputs } = { cur:'EUR', real:true, inp:{...E.DEFAULTS} };
try { const s = JSON.parse(localStorage.getItem(KEY)||'null'); if (s && s.inp) S = { ...S, ...s, inp:{...E.DEFAULTS, ...s.inp} }; } catch(e) {}
const hist = [];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e) {} };
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rate = () => S.cur === 'EUR' ? S.inp.eurDkk : 1;

function fmt(dkk, digits){ // compact money in chosen currency
  const v = dkk / rate(), a = Math.abs(v), u = S.cur==='EUR' ? '€' : 'kr';
  const s = a >= 1e6 ? (v/1e6).toFixed(digits ?? (a>=1e7?1:2)) + ' M' : a >= 1e3 ? Math.round(v/1e3) + ' k' : Math.round(v) + ' ';
  return S.cur==='EUR' ? s.replace(/ $/,'') + ' ' + u : s + ' ' + u;
}

// ---- inputs ----
function renderFields(){
  $('fields').innerHTML = FIELDS.map(([g, list], gi) => `<details ${gi<2||gi===4?'open':''}><summary>${g}</summary>${list.map(([k,l,t,opts]) => {
    if (t==='bool') return `<div class="chk"><input type="checkbox" id="f_${k}"><label for="f_${k}">${esc(l)}</label></div>`;
    if (t==='sel') return `<div class="f"><label for="f_${k}">${esc(l)}</label><select id="f_${k}">${opts.map(([v,n])=>`<option value="${v}">${esc(n)}</option>`).join('')}</select></div>`;
    const unit = t==='money' ? (S.cur==='EUR'?'€':'kr') : t==='pct' ? '%' : '';
    return `<div class="f"><label for="f_${k}">${esc(l)}${unit?` <span class="u">${unit}</span>`:''}</label><input id="f_${k}" inputmode="decimal" data-t="${t}"></div>`;
  }).join('')}</details>`).join('');
  fillFields();
}
function fillFields(){
  for (const [,list] of FIELDS) for (const [k,,t] of list) {
    const el = $('f_'+k), v = S.inp[k];
    if (t==='bool') el.checked = !!v;
    else if (t==='sel') el.value = v;
    else if (t==='money') el.value = Math.round(v / rate()).toLocaleString('da-DK');
    else if (t==='pct') el.value = +(v*100).toFixed(2);
    else el.value = v;
  }
  document.querySelectorAll('.u').forEach(u => { if (u.textContent==='€'||u.textContent==='kr') u.textContent = S.cur==='EUR'?'€':'kr'; });
}
function readField(el){
  const k = el.id.slice(2), t = el.dataset.t;
  let v;
  if (el.type==='checkbox') v = el.checked;
  else if (el.tagName==='SELECT') v = el.value;
  else {
    const n = parseFloat(String(el.value).replace(/\./g,'').replace(',', '.').replace(/[^\d.\-]/g,''));
    if (!isFinite(n)) return;
    v = t==='money' ? n * rate() : t==='pct' ? n/100 : n;
  }
  hist.push(JSON.stringify(S.inp)); if (hist.length>50) hist.shift();
  S.inp[k] = v; save(); update();
}

// ---- charts ----
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#888';
const resolve = v => { const d = document.createElement('i'); d.style.color = v; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
let c1, c2;
function initCharts(){ c1 = echarts.init($('chart1')); c2 = echarts.init($('chart2')); const ro = new ResizeObserver(()=>{c1.resize();c2.resize();}); ro.observe($('chart1')); ro.observe($('chart2')); }

function update(){
  const res = E.run(S.inp), Y = res.years, I = res.inputs;
  const val = (r,k) => (S.real ? r[k]/r.deflator : r[k]) / rate();
  const ms = E.milestones(res, S.real);
  const C = { ink:resolve('var(--ink)'), mute:resolve('var(--mute)'), rule:resolve('var(--rule)'), bg:resolve('var(--bg)'), route:resolve('var(--route)'),
    s:[1,2,3,4,5].map(i=>resolve(`var(--s${i})`)) };
  const ages = Y.map(r=>r.age);
  const basis = S.real ? "today's money" : 'nominal';

  // headline
  const ret = Y.find(r=>r.age===I.retireAge) || Y[Y.length-1];
  $('headline').textContent = `${fmt(S.real?ret.netWorth/ret.deflator:ret.netWorth)} by ${ret.age}${ms.fiAge && ms.fiAge < I.retireAge ?`, work optional from ${ms.fiAge}`:''}`;
  $('subline').textContent = `Net worth at retirement (${basis}), ${E.TAX_SYSTEM_NAMES[I.taxSystem]}. Median market path; uncertainty bands come in the next version.`;
  const kp = [
    [fmt(ms.atRetire*rate()/rate()), `Net worth at ${I.retireAge}`],
    [ms.fiAge ? (ms.fiAge < I.retireAge ? `Age ${ms.fiAge}` : `Age ${ms.fiAge}, after retiring`) : 'Not reached', `Financial independence (${(I.swr*100).toFixed(1)}% rule)`],
    [ms.millionEur ? `Age ${ms.millionEur}` : 'Not reached', `Net worth passes 1 M€`],
    [ms.debtFree ? `Age ${ms.debtFree}` : (I.buy?'After '+I.endAge:'No loans'), 'Debt-free'],
    [ms.ranOut ? `Age ${ms.ranOut}` : `Past ${I.endAge}`, 'Money lasts until'],
  ];
  $('kpis').innerHTML = kp.map(([b,s])=>`<div class="kpi"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');

  const al = [];
  if (res.ranOut) al.push(`Cash and investments run out at age ${res.ranOut}. Lower spending, retire later or save more.`);
  if (res.buyShortfall > 0) al.push(`The home purchase in ${I.buyYear} needs ${fmt(res.buyShortfall)} more cash than you have, so the model goes into overdraft.`);
  const lowCash = Y.find(r => r.working && r.cash < 0); if (lowCash && !res.buyShortfall) al.push(`Cash goes negative at age ${lowCash.age}: spending exceeds income and investments.`);
  $('alerts').innerHTML = al.map(a=>`<div class="warn">${esc(a)}</div>`).join('');

  // chart 1: stacked areas
  const series = [['Cash','cash'],['ASK','ask'],['Free account','depot'],['Pension','pension'],['Home equity','equity']];
  $('keys1').innerHTML = series.map(([n],i)=>`<span><i style="background:var(--s${i+1})"></i>${n}</span>`).join('') + `<span><i style="background:var(--ink);height:3px"></i>Total</span>`;
  const total = Y.map(r=>val(r,'netWorth')); const maxT = Math.max(...total);
  const mk = [];
  if (ms.fiAge) mk.push({ name:'Financial independence', coord:[String(ms.fiAge), total[ms.fiAge-I.startAge]] });
  if (ms.millionEur) mk.push({ name:'1 M€', coord:[String(ms.millionEur), total[ms.millionEur-I.startAge]] });
  if (ms.debtFree) mk.push({ name:'Debt-free', coord:[String(ms.debtFree), total[ms.debtFree-I.startAge]] });
  const vlines = [{ xAxis:String(I.retireAge), label:{formatter:'Retire'} }];
  if (I.buy && I.buyYear>=I.startYear) vlines.push({ xAxis:String(I.startAge + I.buyYear - I.startYear), label:{formatter:'Buy home'} });
  const narrow = $('chart1').clientWidth < 520;
  const axisFmt = v => { const a=Math.abs(v); return a>=1e6?(v/1e6)+'M':a>=1e3?(v/1e3)+'k':v; };
  const tip = { trigger:'axis', backgroundColor:resolve('var(--panel)'), borderColor:C.rule, textStyle:{color:C.ink, fontFamily:'Overpass'},
    valueFormatter: v => fmt(v*rate()) };
  c1.setOption({
    animationDuration:500, textStyle:{fontFamily:'Overpass, system-ui, sans-serif'},
    grid:{left:56,right:narrow?16:96,top:40,bottom:36},
    tooltip:{...tip, formatter: ps => { const r = Y[ps[0].dataIndex]; return `<b>Age ${r.age} · ${r.year}</b><br>` + ps.map(p=>`${p.marker}${p.seriesName}: <b>${fmt(p.value*rate())}</b>`).join('<br>') + `<br>Debt: ${fmt(val(r,'debt')*rate())}`; } },
    xAxis:{type:'category',data:ages.map(String),boundaryGap:false,axisLine:{lineStyle:{color:C.rule}},axisLabel:{color:C.mute,interval:narrow?9:4},axisTick:{show:false}},
    yAxis:{type:'value',axisLabel:{color:C.mute,formatter:axisFmt},splitLine:{lineStyle:{color:C.rule,opacity:.6}}},
    series:[
      ...series.map(([n,k],i)=>({ name:n, type:'line', stack:'nw', symbol:'none', lineStyle:{width:1,color:C.bg}, areaStyle:{color:C.s[i],opacity:.92}, itemStyle:{color:C.s[i]},
        emphasis:{focus:'series'}, data:Y.map(r=>Math.max(0,val(r,k))),
        endLabel: narrow ? undefined : { show:true, formatter: p => p.value < maxT*0.05 ? '' : p.seriesName, color:C.ink, fontSize:12 } })),
      { name:'Total', type:'line', symbol:'none', lineStyle:{width:2.5,color:C.ink}, itemStyle:{color:C.ink}, data:total,
        markPoint:{ symbol:'circle', symbolSize:10, itemStyle:{color:C.route,borderColor:C.bg,borderWidth:2}, label:{position:'left',distance:8,color:C.ink,fontSize:12,formatter:p=>p.name}, data:mk },
        markLine:{ symbol:'none', silent:true, lineStyle:{color:C.mute,type:'dashed'}, label:{color:C.mute,fontSize:12,position:'end'}, data:vlines } },
    ],
  }, true);

  // chart 2: income use
  const uses = [['Income tax & AM-bidrag', r=>r.incomeTax], ['Investment & property taxes', r=>r.shareTax+r.askTax+r.palTax+r.propTax], ['Housing', r=>r.housing - r.principalPaid], ['Living costs', r=>r.living], ['Left to save', null]];
  const ucol = [C.s[1], C.s[2], C.s[4], C.s[0], C.s[3]];
  $('keys2').innerHTML = uses.map(([n],i)=>`<span><i style="background:${ucol[i]}"></i>${n}</span>`).join('') + `<span><i style="background:var(--ink);height:3px"></i>Income before tax</span>`;
  const inc = Y.map(r => r.gross + r.penPay + r.statePen);
  const dv = (r, x) => (S.real ? x/r.deflator : x) / rate();
  const data = uses.map(([n,fn]) => Y.map((r,i) => { if (fn) return dv(r, fn(r)); const spent = uses.slice(0,4).reduce((s,[,g])=>s+g(r),0); return dv(r, inc[i] - spent); }));
  c2.setOption({
    animationDuration:500, textStyle:{fontFamily:'Overpass, system-ui, sans-serif'},
    grid:{left:56,right:16,top:16,bottom:36},
    tooltip:{...tip, axisPointer:{type:'shadow'}, formatter: ps => { const r=Y[ps[0].dataIndex]; return `<b>Age ${r.age} · ${r.year}</b><br>`+ps.map(p=>`${p.marker}${p.seriesName}: <b>${fmt(p.value*rate())}</b>`).join('<br>'); } },
    xAxis:{type:'category',data:ages.map(String),axisLine:{lineStyle:{color:C.rule}},axisLabel:{color:C.mute,interval:narrow?9:4},axisTick:{show:false}},
    yAxis:{type:'value',axisLabel:{color:C.mute,formatter:axisFmt},splitLine:{lineStyle:{color:C.rule,opacity:.6}}},
    series:[
      ...uses.map(([n],i)=>({ name:n, type:'bar', stack:'u', barCategoryGap:'18%', itemStyle:{color:ucol[i], borderColor:C.bg, borderWidth:narrow?0:1}, data:data[i] })),
      { name:'Income before tax', type:'line', symbol:'none', step:false, lineStyle:{width:2,color:C.ink}, itemStyle:{color:C.ink}, data:Y.map((r,i)=>dv(r,inc[i])) },
    ],
  }, true);

  // table
  const cols = [['Age',r=>r.age],['Year',r=>r.year],['Income',r=>fmt((S.real?(r.gross+r.penPay+r.statePen)/r.deflator:(r.gross+r.penPay+r.statePen)))],
    ['Taxes',r=>fmt(dvk(r,r.incomeTax+r.shareTax+r.askTax+r.palTax+r.propTax))],['Housing',r=>fmt(dvk(r,r.housing))],['Living',r=>fmt(dvk(r,r.living))],
    ['Invested',r=>fmt(dvk(r,r.invested-r.withdrawn))],['Cash',r=>fmt(dvk(r,r.cash))],['ASK',r=>fmt(dvk(r,r.ask))],['Free acct',r=>fmt(dvk(r,r.depot))],
    ['Pension',r=>fmt(dvk(r,r.pension))],['Home',r=>fmt(dvk(r,r.home))],['Debt',r=>fmt(dvk(r,r.debt))],['Net worth',r=>fmt(dvk(r,r.netWorth))]];
  function dvk(r,x){ return S.real ? x/r.deflator : x; }
  $('panelT').innerHTML = `<p class="cap note">All figures in ${basis}, ${S.cur==='EUR'?'€':'DKK'}. Invested is net of withdrawals.</p><div class="scroll"><table><thead><tr>${cols.map(c=>`<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${Y.map(r=>`<tr class="${r.age===I.retireAge?'ret':''}">${cols.map(c=>`<td>${esc(c[1](r))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

// ---- model check & rules (static per load) ----
function renderCheck(){
  $('panelC').innerHTML = `<p>The engine was checked against the original spreadsheet (Money_check_v4, sheet <i>Future calculation</i>): a replica of the sheet's own logic reproduced its totals to within 0.001% at every checked age. Differences in this projection therefore come from the corrected rules below, not from arithmetic. The check runs as a test in <code>tests/replica.test.ts</code>.</p>
  <ul class="check">
   <li>Home purchase is now in the cash flow and in net worth (the old Asset block was disconnected).</li>
   <li>Starting balances are inputs, not hard-coded cells.</li>
   <li>Pension contributions are a share of each year's salary, paid before income tax with 8% AM-bidrag (labour market contribution), and returns pay 15.3% PAL-skat (pension return tax).</li>
   <li>Income tax uses the 2026 brackets instead of a flat 37%.</li>
   <li>Retirement is modelled: salary stops, spending changes, pensions pay out, investments are drawn down.</li>
   <li>Results can be shown in today's money.</li>
  </ul>`;
  $('panelA').innerHTML = `<p>Denmark, 2026 amounts, indexed each year by the rate you set. Change any rate in the Tax group; other countries can be added as new tax modules.</p>
  <div class="scroll"><table><thead><tr><th>Rule</th><th>Value used</th></tr></thead><tbody>${[
   ['AM-bidrag','8% of salary and of employer-scheme pension contributions'],['Bundskat (bottom-bracket tax)','12.01% above personfradrag 54,100 kr'],
   ['Mellemskat (middle bracket)','7.5% above 641,200 kr'],['Topskat','7.5% above 777,900 kr'],['Top-topskat','5% above 2,592,700 kr'],
   ['Beskæftigelsesfradrag (employment deduction)','12.75%, max 63,300 kr; jobfradrag 4.5% above 235,200 kr, max 3,100 kr'],
   ['Negative capital income','Deducted at the municipal rate, plus 8% extra on the first 50,000 kr'],
   ['Aktieindkomst (share income)','27% up to 79,400 kr, 42% above'],['ASK','17% on yearly gains; cap 174,200 kr (2026), 257,300 kr (2027), 334,300 kr (2028), 514,600 kr from 2029 per the Nov 2026 agreement'],
   ['PAL-skat','15.3% on yearly pension returns'],['Ejendomsværdiskat (home value tax)','5.1‰ of 80% of value up to 10,018,000 kr, 14‰ above'],
   ['Grundskyld','Your promille × land value × 80%'],['Tinglysning (registration fees)','Deed 1,850 kr + 0.6%; mortgage 1,825 kr + 1.45%'],
  ].map(r=>`<tr><td>${r[0]}</td><td style="white-space:normal;text-align:left">${r[1]}</td></tr>`).join('')}</tbody></table></div>
  <p class="note">Not yet modelled: aldersopsparing limits, senior employment deduction, the ASK cap agreement still needing legislation, freezes on property tax increases, selling the home. State pension is an estimate you can edit.</p>`;
}

// ---- wiring ----
$('taxSystem').innerHTML = Object.entries(E.TAX_SYSTEM_NAMES).map(([id,n])=>`<option value="${id}">${esc(n)}</option>`).join('');
$('taxSystem').value = S.inp.taxSystem;
$('taxSystem').addEventListener('change', e => { hist.push(JSON.stringify(S.inp)); S.inp.taxSystem = e.target.value; save(); update(); });
const setSeg = () => { $('curEUR').setAttribute('aria-pressed', S.cur==='EUR'); $('curDKK').setAttribute('aria-pressed', S.cur==='DKK'); $('basisReal').setAttribute('aria-pressed', S.real); $('basisNom').setAttribute('aria-pressed', !S.real); };
$('curEUR').onclick = () => { S.cur='EUR'; setSeg(); fillFields(); save(); update(); };
$('curDKK').onclick = () => { S.cur='DKK'; setSeg(); fillFields(); save(); update(); };
$('basisReal').onclick = () => { S.real=true; setSeg(); save(); update(); };
$('basisNom').onclick = () => { S.real=false; setSeg(); save(); update(); };
$('fields').addEventListener('change', e => { if (e.target.id?.startsWith('f_')) readField(e.target); });
$('undo').onclick = () => { const h = hist.pop(); if (h) { S.inp = JSON.parse(h); $('taxSystem').value=S.inp.taxSystem; fillFields(); save(); update(); } };
$('reset').onclick = () => { hist.push(JSON.stringify(S.inp)); S.inp = {...E.DEFAULTS}; $('taxSystem').value=S.inp.taxSystem; fillFields(); save(); update(); };
const tabs = [['tabT','panelT'],['tabC','panelC'],['tabA','panelA']];
tabs.forEach(([t,p]) => $(t).onclick = () => tabs.forEach(([t2,p2]) => { $(t2).setAttribute('aria-selected', t2===t); $(p2).hidden = t2!==t; }));
const themeObs = new MutationObserver(() => update()); themeObs.observe(document.documentElement, { attributes:true, attributeFilter:['data-theme'] });
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => update()); } catch(e) {}

setSeg(); renderFields(); renderCheck();
initCharts(); update();
{
'use strict';
/* Routes (plain hash names): #section-XVI  #chapter-84  #heading-8471  #code-84713000[-31]
   #tcos-84  #rules  #search?q=words   (empty = home) */
const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n).toLocaleString('en-AU');
const dig = s => String(s).replace(/\D/g, '');
const cache = new Map();
/* priority 'low' is for prefetches only: it never delays the data the current view is waiting for */
const getJSON = (url, priority) => {
  if (!cache.has(url)) cache.set(url, fetch(url, priority ? { priority } : undefined).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { cache.delete(url); throw e; }));
  return cache.get(url);
};
const chapterData = (n, p) => getJSON(`data/ch/${n}.json`, p);
const tcoData = (n, p) => getJSON(`data/tco/${n}.json`, p).catch(() => ({}));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const opDate = s => { const m = /^(\d+)\/(\d+)\/(\d+)$/.exec(s || ''); if (!m) return s || ''; const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return `${+m[1]} ${MONTHS[+m[2] - 1]} ${y}`; };
const ABBR = { NZ: 'New Zealand', PG: 'Papua New Guinea', FI: 'Forum Island Countries', DC: 'Developing Countries (Sch 1 Pt 3)', LDC: 'Least Developed Countries (Sch 1 Pt 2)', SG: 'Singapore', CA: 'Canada', DCS: 'Developing Countries and Places (Sch 1 Pt 4)', DCT: 'Hong Kong, Korea, Singapore and Taiwan (Sch 1 Pt 5)', HK: 'Hong Kong', KR: 'Korea, Republic of', TW: 'Taiwan' };
const ABF = 'https://www.abf.gov.au';
const abfSec = id => `${ABF}/importing-exporting-and-manufacturing/tariff-classification/current-tariff/schedule-3/section-${id.toLowerCase()}`;
const abfCh = n => `${abfSec(SEC_OF[n].id)}/chapter-${n}`;
const abfTco = d => `${ABF}/tariff-classification-subsite/Pages/TariffConcessionOrders.aspx?tcn=${d}`;
const abfLink = (url, label) => `<a class="abf" href="${esc(url)}" target="_blank" rel="noopener">${esc(label)} <span aria-hidden="true">↗</span><span class="vh"> (opens in a new tab)</span></a>`;
const fmtCode = d => d.length <= 4 ? d : d.length <= 6 ? d.slice(0, 4) + '.' + d.slice(4) : d.slice(0, 4) + '.' + d.slice(4, 6) + '.' + d.slice(6, 8);

let TREE, SEC_OF = {}, CH_META = {}, HEAD_T = {};
const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 1600); };
const copy = (text, label) => navigator.clipboard ? navigator.clipboard.writeText(text).then(() => toast(`Copied ${label || text}`), () => toast('Copy not allowed here')) : toast('Copy needs an https page');
/* One polite live region for screen-reader-only status (result counts), debounced so typing does not spam it */
const announce = msg => { clearTimeout(announce.h); announce.h = setTimeout(() => { $('#announce').textContent = msg; }, 700); };

/* ------------------------------------------------ shared pieces */
const crumbs = items => `<nav aria-label="Breadcrumb"><ol class="crumbs"><li><a href="#">Schedule 3</a></li>${items.map(([h, t]) => `<li>${h ? `<a href="${h}">${esc(t)}</a>` : `<span aria-current="page">${esc(t)}</span>`}</li>`).join('')}</ol></nav>`;
const secCrumb = id => [`#section-${id}`, `Section ${id}`];
const chCrumb = n => [`#chapter-${n}`, `Chapter ${n}`];

function rateHTML(r) {
  if (!r || !r.length) return '';
  const [g, ...rest] = r;
  return `<span class="r0">${esc(g)}</span>` + rest.map(p => {
    const m = /^([A-Z]{2,4}):\s*(.*)$/.exec(p);
    return m ? `<span class="rp"><abbr title="${esc(ABBR[m[1]] || m[1])}">${esc(m[1])}</abbr> ${esc(m[2])}</span>` : `<span class="rp">${esc(p)}</span>`;
  }).join('');
}

/* Notes: a sticky tabbed aside on wide screens; below 1100px a button opens the same tabs in a modal <dialog>. */
function notesPanel(ch, sec) {
  const tabs = [];
  if (ch?.notes) tabs.push(['cn', `Chapter ${ch.n} notes`, ch.notes]);
  if (sec?.notes) tabs.push(['sn', `Section ${sec.id} notes`, sec.notes]);
  if (!tabs.length) return { aside: '<p class="empty notes-none">No section or chapter notes.</p>', btn: '', dlg: '' };
  const bar = (p, focus) => `<div class="tabs" role="tablist" aria-label="Notes">${tabs.map((t, i) => `<button type="button" role="tab" id="${p}-${t[0]}-tab" aria-controls="${p}-${t[0]}" aria-selected="${i === 0}" tabindex="${i ? -1 : 0}" data-tab${focus && !i ? ' autofocus' : ''}>${esc(t[1])}</button>`).join('')}</div>`;
  const panes = p => tabs.map((t, i) => `<div class="notes" role="tabpanel" id="${p}-${t[0]}" aria-labelledby="${p}-${t[0]}-tab" tabindex="0" ${i ? 'hidden' : ''}>${t[2]}</div>`).join('');
  const label = tabs.map(t => t[1].replace(' notes', '')).join(' and ') + ' notes';
  return {
    aside: `<aside class="aside ntabs" aria-label="Notes">${bar('a')}${panes('a')}</aside>`,
    btn: `<button type="button" class="btn notesbtn" data-opennotes aria-haspopup="dialog">${esc(label)}</button>`,
    dlg: `<dialog id="notesdlg" class="ndlg ntabs" closedby="any" aria-labelledby="notesdlg-t">
      <div class="ndlg-h"><div class="ndlg-top"><h1 id="notesdlg-t">${esc(label)}</h1><form method="dialog"><button class="btn sm">Close</button></form></div>${bar('d', true)}</div>
      <div class="ndlg-b">${panes('d')}</div></dialog>`
  };
}
function selectTab(b) {
  const root = b.closest('.ntabs');
  root.querySelectorAll('[role=tab]').forEach(x => { const on = x === b; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; });
  root.querySelectorAll('[role=tabpanel]').forEach(p => p.hidden = p.id !== b.getAttribute('aria-controls'));
}
app.addEventListener('click', e => {
  const b = e.target.closest('[data-tab]');
  if (b) selectTab(b);
  if (e.target.closest('[data-opennotes]')) $('#notesdlg')?.showModal();
});
/* Tabs keyboard model (ARIA tabs): arrows, Home and End move between tabs and select them */
app.addEventListener('keydown', e => {
  const t = e.target.closest('[role=tab]');
  if (!t) return;
  const tabs = [...t.parentElement.querySelectorAll('[role=tab]')];
  let k = tabs.indexOf(t);
  if (e.key === 'ArrowRight') k = (k + 1) % tabs.length;
  else if (e.key === 'ArrowLeft') k = (k - 1 + tabs.length) % tabs.length;
  else if (e.key === 'Home') k = 0;
  else if (e.key === 'End') k = tabs.length - 1;
  else return;
  e.preventDefault();
  tabs[k].click();
  if (tabs[k].isConnected) tabs[k].focus();
});
/* closedby="any" (click outside closes) is not in Safari yet: same behaviour by pointer position */
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, d) => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  let pressedOutside = false;
  app.addEventListener('pointerdown', e => { const d = e.target.closest('dialog[closedby="any"][open]'); pressedOutside = !!d && outside(e, d); });
  app.addEventListener('pointerup', e => { const d = e.target.closest('dialog[closedby="any"][open]'); if (d && pressedOutside && outside(e, d)) d.close(); pressedOutside = false; });
}

/* ------------------------------------------------ views */
function viewHome() {
  const m = TREE.meta;
  document.title = 'Tariff Schedule 3 Navigator';
  return `<div class="wrap">
  <div class="hero">
    <h1>Australian Customs Tariff, Schedule 3</h1>
    <p class="lede">Drill down from section to chapter, heading, tariff subheading and statistical code, with the section and chapter notes and Tariff Concession Orders at every step.</p>
    <div class="figs">
      <div><b>21</b><span>sections</span></div>
      <div><b>${TREE.sections.reduce((a, s) => a + s.chs.length, 0)}</b><span>chapters</span></div>
      <div><b>${fmt(m.headings)}</b><span>headings</span></div>
      <div><b>${fmt(m.lines)}</b><span>tariff lines</span></div>
      <div><b>${fmt(m.tcos)}</b><span>TCOs</span></div>
    </div>
  </div>
  ${TREE.sections.map(s => `<section class="secrow" aria-labelledby="sec-${s.id}">
    <a class="secno" href="#section-${s.id}" aria-hidden="true" tabindex="-1"><small>Section</small>${s.id}</a>
    <div><h2 class="sect" id="sec-${s.id}"><a href="#section-${s.id}"><span class="vh">Section ${s.id}: </span>${esc(s.t)}</a></h2>
      <ul class="chl">${s.chs.map(c => `<li><a href="#chapter-${c.n}" data-pre="${c.n}"><b>${c.n}</b><span>${esc(c.t)}</span></a></li>`).join('')}</ul>
    </div></section>`).join('')}
  </div>`;
}

function viewSection(id) {
  const s = TREE.sections.find(x => x.id === id);
  if (!s) return notFound();
  document.title = `Section ${id} · Schedule 3`;
  return `<div class="wrap">${crumbs([[null, `Section ${id}`]])}
  <h1><span class="num">Section ${id}</span> ${esc(s.t)}</h1>
  <p class="meta">${abfLink(abfSec(id), `Section ${id} on the ABF website`)}</p>
  <div class="grid2"><div>
    <ul class="list">${s.chs.map(c => `<li><a href="#chapter-${c.n}" data-pre="${c.n}"><span class="c">Chapter ${c.n}</span><span class="t">${esc(c.t)}</span><span class="n">${c.hc} headings${c.tc ? ` · ${fmt(c.tc)} TCOs` : ''}</span></a></li>`).join('')}</ul>
    ${s.notes ? `<h2 id="snotes">Section ${id} notes</h2><div class="notes">${s.notes}</div>` : '<p class="empty">This section has no section notes.</p>'}
  </div></div></div>`;
}

async function viewChapter(n) {
  const meta = CH_META[n];
  if (!meta) return notFound();
  const ch = await chapterData(n);
  const sec = SEC_OF[n];
  document.title = `Chapter ${n} · Schedule 3`;
  const np = notesPanel(ch, sec);
  const idx = TREE.sections.flatMap(s => s.chs.map(c => c.n));
  const i = idx.indexOf(n), prev = idx[i - 1], next = idx[i + 1];
  return `<div class="wrap">${crumbs([secCrumb(sec.id), [null, `Chapter ${n}`]])}
  <h1><span class="num">Chapter ${n}</span> ${esc(ch.t)}</h1>
  <p class="meta"><span>Section ${sec.id}: ${esc(sec.t)}</span>${ch.v ? `<span>Version <b>${esc(ch.v.replace(/^V\.?/, ''))}</b></span>` : ''}${ch.op ? `<span>Operative <b>${esc(opDate(ch.op))}</b></span>` : ''}${ch.tcoCount ? `<a class="pill" href="#tcos-${n}">${fmt(ch.tcoCount)} TCO${ch.tcoCount > 1 ? 's' : ''} in this chapter</a>` : ''}${abfLink(abfCh(n), `Chapter ${n} on the ABF website`)}</p>
  <div class="grid2"><div>
    ${np.btn}
    <ul class="list">${ch.hs.map(h => `<li><a href="#heading-${h.c}"><span class="c">${h.c}</span><span class="t">${esc(h.t)}</span><span class="n">${h.rows.length === 1 ? 'single line' : `${h.rows.filter((r, i) => !(h.rows[i + 1] && h.rows[i + 1].l > r.l)).length} lines`}${h.rows.some(r => r.tco) ? ' · TCOs' : ''}</span></a></li>`).join('')}</ul>
    <nav class="pager" aria-label="Chapters">${prev ? `<a href="#chapter-${prev}" data-pre="${prev}" rel="prev">‹ <b>Chapter ${prev}</b> ${esc(CH_META[prev].t)}</a>` : '<span></span>'}${next ? `<a href="#chapter-${next}" data-pre="${next}" rel="next" class="nx"><b>Chapter ${next}</b> ${esc(CH_META[next].t)} ›</a>` : ''}</nav>
  </div>${np.aside}</div>${np.dlg}</div>`;
}

function rowsHTML(h, hitDigits) {
  const rows = h.rows;
  let out = '';
  rows.forEach((r, i) => {
    const kids = rows[i + 1] && rows[i + 1].l > r.l;
    const leaf = !kids;
    const d = dig(r.c);
    const hit = hitDigits && d === hitDigits;
    out += `<tr class="${kids ? 'grp' : 'leaf'}${hit ? ' hit' : ''}" data-i="${i}" data-l="${r.l}" ${leaf ? `data-go="${d}"` : ''} id="r-${d}">
      <td class="cc">${kids ? `<button type="button" class="tog" aria-label="Lines under ${esc(r.c)}" aria-expanded="true"></button>` : ''}<a href="#code-${d}">${esc(r.c)}</a></td>
      <td class="ds" style="padding-left:${8 + (r.l - 1) * 20}px"><span class="dash" aria-hidden="true">${'-'.repeat(r.l)}</span> ${esc(r.d)}${r.op ? ` <span class="op">operative ${esc(opDate(r.op))}</span>` : ''}</td>
      <td class="st">${r.s && r.s !== '..' ? esc(r.s) : ''}</td><td class="un">${esc(r.u && r.u !== '..' ? r.u : '')}</td>
      <td class="rt">${rateHTML(r.r)}</td><td class="tc">${r.tco ? `<a class="pill" href="#code-${d}">${r.tco} TCO${r.tco > 1 ? 's' : ''}</a>` : ''}</td></tr>`;
    for (const sb of r.sub || []) {
      /* statistical code is a real link, so keyboard users can reach the line as well as mouse users */
      out += `<tr class="sub${sb.s ? ' leaf' : ' lbl'}" data-l="${r.l + 1}" data-sub="1" ${sb.s ? `data-go="${d}-${esc(sb.s)}"` : ''}>
        <td class="cc"></td><td class="ds" style="padding-left:${28 + (r.l - 1) * 20 + sb.dl * 16}px">${esc(sb.d)}</td>
        <td class="st">${sb.s ? `<a href="#code-${d}-${esc(sb.s)}" aria-label="${esc(r.c)} statistical code ${esc(sb.s)}">${esc(sb.s)}</a>` : ''}</td><td class="un">${esc(sb.u && sb.u !== '..' ? sb.u : '')}</td><td class="rt">${rateHTML(sb.r)}</td><td class="tc"></td></tr>`;
    }
  });
  return out;
}
const region = (label, inner, byId) => `<div class="scroll" role="region" tabindex="0" ${byId ? `aria-labelledby="${byId}"` : `aria-label="${esc(label)}"`}>${inner}</div>`;

async function viewHeading(code, hitDigits) {
  const n = +code.slice(0, 2);
  if (!CH_META[n]) return notFound();
  const ch = await chapterData(n);
  const hi = ch.hs.findIndex(h => h.c === code);
  if (hi < 0) return notFound(`Heading ${code} is not in Chapter ${n}.`);
  const h = ch.hs[hi], sec = SEC_OF[n];
  document.title = `${code} · Schedule 3`;
  tcoData(n, 'low'); // the next click is usually a line, which needs this chapter's TCOs
  const np = notesPanel(ch, sec);
  const prev = ch.hs[hi - 1], next = ch.hs[hi + 1];
  const short = t => esc(t.slice(0, 70)) + (t.length > 70 ? '…' : '');
  return `<div class="wrap">${crumbs([secCrumb(sec.id), chCrumb(n), [null, code]])}
  <h1 class="hd"><span class="num">${code}</span><span class="ht">${esc(h.t)}</span></h1>
  <p class="meta">${abfLink(`${abfCh(n)}#${code}`, `${code} on the ABF website`)}</p>
  <p class="hint">Select a tariff line to see its statistical codes, rates and TCOs.</p>
  <div class="grid2"><div>
    ${np.btn}
    ${region(`Tariff lines in heading ${code}`, `<table class="tt"><thead><tr><th scope="col">Reference</th><th scope="col">Goods</th><th scope="col">Stat</th><th scope="col">Unit</th><th scope="col">Rate</th><th scope="col">TCOs</th></tr></thead><tbody>${rowsHTML(h, hitDigits)}</tbody></table>`)}
    <nav class="pager" aria-label="Headings">${prev ? `<a href="#heading-${prev.c}" rel="prev">‹ <b>${prev.c}</b> ${short(prev.t)}</a>` : `<a href="#chapter-${n}">‹ Chapter ${n}</a>`}${next ? `<a href="#heading-${next.c}" rel="next" class="nx"><b>${next.c}</b> ${short(next.t)} ›</a>` : ''}</nav>
  </div>${np.aside}</div>${np.dlg}</div>`;
}

app.addEventListener('click', e => {
  const tog = e.target.closest('.tog');
  if (tog) {
    const tr = tog.closest('tr'), l = +tr.dataset.l;
    const closing = !tr.classList.contains('closed');
    tr.classList.toggle('closed', closing);
    tog.setAttribute('aria-expanded', !closing);
    for (let x = tr.nextElementSibling; x && +x.dataset.l > l; x = x.nextElementSibling) {
      x.classList.toggle('hid', closing);
      if (!closing) x.classList.remove('closed'), x.querySelector('.tog')?.setAttribute('aria-expanded', true);
    }
    return;
  }
  const tr = e.target.closest('tr[data-go]');
  if (tr && !e.target.closest('a,button')) location.hash = 'code-' + tr.dataset.go;
});

function tcoItems(list, hit) {
  return list.map(t => `<li class="${t.n === hit ? 'hit' : ''}" id="tco-${esc(t.n)}"><span class="no">${esc(t.n)}${t.code ? `<small><a href="#code-${dig(t.code)}">${esc(t.code)}</a></small>` : ''}</span><pre>${esc(t.d)}</pre><span class="dt">Operative ${esc(t.o)} · decision ${esc(t.x)}</span></li>`).join('');
}
function tcoBlock(list, hit, id) {
  if (!list.length) return '<p class="empty">No Tariff Concession Orders are listed for this classification.</p>';
  const LIM = 60;
  return `<search class="tcobar"><label class="vh" for="${id}">Filter TCOs</label><input id="${id}" type="search" placeholder="Filter ${fmt(list.length)} TCOs by words or number" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" data-tcofilter>
    <span class="n" data-tcocount>${fmt(list.length)} TCOs</span></search>
    <ul class="tcos" data-tcolist>${tcoItems(list.slice(0, hit ? list.length : LIM), hit)}</ul>
    ${!hit && list.length > LIM ? `<button type="button" class="btn more" data-tcomore>Show all ${fmt(list.length)}</button>` : ''}`;
}
let TCO_CTX = [];
app.addEventListener('input', e => {
  if (!e.target.matches('[data-tcofilter]')) return;
  const q = e.target.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const f = q.length ? TCO_CTX.filter(t => { const h = (t.n + ' ' + t.d + ' ' + (t.code || '')).toLowerCase(); return q.every(w => h.includes(w)); }) : TCO_CTX;
  $('[data-tcolist]').innerHTML = tcoItems(f.slice(0, 300));
  const msg = `${fmt(f.length)} of ${fmt(TCO_CTX.length)} TCOs${f.length > 300 ? ', first 300 shown' : ''}`;
  $('[data-tcocount]').textContent = msg;
  announce(msg);
  $('[data-tcomore]')?.remove();
});
app.addEventListener('click', e => {
  if (e.target.matches('[data-tcomore]')) { $('[data-tcolist]').innerHTML = tcoItems(TCO_CTX); e.target.remove(); }
  const c = e.target.closest('[data-copy]');
  if (c) copy(c.dataset.copy);
});

async function viewCode(raw) {
  const [d, stat] = raw.split('-');
  if (d.length <= 2) return viewChapter(+d);
  if (d.length === 4) return viewHeading(d);
  const n = +d.slice(0, 2);
  if (!CH_META[n]) return notFound();
  const ch = await chapterData(n);
  const h = ch.hs.find(x => x.c === d.slice(0, 4));
  if (!h) return notFound(`No heading ${d.slice(0, 4)} in Chapter ${n}.`);
  let i = h.rows.findIndex(r => dig(r.c) === d);
  if (i < 0) i = h.rows.findIndex(r => dig(r.c).startsWith(d));
  if (i < 0) return notFound(`${fmtCode(d)} is not a current tariff classification. It may have been renumbered; see heading ${h.c}.`, `#heading-${h.c}`);
  if (d.length < 8) return viewHeading(h.c, dig(h.rows[i].c));
  return viewLine(ch, h, i, stat);
}

async function viewLine(ch, h, i, stat) {
  const r = h.rows[i], n = ch.n, sec = SEC_OF[n], d = dig(r.c);
  document.title = `${r.c} · Schedule 3`;
  const path = [];
  for (let j = i - 1, l = r.l; j >= 0 && l > 1; j--) if (h.rows[j].l < l) { path.unshift(h.rows[j]); l = h.rows[j].l; }
  const kids = [];
  for (let j = i + 1; j < h.rows.length && h.rows[j].l > r.l; j++) kids.push(h.rows[j]);
  const tc = await tcoData(n);
  const tcos = [...(tc[r.c] || []), ...(r.c.length === 10 ? (tc[r.c.slice(0, 7)] || []).map(t => ({ ...t, code: r.c.slice(0, 7) })) : [])];
  TCO_CTX = tcos;
  const hitTco = window.__hitTco; window.__hitTco = null;
  const subs = r.sub || [];
  const finalStat = stat || (r.s && r.s !== '..' ? r.s : '');
  const statRows = subs.length ? subs : (r.s ? [{ s: r.s, d: r.d, u: r.u }] : []);
  const np = notesPanel(ch, sec);
  const unit = (finalStat && subs.find(s => s.s === finalStat)?.u) || r.u;
  const full = finalStat ? `${r.c}/${finalStat}` : r.c;
  return `<div class="wrap">${crumbs([secCrumb(sec.id), chCrumb(n), [`#heading-${h.c}`, h.c], [null, r.c]])}
  <div class="grid2"><div>
  <div class="lhead"><div>
    <h1 class="bigcode">${esc(r.c)}${finalStat && finalStat !== '..' ? `<span class="sc">/${esc(finalStat)}</span>` : ''}</h1></div>
    <div><button type="button" class="btn" data-copy="${esc(full)}">Copy ${esc(full)}</button></div></div>
  <p class="meta abfrow">${abfLink(`${abfCh(n)}#${h.c}`, `${r.c} in the ABF tariff`)}${r.c.length === 10 ? abfLink(abfTco(d), 'ABF TCO register for this code') : ''}</p>
  <ul class="ladder">
    <li><b><a href="#chapter-${n}">Ch ${n}</a></b><span>${esc(ch.t)}</span></li>
    <li><b><a href="#heading-${h.c}">${h.c}</a></b><span>${esc(h.t)}</span></li>
    ${path.map(p => `<li><b><a href="#code-${dig(p.c)}">${esc(p.c)}</a></b><span>${esc(p.d)}</span></li>`).join('')}
    ${h.single ? '' : `<li><b>${esc(r.c)}</b><span>${esc(r.d)}</span></li>`}
  </ul>
  ${np.btn ? `<p class="notesrow">${np.btn}</p>` : ''}
  <dl class="facts">
    <div><dt>General rate</dt><dd>${esc((r.r || ['—'])[0])}</dd></div>
    <div><dt>Unit</dt><dd>${esc(unit && unit !== '..' ? unit : '—')}</dd></div>
    <div><dt>Statistical code</dt><dd>${esc(finalStat && finalStat !== '..' ? finalStat : subs.length ? 'Choose below' : '—')}</dd></div>
    <div><dt>TCOs</dt><dd>${tcos.length ? `<a href="#tcolist">${fmt(tcos.length)}</a>` : 'None'}</dd></div>
  </dl>
  ${r.r && r.r.length > 1 ? `<h2 id="dutyrates">Rates of duty</h2>${region('', `<table class="rates"><tbody><tr><th scope="row">General</th><td>${esc(r.r[0])}</td></tr>${r.r.slice(1).map(p => { const m = /^([A-Z]{2,4}):\s*(.*)$/.exec(p); return m ? `<tr><th scope="row"><abbr title="${esc(ABBR[m[1]] || m[1])}">${esc(m[1])}</abbr></th><td>${esc(m[2])} <span class="op">${esc(ABBR[m[1]] || '')}</span></td></tr>` : `<tr><th scope="row">Phasing</th><td>${esc(p)}</td></tr>`; }).join('')}</tbody></table>`, 'dutyrates')}` : ''}
  <p class="hint">Rates show the general rate and the preferential rates listed in Schedule 3. Rate notes for this chapter: <a href="#rates">how to read the rate column</a>.</p>
  ${kids.length ? `<h2 id="subdiv">Subdivisions</h2>${region('', `<table class="tt"><tbody>${rowsHTML({ rows: kids.map(k => ({ ...k, l: k.l - r.l })) })}</tbody></table>`, 'subdiv')}` : ''}
  ${statRows.length ? `<h2 id="statcodes">Statistical codes</h2>${region('', `<table class="tt"><thead><tr><th scope="col">Stat</th><th scope="col">Goods</th><th scope="col">Unit</th><th scope="col"><span class="vh">Copy</span></th></tr></thead><tbody>${statRows.map(s => `<tr class="${s.s ? 'leaf' : 'sub lbl'}${s.s && s.s === finalStat ? ' sel' : ''}" ${s.s ? `data-go="${d}-${esc(s.s)}"` : ''}><td class="cc">${s.s ? `<a href="#code-${d}-${esc(s.s)}" aria-label="Statistical code ${esc(s.s)}"${s.s === finalStat ? ' aria-current="page"' : ''}>${esc(s.s)}</a>` : ''}</td><td class="ds" style="padding-left:${8 + (s.dl || 0) * 16}px">${esc(s.d)}</td><td class="un">${esc(s.u && s.u !== '..' ? s.u : '')}</td><td class="tc">${s.s ? `<button type="button" class="btn sm" data-copy="${esc(r.c + '/' + s.s)}" aria-label="Copy ${esc(r.c + '/' + s.s)}">Copy</button>` : ''}</td></tr>`).join('')}</tbody></table>`, 'statcodes')}` : ''}
  <h2 id="tcolist">Tariff Concession Orders</h2>
  ${tcos.some(t => t.code) ? '<p class="hint">Includes TCOs made at the six-digit subheading level.</p>' : ''}
  ${tcoBlock(tcos, hitTco, 'tcof')}
  </div>${np.aside}</div>${np.dlg}</div>`;
}

async function viewTcos(n) {
  if (!CH_META[n]) return notFound();
  const [ch, tc] = await Promise.all([chapterData(n), tcoData(n)]);
  const sec = SEC_OF[n];
  document.title = `TCOs, Chapter ${n} · Schedule 3`;
  const codes = new Set(ch.hs.flatMap(h => h.rows.map(r => r.c)));
  const all = Object.entries(tc).sort((a, b) => a[0].localeCompare(b[0])).flatMap(([c, l]) => l.map(t => ({ ...t, code: c })));
  TCO_CTX = all;
  const orph = Object.keys(tc).filter(c => !codes.has(c));
  return `<div class="wrap">${crumbs([secCrumb(sec.id), chCrumb(n), [null, 'TCOs']])}
  <h1><span class="num">Chapter ${n}</span> Tariff Concession Orders</h1>
  <p class="lede">${esc(ch.t)}</p>
  <p class="meta">${abfLink(`${ABF}/tariff-classification-subsite/Pages/TariffConcessionOrders.aspx?ch=${String(n).padStart(2, '0')}`, `Chapter ${n} TCOs on the ABF website`)}</p>
  ${orph.length ? `<p class="orph">${orph.length} classification${orph.length > 1 ? 's' : ''} in the TCO register ${orph.length > 1 ? 'do' : 'does'} not appear as a line in the current tariff (subheading-level or superseded codes): ${orph.map(esc).join(', ')}.</p>` : ''}
  ${tcoBlock(all, null, 'tcoch')}</div>`;
}

async function viewRules() {
  const g = await getJSON('data/gir.json');
  document.title = 'Interpretation rules · Schedule 3';
  return `<div class="wrap">${crumbs([[null, 'Interpretation rules']])}
  <h1>General rules for the interpretation of Schedule 3</h1>
  <p class="lede">Schedule 2 to the Customs Tariff Act 1995. Classify by the terms of the headings and the section and chapter notes first, then apply Rules 2 to 6 in order.</p>
  <p class="meta">${abfLink(`${ABF}/importing-exporting-and-manufacturing/tariff-classification/current-tariff/schedule-2`, 'Schedule 2 on the ABF website')}</p>
  <div class="notes prose prose-lg">${g.html}</div>
  <h2 id="rates">Reading the rate column</h2><div class="notes prose">${TREE.meta.footnote}</div></div>`;
}

function notFound(msg, link) {
  document.title = 'Not found · Schedule 3';
  return `<div class="wrap"><h1>Not found</h1><p class="lede">${esc(msg || 'That page is not part of Schedule 3.')}</p><p><a class="btn" href="${link || '#'}">${link ? 'Go to the heading' : 'Back to the sections'}</a></p></div>`;
}

/* ------------------------------------------------ search */
/* The query lives in the URL (#search?q=...), so results can be bookmarked, shared and reached with Back */
const worker = new Worker('search-worker.js');
let sid = 0, lastRes = null, sTab = 'tariff', sQuery = '';
const qEl = $('#q');
const onSearch = () => /^#search(\?|$)/.test(location.hash);
const searchHash = q => '#search' + (q.trim() ? '?q=' + encodeURIComponent(q) : '');
worker.onmessage = ({ data }) => {
  if (data.id !== sid) return;
  lastRes = data;
  if (!onSearch()) return;
  renderSearch();
  if (!data.error && data.tcoReady) announce(`${fmt(data.counts.tariff)} tariff, ${fmt(data.counts.notes)} notes and ${fmt(data.counts.tco)} TCO results`);
};
function runSearch(q) {
  sQuery = q;
  try { sessionStorage.setItem('q', q); } catch { }
  sid++;
  if (!q.trim()) { lastRes = null; if (onSearch()) renderSearch(); return; }
  worker.postMessage({ id: sid, q });
}
let deb;
qEl.addEventListener('input', () => {
  clearTimeout(deb);
  deb = setTimeout(() => {
    const v = qEl.value;
    if (onSearch()) { history.replaceState(history.state, '', searchHash(v)); runSearch(v); }
    else { runSearch(v); location.hash = searchHash(v); }
  }, 110);
});
qEl.addEventListener('focus', () => worker.postMessage({ type: 'warm' }), { once: true });
$('#sform').addEventListener('submit', e => {
  e.preventDefault();
  const a = $('.res a.on') || $('.res a');
  if (a) location.hash = a.getAttribute('href').slice(1);
});
qEl.addEventListener('keydown', e => {
  if (e.isComposing || e.keyCode === 229) return; // IME is still composing: Esc and arrows belong to it
  if (e.key === 'Escape' && qEl.value) {
    e.preventDefault(); qEl.value = ''; clearTimeout(deb);
    if (onSearch()) history.replaceState(history.state, '', '#search');
    runSearch('');
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const as = [...document.querySelectorAll('.res a')];
    if (!as.length) return;
    e.preventDefault();
    let k = as.findIndex(a => a.classList.contains('on'));
    as[k]?.classList.remove('on');
    k = e.key === 'ArrowDown' ? Math.min(k + 1, as.length - 1) : Math.max(k - 1, 0);
    as[k].classList.add('on'); as[k].scrollIntoView({ block: 'nearest' });
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
  const a = document.activeElement;
  if (a === qEl || /INPUT|TEXTAREA|SELECT/.test(a.tagName) || a.isContentEditable || $('dialog:modal')) return;
  e.preventDefault(); qEl.focus(); qEl.select();
});

function hl(text, toks) {
  let s = esc(text);
  if (!toks || !toks.length) return s;
  const words = [...new Set(toks.flatMap(t => t.split(' ')).filter(w => w.length > 1).map(w => w.length > 3 ? w.replace(/y$/, '') : w))];
  if (!words.length) return s;
  const re = new RegExp(`\\b(${words.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|')})[a-z]*`, 'gi');
  return s.replace(/(<[^>]*>)|([^<]+)/g, (m, tag, txt) => tag || txt.replace(re, '<mark>$&</mark>'));
}
function resLink(r) {
  const [type, code, , , stat] = r;
  if (type === 'S') return `#section-${code}`;
  if (type === 'C') return `#chapter-${code}`;
  if (type === 'N') return code.startsWith('S') ? `#section-${code.slice(1)}` : `#chapter-${code}`;
  const d = dig(code);
  return `#code-${d}${type === 'T' && stat ? '-' + stat : ''}`;
}
function renderSearch(focusTab) {
  const q = sQuery.trim();
  document.title = q ? `${q} · Search · Schedule 3` : 'Search · Schedule 3';
  if (!q) { app.innerHTML = `<div class="wrap" data-view="search"><h1>Search the tariff</h1><p class="lede">Type goods words (e.g. <em>frozen prawns</em>, <em>lithium battery</em>), a code (<em>8471</em>, <em>8471.30.00</em>, <em>84713000</em>) or a TCO number. Results cover tariff lines, statistical codes, headings, section and chapter notes, and TCO descriptions.</p></div>`; return; }
  const r = lastRes;
  if (!r) { app.innerHTML = `<div class="wrap" data-view="search"><h1>Results for “${esc(q)}”</h1><p class="empty">Searching…</p></div>`; return; }
  if (r.error) { app.innerHTML = `<div class="wrap" data-view="search"><h1>Search is unavailable</h1><p class="lede">The search index did not load (${esc(r.error)}). Check your connection, then type again.</p></div>`; return; }
  const t = r.hl;
  const tabs = [['tariff', 'Tariff', r.counts.tariff], ['notes', 'Notes', r.counts.notes], ['tco', 'TCOs', r.tcoError ? '!' : r.tcoReady ? r.counts.tco : '…']];
  if (r.counts[sTab] === 0) { const f = tabs.find(x => x[2] > 0); if (f) sTab = f[0]; }
  let list = '';
  if (sTab === 'tariff') list = r.tariff.map(x => {
    const [type, code, text, ctx, stat] = x;
    const lab = type === 'S' ? `Section ${code}` : type === 'C' ? `Chapter ${code}` : code;
    const sub = type === 'T' ? `stat ${stat}` : type === 'L' && stat && stat !== '..' ? `stat ${stat}` : type === 'H' ? 'heading' : '';
    let full = ctx;
    if (type === 'L' || type === 'T') { const ht = HEAD_T[code.slice(0, 4)] || ''; full = (ht.length > 90 ? ht.slice(0, 88) + '…' : ht) + (ctx ? ' › ' + ctx : ''); }
    return `<li><a href="${resLink(x)}"><span class="c">${esc(lab)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span>${hl(text.replace(/^(Section|Chapter) [\dIVX]+: /, ''), t)}</span>${full ? `<span class="ctx">${hl(full, t)}</span>` : ''}</a></li>`;
  }).join('');
  if (sTab === 'notes') list = r.notes.map(x => `<li><a href="${resLink(x)}"><span class="c">${esc(x[3].replace(' notes', ''))}<small>notes</small></span><span>${hl(x[2], t)}</span></a></li>`).join('');
  if (sTab === 'tco') list = r.tco.map(x => `<li><a href="#code-${dig(x[0])}" data-tco="${esc(x[1])}"><span class="c">${esc(x[0])}<small>TCO ${esc(x[1])}</small></span><pre>${hl(x[2], t)}</pre></a></li>`).join('');
  const shown = { tariff: r.tariff.length, notes: r.notes.length, tco: r.tco.length }[sTab];
  const total = r.counts[sTab];
  app.innerHTML = `<div class="wrap" data-view="search"><h1>Results for “${esc(q)}”</h1>
    <div class="tabs" role="tablist" aria-label="Result types">${tabs.map(([k, l, c]) => `<button type="button" role="tab" id="stab-${k}" aria-controls="sres" data-stab="${k}" aria-selected="${k === sTab}" tabindex="${k === sTab ? 0 : -1}">${l}<span class="k">${typeof c === 'number' ? fmt(c) : c}</span></button>`).join('')}</div>
    <div id="sres" role="tabpanel" aria-labelledby="stab-${sTab}">
    ${r.partial ? '<p class="hint">Nothing contains every word, so these results match all but one.</p>' : ''}
    ${total > shown ? `<p class="hint">Showing the best ${fmt(shown)} of ${fmt(total)}. Add words to narrow the list.</p>` : '<p class="hint">Use ↑ ↓ and Enter to open a result. Everyday words are matched to tariff wording too (battery finds accumulators).</p>'}
    ${list ? `<ul class="res">${list}</ul>` : `<p class="empty">${sTab === 'tco' && r.tcoError ? 'The TCO register did not load. Check your connection, then search again.' : sTab === 'tco' && !r.tcoReady ? 'Loading the TCO register…' : 'No matches. Try fewer or shorter words, or a code.'}</p>`}</div></div>`;
  if (focusTab) $(`#stab-${sTab}`)?.focus();
}
app.addEventListener('click', e => {
  const b = e.target.closest('[data-stab]');
  if (b) { sTab = b.dataset.stab; renderSearch(true); }
  const a = e.target.closest('a[data-tco]');
  if (a) window.__hitTco = a.dataset.tco;
});

/* ------------------------------------------------ theme toggle */
const root = document.documentElement, themeBtn = $('#theme');
const mq = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : mq.matches;
function syncTheme() {
  const d = isDark();
  root.classList.toggle('isdark', d);
  themeBtn.setAttribute('aria-label', `Switch to ${d ? 'light' : 'dark'} theme`);
  themeBtn.title = `Switch to ${d ? 'light' : 'dark'} theme`;
}
themeBtn.addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  root.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { }
  syncTheme();
});
mq.addEventListener('change', syncTheme);
syncTheme();

/* ------------------------------------------------ prefetch, scroll memory, router */
const prefetch = e => { const a = e.target.closest?.('[data-pre]'); if (a) chapterData(+a.dataset.pre, 'low').catch(() => { }); };
app.addEventListener('pointerover', prefetch);
app.addEventListener('focusin', prefetch);

/* Remember the scroll position in each history entry, so Back returns to the same place in a long list */
history.scrollRestoration = 'manual';
let saveT;
const saveScroll = () => { try { history.replaceState({ ...history.state, y: scrollY }, ''); } catch { } };
addEventListener('scroll', () => { clearTimeout(saveT); saveT = setTimeout(saveScroll, 150); }, { passive: true });
addEventListener('pagehide', saveScroll);

$('#skip').addEventListener('click', e => { e.preventDefault(); const h = $('h1', app) || app; h.tabIndex = -1; h.focus(); });

/* Where a view sits in the hierarchy: [depth, order]. Deeper = forward; same depth uses order (pager next/prev). */
function place(h) {
  let m;
  if (!h) return [0, 0];
  if (h === 'rules' || h === 'rates' || h.startsWith('search')) return [1, 1e9];
  if ((m = /^section-([IVX]+)$/i.exec(h))) return [1, TREE.sections.findIndex(s => s.id === m[1].toUpperCase())];
  if ((m = /^chapter-(\d+)$/.exec(h))) return [2, +m[1]];
  if ((m = /^tcos-(\d+)$/.exec(h))) return [3, +m[1] * 100 + 99.5];
  if ((m = /^heading-(\d{4})$/.exec(h))) return [3, +m[1]];
  if ((m = /^code-(\d+)(?:-(\d+))?$/.exec(h))) {
    const d = m[1];
    if (d.length <= 2) return [2, +d];
    if (d.length < 8) return [3, +d.slice(0, 4)];
    return [4, +d + (m[2] ? +m[2] / 1000 : 0)];
  }
  return [1, 0];
}
function direction(from, to) {
  const [a, x] = place(from), [b, y] = place(to);
  if (b !== a) return b > a ? 'forward' : 'backward';
  return y > x ? 'forward' : y < x ? 'backward' : null;
}
const VT_TYPES = typeof ViewTransition !== 'undefined' && 'types' in ViewTransition.prototype;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function swap(update, type) {
  if (!document.startViewTransition || document.hidden || reduceMotion.matches) return update();
  if (VT_TYPES && type) document.startViewTransition({ update, types: [type] });
  else document.startViewTransition(update);
}
function setCurrent(h) {
  document.querySelectorAll('.topnav a').forEach(a => a.getAttribute('href') === '#' + h ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}

let routeTok = 0, prevHash = null;
async function route() {
  clearTimeout(saveT);
  const tok = ++routeTok;
  const raw = location.hash.slice(1);
  let h;
  try { h = decodeURIComponent(raw); } catch { h = raw; }
  const first = prevHash === null;
  $('dialog[open]')?.close();
  let m, html, isSearch = false;
  if (/^search(\?|$)/.test(raw)) {
    isSearch = true;
    const q = new URLSearchParams(raw.slice(7)).get('q') ?? sQuery;
    if (qEl.value !== q) qEl.value = q;
    if (q !== sQuery || (q.trim() && !lastRes)) runSearch(q);
    renderSearch();
  } else try {
    if (!h) html = viewHome();
    else if (h === 'rules' || h === 'rates') html = await viewRules();
    else if ((m = /^section-([IVX]+)$/i.exec(h))) html = viewSection(m[1].toUpperCase());
    else if ((m = /^chapter-(\d+)$/.exec(h))) html = await viewChapter(+m[1]);
    else if ((m = /^heading-(\d{4})$/.exec(h))) html = await viewHeading(m[1]);
    else if ((m = /^code-(\d+(?:-\d+)?)$/.exec(h))) html = await viewCode(m[1]);
    else if ((m = /^tcos-(\d+)$/.exec(h))) html = await viewTcos(+m[1]);
    else html = notFound();
  } catch (err) {
    console.error(err);
    document.title = 'Could not load · Schedule 3';
    html = `<div class="wrap"><h1>Could not load this page</h1><p class="lede">The tariff data did not load (${esc(err.message)}). Check your connection and try again.</p><p><button type="button" class="btn" onclick="location.reload()">Reload</button></p></div>`;
  }
  if (tok !== routeTok) return; // a later navigation finished first: don't overwrite it
  const y = history.state?.y;
  const type = first ? null : direction(prevHash, h);
  prevHash = h;
  const apply = () => {
    if (!isSearch) app.innerHTML = html;
    setCurrent(isSearch ? 'search' : h);
    const target = (h === 'rates' && $('#rates')) || $('.tcos li.hit') || $('tr.hit');
    if (typeof y === 'number') scrollTo(0, y);
    else if (target) target.scrollIntoView({ block: 'center' });
    else scrollTo(0, 0);
    /* move focus to the new heading so keyboard and screen-reader users start at the new content */
    if (!first && !isSearch) { const t = $('h1', app); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }
  };
  if (first || isSearch) apply(); else swap(apply, type);
}

async function start() {
  try {
    TREE = await getJSON('data/tree.json');
  } catch (e) {
    app.innerHTML = `<div class="wrap"><h1>Could not load the tariff</h1><p class="lede">Serve this folder over HTTP (for example <code>python3 -m http.server</code> in the site folder) rather than opening the file directly.</p></div>`;
    return;
  }
  for (const s of TREE.sections) for (const c of s.chs) { SEC_OF[c.n] = s; CH_META[c.n] = c; for (const [hc, ht] of c.hs) HEAD_T[hc] = ht; }
  try { sQuery = sessionStorage.getItem('q') || ''; } catch { }
  addEventListener('hashchange', route);
  route();
}
start();
}

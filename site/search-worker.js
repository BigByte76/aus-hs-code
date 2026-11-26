/* Search worker: loads the flat indexes once, answers queries off the main thread.
   Tariff records: [type, code, text, context, stat]   type S|C|H|L|T|N
   TCO records:    [tariffCode, tcoNumber, description] */
let T = null, X = null, tP = null, xP = null;

const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const digits = s => s.replace(/\D/g, '');

function stem(t) {
  if (t.length > 4 && t.endsWith('ies')) return t.slice(0, -3) + 'y';
  if (t.length > 4 && /(xes|ches|shes|sses|zes)$/.test(t)) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith('s') && !/(ss|us|is)$/.test(t)) return t.slice(0, -1);
  return t;
}
const stemAll = s => ' ' + norm(s).split(' ').map(stem).join(' ') + ' ';

/* Everyday and trade words -> the wording Schedule 3 uses. Keys and values are stemmed at load. */
const SYN_RAW = {
  battery: ['accumulator', 'primary cell'], 'power bank': ['accumulator'], laptop: ['automatic data processing'],
  computer: ['automatic data processing'], pc: ['automatic data processing'], phone: ['telephone', 'smartphone'],
  mobile: ['cellular', 'telephone'], smartphone: ['telephone for cellular'], tv: ['television'], telly: ['television'],
  fridge: ['refrigerator'], car: ['motor car', 'motor vehicle'], truck: ['transport of goods', 'goods vehicle'],
  ute: ['transport of goods'], lorry: ['transport of goods'], cordless: ['self contained electric motor'],
  bike: ['cycle', 'bicycle'], ebike: ['auxiliary motor', 'cycle'], solar: ['photovoltaic'], led: ['light emitting diode'],
  drone: ['unmanned aircraft'], vape: ['inhalation without combustion'], 'e cigarette': ['inhalation without combustion'],
  aircon: ['air conditioning'], charger: ['static converter'], speaker: ['loudspeaker'], shoe: ['footwear'],
  sneaker: ['footwear'], trainer: ['footwear'], jumper: ['jersey', 'pullover'], sweater: ['jersey', 'pullover'],
  sofa: ['seat'], couch: ['seat'], nappy: ['napkin'], diaper: ['napkin'], ev: ['electric motor for propulsion'],
  chip: ['integrated circuit'], semiconductor: ['integrated circuit', 'semiconductor'], plastic: ['plastic'],
  timber: ['wood'], lumber: ['wood'], steel: ['iron or steel', 'steel'], tap: ['tap', 'cock', 'valve'],
  medicine: ['medicament'], drug: ['medicament'], vitamin: ['vitamin', 'provitamin'], makeup: ['make up'],
  perfume: ['perfume', 'toilet water'], glasses: ['spectacle'], sunnies: ['sunglass'], bag: ['bag', 'handbag', 'sack'],
  prawn: ['prawn', 'shrimp'], shrimp: ['shrimp', 'prawn'], whisky: ['whisky', 'whiskies'], gin: ['gin'],
  forklift: ['fork lift'], crane: ['crane', 'derrick'], tyre: ['tyre', 'tire'], tire: ['tyre'], aluminum: ['aluminium'],
  woven: ['woven', 'not knitted'], toy: ['toy'], game: ['game'], console: ['video game console'], printer: ['printer', 'printing machinery'],
};
const SYN = {};
for (const [k, v] of Object.entries(SYN_RAW)) SYN[stemAll(k).trim()] = v.map(x => stemAll(x).trim());

const getJSON = (url, priority) => fetch(url, priority ? { priority } : undefined).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });

function loadTariff() {
  return tP ||= getJSON('data/search-tariff.json').then(a => {
    const head = {};
    for (const r of a) if (r[0] === 'H') head[r[1]] = stemAll(r[2]);
    // context = parent rows + the heading's own text, so "lithium battery" reaches 8507 ACCUMULATORS lines
    T = a.map(r => ({ r, h: stemAll(r[2]), c: stemAll(r[3]) + ((r[0] === 'L' || r[0] === 'T') ? head[r[1].slice(0, 4)] || '' : ''), d: digits(r[1]) + (r[4] || '') }));
  }).catch(e => { tP = null; throw e; });
}
function loadTco() {
  // 3.8 MB and only needed for the TCO tab: low priority so it never slows the tariff index or chapter data
  return xP ||= getJSON('data/search-tco.json', 'low').then(a => {
    X = a.map(r => ({ r, h: stemAll(r[2]), d: digits(r[0]) }));
  }).catch(e => { xP = null; throw e; });
}

const TYPE_W = { C: 9, S: 7, H: 6, L: 4, T: 3, N: 0 };

/* Each query term: [own form, ...synonyms]. Multi-word synonyms of a phrase key are matched as a whole. */
function terms(qn) {
  const words = qn.split(' ').filter(Boolean).map(stem);
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const two = words[i] + ' ' + words[i + 1];
    if (words[i + 1] && SYN[two]) { out.push([two, ...SYN[two]]); i++; continue; }
    out.push([words[i], ...(SYN[words[i]] || [])]);
  }
  return out;
}

function scoreText(h, c, tms, phrase, minHits) {
  let s = 0, hits = 0;
  for (const vs of tms) {
    let got = 0;
    for (let k = 0; k < vs.length; k++) {
      const v = ' ' + vs[k];
      if (h.includes(v)) { got = Math.max(got, (h.includes(v + ' ') ? 14 : 10) - (k ? 3 : 0)); }
      else if (c && c.includes(v)) got = Math.max(got, k ? 2 : 3);
    }
    if (got) { s += got; hits++; }
    else if (minHits === tms.length) return -1;
  }
  if (hits < minHits) return -1;
  if (phrase && h.includes(phrase)) s += 10;
  return s - Math.min(h.length / 60, 6);
}

function run(tms, phrase, minHits, withTco) {
  const tar = [], notes = [], tco = [];
  for (const e of T) {
    const s = scoreText(e.h, e.r[0] === 'N' ? '' : e.c, tms, phrase, minHits);
    if (s < 0) continue;
    (e.r[0] === 'N' ? notes : tar).push([s + TYPE_W[e.r[0]], e.r]);
  }
  if (withTco && X) for (const e of X) {
    const s = scoreText(e.h, '', tms, phrase, minHits);
    if (s >= 0) tco.push([s, e.r]);
  }
  return { tar, notes, tco };
}

function search(q) {
  const qn = norm(q);
  const isCode = /^[\d.\s\/-]+$/.test(q.trim()) && digits(q).length >= 2;
  const out = { tariff: [], notes: [], tco: [], counts: { tariff: 0, notes: 0, tco: 0 }, tcoReady: !!X, partial: false, hl: [] };
  if (!qn) return out;
  let tar = [], notes = [], tco = [];

  if (isCode) {
    const d = digits(q);
    for (const e of T) {
      const [type] = e.r;
      if (type === 'N' || type === 'S') continue;
      if (type === 'C') { if (d.length <= 2 && String(e.r[1]).padStart(2, '0') === d.padStart(2, '0')) tar.push([100, e.r]); continue; }
      if (e.d.startsWith(d)) tar.push([50 - e.d.length + (type === 'H' ? 5 : 0), e.r]);
    }
    if (X) for (const e of X) if (e.d.startsWith(d) || e.r[1] === d) tco.push([e.r[1] === d ? 99 : 1, e.r]);
    out.hl = [];
  } else {
    const tms = terms(qn);
    const phrase = tms.length > 1 ? stemAll(qn) : '';
    ({ tar, notes, tco } = run(tms, phrase, tms.length, true));
    if (tms.length > 1 && tar.length + notes.length + tco.length === 0) {
      ({ tar, notes, tco } = run(tms, phrase, Math.max(1, tms.length - 1), true));
      out.partial = true;
    }
    out.hl = [...new Set(tms.flat())];
  }
  const top = (a, n) => a.sort((x, y) => y[0] - x[0]).slice(0, n).map(x => x[1]);
  out.counts = { tariff: tar.length, notes: notes.length, tco: tco.length };
  out.tariff = top(tar, 200); out.notes = top(notes, 100); out.tco = top(tco, 200);
  return out;
}

/* A failed load is reported and forgotten, so the next query retries instead of waiting for ever */
onmessage = async ({ data }) => {
  if (data.type === 'warm') { loadTariff().catch(() => { }); return; }
  try { await loadTariff(); }
  catch (e) { postMessage({ id: data.id, error: String(e.message || e) }); return; }
  postMessage({ id: data.id, ...search(data.q) });
  if (!X) {
    try { await loadTco(); } catch { postMessage({ id: data.id, ...search(data.q), tcoReady: true, tcoError: true }); return; }
    postMessage({ id: data.id, ...search(data.q) });
  }
};

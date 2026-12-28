'use strict';
/* Small helpers used everywhere. All files share one global scope and are loaded in the order given in index.html. */
const APP_VERSION = '0.4.10';                 // keep it the same as VERSION in sw.js
const $ = id => document.getElementById(id);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
/* Element with properties and children: h('button', { className: 'btn', onclick: f }, 'Text') */
const h = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props || {}); e.append(...kids.flat().filter(k => k != null && k !== false)); return e; };
const button = (text, onclick, cls = '') => h('button', { type: 'button', className: ('btn ' + cls).trim(), onclick }, text);
const SVGNS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const icon = name => { const s = svgEl('svg', { class: 'ico', 'aria-hidden': 'true' }); s.append(svgEl('use', { href: '#i-' + name })); return s; };
const fmtTime = ms => { const s = Math.floor(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const newId = prefix => prefix + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 8);
const plain = s => s.replace(/[\u0591-\u05C7]/g, m => (m === '\u05BE' ? m : ''));      // without vowel marks; the maqaf stays

/* ---------- days ---------- */
const DAY = 86400000;
const dayIndex = ts => Math.floor((ts - new Date(ts).getTimezoneOffset() * 60000) / DAY);
const dayKey = (ts = Date.now()) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dayStart = (n = 0) => { const d = new Date(); return +new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); };
const fmtDate = ts => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtDateTime = ts => fmtDate(ts) + ', ' + new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
function relDay(ts) { const d = dayIndex(Date.now()) - dayIndex(ts); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; }
function fmtDur(ms) {
  if (ms > 0 && ms < 60000) return `${Math.max(1, Math.round(ms / 1000))} s`;
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/* ---------- short messages under the header; a tap closes them ---------- */
let hintTimer = 0;
function hint(msg, warn) {
  const el = $('status');
  clearTimeout(hintTimer);
  el.textContent = msg; el.classList.toggle('warn', !!warn); el.hidden = !msg;
  if (msg) hintTimer = setTimeout(() => { el.hidden = true; }, warn ? 6000 : 4000);
}

let audioCtx = null;
function beep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime, o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(220, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t); o.stop(t + 0.18);
  } catch (_) { /* no sound */ }
}

'use strict';
/* Books (EPUB, PDF), web pages and formatted texts. The entry in the list of texts has
     kind: html | epub | pdf, title, name (file name) or url, and for books n: sections and sec: { read, type, write }.
   Pages also have their plain text in the entry, so Type and Write treat them like any text. The content itself is in Store.doc. */

/* ---------- libraries, fetched when they are needed for the first time and then kept by sw.js for offline use ---------- */
const LIBS = {
  JSZip: ['https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', 'sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG'],
  pdfjsLib: ['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e'],
  Readability: ['https://cdn.jsdelivr.net/npm/@mozilla/readability@0.5.0/Readability.js', 'sha384-9PxKsCWFyeD5MBU9O+HvCer7oEKjk70414DZpYxnuOP7mVMJfd1TXIuHGaKiyRTG'],
  Tesseract: ['https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js', 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F']
};
const PDF_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
function library(name) {
  if (window[name]) return Promise.resolve(window[name]);
  const [src, integrity] = LIBS[name];
  return new Promise((ok, no) => {
    const s = h('script', { src, crossOrigin: 'anonymous' });
    if (integrity) s.integrity = integrity;
    s.onload = () => ok(window[name]); s.onerror = () => { s.remove(); no(new Error('A part of the app that is needed for this could not be loaded. Check your internet connection.')); };
    document.head.append(s);
  });
}

/* ---------- progress of loading ---------- */
const Loading = {
  show(label, f) { $('loading').hidden = false; $('loadLabel').textContent = label; $('loadBar').style.width = Math.round((f || 0) * 100) + '%'; $('loading').classList.toggle('open-end', f == null); },
  hide() { $('loading').hidden = true; }
};
/* A readable message: errors of this app start with a capital letter, others get the fallback in front */
function messageOf(e, fallback) { const m = String((e && e.message) || e || '').trim(); return /^[A-Z][a-z]+ .*\.?$/.test(m) && !/^(Failed|Cannot|Unexpected|Invalid)/.test(m) ? m : fallback + (m ? ` (${m})` : '') + '.'; }

/* ---------- cleaning: only harmless elements are taken over, one by one ---------- */
const Clean = (() => {
  const KEEP = new Set('P DIV H1 H2 H3 H4 H5 H6 UL OL LI DL DT DD TABLE THEAD TBODY TFOOT TR TD TH CAPTION BLOCKQUOTE PRE BR HR B STRONG I EM U S SUB SUP SMALL SPAN FIGURE FIGCAPTION IMG A Q CITE RUBY RT RP'.split(' '));
  const DROP = new Set('SCRIPT STYLE LINK META IFRAME FRAME OBJECT EMBED NOSCRIPT TEMPLATE BUTTON INPUT SELECT TEXTAREA VIDEO AUDIO CANVAS TITLE HEAD MATH DIALOG'.split(' '));
  const BLOCK = new Set('P DIV H1 H2 H3 H4 H5 H6 UL OL LI DL DT DD TABLE TR CAPTION BLOCKQUOTE PRE HR FIGURE FIGCAPTION SECTION'.split(' '));
  /* image(src) gives the address to show, or '' to leave the picture out */
  function copy(from, to, image) {
    for (const n of from.childNodes) {
      if (n.nodeType === 3) { to.append(n.nodeValue); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.nodeName.toUpperCase();
      if (DROP.has(tag)) continue;
      if (tag === 'IMG' || tag === 'IMAGE') {
        const src = image((n.getAttribute('src') || n.getAttribute('xlink:href') || n.getAttribute('href') || '').trim());
        if (src) to.append(h('img', { alt: n.getAttribute('alt') || '', referrerPolicy: 'no-referrer', loading: 'lazy', src }));
        continue;
      }
      if (!KEEP.has(tag)) { copy(n, to, image); continue; }
      const e = document.createElement(tag);
      for (const a of ['dir', 'colspan', 'rowspan']) if (/^(rtl|ltr|auto|\d{1,2})$/.test(n.getAttribute(a) || '')) e.setAttribute(a, n.getAttribute(a));
      copy(n, e, image);
      if ((tag === 'P' || tag === 'DIV') && !e.textContent.trim() && !e.querySelector('img,table,hr')) continue;
      to.append(e);
    }
    return to;
  }
  const webImage = src => (/^(https?:|data:image\/(png|jpe?g|gif|webp))/i.test(src) ? src : '');
  const parse = html => new DOMParser().parseFromString(html, 'text/html');      // parsed only: nothing in it can run
  return { copy, webImage, parse, BLOCK, html: s => copy(parse(s).body, mk('div'), webImage).innerHTML, element: s => copy(parse(s).body, mk('div', 'sec'), webImage) };
})();

/* Makes every Hebrew word of an element a <span class="w" data-w="its number">. Returns its plain text, in which the words have the same numbers. */
function wrapWords(root) {
  const out = [], spans = []; let n = 0, edge = true;
  const empty = tok => !normalizeLight(tok).replace(/\p{M}/gu, '').trim();
  const line = () => { if (!edge) edge = true; if (out.length && out[out.length - 1] !== '\n') out.push('\n'); };
  (function walk(node) {
    for (const c of [...node.childNodes]) {
      if (c.nodeType === 1) {
        if (c.nodeName === 'BR') { line(); continue; }
        const block = Clean.BLOCK.has(c.nodeName) || c.nodeName === 'TD' || c.nodeName === 'TH';
        if (block) line();
        walk(c);
        if (block) line();
        continue;
      }
      if (c.nodeType !== 3 || !c.nodeValue) continue;
      const f = document.createDocumentFragment();
      for (const tok of c.nodeValue.split(/(\s+)/)) {
        if (!tok) continue;
        if (!tok.trim()) { edge = true; out.push(' '); f.append(tok); continue; }
        if (empty(tok)) { f.append(tok); continue; }
        if (edge) { n++; edge = false; }
        out.push(tok);
        if (!HEB_RE.test(tok)) { f.append(tok); continue; }
        const w = trimWord(tok), at = tok.indexOf(w), s = mk('span', 'w', w);         // punctuation stays outside the word
        s.dataset.w = n - 1; spans.push(s);
        f.append(tok.slice(0, at), s, tok.slice(at + w.length));
      }
      c.replaceWith(f);
    }
  })(root);
  return { text: normalizeFull(out.join('')), spans, n };
}

const Docs = (() => {
  let book = null, body = { id: '', i: -1, text: '' };              // the open book, and the section that Type or Write uses
  const unwrap = (dir, ref) => { try { return decodeURIComponent(new URL(ref.split('#')[0], 'http://x/' + dir).pathname.slice(1)); } catch (_) { return ''; } };
  const dirOf = p => (p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '');
  const oneLine = t => (t || '').replace(/\s+/g, ' ').trim();
  function close() { if (book && book.close) book.close(); book = null; }

  /* ---------- EPUB ---------- */
  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp' };
  async function readEpub(file, step) {
    const JSZip = await library('JSZip'), xml = s => new DOMParser().parseFromString(s, 'application/xml');
    step('Unpacking the book…', .3);
    let z; try { z = await JSZip.loadAsync(file); } catch (_) { throw new Error('This file could not be unpacked. It is damaged, or not an EPUB book.'); }
    const box = z.file('META-INF/container.xml'), root = box && xml(await box.async('text')).querySelector('rootfile'), opf = root && root.getAttribute('full-path');
    if (!opf || !z.file(opf)) throw new Error('This does not look like an EPUB book.');
    step('Reading the contents…', .6);
    const od = xml(await z.file(opf).async('text')), items = [...od.querySelectorAll('manifest > item')].map(i => ({ id: i.getAttribute('id'), href: i.getAttribute('href') || '', type: i.getAttribute('media-type') || '', props: i.getAttribute('properties') || '' }));
    const byId = Object.fromEntries(items.map(i => [i.id, i])), spine = [...od.querySelectorAll('spine > itemref')].map(r => byId[r.getAttribute('idref')]).filter(Boolean).map(i => unwrap(dirOf(opf), i.href)).filter(p => z.file(p));
    if (!spine.length) throw new Error('No readable sections were found in this book.');
    let toc = [];
    try {
      const nav = items.find(i => /\bnav\b/.test(i.props)), ncx = byId[(od.querySelector('spine') || od.documentElement).getAttribute('toc')] || items.find(i => i.type.includes('dtbncx'));
      if (nav) {
        const path = unwrap(dirOf(opf), nav.href), d = Clean.parse(await z.file(path).async('text')), navs = [...d.querySelectorAll('nav')], n = navs.find(x => (x.getAttribute('epub:type') || '').includes('toc')) || navs[0];
        if (n) toc = [...n.querySelectorAll('a[href]')].map(a => ({ label: oneLine(a.textContent), path: unwrap(dirOf(path), a.getAttribute('href')) }));
      }
      if (!toc.length && ncx) {
        const path = unwrap(dirOf(opf), ncx.href), d = xml(await z.file(path).async('text'));
        toc = [...d.querySelectorAll('navPoint')].map(n => ({ label: oneLine((n.querySelector('navLabel > text') || {}).textContent), path: unwrap(dirOf(path), (n.querySelector('content') || d.documentElement).getAttribute('src') || '') }));
      }
      const seen = new Set();
      toc = toc.map(e => ({ label: e.label, i: spine.indexOf(e.path) })).filter(e => e.i >= 0 && e.label && !seen.has(e.i) && seen.add(e.i)).slice(0, 800);
    } catch (e) { console.warn('No table of contents', e); }
    const title = oneLine((od.getElementsByTagNameNS('*', 'title')[0] || {}).textContent), images = {};
    return {
      n: spine.length, unit: 'Section', toc, title,
      async section(i) {
        const p = spine[i], d = Clean.parse(await z.file(p).async('text'));
        const want = new Set([...d.querySelectorAll('img,image')].map(im => im.getAttribute('src') || im.getAttribute('xlink:href') || im.getAttribute('href') || ''));
        for (const s of want) {
          const q = unwrap(dirOf(p), s), g = !/^(https?|data):/i.test(s) && !(q in images) && z.file(q);
          if (g) images[q] = URL.createObjectURL(new Blob([await g.async('arraybuffer')], { type: MIME[q.split('.').pop().toLowerCase()] || 'image/jpeg' }));
        }
        return Clean.copy(d.body, mk('div', 'sec'), s => (/^data:/i.test(s) ? Clean.webImage(s) : images[unwrap(dirOf(p), s)] || ''));
      },
      close() { Object.values(images).forEach(u => URL.revokeObjectURL(u)); }
    };
  }

  /* ---------- PDF: the text of each page, put back into lines and paragraphs; pages without text are read with text recognition ---------- */
  async function readPdf(file, step) {
    const lib = await library('pdfjsLib');
    if (!lib.GlobalWorkerOptions.workerSrc) {                          // through fetch, so that the copy for offline use serves it as well
      const r = await fetch(PDF_WORKER); if (!r.ok) throw new Error('A part of the app that is needed for PDF files could not be loaded.');
      lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(await r.blob());
    }
    /* isEvalSupported: false, because this version could otherwise run code hidden in the fonts of a PDF file */
    const task = lib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false });
    let pd; try { pd = await task.promise; } catch (e) { throw new Error(e && e.name === 'PasswordException' ? 'This PDF is protected with a password. Open a copy without one.' : 'This PDF could not be read. It may be damaged.'); }
    step('Reading the contents…', .7);
    const toc = [];
    try {
      const walk = async (list, depth) => {
        for (const it of list || []) {
          if (toc.length > 600) return;
          let i = null;
          try { const d = typeof it.dest === 'string' ? await pd.getDestination(it.dest) : it.dest; if (d && d[0]) i = await pd.getPageIndex(d[0]); } catch (_) { /* no page */ }
          if (i != null && oneLine(it.title)) toc.push({ label: oneLine(it.title), i, depth });
          if (depth < 1) await walk(it.items, depth + 1);
        }
      };
      await walk(await pd.getOutline(), 0);
    } catch (e) { console.warn('No outline', e); }
    const pages = {};
    async function paragraphs(i) {
      if (pages[i]) return pages[i];
      const pg = await pd.getPage(i + 1);
      let ps = lines((await pg.getTextContent()).items);
      if (!ps.length) ps = await recognise(pg, i);
      return (pages[i] = ps.length ? ps : ['—']);
    }
    return {
      n: pd.numPages, unit: 'Page', toc, title: '',
      async section(i) {
        let ps;
        try { ps = await paragraphs(i); } catch (e) { console.warn(e); ps = ['This page could not be read. If it is a scanned page, text recognition needs an internet connection.']; }
        return h('div', { className: 'sec' }, ps.map(t => h('p', { dir: 'auto' }, t)));
      },
      close() { pd.destroy(); }
    };
  }
  function lines(items) {
    items = items.filter(t => t.str && t.str.trim()).sort((a, b) => b.transform[5] - a.transform[5]);
    const ls = [];
    for (const t of items) { const y = t.transform[5], L = ls[ls.length - 1]; if (L && Math.abs(L.y - y) < (t.height || 10) * .5) L.t.push(t); else ls.push({ y, t: [t] }); }
    for (const L of ls) {
      const all = L.t.map(t => t.str).join(''), rtl = (all.match(/[֐-׿]/g) || []).length > (all.match(/[A-Za-z]/g) || []).length;
      L.t.sort((a, b) => (rtl ? b.transform[4] - a.transform[4] : a.transform[4] - b.transform[4]));
      let s = '', last = null;
      for (const t of L.t) {
        if (last) { const gap = rtl ? last.transform[4] - (t.transform[4] + t.width) : t.transform[4] - (last.transform[4] + last.width); if (gap > (t.height || 10) * .15 && !/\s$/.test(s) && !/^\s/.test(t.str)) s += ' '; }
        s += t.str; last = t;
      }
      L.s = s.trim();
    }
    const gaps = ls.slice(1).map((l, k) => ls[k].y - l.y).filter(g => g > 0).sort((a, b) => a - b), usual = gaps[gaps.length >> 1] || 12, ps = []; let cur = [];
    ls.forEach((l, k) => { if (k && ls[k - 1].y - l.y > usual * 1.5) { ps.push(cur.join(' ')); cur = []; } cur.push(l.s); });
    ps.push(cur.join(' '));
    return ps.filter(Boolean);
  }
  let reader = null;
  async function recognise(pg, i) {
    hint(reader ? `Reading page ${i + 1} with text recognition…` : 'Loading text recognition for scanned pages. The first page takes longer.');
    reader = reader || library('Tesseract').then(T => T.createWorker('heb')).catch(e => { reader = null; throw e; });
    const w = await reader, vp = pg.getViewport({ scale: 2 }), c = h('canvas', { width: vp.width, height: vp.height });
    await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    return (await w.recognize(c)).data.text.split(/\n\s*\n/).map(s => s.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
  }

  /* ---------- opening what is in the list ---------- */
  const step = (label, f) => Loading.show(label, f);
  async function load(x) {
    if (book && book.id === x.id) return book;
    let c = await Store.doc.get(x.id);
    if (!c && Sync.on) { step('Getting it from your other device…'); await Sync.fetchDoc(x).catch(e => { if (Texts.isBook(x)) throw e; console.warn(e); }); c = await Store.doc.get(x.id); }
    let b;
    if (Texts.isBook(x)) {
      if (!c || !c.blob) throw Object.assign(new Error('This file is not stored in this browser. Open the file again, your place is kept.'), { noFile: true });
      step('Opening the file…', .15);
      b = await (x.kind === 'pdf' ? readPdf : readEpub)(c.blob, step);
    } else b = page(x, c);
    close();
    book = Object.assign(b, { id: x.id });
    if (Texts.isBook(x) && x.n !== b.n) x.n = b.n;
    return book;
  }
  /* A page or a formatted text; without its stored content the plain text is shown */
  function page(x, c) {
    const front = c && c.front;
    return {
      n: 1, unit: 'Page', toc: [],
      section: async () => (front ? h('div', { className: 'sec' }, front.map(e => h('p', { dir: 'auto' }, e.t))) : c && c.html ? Clean.element(c.html) : plainPage(x.text)),
      /* Buttons between the lines, added after the words were counted */
      decorate(el) {
        if (front) [...el.children].forEach((p, i) => p.after(button('Open article', () => openUrl(front[i].u, x.id), 'small')));
        const back = x.back && Texts.find(x.back);
        if (back) el.prepend(button('Back to headlines', () => App.openText(back), 'small'));
      }
    };
  }
  function plainPage(text) {
    const ls = text.split('\n');
    return h('div', { className: 'sec' }, ls.map((l, i) => h(i === 0 && ls.length > 1 && countWords(l) <= 10 && !/[.!?…:]$/.test(l.trim()) ? 'h2' : 'p', { lang: 'he', dir: 'auto' }, l)));
  }

  /* ---------- opening something new ---------- */
  const cut = (t, n = 80) => (t.length > n ? t.slice(0, n).replace(/\s\S*$/, '') + '…' : t);
  async function openFile(file) {
    const name = file.name || 'File', kind = /\.pdf$/i.test(name) || file.type === 'application/pdf' ? 'pdf' : 'epub', id = Texts.idOf(`file|${file.size}|${name}`);
    await attempt(async () => {
      close();
      step('Opening the file…', .1);
      const b = await (kind === 'pdf' ? readPdf : readEpub)(file, step);
      if (!b.n) throw new Error('There are no pages in this file.');
      book = Object.assign(b, { id });
      App.openText(Texts.put(id, { kind, src: 'book', name, title: cut(b.title || name.replace(/\.(epub|pdf)$/i, ''), 120), n: b.n }, { blob: file }));
    }, 'This file could not be opened', () => openFile(file));
  }
  function openHtml(html, o = {}) {
    const clean = Clean.html(html), el = Clean.element(clean), { text } = wrapWords(el);
    if (!HEB_RE.test(text)) return null;
    const id = o.id || Texts.idOf(text), title = o.title || cut(oneLine(plain(text.split('\n').find(l => l.trim()) || '')));
    if (book && book.id === id) close();
    const { id: _, ...rest } = o;
    return Texts.put(id, { src: 'own', ...rest, kind: 'html', title, text }, { html: clean });
  }

  /* ---------- web pages: a reading service fetches the page, Readability picks the article ---------- */
  const SERVICES = [
    ['r.jina.ai', async (u, signal) => { const r = await fetch('https://r.jina.ai/' + u, { headers: { 'X-Return-Format': 'html' }, signal }); if (!r.ok) throw new Error('answer ' + r.status); return r.text(); }],
    ['microlink.io', async (u, signal) => { const r = await fetch('https://api.microlink.io/?url=' + encodeURIComponent(u) + '&meta=false&data.html.selector=html&data.html.type=html', { signal }); if (!r.ok) throw new Error('answer ' + r.status); const j = await r.json(); return (j.data && j.data.html) || ''; }]
  ];
  async function fetchPage(u) {
    const why = [];
    for (const [name, get] of SERVICES) {
      step(why.length ? 'Trying another reading service…' : 'Fetching the page…');
      const c = new AbortController(), t = setTimeout(() => c.abort(), 45000);
      try { const s = await get(u, c.signal); if (/\S/.test(s)) return s; why.push(name + ': empty page'); }
      catch (e) { why.push(`${name}: ${c.signal.aborted ? 'no answer in time' : /^answer/.test(e.message) ? e.message : 'no connection'}`); }
      finally { clearTimeout(t); }
    }
    throw new Error(`The reading services could not fetch that page (${why.join('; ')}). Try again in a few minutes, or copy the text and paste it.`);
  }
  /* Front pages have headlines instead of one article */
  function headlines(d, u) {
    const seen = new Set(), out = [], words = t => t.split(' ').length;
    for (const a of d.querySelectorAll('a[href]')) {
      if (a.closest('nav,footer')) continue;
      let x; try { x = new URL(a.getAttribute('href'), u); } catch (_) { continue; }
      if (!/^https?:$/.test(x.protocol)) continue;
      x.hash = ''; if (seen.has(x.href)) continue;
      const c = a.cloneNode(true); c.querySelectorAll('script,style,noscript,svg').forEach(n => n.remove());
      const t = [...c.querySelectorAll('*')].filter(n => !n.children.length).map(n => oneLine(n.textContent)).find(p => words(p) >= 4) || oneLine(c.textContent);
      if (words(t) < 4 || t.length > 220 || !HEB_RE.test(t) || seen.has(t)) continue;
      seen.add(x.href); seen.add(t); out.push({ t, u: x.href });
      if (out.length >= 100) break;
    }
    return out;
  }
  function isFront(d, u, hs, article) {
    if (hs.length < 15) return false;
    const og = d.querySelector('meta[property="og:type"]');
    if (og && /article/i.test(og.getAttribute('content') || '')) return false;
    return new URL(u).pathname === '/' || article.length < hs.reduce((n, e) => n + e.t.length, 0) / 2;
  }
  async function getPage(u, back) {
    const d = Clean.parse(await fetchPage(u)), base = d.createElement('base'); base.href = u; d.head.prepend(base);
    let title = oneLine(d.title), html = '', text = '';
    step('Picking out the article…');
    try { const R = await library('Readability'), a = new R(d.cloneNode(true)).parse(); if (a && a.content) { html = a.content; text = a.textContent || ''; title = oneLine(a.title) || title; } }
    catch (e) { console.warn('The whole page is shown', e); }
    const id = Texts.idOf('url|' + u), hs = headlines(d, u);
    if (isFront(d, u, hs, text)) {
      if (book && book.id === id) close();
      return Texts.put(id, { kind: 'html', src: 'web', url: u, front: 1, title: oneLine(d.title) || u, text: normalizeFull(hs.map(e => e.t).join('\n')) }, { html: '', front: hs });
    }
    if (html && title && !oneLine(text).includes(title)) html = h('h2', {}, title).outerHTML + html;
    const x = openHtml(html || (d.body ? d.body.innerHTML : ''), { id, src: 'web', url: u, title: title || u, front: 0, ...(back && { back }) });
    if (!x) throw new Error('No Hebrew text was found on that page.');
    return x;
  }
  function address(raw) {
    const u = (raw || '').trim();
    if (/^https?:\/\/\S+$/i.test(u)) return u;
    return /^[^\s/]+\.[^\s/]{2,}\S*$/.test(u) ? 'https://' + u : '';
  }
  /* back: the front page it was opened from. Front pages are fetched again each time, because headlines grow old. */
  async function openUrl(u, back) {
    const had = Texts.find(Texts.idOf('url|' + u));
    await attempt(async () => {
      try { App.openText(await getPage(u, back)); }
      catch (e) { if (!had) throw e; console.warn(e); App.openText(had); hint('The page could not be fetched again. This is the saved copy.'); }
    }, 'That page could not be opened', () => openUrl(u, back), !!back);
  }
  /* Runs f with the loading bar; a failure is shown in the page with "Try again" (or as a message, when what is open should stay) */
  async function attempt(f, fallback, again, stay) {
    if (App.tab !== 'practice') App.showTab('practice');
    try { await f(); }
    catch (e) { console.warn(e); if (stay) hint(messageOf(e, fallback), true); else App.failed(messageOf(e, fallback), again); }
    finally { Loading.hide(); }
  }

  return {
    load, close, openFile, openHtml, openUrl, address, plainPage,
    body: x => (body.id === x.id ? body.text : ''),
    bodySec: x => (Texts.isBook(x) && body.id === x.id ? body.i : null),
    /* After the last letter of a part: the place moves on to the next part, or the next section, or back to the start */
    nextPlace(x, mode, part) {
      const s = this.bodySec(x);
      if (part) Texts.place(x, mode, part.from, s); else if (s != null && s < x.n - 1) Texts.place(x, mode, 0, s + 1); else Texts.place(x, mode, 0, s == null ? null : 0);
    },
    get open() { return book; },
    /* Loads the plain text of one section for Type and Write; covers and other pages without Hebrew are passed over. Returns its number, or -1 */
    async loadBody(x, i, d = 1) {
      if (body.id === x.id && body.i === i) return i;
      const b = await load(x);
      for (const end = i + d * 40; i >= 0 && i < b.n && i !== end; i += d) {
        const { text } = wrapWords(await b.section(i));
        if (HEB_RE.test(text)) { body = { id: x.id, i, text }; return i; }
      }
      return -1;
    }
  };
})();

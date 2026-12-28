/**
 * Hebrew Trainer: keeps the vocabulary, statistics, texts and settings of all your devices in this Google Sheet,
 * and books (EPUB, PDF), pages and long texts in the folder "Hebrew Trainer" in Google Drive. The sheet can be moved into that folder. Sync is optional; the app works without it.
 * The app sends its changes to doPost and gets back what changed elsewhere.
 * The permissions are listed in appsscript.json. For Drive it is only "files made by this script".
 * How to set it up: see README.md in this folder. Run setup() once, then deploy as a web app.
 *
 * @OnlyCurrentDoc
 */
const APP = 'https://ingoor.github.io/hebrew-trainer/';
const CONNECT = 'Connect', FOLDER = 'Hebrew Trainer';
const TEXTS = 20, BOOKS = 5, REMOVED = 200;             // texts to keep, in any case the last 5 books, and removed ones to remember so that no device brings them back
const PART = 4 * 1024 * 1024, PAGE = 2500, PAGE_SIZE = 3e6;
/* The last columns of every tab belong to the script and are hidden. */
const HIDDEN = ['Key', 'Data', 'Revision', 'Check'];

/* One tab per kind of record. A record is { k: its name, g: { group: [changed (ms), value] } }. In each group the latest change counts,
   so that a word and its review dates, or the places in a text for reading and typing, can change on different devices. */
const KINDS = {
  w: { tab: 'Words', groups: 'wsp', head: ['Word', 'Translation', 'Note', 'Status', 'Sentence', 'Source', 'Added', 'Level', 'Next review', 'Answers', 'Practised'],
    formats: { 1: '@', 2: '@', 3: '@', 4: '@', 5: '@', 6: '@', 7: 'yyyy-mm-dd', 9: 'yyyy-mm-dd' }, widths: [140, 200, 180, 90, 320, 180, 100, 100, 100, 80, 80],
    show: r => { const w = val(r, 'w') || [r.k, '', '', '', '', 0, 0], s = val(r, 's'), p = val(r, 'p') || [], on = !!val(r, 'w');
      return [lit(w[0]), lit(w[1]), lit(w[2]), !on ? 'deleted' : w[5] ? 'archived' : 'active', lit(w[3]), lit(w[4]), w[6] ? date(w[6]) : '', !on ? '' : level(s), on && s ? date(s.d) : '', s ? s.n : '', num(p[0]) + num(p[1]) + num(p[2]) || '']; } },
  t: { tab: 'Texts', groups: 'mrawd', head: ['Last used', 'Title', 'Kind', 'Reading', 'Typing', 'Writing', 'File', 'Status'],
    formats: { 1: 'yyyy-mm-dd hh:mm', 2: '@', 3: '@', 4: '@', 5: '@', 6: '@' }, widths: [130, 340, 110, 110, 110, 110, 260, 80],
    show: r => { const m = val(r, 'm') || {}, f = val(r, 'f'), at = p => { const v = val(r, p); return !v ? '' : v[1] == null ? 'word ' + (num(v[0]) + 1) : (num(v[1]) + 1) + ' of ' + num(m.n); };
      return [date(r.g.m[0]), lit(text(m.title) || text(m.x).replace(/\s+/g, ' ').slice(0, 200)), KIND_NAMES[m.kind] || SOURCES[m.src] || 'Text', at('r'), at('a'), at('w'), f ? 'https://drive.google.com/file/d/' + f.file + '/view' : '', val(r, 'm') ? 'active' : 'removed']; } },
  p: { tab: 'Practice', groups: 'd', head: ['Date', 'Exercise', 'Letters', 'Wrong', 'Accuracy', 'Minutes', 'Letters/min', 'Finished'], formats: { 1: 'yyyy-mm-dd hh:mm', 5: '0%', 6: '0.0', 7: '0' },
    show: r => { const v = val(r, 'd'); return [date(v.t), skill(r), num(v.k), num(v.e), v.k ? (v.k - v.e) / v.k : '', num(v.ms) / 60000, num(v.ms) >= 2000 ? (v.k - v.e) / (v.ms / 60000) : '', v.done ? 'yes' : 'no']; } },
  s: { tab: 'Letters', groups: 'd', head: ['Date', 'Exercise', 'Letters tried', 'Wrong', 'Wrong letters'], formats: { 1: 'yyyy-mm-dd hh:mm', 5: '@' }, widths: [130, 130, 90, 80, 400],
    show: r => { const v = val(r, 'd'), c = Object.keys(v.miss).sort((a, b) => num(v.miss[b].n) - num(v.miss[a].n));
      return [v.t ? date(v.t) : '(older ones added up)', skill(r), sum(v.att, x => x), sum(v.miss, x => x.n), lit(c.map(x => x + ' ' + num(v.miss[x].n)).join(', '))]; } },
  m: { tab: 'Reading', groups: 'd', head: ['Date', 'What', 'Minutes', 'Words read', 'Answers'], formats: { 1: 'yyyy-mm-dd hh:mm', 3: '0.0' },
    show: r => { const v = val(r, 'd'); return [date(v.t), v.kind === 'cards' ? 'Vocabulary' : 'Reading', num(v.ms) / 60000, num(v.w), num(v.n)]; } },
  d: { tab: 'Days', groups: 'd', head: ['Date', 'Device', 'Answers', 'Correct', 'New words'], formats: { 1: '@', 2: '@' }, widths: [110, 160],
    show: r => { const v = val(r, 'd'), c = r.k.split('|'); return [lit(c[0]), c[1] === 'old' ? 'Hebrew Reader' : lit(c[1]), num(v[0]), num(v[1]), num(v[2])]; } },
  b: { tab: 'Badges', groups: 'd', head: ['Earned', 'Badge'], formats: { 1: 'yyyy-mm-dd hh:mm', 2: '@' }, show: r => [date(val(r, 'd')), lit(r.k)] },
  o: { tab: 'Settings', groups: 'd', head: ['Changed', 'Setting', 'Value'], formats: { 1: 'yyyy-mm-dd hh:mm', 2: '@', 3: '@' }, widths: [130, 160, 260], show: r => [r.g.d[0] > 1e11 ? date(r.g.d[0]) : '', lit(r.k), lit(String(val(r, 'd')))] },
  r: { tab: 'Resets', groups: 'd', head: ['Date', 'What was deleted'], formats: { 1: 'yyyy-mm-dd hh:mm', 2: '@' }, widths: [130, 260], show: r => [date(r.g.d[0]), lit(SKILLS[r.k.split('.')[0]] + (/letters$/.test(r.k) ? ': letter statistics' : ': ratings and records'))] }
};
const KIND_NAMES = { epub: 'EPUB book', pdf: 'PDF', html: 'Page' }, SOURCES = { own: 'Own text', suggest: 'Suggested', alpha: 'Alphabet', gemini: 'Gemini', web: 'Web page' };
const SKILLS = { type: 'Typing', cursive: 'Writing cursive', print: 'Writing print' };
const PROGRESS = ['st', 'p', 'd', 'i', 'e', 'n', 'l', 'x'];

/* ── Requests from the app ── */
function doGet() {
  return ContentService.createTextOutput('This address is used by the Hebrew Trainer app. There is nothing to see here.');
}
function doPost(e) {
  let answer;
  try {
    const q = JSON.parse(e.postData.contents), props = PropertiesService.getScriptProperties(), key = props.getProperty('KEY');
    if (!key || q.key !== key) answer = { error: 'key' };
    else if (q.op === 'put') answer = putFile(q, props);
    else if (q.op === 'get') answer = getFile(q, props);
    else answer = locked(() => sync(q, props, Date.now()));
  } catch (err) {
    console.error(err && err.stack || err);
    answer = { error: 'script', message: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON);
}
function locked(work) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { error: 'busy' };
  try { const a = work(); SpreadsheetApp.flush(); return a; } finally { lock.releaseLock(); }
}

/* q: { dev, uid, since: the last revision the device has seen, items: [{ y: kind, i: name, g: groups }] }.
   The answer has everything that changed after `since`, except what this device has just sent. Long answers come in pages (more: 1). */
function sync(q, props, now) {
  const book = SpreadsheetApp.getActiveSpreadsheet(), tabs = {}, items = (Array.isArray(q.items) ? q.items : []).filter(valid);
  const tab = y => tabs[y] || (tabs[y] = read(book, y, now)), coming = new Set(items.map(it => it.y));
  if (coming.has('r')) ['p', 's', 'b'].forEach(y => coming.add(y));
  if (['p', 's', 'b'].some(y => coming.has(y))) coming.add('r');
  coming.add('w');                                         // may have been edited by hand
  const had = props.getProperties();
  const uid = had.UID;
  let top = num(had.REV);
  /* A device that knows another sheet, or a later state than this one, gets everything */
  const since = q.uid === uid && num(q.since) <= top ? num(q.since) : 0;
  for (const y in KINDS) if (coming.has(y) || had['REV_' + y] == null || num(had['REV_' + y]) > since) top = Math.max(top, tab(y).rev);

  const back = new Set(), trash = [];                      // back: sent by this device, but the sheet knows better
  items.sort((a, b) => (b.y === 'r') - (a.y === 'r'));     // resets first
  for (const it of items) {
    const t = tab(it.y);
    if (gone(tabs, it.y, it.i, it.g)) continue;
    let r = t.byKey.get(it.i);
    if (!r) { r = { k: it.i, g: {}, rev: 0, fresh: true }; }
    const was = r.g.m && r.g.m[1];
    for (const g in it.g) {
      const u = Math.min(num(it.g[g][0]), now + 6e4), v = it.g[g][1], had = r.g[g], same = had && JSON.stringify(had[1]) === JSON.stringify(v);
      if (had && u <= had[0]) { if (!same) back.add(it.y + it.i); continue; }
      r.g[g] = [u, v]; if (!same || it.y === 't') { r.dirty = true; r.sent = true; }
    }
    if (it.y === 't' && was && !r.g.m[1]) { if (r.g.f) trash.push(r.g.f[1].file); r.g = { m: r.g.m }; }
    if (it.y === 't' && !r.g.m) continue;                  // a place in a text that is not here
    if (it.y === 'w' && !r.g.w) continue;
    if (r.fresh && r.dirty) { delete r.fresh; t.rows.push(r); t.byKey.set(r.k, r); }
    if (it.y === 'r') for (const y of /letters$/.test(it.i) ? ['s'] : ['p', 'b']) drop(tabs[y], x => gone(tabs, y, x.k, x.g));
    if (it.y === 's' && /\|archive$/.test(it.i)) drop(t, x => x !== r && gone(tabs, 's', x.k, x.g));
  }
  if (tabs.t) trimTexts(tabs.t, trash);

  const changed = Object.keys(tabs).filter(y => tabs[y].cleared || tabs[y].rows.some(r => r.dirty));
  if (changed.length) {
    props.setProperty('REV', String(++top));               // first, so that a revision is never used twice
    for (const y of changed) { write(tabs[y], y, top); }
  }
  const next = {};
  for (const y in tabs) { const v = String(changed.indexOf(y) >= 0 ? top : tabs[y].rev); if (had['REV_' + y] !== v) next['REV_' + y] = v; }
  if (Object.keys(next).length) props.setProperties(next);
  trash.forEach(trashFile);

  let out = [];
  for (const y in tabs) for (const r of tabs[y].rows) {
    const old = r.old == null ? r.rev : r.old;             // the revision before this request
    if (back.has(y + r.k) || (r.sent && !r.edited ? old > since : r.rev > since)) out.push({ y, r, rev: back.has(y + r.k) ? 0 : r.rev });
  }
  out.sort((a, b) => a.rev - b.rev);
  let rev = top, more = 0, size = 0;
  for (let i = 0; i < out.length; i++) {
    if ((i >= PAGE || size > PAGE_SIZE) && out[i].rev > out[i - 1].rev && out[i - 1].rev) { rev = out[i - 1].rev; more = 1; out = out.slice(0, i); break; }
    size += out[i].r.size || (out[i].r.size = JSON.stringify(out[i].r.g).length);
  }
  return { ok: true, now: Date.now(), uid, rev, more, full: since ? 0 : 1, url: book.getUrl(), folder: had.FOLDER ? 'https://drive.google.com/drive/folders/' + had.FOLDER : '',
    items: out.map(({ y, r }) => ({ y, i: r.k, g: y === 't' && r.g.f ? Object.assign({}, r.g, { f: [r.g.f[0], r.g.f[1].size] }) : r.g })) };
}

function valid(it) {
  if (!it || !Object.keys(KINDS).includes(it.y) || typeof it.i !== 'string' || !it.i || it.i.length > 300 || !it.g || typeof it.g !== 'object') return false;
  const g = it.g, names = Object.keys(g), obj = v => !!v && typeof v === 'object';
  if (!names.length || names.some(n => !KINDS[it.y].groups.includes(n) || n.length !== 1 || !Array.isArray(g[n]) || !num(g[n][0])) || JSON.stringify(g).length > 45000) return false;
  if (it.y === 'w') return (!g.w || g.w[1] === null || (Array.isArray(g.w[1]) && !!text(g.w[1][0]))) && (!g.s || g.s[1] === null || !!progress(g.s[1])) && (!g.p || Array.isArray(g.p[1]));
  if (it.y === 't') return names.every(n => n === 'm' ? g.m[1] === null || obj(g.m[1]) : obj(g[n][1]));
  const v = g.d[1], known = Object.keys(SKILLS).includes(it.i.split(/[|.]/)[0]);
  if (it.y === 'p') return known && obj(v) && typeof v.k === 'number' && typeof v.e === 'number' && num(v.t) > 0;
  if (it.y === 's') return known && obj(v) && obj(v.att) && obj(v.miss) && (num(v.t) > 0 || /\|(archive|old)$/.test(it.i));
  if (it.y === 'm') return obj(v) && num(v.t) > 0;
  if (it.y === 'd') return /^\d{4}-\d\d-\d\d\|[\w-]{1,40}$/.test(it.i) && Array.isArray(v);
  if (it.y === 'b') return num(v) > 0;
  if (it.y === 'r') return known && /^\w+\.(letters|progress)$/.test(it.i);
  return /^\w{1,40}$/.test(it.i) && ['string', 'number', 'boolean'].includes(typeof v);
}
/* Was this record deleted by a reset, or is it one of the old sessions that were added up? */
function gone(tabs, y, k, g) {
  if (y !== 'p' && y !== 's' && y !== 'b') return false;
  const sk = k.split(/[|.]/)[0], r = tabs.r.byKey.get(sk + (y === 's' ? '.letters' : '.progress')), v = g.d[1], sums = /\|(archive|old)$/.test(k);
  if (y === 'b') return k.indexOf('.') > 0 && !!r && num(v) <= r.g.d[0];
  if (r && (sums ? num(g.d[0]) : num(v.t)) <= r.g.d[0]) return true;
  const a = y === 's' && !sums && !v.o && tabs.s.byKey.get(sk + '|archive');
  return !!a && num(v.t) <= a.g.d[0];
}
function drop(t, test) {
  const n = t.rows.length;
  t.rows = t.rows.filter(r => !test(r));
  if (t.rows.length === n) return;
  t.byKey = new Map(t.rows.map(r => [r.k, r]));
  t.cleared = true;
}
/* Keeps the newest texts. Every device does the same with its own list. */
function trimTexts(t, trash) {
  const newest = t.rows.slice().sort((a, b) => b.g.m[0] - a.g.m[0]), live = newest.filter(r => r.g.m[1]);
  let books = 0;
  const stay = live.filter((r, i) => (/^(epub|pdf)$/.test(r.g.m[1].kind) && ++books <= BOOKS) || i < TEXTS), kept = new Set(stay);
  for (const r of live) if (!kept.has(r) && r.g.f) trash.push(r.g.f[1].file);
  const keep = new Set(stay.concat(newest.filter(r => !r.g.m[1]).slice(0, REMOVED)));
  drop(t, r => !keep.has(r));
}

/* ── Reading and writing the tabs ── */
function read(book, y, now) {
  const kind = KINDS[y], sheet = book.getSheetByName(kind.tab), n = kind.head.length, rows = [], byKey = new Map(), t = { sheet, rows, byKey, rev: 0, cleared: false };
  if (!sheet) throw new Error('The tab "' + kind.tab + '" is missing. Run setup again.');
  t.last = sheet.getLastRow();
  const cells = t.last > 1 ? sheet.getRange(2, 1, t.last - 1, n + HIDDEN.length).getValues() : [];
  if (y === 'w') return readWords(t, cells, n, now);
  cells.forEach((c, i) => {
    const r = { at: i + 2, k: text(c[n]), g: json(c[n + 1]), rev: num(c[n + 2]) };
    if (!r.k || !r.g || byKey.has(r.k)) return;
    t.rev = Math.max(t.rev, r.rev); byKey.set(r.k, r); rows.push(r);
  });
  return t;
}
/* Words may be edited in the sheet: the first six columns are compared with the fingerprint that the script left there. */
function readWords(t, cells, n, now) {
  const all = cells.map((c, i) => {
    const seen = c.slice(0, 6).map(text), r = { at: i + 2, seen, was: text(c[n]), g: json(c[n + 1]) || {}, rev: num(c[n + 2]) };
    t.rev = Math.max(t.rev, r.rev);
    r.edited = text(c[n + 3]) !== check(seen); r.k = r.was;
    if (r.edited) {
      if (seen[0]) r.k = plain(seen[0]); else { seen[0] = r.was; seen[3] = 'deleted'; }      // the word was cleared by hand
      const st = seen[3].toLowerCase(), old = val(r, 'w');
      r.g.w = [Math.max(now, r.g.w ? r.g.w[0] + 1 : 0), st === 'deleted' ? null : [clip(seen[0]), clip(seen[1]), clip(seen[2]), clip(seen[4]), clip(seen[5]), st === 'archived' ? 1 : 0, old ? num(old[6]) || now : now]];
      r.dirty = true;
    }
    return r;
  }).filter(r => r.was || /[א-ת]/.test(r.k)), left = [];
  for (const r of all) {
    const had = t.byKey.get(r.k);
    if (had && (val(had, 'w') || !val(r, 'w'))) { left.push(r); continue; }                   // the same word stands in the sheet twice: the first one counts
    if (had) left.push(had);                                                                  // a deleted word was typed in again
    t.byKey.set(r.k, r);
  }
  t.rows = [...t.byKey.values()];
  /* A word that was rewritten by hand: its old form has to leave the devices */
  for (const r of all) if (r.was && r.was !== r.k && !t.byKey.has(r.was)) { const g = { k: r.was, g: { w: [now, null] }, rev: 0, dirty: true }; t.rows.push(g); t.byKey.set(g.k, g); }
  if (left.length) t.cleared = true;
  return t;
}

/* Writes changed rows in place and new ones at the end. When rows were dropped, or many changed, the whole tab is written again. */
function write(t, y, rev) {
  const kind = KINDS[y], width = kind.head.length + HIDDEN.length, sheet = t.sheet, dirty = t.rows.filter(r => r.dirty);
  if (y === 't') { t.cleared = true; t.rows.sort((a, b) => b.g.m[0] - a.g.m[0]); }
  const all = t.cleared || dirty.filter(r => r.at).length > 40;
  const line = r => {
    if (r.dirty) { r.old = r.rev; r.rev = rev; }
    const shown = kind.show(r);
    return shown.concat([lit(r.k), lit(JSON.stringify(r.g)), r.rev, y === 'w' ? check(shown.slice(0, 6).map(x => text(x).replace(/^'/, ''))) : '']);
  };
  const put = (from, lines) => {
    if (!lines.length) return;
    const short = from + lines.length - 1 - sheet.getMaxRows();
    if (short > 0) sheet.insertRowsAfter(sheet.getMaxRows(), short + 200);
    sheet.getRange(from, 1, lines.length, width).setValues(lines);
  };
  if (all) {
    const lines = t.rows.map(line);
    if (t.last - 1 > lines.length) sheet.getRange(lines.length + 2, 1, t.last - 1 - lines.length, width).clearContent();
    put(2, lines);
    return;
  }
  for (const r of dirty) if (r.at) put(r.at, [line(r)]);
  put(t.last < 1 ? 2 : t.last + 1, dirty.filter(r => !r.at).map(line));
}

/* ── Books, pages and long texts, in Google Drive ──
   They travel in parts, because a request may not become too large. An upload stays open for six hours. */
function putFile(q, props) {
  const cache = CacheService.getScriptCache(), bytes = Utilities.base64Decode(q.data);
  let up = q.token ? json(cache.get('up' + q.token)) : null, token = q.token;
  if (token && !up) return { error: 'restart' };
  if (!up) {
    const found = locked(() => ({ row: findText(q.id) }));
    if (found.error) return found;
    if (!found.row) return { ok: true, unknown: 1 };
    if (hasFile(found.row, num(q.fc))) return { ok: true, done: 1, fc: found.row.g.f[0] };
    const size = num(q.size);
    if (!size) throw new Error('The file is empty.');
    const r = drive('upload/drive/v3/files?uploadType=resumable&fields=id', { method: 'post', contentType: 'application/json',
      headers: { 'X-Upload-Content-Type': text(q.type) || 'application/octet-stream', 'X-Upload-Content-Length': String(size) },
      payload: JSON.stringify({ name: clip(q.name, 200) || 'Text', parents: [folder(props)] }) });
    const h = r.getAllHeaders(), uri = h.Location || h.location;
    if (r.getResponseCode() !== 200 || !uri) throw new Error(driveError(r));
    up = { uri, id: q.id, fc: num(q.fc), size }; token = Utilities.getUuid();
    cache.put('up' + token, JSON.stringify(up), 21600);
  }
  const from = num(q.from), r = UrlFetchApp.fetch(up.uri, { method: 'put', payload: bytes, contentType: 'application/octet-stream', followRedirects: false,
    muteHttpExceptions: true, headers: { 'Content-Range': 'bytes ' + from + '-' + (from + bytes.length - 1) + '/' + up.size } });
  const code = r.getResponseCode();
  if (code === 308) return { ok: true, token };
  cache.remove('up' + token);
  if (code !== 200 && code !== 201) throw new Error(driveError(r));
  const file = json(r.getContentText()).id;
  let old = file;                                          // what is left over: the version before, or this one when another device was faster
  const answer = locked(() => {
    const row = findText(up.id);
    if (!row) return { ok: true, unknown: 1 };
    if (!hasFile(row, up.fc)) { old = row.g.f ? row.g.f[1].file : ''; saveFile(up.id, [up.fc, { file, size: up.size }], props); return { ok: true, done: 1, fc: up.fc }; }
    return { ok: true, done: 1, fc: row.g.f[0] };
  });
  if (old) trashFile(old);
  return answer;
}
function getFile(q, props) {
  const found = locked(() => ({ row: findText(q.id) })), row = found.row;
  if (found.error) return found;
  if (!row || !row.g.f) return { ok: true, gone: 1 };
  const from = num(q.from), file = row.g.f[1].file, url = 'drive/v3/files/' + file;
  if (!from) {
    const r = drive(url + '?fields=trashed'), code = r.getResponseCode();
    if (code === 404 || code === 200 && json(r.getContentText()).trashed) {
      /* Somebody deleted the file in Drive: a device that still has the text sends it again */
      locked(() => { const now = findText(q.id); if (now && now.g.f && now.g.f[1].file === file) saveFile(q.id, null, props); return {}; });
      return { ok: true, gone: 1 };
    }
  }
  const r = drive(url + '?alt=media', { headers: { Range: 'bytes=' + from + '-' + (from + PART - 1) } }), h = r.getAllHeaders();
  if (r.getResponseCode() !== 206 && r.getResponseCode() !== 200) throw new Error(driveError(r));
  const bytes = r.getContent(), range = String(h['Content-Range'] || h['content-range'] || '');
  return { ok: true, fc: row.g.f[0], size: num(range.split('/')[1]) || bytes.length, data: Utilities.base64Encode(bytes) };
}
/* Books and own texts never change, a web page can be fetched again */
function hasFile(row, fc) { return !!row.g.f && (!row.g.m[1].url || row.g.f[0] >= fc); }
function findText(id) { const r = read(SpreadsheetApp.getActiveSpreadsheet(), 't').byKey.get(id); return r && r.g.m[1] ? r : null; }
function saveFile(id, f, props) {
  const t = read(SpreadsheetApp.getActiveSpreadsheet(), 't'), r = t.byKey.get(id), rev = Math.max(num(props.getProperty('REV')), t.rev) + 1;
  if (f) r.g.f = f; else delete r.g.f;
  r.dirty = true;
  props.setProperty('REV', String(rev));
  write(t, 't', rev);
  props.setProperty('REV_t', String(rev));
}
function drive(path, o) {
  return UrlFetchApp.fetch('https://www.googleapis.com/' + path, Object.assign({ muteHttpExceptions: true }, o,
    { headers: Object.assign({ Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, o && o.headers) }));
}
function driveError(r) {
  const e = json(r.getContentText());
  return 'Google Drive answered ' + r.getResponseCode() + (e && e.error && e.error.message ? ': ' + e.error.message : '');
}
function trashFile(id) {
  try { drive('drive/v3/files/' + id, { method: 'patch', contentType: 'application/json', payload: '{"trashed":true}' }); } catch (err) { console.warn(err); }
}
function folder(props) {
  const had = props.getProperty('FOLDER');
  if (had) {
    const r = drive('drive/v3/files/' + had + '?fields=trashed'), code = r.getResponseCode();
    if (code === 200 && !json(r.getContentText()).trashed) return had;
    if (code !== 200 && code !== 404) throw new Error(driveError(r));
  }
  const r = drive('drive/v3/files?fields=id', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }) });
  if (r.getResponseCode() !== 200) throw new Error(driveError(r));
  const id = json(r.getContentText()).id;
  props.setProperty('FOLDER', id);
  return id;
}

/* ── Small helpers ── */
function val(r, g) { return r.g[g] ? r.g[g][1] : null; }
function plain(s) { return s.replace(/[\u0591-\u05C7]/g, m => m === '\u05BE' ? m : ''); }
function num(x) { const n = Number(x); return isFinite(n) && n > 0 ? n : 0; }
function text(x) { return x == null ? '' : x instanceof Date ? Utilities.formatDate(x, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd') : String(x).replace(/\r\n?/g, '\n').trim(); }
function clip(x, n) { return text(x).slice(0, n || 2000).trim(); }
/* The leading apostrophe makes Sheets keep the text as it is, so that it never turns into a formula, number or date */
function lit(s) { return s ? "'" + s : ''; }
function json(x) { try { return JSON.parse(x); } catch (e) { return null; } }
function date(t) { return new Date(num(t)); }
function skill(r) { return SKILLS[r.k.split('|')[0]]; }
function sum(o, f) { return Object.keys(o).reduce((a, c) => a + num(f(o[c] || {})), 0); }
function level(s) { return !s ? 'New' : s.st === 0 ? 'Learning' : s.i < 21 ? 'Reviewing' : 'Learned'; }
function progress(s) { return s && PROGRESS.every(f => typeof s[f] === 'number' && isFinite(s[f])) ? s : null; }
/* A fingerprint of the columns that may be edited by hand. When it no longer fits, somebody edited the row. */
function check(cells) {
  const s = cells.join('\u0001');
  let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0;
  return 'c' + h.toString(36) + '_' + s.length;
}

/* ── Run once: prepares the tabs and makes the secret key. Running it again changes nothing that is already there. ── */
function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet(), props = PropertiesService.getScriptProperties();
  if (!props.getProperty('KEY')) props.setProperty('KEY', secret());
  if (!props.getProperty('UID')) props.setProperty('UID', Utilities.getUuid());
  Object.keys(KINDS).forEach((y, i) => prepare(book, y, i));
  folder(props);
  showConnect(book, props);
}
function prepare(book, y, index) {
  const kind = KINDS[y], n = kind.head.length, width = n + HIDDEN.length, s = book.getSheetByName(kind.tab) || book.insertSheet(kind.tab, index), rows = s.getMaxRows() - 1;
  if (s.getMaxColumns() < width) s.insertColumnsAfter(s.getMaxColumns(), width - s.getMaxColumns());
  s.getRange(1, 1, 1, width).setValues([kind.head.concat(HIDDEN)]).setFontWeight('bold');
  s.setFrozenRows(1);
  for (const c in kind.formats) s.getRange(2, Number(c), rows, 1).setNumberFormat(kind.formats[c]);
  s.getRange(2, n + 1, rows, 2).setNumberFormat('@');
  s.getRange(2, n + 3, rows, 1).setNumberFormat('0');
  s.getRange(2, n + 4, rows, 1).setNumberFormat('@');
  (kind.widths || [130, 130]).forEach((w, i) => s.setColumnWidth(i + 1, w));
  s.hideColumns(n + 1, HIDDEN.length);
  if (y === 'w') {
    for (const c of [1, 5]) s.getRange(2, c, rows, 1).setHorizontalAlignment('right');
    s.getRange(2, 4, rows, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['active', 'archived', 'deleted'], true).build());
    if (!s.getProtections(SpreadsheetApp.ProtectionType.RANGE).length) s.getRange(1, 7, s.getMaxRows(), width - 6).protect().setDescription('Filled in by the Hebrew Trainer').setWarningOnly(true);
  } else if (!s.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) s.protect().setDescription('Filled in by the Hebrew Trainer').setWarningOnly(true);
}

/* Run this if the link got into the wrong hands: the old link stops working, and every device has to connect again. */
function newKey() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty('KEY', secret());
  showConnect(SpreadsheetApp.getActiveSpreadsheet(), props);
}
function secret() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); }
function showConnect(book, props) {
  const s = book.getSheetByName(CONNECT) || book.insertSheet(CONNECT, 0);
  s.setColumnWidth(1, 220); s.setColumnWidth(2, 720);
  s.getRange('A1:A5').setValues([['Connect a device'], ['1. Web app address'], ['2. Secret key'], ['3. Link for your devices'], ['Folder for your books']]);
  s.getRange('A1').setFontWeight('bold');
  s.getRange('B1').setValue('Paste the web app address in B2. Then open this sheet on each device and tap the link in B4. Keep the link private.');
  s.getRange('B3').setValue("'" + props.getProperty('KEY'));
  s.getRange('B4').setFormula('=IFERROR(HYPERLINK("' + APP + '#sync="&REGEXEXTRACT(B2,"/s/([A-Za-z0-9_-]+)")&"."&B3),"Paste the web app address in B2 first")');
  s.getRange('B5').setFormula('=HYPERLINK("https://drive.google.com/drive/folders/' + folder(props) + '","Open the folder. You can drag this sheet into it, to have everything in one place.")');
  s.getRange('B1:B5').setWrap(true);
}

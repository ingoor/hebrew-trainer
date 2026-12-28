// A small ZIP writer (stored, not compressed) and a small EPUB for the tests.
const crc = b => { let c, r = ~0; for (const x of b) { c = (r ^ x) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; r = (r >>> 8) ^ c; } return ~r >>> 0; };
exports.zip = files => {
  const out = [], dir = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), b = Buffer.isBuffer(text) ? text : Buffer.from(text), h = Buffer.alloc(30), d = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt32LE(crc(b), 14); h.writeUInt32LE(b.length, 18); h.writeUInt32LE(b.length, 22); h.writeUInt16LE(n.length, 26);
    d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(20, 4); d.writeUInt16LE(20, 6); d.writeUInt16LE(0x800, 8); d.writeUInt32LE(crc(b), 16); d.writeUInt32LE(b.length, 20); d.writeUInt32LE(b.length, 24); d.writeUInt16LE(n.length, 28); d.writeUInt32LE(at, 42);
    out.push(h, n, b); dir.push(d, n); at += 30 + n.length + b.length;
  }
  const cd = Buffer.concat(dir), e = Buffer.alloc(22), k = Object.keys(files).length;
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(k, 8); e.writeUInt16LE(k, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...out, cd, e]);
};
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
/* n chapters after a cover without Hebrew; chapter 2 has a picture and a script that must not run */
exports.epub = (n = 6, words = 260) => {
  const W = 'שלום בית ילד ספר מים לחם אור יום לילה עיר דרך עץ'.split(' '), files = { mimetype: 'application/epub+zip', 'META-INF/container.xml': '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' };
  const ch = Array.from({ length: n }, (_, i) => i + 1);
  files['OPS/book.opf'] = `<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>ספר לדוגמה</dc:title></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="cover" href="text/cover.xhtml" media-type="application/xhtml+xml"/>${ch.map(i => `<item id="c${i}" href="text/c%20${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')}<item id="p" href="img/p.png" media-type="image/png"/></manifest><spine><itemref idref="cover"/>${ch.map(i => `<itemref idref="c${i}"/>`).join('')}</spine></package>`;
  files['OPS/nav.xhtml'] = `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>${ch.map(i => `<li><a href="text/c%20${i}.xhtml#x">פרק ${i}</a></li>`).join('')}</ol></nav></body></html>`;
  files['OPS/text/cover.xhtml'] = '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Cover</p></body></html>';
  for (const i of ch) files[`OPS/text/c ${i}.xhtml`] = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body><h1>פרק ${i}</h1>${i === 2 ? '<img src="../img/p.png" alt="x" onerror="window.hacked=1"/><script>window.hacked=1</script>' : ''}${Array.from({ length: Math.ceil(words / 26) }, (_, k) => `<p>${Array.from({ length: 26 }, (_, j) => W[(i * 7 + k * 5 + j) % W.length] + (j % 13 === 12 ? '.' : '')).join(' ')}</p>`).join('')}</body></html>`;
  files['OPS/img/p.png'] = PNG;
  return exports.zip(files);
};

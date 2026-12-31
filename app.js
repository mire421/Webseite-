{
const VERSION = 2;
const W = 576; // druckbare Breite des SPP-R310 in Punkten: 72 mm bei 203 dpi
const $ = id => document.getElementById(id);
const all = s => [...document.querySelectorAll(s)];
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

/* ---------- Geld und Zeit ---------- */
// Liefert Cent oder null, wenn die Eingabe kein Betrag ist.
function cents(s) {
  s = s.trim().replace(/\s|€/g, '');
  if (s.includes(',')) s = s.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  return /^\d{1,7}(\.\d{1,2})?$/.test(s) ? Math.round(parseFloat(s) * 100) : null;
}
const euro = c => (c < 0 ? '-' : '') + String(Math.floor(Math.abs(c) / 100)).replace(/\B(?=(\d{3})+$)/g, '.') + ',' + String(Math.abs(c) % 100).padStart(2, '0') + ' €';
const p2 = n => String(n).padStart(2, '0');
const datum = d => `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`;
const uhr = d => `${p2(d.getHours())}:${p2(d.getMinutes())}`;

/* ---------- Druckbild ---------- */
function render(build) {
  const c = document.createElement('canvas');
  const x = c.getContext('2d', { willReadFrequently: true });
  // Erst messen, dann zeichnen: so passt die Papierlänge genau.
  const kraft = Number($('kraft').value);
  const pass = draw => {
    let y = 20;
    x.fillStyle = x.strokeStyle = '#000'; x.lineWidth = kraft; x.lineJoin = 'round';
    // Kontur macht dünne Striche dicker, damit der Thermokopf sie sauber druckt.
    const ink = (s, px, py) => { x.fillText(s, px, py); if (kraft) x.strokeText(s, px, py); };
    const font = (size, bold) => { x.font = `${bold ? 700 : 600} ${size}px "Helvetica Neue",Helvetica,Arial,sans-serif`; x.textBaseline = 'top'; };
    const wrap = (s, w) => {
      const out = [];
      for (const par of String(s).split('\n')) {
        let line = '';
        for (let word of par.split(' ')) {
          if (line && x.measureText(line + ' ' + word).width > w) { out.push(line); line = ''; }
          while (x.measureText(word).width > w) {
            let n = word.length - 1;
            while (n > 1 && x.measureText(word.slice(0, n)).width > w) n--;
            out.push(word.slice(0, n)); word = word.slice(n);
          }
          line = line ? line + ' ' + word : word;
        }
        out.push(line);
      }
      return out;
    };
    const r = {
      gap(n = 14) { y += n; },
      text(s, { size = 30, bold = false, align = 'left' } = {}) {
        font(size, bold);
        x.textAlign = align;
        const px = align === 'center' ? W / 2 : align === 'right' ? W : 0;
        for (const l of wrap(s, W)) { if (draw) ink(l, px, y); y += Math.round(size * 1.28); }
      },
      row(a, b, { size = 30, bold = false } = {}) {
        font(size, bold);
        const right = wrap(b, W * 0.62);
        const rw = Math.max(...right.map(l => x.measureText(l).width));
        const left = wrap(a, W - rw - 16);
        const h = Math.round(size * 1.28);
        if (draw) {
          x.textAlign = 'left'; left.forEach((l, i) => ink(l, 0, y + i * h));
          x.textAlign = 'right'; right.forEach((l, i) => ink(l, W, y + i * h));
        }
        y += h * Math.max(left.length, right.length);
      },
      line(h = 5) { y += 10; if (draw) x.fillRect(0, y, W, h); y += h + 12; },
      badge(s) {
        font(30, true);
        if (draw) { x.fillRect(0, y, W, 50); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(s, W / 2, y + 10); x.fillStyle = '#000'; }
        y += 64;
      },
      rect(rx, ry, w, h) { if (draw) x.fillRect(rx, y + ry, w, h); },
      logo(img) {
        const f = Math.min(400 / img.width, 200 / img.height, 1), w = Math.round(img.width * f), h = Math.round(img.height * f);
        if (draw) x.drawImage(dither(img, w, h), Math.round((W - w) / 2), y);
        y += h + 14;
      },
      qr(s) {
        const q = qrcode(0, 'M');
        q.addData(unescape(encodeURIComponent(s)), 'Byte'); // UTF-8, damit Umlaute stimmen
        q.make();
        const n = q.getModuleCount(), m = Math.max(3, Math.min(8, Math.floor(260 / n))), left = Math.floor((W - n * m) / 2);
        y += m * 4;
        if (draw) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect(left + j * m, y + i * m, m, m);
        y += n * m + m * 4;
      }
    };
    build(r);
    return y + 50;
  };
  const h = Math.ceil(pass(false));
  c.width = W; c.height = h;
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, h);
  pass(true);
  // Thermodrucker kennt nur Schwarz und Weiß.
  const d = x.getImageData(0, 0, W, h), a = d.data;
  for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11 < 170 ? 0 : 255;
  x.putImageData(d, 0, 0);
  return c;
}

// Graustufen in Punktraster umwandeln (Floyd-Steinberg)
function dither(img, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h), a = d.data, g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = a[i * 4] * .3 + a[i * 4 + 1] * .59 + a[i * 4 + 2] * .11;
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
    const k = y * w + i, v = g[k] < 128 ? 0 : 255, e = (g[k] - v) / 16;
    a[k * 4] = a[k * 4 + 1] = a[k * 4 + 2] = v;
    if (i + 1 < w) g[k + 1] += e * 7;
    if (y + 1 < h) { if (i) g[k + w - 1] += e * 3; g[k + w] += e * 5; if (i + 1 < w) g[k + w + 1] += e; }
  }
  x.putImageData(d, 0, 0);
  return c;
}

/* ---------- Dateien ---------- */
function pngBytes(c) {
  return Uint8Array.from(atob(c.toDataURL('image/png').split(',')[1]), s => s.charCodeAt(0));
}
// Kleines PDF mit 1-Bit-Bild. Die Seite ist 576 pt breit: Programme, die PDFs mit 72 dpi
// umrechnen, erhalten so genau die 576 Punkte des Druckers und verlieren keine Striche.
function pdfBytes(c) {
  const h = c.height, a = c.getContext('2d').getImageData(0, 0, W, h).data, bits = new Uint8Array(W / 8 * h);
  for (let i = 0; i < W * h; i++) if (a[i * 4] > 127) bits[i >> 3] |= 128 >> (i & 7);
  const enc = new TextEncoder(), parts = [], pos = [];
  let len = 0;
  const put = s => { const b = typeof s === 'string' ? enc.encode(s) : s; parts.push(b); len += b.length; };
  const obj = (n, s) => { pos[n] = len; put(`${n} 0 obj\n${s}`); };
  put('%PDF-1.4\n');
  obj(1, '<</Type/Catalog/Pages 2 0 R>>\nendobj\n');
  obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n');
  obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${h}]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>\nendobj\n`);
  obj(4, `<</Type/XObject/Subtype/Image/Width ${W}/Height ${h}/ColorSpace/DeviceGray/BitsPerComponent 1/Length ${bits.length}>>\nstream\n`);
  put(bits); put('\nendstream\nendobj\n');
  const s = `q ${W} 0 0 ${h} 0 0 cm /I Do Q`;
  obj(5, `<</Length ${s.length}>>\nstream\n${s}\nendstream\nendobj\n`);
  const xref = len;
  put(`xref\n0 6\n0000000000 65535 f \n${pos.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

/* ---------- Belege ---------- */
let logo = null, tab = 'test';
const stand = {};      // Nummer und Zeitpunkt des laufenden Belegs, fest ab dem ersten Druck
const nummer = art => load('nr-' + art, 1);
const lauf = art => stand[art] || { nr: nummer(art), zeit: new Date() };
let posten = [{ n: 1, name: 'Kaffee', preis: '2,80', mwst: 19 }, { n: 2, name: 'Brezel', preis: '1,20', mwst: 7 }];

function kopf(r) {
  if (logo) r.logo(logo);
  if ($('s-name').value) r.text($('s-name').value, { size: 38, bold: true, align: 'center' });
  if ($('s-adr').value) r.text($('s-adr').value, { size: 28, align: 'center' });
  r.gap(8);
}
function fuss(r) { if ($('s-fuss').value) { r.gap(8); r.text($('s-fuss').value, { align: 'center' }); } }

const belege = {
  test(r) {
    const { zeit } = lauf('test');
    r.text('TESTBELEG', { size: 52, bold: true, align: 'center' });
    r.text(`${datum(zeit)}, ${uhr(zeit)} Uhr`, { align: 'center' });
    r.text(`Version ${VERSION}, ${$('format').value === 'pdf' ? 'PDF' : 'Bild'}, ${$('kraft').selectedOptions[0].text}`, { align: 'center' });
    r.line();
    r.text('1. Breite', { bold: true });
    r.text('Links und rechts muss je ein dicker Balken ganz zu sehen sein.', { size: 28 });
    r.gap(8);
    r.rect(0, 0, 8, 50); r.rect(W - 8, 0, 8, 50); r.rect(0, 23, W, 4);
    for (let mm = 10; mm < 72; mm += 10) r.rect(mm * 8, 10, 5, 30);
    r.gap(56);
    r.text('Abstand der Striche: 10 mm', { size: 27, align: 'center' });
    r.line();
    r.text('2. Umlaute und Zeichen', { bold: true });
    r.text('Ä Ö Ü ä ö ü ß € § & @', { size: 34 });
    r.line();
    r.text('3. Schriftgrößen', { bold: true });
    r.text('Klein: 60,00 € gut lesbar?', { size: 24 });
    r.text('Normal: 60,00 € gut lesbar?', { size: 30 });
    r.text('Groß: 60,00 €', { size: 44, bold: true });
    r.line();
    r.text('4. Linien', { bold: true });
    r.text('In jeder Gruppe müssen 6 Striche sein.', { size: 28 });
    r.gap(6);
    [2, 3, 4, 6].forEach((b, g) => { for (let i = 0; i < 6; i++) r.rect(g * 148 + i * 18, 0, b, 50); });
    r.gap(60);
    r.rect(0, 0, W, 40);
    r.gap(52);
    r.line();
    r.text('5. QR-Code', { bold: true });
    r.text('Mit der iPhone-Kamera scannen:', { size: 28 });
    r.qr('Testdruck erfolgreich: äöü € 60,00');
    r.text('Ende des Testbelegs', { bold: true, align: 'center' });
  },
  pruef(r) {
    const { nr, zeit } = lauf('pruef'), id = `P-${String(nr).padStart(5, '0')}`, v = k => $('p-' + k).value.trim(), betrag = cents(v('betrag'));
    r.badge('TEST - NICHT GÜLTIG');
    kopf(r);
    r.text('Prüfbeleg', { size: 40, bold: true });
    r.row('Vorgang', id); r.row('Datum', datum(zeit)); r.row('Uhrzeit', uhr(zeit));
    if (v('linie')) r.row('Linie', v('linie'));
    if (v('halt')) r.row('Haltestelle', v('halt'));
    r.line();
    r.row('Name', [v('vor'), v('nach')].filter(Boolean).join(' ') || '-');
    if (v('geb')) r.row('Geboren am', v('geb'));
    const adr = [v('str'), v('ort')].filter(Boolean).join('\n');
    if (adr) r.row('Anschrift', adr);
    r.line();
    r.text('Grund', { size: 28 }); r.text(v('grund'), { bold: true });
    if (v('bem')) { r.gap(6); r.text('Bemerkung', { size: 28 }); r.text(v('bem')); }
    r.line();
    r.row('Betrag', betrag === null ? '-' : euro(betrag), { size: 40, bold: true });
    r.row('Zahlung', v('zahl'));
    if (v('nr')) r.row('Prüfernummer', v('nr'));
    // Bewusst ohne Personendaten im QR-Code
    r.qr(`TEST ${id} | ${datum(zeit)} ${uhr(zeit)} | ${betrag === null ? '-' : euro(betrag)}`);
    fuss(r);
  },
  bon(r) {
    const { nr, zeit } = lauf('bon'), s = summe();
    r.badge('TESTBON');
    kopf(r);
    r.row(`Bon ${String(nr).padStart(5, '0')}`, `${datum(zeit)} ${uhr(zeit)}`, { size: 28 });
    r.line();
    for (const p of posten) {
      const c = cents(p.preis);
      if (c === null || !(p.n > 0)) continue;
      r.row(`${p.n} x ${p.name || 'Artikel'}`, euro(p.n * c));
      if (p.n > 1) r.text(`   Einzelpreis ${euro(c)}`, { size: 27 });
    }
    r.line();
    r.row('Summe', euro(s.total), { size: 42, bold: true });
    r.gap(6);
    r.row('Zahlung', $('b-zahl').value);
    const g = cents($('b-geg').value);
    if ($('b-zahl').value === 'Bar' && g !== null && g >= s.total) { r.row('Gegeben', euro(g)); r.row('Rückgeld', euro(g - s.total)); }
    r.line();
    for (const satz of [19, 7]) if (s.brutto[satz]) {
      const netto = Math.round(s.brutto[satz] * 100 / (100 + satz));
      r.row(`Netto ${satz} %`, euro(netto), { size: 27 }); r.row(`MwSt. ${satz} %`, euro(s.brutto[satz] - netto), { size: 27 });
    }
    fuss(r);
  },
  text(r) {
    if (logo) r.logo(logo);
    if ($('x-titel').value) { r.text($('x-titel').value, { size: 44, bold: true, align: 'center' }); r.line(); }
    r.text($('x-text').value, { size: 30 });
    if ($('x-qr').value.trim()) r.qr($('x-qr').value.trim());
  }
};
function summe() {
  const s = { total: 0, brutto: { 19: 0, 7: 0 } };
  for (const p of posten) { const c = cents(p.preis); if (c !== null && p.n > 0) { s.total += p.n * c; s.brutto[p.mwst] += p.n * c; } }
  return s;
}
function fehler() {
  if (tab === 'pruef' && cents($('p-betrag').value) === null) return 'Bitte einen gültigen Betrag eingeben, zum Beispiel 60,00.';
  if (tab === 'bon') {
    if (!posten.length) return 'Bitte mindestens einen Artikel eintragen.';
    if (posten.some(p => cents(p.preis) === null || !Number.isInteger(p.n) || p.n < 1)) return 'Bitte bei jedem Artikel Menge und Preis prüfen.';
    const g = $('b-geg').value.trim();
    if ($('b-zahl').value === 'Bar' && g && (cents(g) === null || cents(g) < summe().total)) return 'Der gegebene Betrag reicht nicht oder ist ungültig.';
  }
  return '';
}

/* ---------- Oberfläche ---------- */
const status = s => { $('status').textContent = s; };
let timer;
function zeigen() {
  clearTimeout(timer);
  try { $('bild').src = render(belege[tab]).toDataURL('image/png'); }
  catch (e) { status('Der Beleg lässt sich nicht darstellen. Ist der Text für den QR-Code zu lang?'); }
}
const bald = () => { status(''); clearTimeout(timer); timer = setTimeout(zeigen, 200); };

function wechseln(t) {
  tab = t;
  all('[data-view]').forEach(e => { e.hidden = e.dataset.view !== t; });
  all('[data-tab]').forEach(b => b.dataset.tab === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('drucken').textContent = t === 'test' ? 'Testbeleg drucken' : 'Drucken';
  status(''); zeigen(); scrollTo(0, 0);
}
all('[data-tab]').forEach(b => { b.onclick = () => wechseln(b.dataset.tab); });

function postenZeigen() {
  $('posten').innerHTML = posten.map((p, i) => `<div class="posten" data-i="${i}">
    <input id="m${i}" data-k="n" inputmode="numeric" aria-label="Menge"><input id="a${i}" data-k="name" aria-label="Artikel" placeholder="Artikel">
    <button type="button" aria-label="Artikel entfernen">×</button>
    <div class="unten"><input id="e${i}" data-k="preis" inputmode="decimal" aria-label="Einzelpreis in Euro" placeholder="Preis, z. B. 2,50">
    <select id="u${i}" data-k="mwst" aria-label="Mehrwertsteuer"><option value="19">19 % MwSt.</option><option value="7">7 % MwSt.</option></select></div></div>`).join('');
  all('.posten [data-k]').forEach(e => { e.value = posten[e.closest('.posten').dataset.i][e.dataset.k]; });
}
$('posten').addEventListener('input', e => {
  const k = e.target.dataset.k, p = posten[e.target.closest('.posten').dataset.i];
  p[k] = k === 'n' || k === 'mwst' ? Number(e.target.value) : e.target.value;
});
$('posten').addEventListener('click', e => {
  if (e.target.tagName !== 'BUTTON') return;
  posten.splice(e.target.closest('.posten').dataset.i, 1); postenZeigen(); bald();
});
$('plus').onclick = () => { posten.push({ n: 1, name: '', preis: '', mwst: 19 }); postenZeigen(); $('a' + (posten.length - 1)).focus(); bald(); };
all('[data-neu]').forEach(b => {
  b.onclick = () => {
    const art = b.dataset.neu;
    delete stand[art];
    if (art === 'pruef') { const nr = $('p-nr').value; $('f-pruef').reset(); $('p-nr').value = nr; }
    else { posten = [{ n: 1, name: '', preis: '', mwst: 19 }]; $('b-geg').value = ''; postenZeigen(); }
    bald(); scrollTo(0, 0);
  };
});
$('f-pruef').onsubmit = e => e.preventDefault();
document.addEventListener('input', bald);

// Einstellungen merken, niemals Personendaten
for (const id of ['s-name', 's-adr', 's-fuss', 'format', 'kraft']) {
  const key = id === 'format' ? 'format-v2' : id; // alte Formatwahl verwerfen, Bild ist jetzt Standard
  $(id).value = load(key, $(id).value);
  $(id).addEventListener('input', () => save(key, $(id).value));
}
function logoLaden(url) {
  const i = new Image();
  i.onload = () => { logo = i; $('logo-weg').hidden = false; bald(); };
  i.onerror = () => status('Dieses Bild lässt sich nicht öffnen.');
  i.src = url;
}
$('s-logo').onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const url = URL.createObjectURL(f), i = new Image();
  i.onload = () => {
    const k = Math.min(1, 400 / i.width, 200 / i.height), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k));
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/png');
    save('logo', d); logoLaden(d); URL.revokeObjectURL(url);
  };
  i.onerror = () => status('Dieses Bild lässt sich nicht öffnen.');
  i.src = url;
};
$('logo-weg').onclick = () => { logo = null; save('logo', null); $('s-logo').value = ''; $('logo-weg').hidden = true; bald(); };
if (load('logo', null)) logoLaden(load('logo', null));

/* ---------- Drucken ---------- */
$('drucken').onclick = async () => {
  const f = fehler();
  if (f) return status(f);
  const art = tab, neu = !stand[art];
  if (neu) stand[art] = lauf(art);
  let datei;
  try {
    // Ohne Warten erzeugen: Safari erlaubt das Teilen nur direkt nach dem Fingertipp.
    const c = render(belege[art]), pdf = $('format').value === 'pdf';
    $('bild').src = c.toDataURL('image/png');
    datei = new File([pdf ? pdfBytes(c) : pngBytes(c)], `beleg-${art}.${pdf ? 'pdf' : 'png'}`, { type: pdf ? 'application/pdf' : 'image/png' });
  } catch (e) { if (neu) delete stand[art]; return status('Der Beleg lässt sich nicht erzeugen. Ist der Text für den QR-Code zu lang?'); }
  const fertig = () => { if (neu && (art === 'pruef' || art === 'bon')) save('nr-' + art, stand[art].nr + 1); if (art === 'test' || art === 'text') delete stand[art]; };
  if (navigator.canShare?.({ files: [datei] })) {
    try { await navigator.share({ files: [datei] }); fertig(); status('Beleg übergeben. Kommt nichts aus dem Drucker, stell links das andere Format ein.'); }
    catch (e) { if (neu) delete stand[art]; status(e.name === 'AbortError' ? 'Teilen abgebrochen.' : 'Teilen hat nicht geklappt: ' + e.message); }
  } else {
    const a = document.createElement('a'); a.href = URL.createObjectURL(datei); a.download = datei.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    fertig(); status('Dieser Browser kann nicht teilen. Der Beleg wurde als Datei gespeichert.');
  }
};

/* ---------- Testergebnis ---------- */
const fragen = ['mPrint stand im Teilen-Menü', 'Der Beleg wurde gedruckt', 'Beide Randbalken sind zu sehen', 'Umlaute und € stimmen', 'Schrift ist scharf und dunkel', 'QR-Code lässt sich scannen'];
const antwort = {};
$('fragen').innerHTML = fragen.map((f, i) => `<div class="frage" role="group" aria-label="${f}"><span>${f}</span><button type="button" data-f="${i}" aria-pressed="false">Ja</button><button type="button" data-f="${i}" aria-pressed="false">Nein</button></div>`).join('');
$('fragen').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  antwort[b.dataset.f] = b.textContent;
  b.parentNode.querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', o === b));
};
$('kopieren').onclick = async () => {
  const t = [`Testdruck Bixolon, Version ${VERSION}`, ...fragen.map((f, i) => `${f}: ${antwort[i] || 'offen'}`), `Format: ${$('format').value.toUpperCase()}, ${$('kraft').selectedOptions[0].text}`, `Notiz: ${$('t-notiz').value || '-'}`, `Gerät: ${navigator.userAgent}`].join('\n');
  try { await navigator.clipboard.writeText(t); $('kopiert').textContent = 'Kopiert. Füge es im Chat mit Claude ein.'; }
  catch { $('ergebnis').value = t; $('ergebnis').hidden = false; $('ergebnis').select(); $('kopiert').textContent = 'Bitte den Text unten markieren und kopieren.'; }
};

postenZeigen();
wechseln('test');
}

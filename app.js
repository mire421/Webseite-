{
const VERSION = 4;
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
  const pass = draw => {
    let y = 20;
    let stil = $('kraft').value; // fein, normal oder kraeftig
    x.fillStyle = x.strokeStyle = '#000'; x.lineWidth = 1; x.lineJoin = 'round';
    const ink = (s, px, py) => { x.fillText(s, px, py); if (stil === 'kraeftig') x.strokeText(s, px, py); };
    const font = (size, bold) => { x.font = `${bold ? (stil === 'fein' ? 600 : 700) : stil === 'fein' ? 400 : 500} ${size}px "Helvetica Neue",Helvetica,Arial,sans-serif`; x.textBaseline = 'top'; };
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
      stil(s) { stil = s; },
      text(s, { size = 26, bold = false, align = 'left' } = {}) {
        font(size, bold);
        x.textAlign = align;
        const px = align === 'center' ? W / 2 : align === 'right' ? W : 0;
        for (const l of wrap(s, W)) { if (draw) ink(l, px, y); y += Math.round(size * 1.28); }
      },
      row(a, b, { size = 26, bold = false } = {}) {
        font(size, bold);
        const right = wrap(b, W * 0.76);
        const rw = Math.max(...right.map(l => x.measureText(l).width));
        const left = wrap(a, W - rw - 16);
        const h = Math.round(size * 1.28);
        if (draw) {
          x.textAlign = 'left'; left.forEach((l, i) => ink(l, 0, y + i * h));
          x.textAlign = 'right'; right.forEach((l, i) => ink(l, W, y + i * h));
        }
        y += h * Math.max(left.length, right.length);
      },
      // Tabellenzeile: erste Spalte links, übrige rechtsbündig an ihrer Kante
      cols(werte, kanten, { size = 23, bold = false } = {}) {
        font(size, bold);
        if (draw) werte.forEach((w, i) => { x.textAlign = i ? 'right' : 'left'; ink(w, kanten[i], y); });
        y += Math.round(size * 1.28);
      },
      // Gestrichelt statt durchgezogen: Zeilen mit viel Schwarz druckt der Drucker blass.
      line() { y += 12; if (draw) for (let i = 0; i < W; i += 12) x.fillRect(i, y, 6, 2); y += 16; },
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
    return y + 130; // Vorschub, damit die Abrisskante nicht im Text liegt
  };
  const h = Math.ceil(pass(false));
  c.width = W; c.height = h;
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, h);
  pass(true);
  // Thermodrucker kennt nur Schwarz und Weiß.
  const d = x.getImageData(0, 0, W, h), a = d.data;
  for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11 < 150 ? 0 : 255;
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
  if ($('s-name').value) r.text($('s-name').value, { size: 34, bold: true, align: 'center' });
  if ($('s-adr').value) r.text($('s-adr').value, { size: 25, align: 'center' });
  r.gap(4);
}
function fuss(r) { if ($('s-fuss').value) { r.gap(10); r.text($('s-fuss').value, { size: 25, align: 'center' }); } }

const belege = {
  test(r) {
    const { zeit } = lauf('test');
    r.stil('normal');
    r.text('Testbeleg', { size: 40, bold: true, align: 'center' });
    r.text(`${datum(zeit)}, ${uhr(zeit)} Uhr, Version ${VERSION}, ${$('format').value === 'pdf' ? 'PDF' : 'Bild'}`, { size: 23, align: 'center' });
    r.text('Welche Schrift sieht am besten aus?', { size: 25, align: 'center' });
    for (const [buchstabe, name, stil] of [['A', 'Fein', 'fein'], ['B', 'Normal', 'normal'], ['C', 'Kräftig', 'kraeftig']]) {
      r.line();
      r.stil(stil);
      r.row(`${buchstabe}  ${name}`, 'Muster', { size: 32, bold: true });
      r.gap(4);
      r.row('Haltestelle', 'Königsplatz'); r.row('Datum', datum(zeit));
      r.text('Kleine Schrift: Ä Ö Ü ä ö ü ß € § & @', { size: 23 });
      r.row('Betrag', '60,00 €', { size: 36, bold: true });
    }
    r.stil('normal');
    r.line();
    r.qr('Testdruck erfolgreich: äöü € 60,00');
    r.text('Ende des Testbelegs', { size: 23, align: 'center' });
  },
  pruef(r) {
    const { nr, zeit } = lauf('pruef'), v = k => $('p-' + k).value.trim(), e = k => $('s-' + k).value.trim();
    const id = `${String(zeit.getFullYear()).slice(2)}-${String(nr).padStart(6, '0')}`;
    const betrag = cents(v('betrag')), geld = betrag === null ? '-' : euro(betrag), offen = v('zahl') === 'Offen';
    const teil = t => { r.line(); r.text(t, { bold: true }); r.gap(2); };
    const zeile = (t, w) => { if (w) r.row(t, w); };
    kopf(r);
    r.line();
    r.text(offen ? 'Zahlungsaufforderung' : 'Quittung', { size: 36, bold: true, align: 'center' });
    r.text('Erhöhtes Beförderungsentgelt', { align: 'center' });
    r.text('TEST – NICHT GÜLTIG', { bold: true, align: 'center' });
    r.gap(8);
    r.row('Beleg-Nr.', id, { size: 32, bold: true });
    r.text(v('ausf'), { size: 23 });

    teil('Feststellung');
    r.row('Datum, Uhrzeit', `${datum(zeit)}, ${uhr(zeit)}`);
    zeile('Linie', v('linie')); zeile('Richtung', v('richt')); zeile('Haltestelle', v('halt')); zeile('Fahrzeug', v('fzg'));
    r.gap(4);
    r.row('Grund', v('grund'), { bold: true });
    zeile('Vorgelegt', v('ticket')); zeile('Bemerkung', v('bem'));

    teil('Fahrgast');
    r.row('Name', [v('vor'), v('nach')].filter(Boolean).join(' ') || '-');
    zeile('Geboren am', v('geb'));
    zeile('Anschrift', [v('str'), v('ort')].filter(Boolean).join('\n'));
    r.row('Personalien', v('ausw'));

    r.line();
    r.row(offen ? 'Zu zahlen' : 'Bezahlt', geld, { size: 38, bold: true });
    if (offen) {
      r.row('Zahlbar bis', datum(new Date(zeit.getFullYear(), zeit.getMonth(), zeit.getDate() + frist())), { bold: true });
      r.gap(8);
      zeile('Empfänger', e('empf')); zeile('IBAN', e('iban')); r.row('Verwendungszweck', id);
    } else r.row('Zahlungsart', v('zahl') === 'Bar bezahlt' ? 'Bar' : 'Karte');

    if (v('grund') === 'Zeitkarte nicht dabei') {
      teil('Zeitkarte nachreichen');
      r.text('Weisen Sie innerhalb einer Woche ab dem Feststellungstag nach, dass Sie bei der Kontrolle eine gültige persönliche Zeitkarte hatten, ermäßigt sich der Betrag auf 7,00 €.', { size: 23 });
    }
    if (e('kontakt')) {
      teil('Fragen oder Einspruch');
      r.text(e('kontakt'), { size: 25 });
      r.text('Bitte immer die Beleg-Nr. angeben.', { size: 23 });
    }
    if (v('ausf') !== 'Für den Fahrgast') {
      r.gap(80);
      r.line();
      r.text('Unterschrift Fahrgast (Beleg erhalten)', { size: 23 });
    }
    r.line();
    zeile('Prüfpersonal Nr.', v('nr'));
    // Bewusst ohne Personendaten im QR-Code
    r.qr(`TEST ${id} | ${datum(zeit)} ${uhr(zeit)} | ${geld}`);
    if (e('dse')) r.text(e('dse'), { size: 23, align: 'center' });
  },
  bon(r) {
    const { nr, zeit } = lauf('bon'), s = summe(), zahl = c => euro(c).replace(' €', ''), code = { 19: 'A', 7: 'B' };
    kopf(r);
    r.text('TESTBON', { bold: true, align: 'center' });
    r.gap(8);
    r.row(`Bon-Nr. ${String(nr).padStart(6, '0')}`, `${datum(zeit)}  ${uhr(zeit)}`, { size: 23 });
    r.line();
    r.row('Artikel', 'EUR', { size: 23 });
    r.gap(4);
    for (const p of posten) {
      const c = cents(p.preis);
      if (c === null || !(p.n > 0)) continue;
      r.row(p.name || 'Artikel', `${zahl(p.n * c)} ${code[p.mwst]}`);
      if (p.n > 1) r.text(`${p.n} x ${zahl(c)}`, { size: 23 });
    }
    r.line();
    r.row('Summe EUR', zahl(s.total), { size: 38, bold: true });
    r.gap(4);
    const g = cents($('b-geg').value), bar = $('b-zahl').value === 'Bar';
    if (bar && g !== null && g >= s.total) { r.row('Bar', zahl(g)); r.row('Rückgeld', zahl(g - s.total)); }
    else r.row(bar ? 'Bar' : 'Kartenzahlung', zahl(s.total));
    r.line();
    const k = [0, 260, 410, W];
    r.cols(['MwSt.', 'Netto', 'Steuer', 'Brutto'], k);
    for (const satz of [19, 7]) if (s.brutto[satz]) {
      const netto = Math.round(s.brutto[satz] * 100 / (100 + satz));
      r.cols([`${code[satz]}  ${satz} %`, zahl(netto), zahl(s.brutto[satz] - netto), zahl(s.brutto[satz])], k);
    }
    r.line();
    fuss(r);
  },
  text(r) {
    if (logo) r.logo(logo);
    if ($('x-titel').value) { r.text($('x-titel').value, { size: 44, bold: true, align: 'center' }); r.line(); }
    r.text($('x-text').value, { size: 28 });
    if ($('x-qr').value.trim()) r.qr($('x-qr').value.trim());
  }
};
// Zahlungsfrist in Tagen; ungültige Eingaben fängt fehler() vor dem Druck ab.
const frist = () => { const n = Number($('s-frist').value); return Number.isInteger(n) && n >= 1 && n <= 90 ? n : 14; };
function summe() {
  const s = { total: 0, brutto: { 19: 0, 7: 0 } };
  for (const p of posten) { const c = cents(p.preis); if (c !== null && p.n > 0) { s.total += p.n * c; s.brutto[p.mwst] += p.n * c; } }
  return s;
}
function fehler() {
  if (tab === 'pruef' && cents($('p-betrag').value) === null) return 'Bitte einen gültigen Betrag eingeben, zum Beispiel 60,00.';
  if (tab === 'pruef' && Number($('s-frist').value) !== frist()) return 'Bitte eine Zahlungsfrist von 1 bis 90 Tagen einstellen.';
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
    if (art === 'pruef') {
      // Angaben zur Fahrt bleiben stehen, Personendaten werden gelöscht.
      const bleibt = ['p-nr', 'p-linie', 'p-richt', 'p-fzg', 'p-halt'].map(i => [i, $(i).value]);
      $('f-pruef').reset();
      bleibt.forEach(([i, w]) => { $(i).value = w; });
    }
    else { posten = [{ n: 1, name: '', preis: '', mwst: 19 }]; $('b-geg').value = ''; postenZeigen(); }
    bald(); scrollTo(0, 0);
  };
});
$('f-pruef').onsubmit = e => e.preventDefault();
document.addEventListener('input', bald);

// Einstellungen merken, niemals Personendaten
for (const id of ['s-name', 's-adr', 's-fuss', 's-empf', 's-iban', 's-frist', 's-kontakt', 's-dse', 'format', 'kraft']) {
  const key = { format: 'format-v2', kraft: 'kraft-v3' }[id] || id; // alte Auswahl aus früheren Versionen verwerfen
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
const fragen = ['Schrift ist scharf und dunkel', 'Rand ist vollständig', 'Unten ist nichts abgeschnitten', 'QR-Code lässt sich scannen'];
const antwort = {};
$('fragen').innerHTML = fragen.map((f, i) => `<div class="frage" role="group" aria-label="${f}"><span>${f}</span><button type="button" data-f="${i}" aria-pressed="false">Ja</button><button type="button" data-f="${i}" aria-pressed="false">Nein</button></div>`).join('');
$('fragen').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  antwort[b.dataset.f] = b.textContent;
  b.parentNode.querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', o === b));
};
$('kopieren').onclick = async () => {
  const t = [`Testdruck Bixolon, Version ${VERSION}`, ...fragen.map((f, i) => `${f}: ${antwort[i] || 'offen'}`), `Format: ${$('format').value.toUpperCase()}, ${$('kraft').selectedOptions[0].text}`, `Beste Schrift und Notiz: ${$('t-notiz').value || '-'}`, `Gerät: ${navigator.userAgent}`].join('\n');
  try { await navigator.clipboard.writeText(t); $('kopiert').textContent = 'Kopiert. Füge es im Chat mit Claude ein.'; }
  catch { $('ergebnis').value = t; $('ergebnis').hidden = false; $('ergebnis').select(); $('kopiert').textContent = 'Bitte den Text unten markieren und kopieren.'; }
};

postenZeigen();
wechseln('test');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

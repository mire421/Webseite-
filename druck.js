// Druckbild und Dateien für den Bixolon SPP-R310
const W = 576; // druckbare Breite in Punkten: 72 mm bei 203 dpi
const $ = id => document.getElementById(id);

// Fehldrucke auf dem SPP-R310 waren immer um rund 900 Zeilen versetzt, das sind 64 KB (72 Byte je Zeile).
// Sein Druckspeicher läuft über, wenn das iPhone schneller sendet, als er druckt. Frühester Überlauf: nach etwa 1540 Zeilen.
// Nur lange Schichtberichte werden auf mehrere Druckvorgänge geteilt.
const MAX_ZEILEN = 1460;

/* ---------- Druckbild ---------- */
function render(build, max = MAX_ZEILEN) {
  const c = document.createElement('canvas');
  const x = c.getContext('2d', { willReadFrequently: true });
  // Erst messen, dann zeichnen: so passt die Papierlänge genau.
  let mitLogo = true;
  let k = 1; // Satzdichte: 1 = normal, kleiner = enger
  const eng = n => Math.round(n * k), gr = n => n > 26 ? n : eng(n); // Überschriften und Beträge bleiben groß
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
      hoehe: () => y,
      bis(n) { y = Math.max(y, n); },
      gap(n = 14) { y += eng(n); },
      stil(s) { stil = s; },
      text(s, { size = 26, bold = false, align = 'left' } = {}) {
        size = gr(size); font(size, bold);
        x.textAlign = align;
        const px = align === 'center' ? W / 2 : align === 'right' ? W : 0;
        for (const l of wrap(s, W)) { if (draw) ink(l, px, y); y += Math.round(size * 1.28); }
      },
      row(a, b, { size = 26, bold = false } = {}) {
        size = gr(size); font(size, bold);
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
      // Feld wie auf Prüfbelegen üblich: Bezeichnung links, Wert in fester Spalte
      feld(name, wert, { bold = false, X = 226 } = {}) {
        if (!wert) return;
        font(eng(23), false); const links = wrap(name, X - 12);
        if (draw) { x.textAlign = 'left'; links.forEach((l, i) => ink(l, 0, y + eng(3) + i * eng(30))); }
        font(eng(26), bold); const rechts = wrap(wert, W - X);
        if (draw) rechts.forEach((l, i) => ink(l, X, y + i * eng(33)));
        y += Math.max(links.length * eng(30), rechts.length * eng(33)) + eng(3);
      },
      // Tabellenzeile: erste Spalte links, übrige rechtsbündig an ihrer Kante
      cols(werte, kanten, { size = 23, bold = false } = {}) {
        font(size, bold);
        if (draw) werte.forEach((w, i) => { x.textAlign = i ? 'right' : 'left'; ink(w, kanten[i], y); });
        y += Math.round(size * 1.28);
      },
      absatz() { y += eng(34); }, // Abschnitte trennt nur Weißraum
      unterschrift() { y += eng(110); if (draw) x.fillRect(0, y, W * 0.7, 2); y += 10; },
      rect(rx, ry, w, h) { if (draw) x.fillRect(rx, y + ry, w, h); },
      logo(img) {
        if (!mitLogo) return;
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
    return y + 90; // Vorschub: Die Abrisskante liegt rund 65 Zeilen hinter dem Druckkopf
  };
  let h = Math.ceil(pass(false));
  while (build.name !== 'laengentest' && h > max && k > 0.77) { k -= 0.02; h = Math.ceil(pass(false)); }
  // Ein kompakter Beleg muss unter der Grenze bleiben: erst entfällt das Logo, dann wird die Schrift noch etwas kleiner.
  if (build.knapp && h > max) { mitLogo = false; h = Math.ceil(pass(false)); while (h > max && k > 0.69) { k -= 0.02; h = Math.ceil(pass(false)); } }
  c.width = W; c.height = h;
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, h);
  pass(true);
  // Thermodrucker kennt nur Schwarz und Weiß.
  const d = x.getImageData(0, 0, W, h), a = d.data;
  for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11 < 150 ? 0 : 255;
  x.putImageData(d, 0, 0);
  return c;
}

// Druckbild an den größten Lücken zwischen Textzeilen teilen
function teilen(c, ab0 = MAX_ZEILEN, TEIL = 860) {
  const h = c.height, n = Math.ceil(h / TEIL);
  if (h <= ab0) return [c];
  const a = c.getContext('2d').getImageData(0, 0, W, h).data, leer = y => { for (let i = y * W * 4, e = i + W * 4; i < e; i += 4) if (!a[i]) return false; return true; };
  const teile = [];
  for (let i = 0, von = 0; von < h; i++) {
    let bis = h;
    if (h - von > TEIL) {
      const ab = Math.max(von + Math.round(TEIL * .4), h - Math.max(1, n - i - 1) * TEIL), ende = von + TEIL;
      let lang = 0, lauf = 0; bis = ende;
      for (let y = Math.min(ab, ende - 60); y <= ende; y++) {
        if (y < ende && leer(y)) { lauf++; continue; }
        if (lauf && lauf >= lang) { lang = lauf; bis = y - Math.ceil(lauf / 2); }
        lauf = 0;
      }
    }
    const t = document.createElement('canvas'); t.width = W; t.height = bis - von;
    t.getContext('2d', { willReadFrequently: true }).drawImage(c, 0, -von);
    teile.push(t); von = bis;
  }
  return teile;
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
// Mehrere Bilder werden Seiten derselben Datei. Ab der zweiten Seite liegt unter dem Bild eine winzige weiße Fläche,
// die `bremse`-mal gezeichnet wird. Sie ist nie zu sehen, kostet das iPhone aber Rechenzeit: So entsteht zwischen den
// Seiten eine Pause, in der der Drucker aufholen kann.
function pdfBytes(seiten, bremse = 0, erste = 0) {
  const enc = new TextEncoder(), parts = [], pos = [];
  let len = 0;
  const put = s => { const b = typeof s === 'string' ? enc.encode(s) : s; parts.push(b); len += b.length; };
  const obj = (n, s) => { pos[n] = len; put(`${n} 0 obj\n${s}`); };
  put('%PDF-1.4\n');
  obj(1, '<</Type/Catalog/Pages 2 0 R>>\nendobj\n');
  obj(2, `<</Type/Pages/Kids[${seiten.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}]/Count ${seiten.length}>>\nendobj\n`);
  let f = '1 g 10 10 m';
  for (let i = 1; i < 1000; i++) f += ` ${(10 + i * 7 % 13 / 10).toFixed(1)} ${(10 + i * 11 % 17 / 10).toFixed(1)} l`;
  f += ' f*';
  obj(3, `<</Type/XObject/Subtype/Form/BBox[0 0 20 20]/Length ${f.length}>>\nstream\n${f}\nendstream\nendobj\n`);
  seiten.forEach((c, i) => {
    const o = 4 + i * 3, h = c.height, a = c.getContext('2d').getImageData(0, 0, W, h).data, bits = new Uint8Array(W / 8 * h);
    for (let n = 0; n < W * h; n++) if (a[n * 4] > 127) bits[n >> 3] |= 128 >> (n & 7);
    obj(o, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${h}]/Resources<</XObject<</I ${o + 1} 0 R/P 3 0 R>>>>/Contents ${o + 2} 0 R>>\nendobj\n`);
    obj(o + 1, `<</Type/XObject/Subtype/Image/Width ${W}/Height ${h}/ColorSpace/DeviceGray/BitsPerComponent 1/Length ${bits.length}>>\nstream\n`);
    put(bits); put('\nendstream\nendobj\n');
    const s = `${'/P Do\n'.repeat(i ? bremse : erste)}q ${W} 0 0 ${h} 0 0 cm /I Do Q`;
    obj(o + 2, `<</Length ${s.length}>>\nstream\n${s}\nendstream\nendobj\n`);
  });
  const xref = len;
  put(`xref\n0 ${pos.length}\n0000000000 65535 f \n${pos.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${pos.length}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

// Wie oft muss die Fläche gezeichnet werden, damit dieses Gerät je Seite rund 0,7 Sekunden braucht?
// Safari zeigt PDFs auch als Bild an, damit lässt sich das messen. Sonst gilt ein Schätzwert.
const pause = { zahl: 6000, gemessen: false };
async function pauseMessen(ziel = 700) {
  const leer = document.createElement('canvas'); leer.width = W; leer.height = 40;
  const x = leer.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, W, 40);
  const zeit = async n => {
    const url = URL.createObjectURL(pdfBytes([leer], 0, n)), i = new Image();
    try {
      await new Promise((ok, nein) => { i.onload = ok; i.onerror = nein; i.src = url; });
      const c = document.createElement('canvas'); c.width = W; c.height = 40;
      const y = c.getContext('2d', { willReadFrequently: true }), t = performance.now();
      y.drawImage(i, 0, 0, W, 40); y.getImageData(0, 0, 1, 1);
      return performance.now() - t;
    } finally { URL.revokeObjectURL(url); }
  };
  try {
    await zeit(1); // Aufwärmen
    const je = (await zeit(400) - await zeit(1)) / 399;
    if (je > 0.005) { pause.zahl = Math.round(Math.min(15000, Math.max(1000, ziel / je))); pause.gemessen = true; }
  } catch { /* dieser Browser zeigt PDFs nicht als Bild */ }
}

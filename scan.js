// Ausweis lesen: Texterkennung läuft vollständig auf dem Gerät. Das Foto wird weder gespeichert noch gesendet.
const Scan = (() => {
  let bereit = null;
  const pfad = new URL('scan/', document.baseURI).href;
  function laden() {
    return bereit ||= (async () => {
      if (!window.Tesseract) await new Promise((ok, nein) => { const s = document.createElement('script'); s.src = pfad + 'tesseract.min.js'; s.onload = ok; s.onerror = () => { s.remove(); nein(new Error('Texterkennung nicht geladen')); }; document.head.append(s); });
      const o = { workerPath: pfad + 'worker.min.js', corePath: pfad + 'tesseract-core-simd-lstm.wasm.js', langPath: pfad.slice(0, -1), workerBlobURL: false, cacheMethod: 'none', gzip: true };
      const [mrz, deu] = await Promise.all([Tesseract.createWorker('mrz', 1, o), Tesseract.createWorker('deu', 1, o)]);
      await mrz.setParameters({ tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<', tessedit_pageseg_mode: '6' });
      await deu.setParameters({ tessedit_pageseg_mode: '11' });
      return { mrz, deu };
    })().catch(f => { bereit = null; throw f; });
  }
  const foto = datei => new Promise((ok, nein) => {
    const i = new Image(), u = URL.createObjectURL(datei);
    i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => { URL.revokeObjectURL(u); nein(new Error('Foto nicht lesbar')); }; i.src = u;
  });
  // Graustufen, gedreht, Schatten und Farbverläufe ausgeglichen
  function bild(i, grad) {
    const quer = Math.round(grad / 90) % 2 !== 0, k = Math.min(1, 1800 / Math.max(i.width, i.height));
    const w = Math.round(i.width * k), h = Math.round(i.height * k), c = document.createElement('canvas');
    c.width = quer ? h : w; c.height = quer ? w : h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.translate(c.width / 2, c.height / 2); x.rotate(grad * Math.PI / 180); x.drawImage(i, -w / 2, -h / 2, w, h); x.setTransform(1, 0, 0, 1, 0, 0);
    const kl = document.createElement('canvas'); kl.width = Math.ceil(c.width / 40); kl.height = Math.ceil(c.height / 40);
    const kx = kl.getContext('2d'); kx.imageSmoothingQuality = 'high'; kx.drawImage(c, 0, 0, kl.width, kl.height);
    const g = document.createElement('canvas'); g.width = c.width; g.height = c.height;
    const gx = g.getContext('2d', { willReadFrequently: true }); gx.imageSmoothingQuality = 'high'; gx.drawImage(kl, 0, 0, g.width, g.height);
    const d = x.getImageData(0, 0, c.width, c.height), a = d.data, b = gx.getImageData(0, 0, c.width, c.height).data;
    const hell = (p, n) => p[n] * .3 + p[n + 1] * .59 + p[n + 2] * .11;
    for (let n = 0; n < a.length; n += 4) a[n] = a[n + 1] = a[n + 2] = Math.min(255, hell(a, n) / Math.max(30, hell(b, n)) * 215);
    x.putImageData(d, 0, 0);
    return c;
  }
  const wert = z => z === '<' ? 0 : parseInt(z, 36);
  const pruefziffer = s => [...s].reduce((n, z, i) => n + wert(z) * [7, 3, 1][i % 3], 0) % 10;
  const ziffern = s => s.replace(/[OQD]/g, '0').replace(/[IL]/g, '1').replace(/Z/g, '2').replace(/S/g, '5').replace(/G/g, '6').replace(/B/g, '8');
  function name(s) {
    const m = /^([A-Z]+(?:<[A-Z]+)*)<<([A-Z]+(?:<[A-Z]+)*)(<<|<?$)/.exec(s);
    if (!m) return null;
    const t = u => schoen(u.replace(/</g, ' '));
    return { nachname: t(m[1]), vorname: t(m[2]), gekuerzt: m[3] !== '<<' };
  }
  const schoen = s => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b(Von|Van|Der|Den|De|Zu|Zum|Zur|Am|An|Im|In|Auf|Unter|Bei|Dem)\b(?= )/g, w => w.toLowerCase());
  const gross = s => s.charAt(0).toUpperCase() + s.slice(1); // Ort und Straße beginnen immer groß
  // TD1: 3 Zeilen zu 30 Zeichen (Personalausweis, Aufenthaltstitel). TD3: 2 Zeilen zu 44 (Reisepass).
  function code(text) {
    const z = text.toUpperCase().split('\n').map(s => s.replace(/[^A-Z0-9<]/g, '')).filter(s => s.length > 5);
    let pers = null, geburt = null, art = 'Personalausweis';
    for (const s of z) {
      const p = /^P[A-Z<][A-Z]{1,3}<{0,2}(?=[A-Z])(.+)$/.exec(s);
      if (p && s.length > 38 && /<</.test(s)) { const n = name(s.slice(5)); if (n) { pers = n; art = 'Reisepass'; continue; } }
      if (art === 'Reisepass' && s.length > 38) geburt ||= datumAus(s.slice(13, 20));
      if (/^A[A-Z<]D<<[A-Z0-9]{9}/.test(s)) art = 'Aufenthaltstitel';
      if (art !== 'Reisepass') { geburt ||= datumAus(s.slice(0, 7)); if (s.length > 16) pers ||= name(s); }
    }
    return { pers, geburt, art };
  }
  // Nur mit richtiger Prüfziffer: lieber kein Datum als ein falsches
  function datumAus(s) {
    s = ziffern(s); if (!/^\d{7}$/.test(s) || pruefziffer(s.slice(0, 6)) !== +s[6]) return null;
    const j = +s.slice(0, 2), m = s.slice(2, 4), t = s.slice(4, 6), jetzt = new Date();
    if (+m < 1 || +m > 12 || +t < 1 || +t > 31) return null;
    const jahr = new Date(2000 + j, m - 1, +t) > jetzt ? 1900 + j : 2000 + j;
    return `${t}.${m}.${jahr}`;
  }
  // Auf der Rückseite stehen PLZ und Ort, darunter die Straße
  function anschrift(text) {
    const z = text.split('\n').map(s => s.trim()).filter(s => s.length > 2);
    for (let i = 0; i < z.length; i++) {
      const m = /(?:^|[^\dA-Z])(\d{5})\s+(\p{L}[\p{L} .\/()-]{2,})/u.exec(z[i]);
      if (!m || /</.test(z[i])) continue;
      const str = z.slice(i + 1, i + 4).map(s => /(\p{L}[\p{L} .'\/-]{2,}\s\d{1,4}(?:\s?[a-zA-Z])?)$/u.exec(s)?.[1]).find(Boolean) || '';
      return { plz: m[1], ort: gross(schoen(m[2].trim())), strasse: gross(schoen(str.trim().replace(/[bB]?[ẞß][bB]?/g, 'ß').replace(/(stra)(?:b|g|ss)(e)\b/gi, '$1ß$2'))) };
    }
    return null;
  }
  // Schieflage bis 9 Grad: Bei waagerechten Zeilen ist der Wechsel zwischen dunkel und hell am stärksten.
  function schief(c) {
    const k = 700 / Math.max(c.width, c.height), v = document.createElement('canvas');
    v.width = Math.round(c.width * k); v.height = Math.round(c.height * k);
    const x = v.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, v.width, v.height);
    const a = x.getImageData(0, 0, v.width, v.height).data, px = [];
    for (let y = 0; y < v.height; y++) for (let i = 0; i < v.width; i++) if (a[(y * v.width + i) * 4] < 150) px.push(i, y);
    let best = 0, wert = -1;
    for (let g = -9; g <= 9; g += .5) {
      const t = Math.tan(g * Math.PI / 180), h = new Uint32Array(v.height + v.width);
      for (let n = 0; n < px.length; n += 2) h[Math.round(px[n + 1] - px[n] * t + v.width / 4)]++;
      let s = 0; for (let n = 1; n < h.length; n++) s += (h[n] - h[n - 1]) ** 2;
      if (s > wert) { wert = s; best = g; }
    }
    return best;
  }
  async function lesen(datei) {
    const [w, i] = await Promise.all([laden(), foto(datei)]);
    for (const grad of [0, 90, 270, 180]) {
      let b = bild(i, grad);
      const s = schief(b); if (s) b = bild(i, grad - s);
      const [m, d] = (await Promise.all([w.mrz.recognize(b), w.deu.recognize(b)])).map(t => t.data.text);
      const c1 = code(m), c2 = code(d), pers = c1.pers || c2.pers, geburt = c1.geburt || c2.geburt;
      if (!pers && !geburt) continue;
      // Zwei Modelle lesen unabhängig. Sicher ist der Name nur, wenn beide dasselbe sehen.
      const einig = !!c1.pers && !!c2.pers && c1.pers.nachname === c2.pers.nachname && c1.pers.vorname === c2.pers.vorname;
      const art = [c1.art, c2.art].find(a => a !== 'Personalausweis') || 'Personalausweis';
      return { art, ...pers, geburt, einig, ...(art === 'Reisepass' ? null : anschrift(d)) };
    }
    return null;
  }
  return { laden, lesen, _: { code, anschrift, bild, foto, schief } };
})();

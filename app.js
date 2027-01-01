{
const VERSION = 16;
const alle = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const lies = (sp, k, d) => { try { return JSON.parse(sp.getItem(k)) ?? d; } catch { return d; } };
const merk = (sp, k, v) => { try { sp.setItem(k, JSON.stringify(v)); } catch { /* voll oder gesperrt */ } };
const dauer = localStorage, kurz = sessionStorage;

/* ---------- Geld und Zeit ---------- */
function cents(s) {
  s = String(s).trim().replace(/\s|€/g, '');
  if (s.includes(',')) s = s.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  return /^\d{1,7}(\.\d{1,2})?$/.test(s) ? Math.round(parseFloat(s) * 100) : null;
}
const eur = c => String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+$)/g, '.') + ',' + String(c % 100).padStart(2, '0') + ' EUR';
const p2 = n => String(n).padStart(2, '0');
const datum = d => `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`;
const uhr = d => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
const plusTage = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
function geburtstag(s) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s); if (!m) return null;
  const d = new Date(+m[3], m[2] - 1, +m[1]);
  return d.getMonth() === m[2] - 1 && d.getDate() === +m[1] && d <= new Date() && +m[3] > 1900 ? d : null;
}
const alter = (g, h) => h.getFullYear() - g.getFullYear() - (h.getMonth() < g.getMonth() || (h.getMonth() === g.getMonth() && h.getDate() < g.getDate()) ? 1 : 0);

/* ---------- Auswahllisten ---------- */
const GRUND = ['Ohne Fahrausweis', 'Zeitkarte vergessen', 'Fahrausweis nicht entwertet', 'Fahrausweis abgelaufen', 'Falscher Geltungsbereich', 'Falscher Gültigkeitszeitraum', 'Nicht übertragbar, fremde Karte', 'Ermäßigung nicht nachgewiesen', 'Fahrausweis verändert oder unleserlich', 'Sonstiges'];
const WAHL = {
  grund: GRUND,
  eingezogen: ['Nein', 'Ja'],
  ausweis: ['Personalausweis', 'Reisepass', 'Aufenthaltstitel', 'Führerschein', 'Eigene Angaben', 'Leitstelle', 'Polizei'],
  zahlung: ['Nein, später überweisen', 'Ja, komplett in bar', 'Ja, komplett mit Karte', 'Ja, einen Teilbetrag'],
  teilart: ['Bar', 'Karte']
};

const NOTIZ = ['Ausweis verweigert', 'Polizei hinzugezogen', 'Fahrgast einsichtig', 'Fahrgast uneinsichtig', 'Automat defekt gemeldet', 'Handy-Akku leer'];

/* ---------- Zustand ---------- */
const FAHRT = ['linie', 'richtung', 'fahrzeug', 'halt'];
const e = id => $('s-' + id).value.trim();
const tage = (id, sonst) => { const n = Number(e(id)); return Number.isInteger(n) && n >= 1 && n <= 90 ? n : sonst; };
const leer = () => ({ linie: '', richtung: '', fahrzeug: '', halt: '', einstieg: '', grund: '', ticket: '', eingezogen: 'Nein', bemerkung: '', ausweis: 'Personalausweis', nachname: '', vorname: '', geburt: '', strasse: '', plz: '', ort: '', betrag: e('betrag'), zahlung: WAHL.zahlung[0], gezahlt: '', teilart: 'Bar', ortAuto: false, plzAuto: false, firma: false, druck: null });
let D, schritt = 0, seite = 'erfassen', logo = null;
if (lies(dauer, 'stand', 0) < 6) { // einmalig: Testlogo und Testbelege der Vorversionen entfernen
  for (const k of ['logo', 'schicht']) dauer.removeItem(k);
  kurz.removeItem('entwurf'); merk(dauer, 'stand', 6);
}
let schicht = lies(dauer, 'schicht', null);
const archiv = {}; // Nachdruck nur solange die App offen ist: enthält Personendaten

/* ---------- Echtbetrieb ---------- */
// Scharf ist die App, sobald die Angaben des Unternehmens echt und vollständig sind. Vorher druckt sie nur Testbelege.
function ibanOk(s) {
  s = s.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s) || (s.startsWith('DE') && !/^DE\d{20}$/.test(s)) || /^..000/.test(s)) return false;
  let m = 0;
  for (const z of s.slice(4) + s.slice(0, 4)) for (const n of String(parseInt(z, 36))) m = (m * 10 + +n) % 97;
  return m === 1;
}
function fehlt() {
  const muster = id => !e(id) || /muster|example\./i.test(e(id));
  return [['pruefer', 'Prüfer-Nr.', !/^[A-Za-z0-9]{1,8}$/.test(e('pruefer'))], ['name', 'Name des Unternehmens', muster('name')], ['adr', 'Adresse', muster('adr')], ['empf', 'Kontoinhaber', muster('empf')], ['bank', 'Bank', muster('bank')], ['iban', 'gültige IBAN', !ibanOk(e('iban'))], ['bic', 'BIC', !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/i.test(e('bic')) || /^MUST/i.test(e('bic'))], ['kontakt', 'Kontakt für Einspruch', muster('kontakt')], ['dse2', 'Datenschutztext', muster('dse2')]].filter(f => f[2]).map(f => f[1]);
}
const imTest = () => fehlt().length > 0;
// Prüfer-Nr. in der Belegnummer: So vergeben zwei Geräte nie dieselbe Nummer.
const naechste = z => imTest() ? `TEST-${String(lies(dauer, 'nr-test', 1)).padStart(4, '0')}` : `${String(z.getFullYear()).slice(2)}-${e('pruefer').toUpperCase()}-${String(lies(dauer, 'nr-scharf', 1)).padStart(6, '0')}`;
function betriebZeigen() {
  const f = fehlt();
  $('betrieb').className = 'karte ' + (f.length ? 'test' : 'scharf');
  $('betrieb').innerHTML = f.length ? `<b>Testbetrieb</b><br>Für den Echtbetrieb fehlen noch: ${f.map(esc).join(', ')}.` : '<b>Echtbetrieb</b><br>Belege werden ohne Testhinweis gedruckt.';
}
function geld(d) {
  const soll = cents(d.betrag) ?? 0;
  const i = WAHL.zahlung.indexOf(d.zahlung);
  const ist = i === 0 ? 0 : i === 3 ? cents(d.gezahlt) ?? 0 : soll;
  return { soll, ist, rest: Math.max(0, soll - ist), art: i === 0 ? '' : i === 1 ? 'Bar' : i === 2 ? 'Karte' : d.teilart };
}

/* ---------- Belege ---------- */
function kopf(r) {
  if (logo) r.logo(logo);
  if (e('name')) r.text(e('name'), { size: 34, bold: true, align: 'center' });
  if (e('adr')) r.text(e('adr'), { size: 23, align: 'center' });
  r.gap(6);
}
const TEST = r => r.text('TEST – NICHT GÜLTIG', { bold: true, align: 'center' });

// Der Druckspeicher des SPP-R310 fasst rund 910 Zeilen. Er lief je nach Tempo frühestens nach etwa 1540 gesendeten Zeilen über.
// Kompakt bleibt darunter. Lang geht als PDF mit kurzen Seiten und Pausen (siehe pdfBytes): mit höchstens 420 Zeilen je Seite (7 Teile) kam der Beleg sauber heraus,
// mit höchstens 700 Zeilen (4 Teile) ist er verrutscht.
const LANG = 2350;
const SEITE = 420;
const langGewaehlt = () => $('laenge').value === 'lang';
function pruefbeleg(d, o = {}) {
  const lang = langGewaehlt() && !o.firma, bau = (lang ? belegLang : belegKurz)(d, o);
  bau.zeilen = lang ? LANG : MAX_ZEILEN; bau.knapp = !lang;
  return bau;
}

const belegLang = (d, { firma = false, zweit = false } = {}) => r => {
  const zeit = d.druck ? new Date(d.druck.zeit) : new Date(), id = d.druck?.id || naechste(zeit), test = d.druck ? d.druck.test : imTest(), g = geld(d), offen = g.rest > 0;
  const absatz = (t, o = {}) => { if (t) { r.text(t, { size: 25, ...o }); r.gap(16); } };
  kopf(r);
  r.absatz();
  r.text(offen ? 'Zahlungsaufforderung' : 'Quittung', { size: 38, bold: true, align: 'center' });
  r.text('zur Fahrausweisprüfung', { align: 'center' });
  if (test) TEST(r);
  r.gap(12);
  r.text('Beleg-Nr.', { align: 'center' });
  r.text(id, { size: 44, bold: true, align: 'center' });
  r.text('Bitte bei Zahlungen und Rückfragen angeben', { size: 23, align: 'center' });
  r.text((firma ? 'Ausfertigung für das Unternehmen' : 'Ausfertigung für den Fahrgast') + (zweit ? ', Zweitschrift' : ''), { size: 23, align: 'center' });
  r.absatz();
  r.feld('Prüfer-Nr.', e('pruefer'));
  r.feld('Ausweisart', d.ausweis);
  r.feld('Name', d.nachname, { bold: true });
  r.feld('Vorname', d.vorname, { bold: true });
  r.feld('Geburtsdatum', d.geburt);
  r.feld('Straße, Hausnr.', d.strasse);
  r.feld('PLZ, Wohnort', [d.plz, d.ort].filter(Boolean).join(' '));
  r.absatz();
  r.feld('Datum', datum(zeit));
  r.feld('Uhrzeit', uhr(zeit));
  r.feld('Linie', d.linie);
  r.feld('Richtung', d.richtung);
  r.feld('Fahrzeug-Nr.', d.fahrzeug);
  r.feld('Einstieg', d.einstieg);
  r.feld('Kontrolle', d.halt);
  r.absatz();
  r.feld('Beanstandung', d.grund, { bold: true });
  r.feld('Fahrausweis', d.ticket);
  r.feld('Eingezogen', d.ticket && d.eingezogen);
  r.feld('Bemerkung', d.bemerkung);
  r.absatz();
  r.row('Erhöhtes Beförderungsentgelt', eur(g.soll));
  r.row(g.art ? `Zahlung (${g.art})` : 'Zahlung', eur(g.ist));
  r.gap(6);
  r.row('Zu zahlen', eur(g.rest), { size: 36, bold: true });
  r.absatz();

  absatz('Sehr geehrter Fahrgast,');
  absatz(`bei einer Kontrolle am ${datum(zeit)} ${d.grund === 'Zeitkarte vergessen' ? 'konnten Sie keinen gültigen Fahrausweis vorzeigen' : 'wurden Sie ohne gültigen Fahrausweis angetroffen'}. Nach ${e('grundlage')} ist deshalb ein erhöhtes Beförderungsentgelt von ${eur(g.soll)} zu zahlen.`);
  if (g.ist) absatz(`Wir haben ${eur(g.ist)} erhalten (${g.art === 'Bar' ? 'Barzahlung' : 'Kartenzahlung'}).${offen ? '' : ' Der Betrag ist damit vollständig bezahlt.'}`, { bold: !offen });
  if (offen) {
    absatz(`Bitte überweisen Sie ${eur(g.rest)} auf dieses Konto:`);
    const X = 164; // schmale Spalte, damit die IBAN in eine Zeile passt
    r.feld('Kontoinhaber', e('empf'), { X }); r.feld('Bank', e('bank'), { X }); r.feld('IBAN', e('iban'), { X }); r.feld('BIC', e('bic'), { X });
    r.gap(6);
    r.row('Verwendungszweck', id, { bold: true });
    r.gap(12);
    absatz('Ohne die Beleg-Nr. können wir Ihre Zahlung nicht zuordnen.', { bold: true });
    absatz(`Zahlbar bis ${datum(plusTage(zeit, tage('frist', 14)))} (${tage('frist', 14)} Tage ab dem Tag der Kontrolle).`, { bold: true });
    absatz(e('verzug'));
  }
  r.absatz();
  r.text('Zeitkarte nachreichen', { bold: true });
  absatz(`Hatten Sie bei der Kontrolle eine gültige persönliche Zeitkarte? Dann ermäßigt sich der Betrag auf 7,00 EUR, wenn Sie uns das innerhalb von ${tage('nachweis', 7)} Tagen ab dem Tag der Kontrolle nachweisen.`);
  if (e('kontakt')) {
    r.text('Einspruch und Fragen', { bold: true });
    absatz('Bitte schreiben Sie uns und geben Sie dabei die Beleg-Nr. an:');
    absatz(e('kontakt'));
  }
  if (e('recht')) { r.text('Rechtlicher Hinweis', { bold: true }); absatz(e('recht')); }
  if (e('dse2')) { r.text('Datenschutz', { bold: true }); absatz(e('dse2')); }
  if (firma) { r.unterschrift(); r.text('Unterschrift Fahrgast (Beleg erhalten)', { size: 23 }); }
  r.absatz();
  if (test) TEST(r);
  r.text(`${id}, ${datum(zeit)} ${uhr(zeit)}`, { size: 23, align: 'center' });
  r.gap(8);
  r.text('Gültig als Fahrausweis bis Fahrtende', { bold: true, align: 'center' });
};

const belegKurz = (d, { firma = false, zweit = false } = {}) => r => {
  const zeit = d.druck ? new Date(d.druck.zeit) : new Date(), id = d.druck?.id || naechste(zeit), test = d.druck ? d.druck.test : imTest(), g = geld(d), offen = g.rest > 0;
  const absatz = (t, o = {}) => { if (t) { r.text(t, { size: 25, ...o }); r.gap(12); } };
  kopf(r);
  r.gap(10);
  r.text(offen ? 'Zahlungsaufforderung' : 'Quittung', { size: 38, bold: true, align: 'center' });
  r.text('zur Fahrausweisprüfung, Beleg-Nr.', { align: 'center' });
  r.text(id, { size: 44, bold: true, align: 'center' });
  if (test) TEST(r);
  r.text((firma ? 'Ausfertigung für das Unternehmen' : 'Ausfertigung für den Fahrgast') + (zweit ? ', Zweitschrift' : ''), { size: 23, align: 'center' });
  r.absatz();
  r.feld('Name, Vorname', `${d.nachname}, ${d.vorname}`, { bold: true });
  r.feld('Geburtsdatum', d.geburt);
  r.feld('Anschrift', [d.strasse, [d.plz, d.ort].filter(Boolean).join(' ')].filter(Boolean).join(', '));
  r.feld('Ausweisart', d.ausweis);
  r.gap(12);
  r.feld('Datum, Uhrzeit', `${datum(zeit)}, ${uhr(zeit)} Uhr`);
  r.feld('Linie', [d.linie, d.richtung && `Richtung ${d.richtung}`].filter(Boolean).join(', '));
  r.feld('Fahrzeug-Nr.', d.fahrzeug);
  r.feld('Einstieg', d.einstieg);
  r.feld('Kontrolle', d.halt);
  r.feld('Prüfer-Nr.', e('pruefer'));
  r.gap(12);
  r.feld('Beanstandung', d.grund, { bold: true });
  r.feld('Fahrausweis', d.ticket && d.ticket + (d.eingezogen === 'Ja' ? ' (eingezogen)' : ''));
  r.feld('Bemerkung', d.bemerkung);
  r.absatz();
  if (g.ist) { r.row('Erhöhtes Beförderungsentgelt', eur(g.soll)); r.row(`Gezahlt (${g.art})`, eur(g.ist)); }
  r.row('Zu zahlen', eur(g.rest), { size: 36, bold: true });
  r.gap(8);
  absatz(`${d.grund === 'Zeitkarte vergessen' ? 'Sie konnten keinen gültigen Fahrausweis vorzeigen' : 'Sie wurden ohne gültigen Fahrausweis angetroffen'}. Nach ${e('grundlage')} ist deshalb ein erhöhtes Beförderungsentgelt von ${eur(g.soll)} zu zahlen.${offen ? '' : ' Der Betrag ist vollständig bezahlt.'}`);
  if (offen) {
    r.text(`Bitte bis ${datum(plusTage(zeit, tage('frist', 14)))} überweisen (${tage('frist', 14)} Tage):`, { bold: true });
    r.gap(6);
    const X = 164; // schmale Spalte, damit die IBAN in eine Zeile passt
    r.feld('Kontoinhaber', e('empf'), { X }); r.feld('Bank', e('bank'), { X }); r.feld('IBAN', e('iban'), { X }); r.feld('BIC', e('bic'), { X });
    r.row('Verwendungszweck', id, { bold: true });
    r.gap(8);
    absatz(`Ohne die Beleg-Nr. können wir Ihre Zahlung nicht zuordnen. ${e('verzug')}`);
  }
  if (!firma) { // Hinweise nur für den Fahrgast
    r.text('Zeitkarte nachreichen', { bold: true });
    absatz(`Hatten Sie bei der Kontrolle eine gültige persönliche Zeitkarte? Dann ermäßigt sich der Betrag auf 7,00 EUR, wenn Sie uns das innerhalb von ${tage('nachweis', 7)} Tagen ab dem Tag der Kontrolle nachweisen.`);
    if (e('kontakt')) { r.text('Einspruch und Fragen (bitte Beleg-Nr. angeben)', { bold: true }); absatz(e('kontakt').split('\n').map(z => z.trim()).filter(Boolean).join(', ')); }
    if (e('recht')) { r.text('Rechtlicher Hinweis', { bold: true }); absatz(e('recht')); }
    if (e('dse2')) { r.text('Datenschutz', { bold: true }); absatz(e('dse2')); }
  }
  r.gap(8);
  if (firma) { r.unterschrift(); r.text('Unterschrift Fahrgast (Beleg erhalten)', { size: 23 }); r.gap(12); }
  if (test) TEST(r);
  r.text('Gültig als Fahrausweis bis Fahrtende', { bold: true, align: 'center' });
};

const stornobeleg = b => r => {
  kopf(r); r.absatz();
  r.text('Storno', { size: 38, bold: true, align: 'center' }); r.absatz();
  r.feld('Beleg-Nr.', b.id, { bold: true }); r.feld('Erstellt', `${datum(new Date(b.zeit))}, ${uhr(new Date(b.zeit))}`);
  r.feld('Storniert', `${datum(new Date(b.storno))}, ${uhr(new Date(b.storno))}`); r.feld('Prüfer-Nr.', e('pruefer')); r.feld('Betrag', eur(b.soll));
  r.absatz();
  r.text('Dieser Beleg wurde storniert. Aus ihm ist nichts zu zahlen.');
  if (b.ist) { r.gap(10); r.text(`Bereits gezahlt: ${eur(b.ist)} (${b.art}). Die Erstattung klären Sie bitte mit dem Kundenservice.`); }
};

function werte(s) {
  const gut = s.belege.filter(b => !b.storno), summe = a => gut.filter(b => b.art === a).reduce((n, b) => n + b.ist, 0);
  return { zahl: gut.length, storno: s.belege.length - gut.length, bar: summe('Bar'), karte: summe('Karte'), offen: gut.reduce((n, b) => n + b.soll - b.ist, 0),
    quote: s.kontrolliert && gut.length <= s.kontrolliert ? (gut.length / s.kontrolliert * 100).toFixed(1).replace('.', ',') + ' %' : '-' };
}
const schichtbericht = s => r => {
  const w = werte(s), a = new Date(s.start), j = new Date();
  kopf(r); r.absatz(); r.text('Schichtbericht', { size: 38, bold: true, align: 'center' }); r.absatz();
  r.feld('Prüfer-Nr.', e('pruefer')); r.feld('Beginn', `${datum(a)}, ${uhr(a)}`); r.feld('Gedruckt', `${datum(j)}, ${uhr(j)}`);
  r.absatz();
  r.row('Kontrollierte Fahrgäste', String(s.kontrolliert)); r.row('Beanstandungen', String(w.zahl)); r.row('Quote', w.quote); r.row('Stornos', String(w.storno));
  r.absatz();
  r.row('Bar kassiert', eur(w.bar), { size: 32, bold: true }); r.row('Mit Karte', eur(w.karte)); r.row('Noch offen', eur(w.offen));
  if (s.belege.length) {
    r.absatz();
    for (const b of s.belege) { r.row(`${b.id}  ${uhr(new Date(b.zeit))}`, b.storno ? 'Storno' : eur(b.soll), { size: 25 }); r.text([b.linie && `Linie ${b.linie}`, b.grund].filter(Boolean).join(', '), { size: 23 }); r.gap(6); }
  }
  r.unterschrift(); r.text('Unterschrift Prüfer', { size: 23 });
};

// Fortlaufende Nummern: Springt die Zählung, ist der Speicher des Druckers übergelaufen.
// Die erste zu hohe Nummer ist die Länge in cm, die gerade noch sauber geht.
const laengentest = r => {
  r.text('Längentest', { size: 36, bold: true });
  for (let cm = 1; r.hoehe() < 2130; cm = Math.floor((r.hoehe() + 79) / 80)) {
    r.bis(cm * 80);
    r.row(`${cm} cm  Beförderungsentgelt`, 'Fahrausweis', { bold: cm % 5 === 0 });
    r.text('Hatten Sie bei der Kontrolle eine gültige Zeitkarte', { size: 23 });
  }
  r.text('Ende', { size: 36, bold: true });
};
laengentest.zeilen = LANG;

const testbeleg = r => {
  const j = new Date();
  r.text('Testbeleg', { size: 40, bold: true, align: 'center' });
  r.text(`${datum(j)}, ${uhr(j)} Uhr, Version ${VERSION}`, { size: 23, align: 'center' });
  for (const [n, s] of [['Fein', 'fein'], ['Normal', 'normal'], ['Kräftig', 'kraeftig']]) {
    r.absatz(); r.stil(s);
    r.text(n, { size: 32, bold: true }); r.feld('Haltestelle', 'Königsplatz'); r.text('Kleine Schrift: Ä Ö Ü ä ö ü ß € § & @', { size: 23 }); r.row('Zu zahlen', '60,00 EUR', { size: 36, bold: true });
  }
  r.stil('normal'); r.absatz(); r.qr('Testdruck erfolgreich: äöü €');
};

/* ---------- Drucken über das Teilen-Menü ---------- */
const druckbild = bau => render(bau, bau.zeilen);
const status = s => { $('status').textContent = s; };
// Alles vor navigator.share läuft ohne Warten: Safari erlaubt Teilen nur direkt nach dem Tippen.
// Ergebnis: true = vollständig, 'teil' = nach mindestens einem Teil abgebrochen, false = nichts übergeben
async function drucken(bau, name, mehrteilig = false) {
  let dateien;
  try {
    const bild = druckbild(bau), lang = bau.zeilen === LANG, pdf = lang || $('format').value === 'pdf', t = mehrteilig ? teilen(bild) : [bild];
    dateien = t.map((c, i) => new File([pdf ? pdfBytes(lang ? teilen(c, SEITE, SEITE) : [c], lang ? pause.zahl : 0) : pngBytes(c)], `${name}${t.length > 1 ? `-teil${i + 1}` : ''}.${pdf ? 'pdf' : 'png'}`, { type: pdf ? 'application/pdf' : 'image/png' }));
  } catch { status('Der Beleg lässt sich nicht erzeugen.'); return false; }
  const n = dateien.length;
  for (let i = 0; i < n;) {
    if (i && !await fragen(`Teil ${i + 1} von ${n}`, `Warte, bis der Drucker steht, und reiß noch nicht ab.`, `Teil ${i + 1} drucken`, 3)) {
      status(`Unvollständig: Nur ${i} von ${n} Teilen gedruckt. Bitte noch einmal ganz drucken.`); return 'teil';
    }
    if (await uebergeben(dateien[i])) i++;
    else if (!i) return false;
  }
  return true;
}
async function uebergeben(datei) {
  if (navigator.canShare?.({ files: [datei] })) {
    try { await navigator.share({ files: [datei] }); status(''); return true; }
    catch (f) { status(f.name === 'AbortError' ? 'Druck abgebrochen.' : 'Übergabe hat nicht geklappt: ' + f.message); return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(datei); a.download = datei.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  status('Dieser Browser kann nicht teilen. Der Beleg wurde als Datei gespeichert.');
  return true;
}
function fragen(titel, text, ja, warten = 0) {
  $('fr-titel').textContent = titel; $('fr-text').textContent = text; $('fr-ja').textContent = ja;
  $('fr-ja').disabled = warten > 0;
  clearTimeout(fragen.uhr);
  if (warten) fragen.uhr = setTimeout(() => { $('fr-ja').disabled = false; }, warten * 1000);
  $('frage').showModal();
  return new Promise(ok => {
    const ende = w => { $('frage').onclose = null; if ($('frage').open) $('frage').close(); ok(w); };
    $('fr-ja').onclick = () => ende(true); $('fr-nein').onclick = () => ende(false); // Ein verspätetes Schließen des vorigen Fensters darf dieses nicht beantworten
    $('frage').onclose = () => { if (!$('frage').open) ok(false); };
  });
}

/* ---------- Erfassen ---------- */
const sichern = () => merk(kurz, 'entwurf', { D, schritt });
function pruefen() {
  if (!D.grund) return [1, 'Bitte einen Beanstandungsgrund wählen.'];
  if (!D.nachname.trim() || !D.vorname.trim()) return [2, 'Bitte Vor- und Nachnamen eintragen.'];
  if (!geburtstag(D.geburt)) return [2, 'Bitte ein gültiges Geburtsdatum eintragen.'];
  if (!D.strasse.trim() || !D.ort.trim()) return [2, 'Bitte die Anschrift eintragen.'];
  if (!cents(D.betrag)) return [3, 'Bitte einen gültigen Betrag eintragen.'];
  if (D.zahlung === WAHL.zahlung[3]) { const t = cents(D.gezahlt); if (!t || t >= cents(D.betrag)) return [3, 'Der Teilbetrag muss größer als 0 und kleiner als der Gesamtbetrag sein.']; }
  return null;
}
const fertigBis = () => [!!(D.linie && D.halt), !!D.grund, !!(D.nachname && D.vorname && geburtstag(D.geburt) && D.strasse && D.ort), !!cents(D.betrag), !!D.druck];

function auswahlZeigen() {
  alle('[data-c] button').forEach(b => b.setAttribute('aria-pressed', D[b.parentNode.dataset.c] === b.dataset.w));
  $('teil').hidden = D.zahlung !== WAHL.zahlung[3];
  $('rest').textContent = eur(geld(D).rest);
  const g = geburtstag(D.geburt), a = g && alter(g, new Date());
  $('alter').textContent = D.geburt.length === 10 && !g ? 'Dieses Datum gibt es nicht.' : g ? a < 14 ? `${a} Jahre alt. Kind: bitte Vorgaben des Unternehmens beachten.` : a < 18 ? `${a} Jahre alt, minderjährig.` : `${a} Jahre alt` : '';
  alle('[data-f] button').forEach(b => b.setAttribute('aria-pressed', D[b.parentNode.dataset.f] === b.dataset.w));
  alle('#notizen button').forEach(b => b.setAttribute('aria-pressed', D.bemerkung.includes(b.dataset.n)));
  $('wie-kontrolle').hidden = !D.halt.trim() || D.einstieg === D.halt;
  const f = fertigBis();
  alle('#schritte button').forEach((b, i) => { b.classList.toggle('ok', f[i]); i === schritt ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
}
const knopf = (w, t = w) => `<button type="button" data-w="${esc(w)}">${esc(t)}</button>`;
// Richtungen und Haltestellen merkt sich die App je Linie
function zuletztZeigen() {
  const z = lies(dauer, 'zuletzt-linie', {})[D.linie.trim()] || {};
  alle('[data-zuletzt]').forEach(k => { k.innerHTML = (z[k.dataset.zuletzt] || []).map(w => knopf(w)).join(''); });
  auswahlZeigen();
}
function linienZeigen() {
  $('linien').innerHTML = $('s-linien').value.split('\n').map(z => /^([^:]+):(.+)$/.exec(z)).filter(Boolean)
    .map(m => `<p class="name">${esc(m[1].trim())}</p><div class="chips" data-f="linie">${m[2].split(',').map(l => l.trim()).filter(Boolean).map(l => knopf(l)).join('')}</div>`).join('');
}
function orteZeigen() {
  const o = PLZ[D.plz] || [], v = o.length > 1 ? o : D.ortAuto || (D.plz && !D.plzAuto) ? [] : ortVorschlaege(D.ort);
  $('orte').innerHTML = v.map(w => knopf(w)).join('');
  // Mehrere Postleitzahlen (Stuttgart, Esslingen …) oder eine, die nicht zum Ort passt: zur Auswahl anbieten
  const p = ORTE[ortFinden(D.ort)] || [], passt = p.includes(D.plz), eng = p.filter(z => z.startsWith(D.plz));
  const voll = D.plz.length === 5, fremd = voll && !PLZ[D.plz]; // außerhalb der Region gibt es gleichnamige Orte
  const zeige = passt ? p.length > 1 && p.length < 7 ? p : [] : fremd ? [] : eng.length ? eng : p;
  $('plzs').innerHTML = zeige.map(w => knopf(w)).join('');
  $('plz-text').textContent = !zeige.length || passt ? '' : voll ? `${D.plz} gehört nicht zu diesem Ort. Vorschlag:` : p.length > 1 ? 'Dieser Ort hat mehrere Postleitzahlen. Bitte wählen:' : 'Vorschlag:';
}
function ortGeaendert() {
  if (!D.plz || D.plzAuto) {
    const p = ORTE[ortFinden(D.ort)] || [];
    D.plz = $('d-plz').value = p.length === 1 ? p[0] : ''; D.plzAuto = !!D.plz;
  }
  orteZeigen();
}
function plzGeaendert() {
  const o = PLZ[D.plz] || [];
  if (!D.ort || D.ortAuto) { D.ort = o.length === 1 ? o[0] : ''; D.ortAuto = !!D.ort; $('d-ort').value = D.ort; }
  orteZeigen();
}
// Im Code des Ausweises stehen keine Umlaute: MUELLER kann Müller oder Mueller sein
function umlauteZeigen(an) {
  for (const k of ['nachname', 'vorname']) {
    const w = D[k], u = w.replace(/ae/g, 'ä').replace(/oe/g, 'ö').replace(/ue/g, 'ü').replace(/Ae/g, 'Ä').replace(/Oe/g, 'Ö').replace(/Ue/g, 'Ü'), v = [u, u.replace(/ss/g, 'ß')];
    $('u-' + k).innerHTML = an ? [...new Set(v)].filter(t => t !== w).map(t => knopf(t, `Oder: ${t}`)).join('') : '';
  }
}
function felderZeigen() { alle('[data-d]').forEach(i => { i.value = D[i.dataset.d]; }); umlauteZeigen(false); $('scan-text').textContent = ''; orteZeigen(); auswahlZeigen(); }
function gehe(n) {
  if (D.druck && n !== 4) { status('Der Beleg ist gedruckt. Zum Ändern bitte „Stornieren und korrigieren“.'); n = 4; } else status('');
  schritt = n; sichern(); zeigen(); scrollTo(0, 0);
}
function zeigen() {
  alle('[data-seite]').forEach(s => { s.hidden = s.dataset.seite !== seite; });
  alle('#tabs button').forEach(b => b.dataset.t === seite ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('aktion').hidden = seite !== 'erfassen';
  if (seite === 'erfassen') {
    alle('[data-schritt]').forEach(s => { s.hidden = +s.dataset.schritt !== schritt; });
    $('zurueck').hidden = schritt === 0 || !!D.druck;
    $('aktion').classList.toggle('eins', $('zurueck').hidden);
    $('weiter').textContent = D.druck ? 'Nächster Fahrgast' : schritt === 4 ? 'Beleg drucken' : schritt === 3 ? 'Beleg ansehen' : 'Weiter';
    $('e-nr').textContent = D.druck?.id || naechste(new Date());
    $('fertig').hidden = !D.druck;
    if (D.druck) $('fertig-text').textContent = `Beleg ${D.druck.id} wurde übergeben.${langGewaehlt() ? ' Bitte prüfen: Ist auf dem Papier alles da, auch Betrag und Konto?' : ''}`;
    auswahlZeigen(); zuletztZeigen();
    if (schritt === 4) $('bild').src = druckbild(pruefbeleg(D)).toDataURL('image/png');
  }
  if (seite === 'schicht') schichtZeigen();
  if (seite === 'mehr') betriebZeigen();
}
function neuerFahrgast() {
  const alt = D; D = leer();
  FAHRT.forEach(k => { D[k] = alt[k]; });
  schritt = D.linie && D.halt ? 1 : 0;
  sichern(); felderZeigen(); status(''); zeigen(); scrollTo(0, 0);
}
function zuletztMerken() {
  const alles = lies(dauer, 'zuletzt-linie', {}), z = alles[D.linie.trim()] ||= {};
  for (const k of ['richtung', 'halt']) if (D[k].trim()) z[k] = [D[k].trim(), ...(z[k] || []).filter(w => w !== D[k].trim())].slice(0, 6);
  merk(dauer, 'zuletzt-linie', alles);
}

alle('[data-c]').forEach(k => { k.innerHTML = WAHL[k.dataset.c].map(w => `<button type="button" data-w="${esc(w)}">${esc(w)}</button>`).join(''); });
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-w]'); if (!b || D.druck) return;
  const k = b.parentNode.dataset.c || b.parentNode.dataset.zuletzt || b.parentNode.dataset.f;
  D[k] = b.dataset.w; const feld = $('d-' + k); if (feld) feld.value = D[k];
  if (k === 'ort') { D.ortAuto = false; if (!PLZ[D.plz]?.includes(D.ort)) ortGeaendert(); }
  if (k === 'plz') { D.plzAuto = false; orteZeigen(); }
  if (k === 'linie') zuletztZeigen();
  if (k === 'nachname' || k === 'vorname') umlauteZeigen(true);
  status(''); sichern(); auswahlZeigen();
});
$('notizen').innerHTML = NOTIZ.map(n => `<button type="button" data-n="${esc(n)}">${esc(n)}</button>`).join('');
$('notizen').onclick = ev => {
  const n = ev.target.closest('[data-n]')?.dataset.n; if (!n || D.druck) return;
  const t = D.bemerkung.split(', ').filter(Boolean);
  D.bemerkung = (D.bemerkung.includes(n) ? t.filter(x => x !== n) : [...t, n]).join(', ');
  $('d-bemerkung').value = D.bemerkung; sichern(); auswahlZeigen();
};
$('wie-kontrolle').onclick = () => { if (D.druck) return; D.einstieg = $('d-einstieg').value = D.halt; sichern(); auswahlZeigen(); };

/* ---------- Ausweis scannen ---------- */
$('scan').onchange = async ev => {
  const datei = ev.target.files[0]; ev.target.value = ''; if (!datei || D.druck) return;
  const ziel = D, sag = t => { if (D === ziel) $('scan-text').textContent = t; };
  sag('Ausweis wird gelesen …'); $('scan').disabled = true;
  try {
    const r = await Scan.lesen(datei);
    if (D !== ziel || D.druck) return; // inzwischen anderer Fahrgast
    if (!r) return sag('Nicht erkannt. Bitte die Rückseite gerade, nah und ohne Spiegelung fotografieren.');
    for (const k of ['nachname', 'vorname', 'geburt', 'strasse', 'plz', 'ort']) if (r[k]) D[k] = $('d-' + k).value = r[k];
    if (r.plz) D.ortAuto = D.plzAuto = false;
    D.ausweis = r.art;
    const leer = [['nachname', 'Name'], ['geburt', 'Geburtsdatum'], ['strasse', 'Straße'], ['plz', 'PLZ']].filter(([k]) => !r[k]).map(f => f[1]);
    orteZeigen(); umlauteZeigen(true); sichern(); auswahlZeigen();
    sag(`Übernommen. Bitte mit dem Ausweis vergleichen${!r.einig || r.gekuerzt ? ', besonders den Namen' : ''}.${leer.length ? ` Nicht gelesen: ${leer.join(', ')}.` : ''}`);
  } catch { sag('Der Scan ist nicht verfügbar. Bitte einmal mit Internet öffnen oder von Hand eintragen.'); }
  finally { $('scan').disabled = false; }
};
alle('[data-d]').forEach(i => i.addEventListener('input', ev => {
  if (i.id === 'd-geburt' && !/^delete/.test(ev.inputType || '')) {
    const z = i.value.replace(/\D/g, '').slice(0, 8);
    i.value = z.length > 4 ? `${z.slice(0, 2)}.${z.slice(2, 4)}.${z.slice(4)}` : z.length > 2 ? `${z.slice(0, 2)}.${z.slice(2)}` : z;
  }
  const k = i.dataset.d;
  D[k] = i.value; status('');
  if (k === 'ort') { D.ortAuto = false; ortGeaendert(); }
  if (k === 'plz') { D.plzAuto = false; plzGeaendert(); }
  if (k === 'linie') zuletztZeigen();
  if (k === 'nachname' || k === 'vorname') $('u-' + k).innerHTML = '';
  sichern(); auswahlZeigen();
  if (k === 'geburt' && geburtstag(D.geburt) && !/^delete/.test(ev.inputType || '') && !D.strasse) $('d-strasse').focus();
}));
// Eingabetaste springt ins nächste Feld
alle('input[data-d]').forEach(i => i.addEventListener('keydown', ev => {
  if (ev.key !== 'Enter') return; ev.preventDefault();
  const f = alle(`[data-schritt="${schritt}"] input`).filter(x => x.offsetParent), n = f[f.indexOf(i) + 1];
  n ? n.focus() : i.blur();
}));
alle('#schritte button').forEach(b => { b.onclick = () => gehe(+b.dataset.s); });
$('zurueck').onclick = () => gehe(schritt - 1);
$('weiter').onclick = async () => {
  if (D.druck) {
    if (!D.druck.test && !D.firma && !await fragen('Ausfertigung fehlt noch', 'Die Ausfertigung für das Unternehmen ist nicht gedruckt. Danach sind die Personendaten gelöscht.', 'Trotzdem weiter')) return;
    return neuerFahrgast();
  }
  if (schritt < 4) return gehe(schritt + 1);
  const f = pruefen();
  if (f) { gehe(f[0]); return status(f[1]); }
  const zeit = new Date();
  const test = imTest();
  D.druck = { id: naechste(zeit), zeit: zeit.getTime(), test };
  if (!await drucken(pruefbeleg(D), 'beleg-' + D.druck.id)) { D.druck = null; return; }
  const zaehler = test ? 'nr-test' : 'nr-scharf';
  merk(dauer, zaehler, lies(dauer, zaehler, 1) + 1);
  if (test) { sichern(); zeigen(); scrollTo(0, 0); return; } // Testbelege zählen nicht zur Schicht
  if (!schicht) schicht = { start: zeit.getTime(), kontrolliert: 0, belege: [] };
  const g = geld(D);
  schicht.belege.unshift({ id: D.druck.id, zeit: D.druck.zeit, linie: D.linie, grund: D.grund, soll: g.soll, ist: g.ist, art: g.art, storno: 0 }); // ohne Personendaten
  merk(dauer, 'schicht', schicht);
  archiv[D.druck.id] = JSON.parse(JSON.stringify(D));
  zuletztMerken(); sichern(); zeigen(); scrollTo(0, 0);
};
$('firma').onclick = async () => { const d = D; if (await drucken(pruefbeleg(d, { firma: true }), `beleg-${d.druck.id}-unternehmen`) === true) { d.firma = true; if (D === d) sichern(); } };
$('nochmal').onclick = () => drucken(pruefbeleg(D, { zweit: true }), `beleg-${D.druck.id}-zweitschrift`);
$('korrigieren').onclick = async () => {
  if (!await stornieren(D.druck.id)) return;
  D.druck = null; D.firma = false; schritt = 0; sichern(); zeigen(); scrollTo(0, 0);
  status('Storniert. Angaben ändern und neu drucken, der Beleg bekommt eine neue Nummer.');
};
async function stornieren(id) {
  if (!await fragen(`Beleg ${id} stornieren?`, 'Die Nummer bleibt vergeben und erscheint als Storno im Schichtbericht.', 'Stornieren')) return false;
  const b = schicht?.belege.find(x => x.id === id);
  if (b) { b.storno = Date.now(); merk(dauer, 'schicht', schicht); }
  delete archiv[id];
  return true;
}

/* ---------- Schicht ---------- */
function schichtZeigen() {
  $('sch-start').hidden = !!schicht; $('sch-aktiv').hidden = !schicht;
  $('sch-pruefer').value = $('s-pruefer').value;
  $('sch-seit').textContent = schicht ? `seit ${uhr(new Date(schicht.start))}` : '';
  if (!schicht) return;
  const w = werte(schicht);
  $('z-zahl').textContent = schicht.kontrolliert;
  $('werte').innerHTML = [['Beanstandungen', w.zahl], ['Quote', w.quote], ['Bar kassiert', eur(w.bar)], ['Mit Karte', eur(w.karte)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  $('liste').innerHTML = schicht.belege.map(b => `<div class="karte${b.storno ? ' storno' : ''}"><p class="oben"><span>${b.id}</span><span>${eur(b.soll)}</span></p>
    <p class="klein">${uhr(new Date(b.zeit))}${b.linie ? `, Linie ${esc(b.linie)}` : ''}, ${esc(b.grund)}<br>${b.storno ? 'Storniert' : b.ist >= b.soll ? 'Bezahlt' : b.ist ? `${eur(b.ist)} gezahlt` : 'Offen'}</p>
    <div class="knopf">${b.storno ? `<button type="button" class="zweit" data-a="sdruck" data-id="${b.id}">Stornobeleg drucken</button>` : `${archiv[b.id] ? `<button type="button" class="zweit" data-a="nach" data-id="${b.id}">Nachdruck</button>` : ''}<button type="button" class="zweit rot" data-a="storno" data-id="${b.id}">Stornieren</button>`}</div></div>`).join('') || '<p class="hinweis">Noch keine Belege in dieser Schicht.</p>';
}
$('liste').onclick = async ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  const { a, id } = b.dataset;
  if (a === 'nach') return drucken(pruefbeleg(archiv[id], { zweit: true }), `beleg-${id}-zweitschrift`);
  if (a === 'sdruck') return drucken(stornobeleg(schicht.belege.find(x => x.id === id)), `storno-${id}`);
  if (await stornieren(id)) { if (D.druck?.id === id) neuerFahrgast(); schichtZeigen(); }
};
$('beginnen').onclick = () => {
  $('s-pruefer').value = $('sch-pruefer').value.trim(); merk(dauer, 's-pruefer', $('s-pruefer').value);
  schicht = { start: Date.now(), kontrolliert: 0, belege: [] }; merk(dauer, 'schicht', schicht); schichtZeigen();
};
alle('[data-z]').forEach(b => { b.onclick = () => { schicht.kontrolliert = Math.max(0, schicht.kontrolliert + Number(b.dataset.z)); merk(dauer, 'schicht', schicht); schichtZeigen(); }; });
$('bericht').onclick = () => drucken(schichtbericht(schicht), 'schichtbericht', true);
$('beenden').onclick = async () => {
  if (!await fragen('Schicht beenden?', 'Zähler und Belegliste werden gelöscht. Hast du den Schichtbericht schon gedruckt?', 'Schicht beenden')) return;
  schicht = null; merk(dauer, 'schicht', null); Object.keys(archiv).forEach(k => delete archiv[k]);
  if (D.druck) neuerFahrgast();
  schichtZeigen(); scrollTo(0, 0);
};

/* ---------- Einstellungen ---------- */
if (lies(dauer, 'laenge', '') === 'lang4') merk(dauer, 'laenge', 'lang'); // Versuch mit 4 Teilen aus Version 15
for (const id of ['s-pruefer', 's-name', 's-adr', 's-betrag', 's-frist', 's-nachweis', 's-empf', 's-bank', 's-iban', 's-bic', 's-grundlage', 's-verzug', 's-recht', 's-dse2', 's-kontakt', 's-linien', 'format', 'kraft', 'laenge']) {
  const k = { format: 'format-v2', kraft: 'kraft-v3' }[id] || id;
  $(id).value = lies(dauer, k, $(id).value);
  if (!$(id).value && $(id).options) { $(id).selectedIndex = 0; merk(dauer, k, $(id).value); } // Auswahl einer früheren Version
  $(id).addEventListener('input', () => { merk(dauer, k, $(id).value); betriebZeigen(); if (id === 's-linien') linienZeigen(); if (id === 's-betrag' && !D.druck) { D.betrag = $(id).value; sichern(); felderZeigen(); } });
}
for (const [id, s] of [['s-frist', 14], ['s-nachweis', 7]]) $(id).addEventListener('change', () => { if (Number(e(id.slice(2))) !== tage(id.slice(2), s)) { $(id).value = s; merk(dauer, id, String(s)); status(`Erlaubt sind 1 bis 90 Tage. Zurückgesetzt auf ${s}.`); } });
$('laengentest').onclick = () => drucken(laengentest, 'laengentest');
$('testdruck').onclick = () => drucken(testbeleg, 'testbeleg');
$('version').textContent = `Prüfdienst, Version ${VERSION}.`;
function logoLaden(url) {
  const i = new Image();
  i.onload = () => { logo = i; $('logo-weg').hidden = false; zeigen(); };
  i.src = url;
}
$('s-logo').onchange = ev => {
  const f = ev.target.files[0]; if (!f) return;
  const url = URL.createObjectURL(f), i = new Image();
  i.onload = () => {
    const k = Math.min(1, 400 / i.width, 200 / i.height), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k));
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/png'); merk(dauer, 'logo', d); logoLaden(d); URL.revokeObjectURL(url); status('Logo gespeichert.');
  };
  i.onerror = () => status('Dieses Bild lässt sich nicht öffnen.');
  i.src = url;
};
$('logo-weg').onclick = () => { logo = null; merk(dauer, 'logo', null); $('s-logo').value = ''; $('logo-weg').hidden = true; };

// Unternehmensdaten auf andere Geräte übertragen, die Prüfer-Nr. bleibt pro Gerät
const TEILEN = ['s-name', 's-adr', 's-betrag', 's-frist', 's-nachweis', 's-empf', 's-bank', 's-iban', 's-bic', 's-grundlage', 's-verzug', 's-recht', 's-dse2', 's-kontakt', 's-linien'];
$('export').onclick = async () => {
  const j = JSON.stringify({ pruefdienst: 1, werte: Object.fromEntries(TEILEN.map(k => [k, $(k).value])), logo: lies(dauer, 'logo', null) });
  const f = new File([j], 'pruefdienst-einstellungen.json', { type: 'application/json' });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { /* abgebrochen */ } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};
$('import').onchange = async ev => {
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
  let d; try { d = JSON.parse(await f.text()); } catch { /* unten */ }
  if (d?.pruefdienst !== 1 || !d.werte) return status('Das ist keine Einstellungsdatei der App.');
  if (!await fragen('Einstellungen übernehmen?', `Unternehmen: ${d.werte['s-name']}\nIBAN: ${d.werte['s-iban']}\n\nDie bisherigen Unternehmensdaten werden ersetzt.`, 'Übernehmen')) return;
  for (const k of TEILEN) if (typeof d.werte[k] === 'string') { $(k).value = d.werte[k]; $(k).dispatchEvent(new Event('input')); }
  if (typeof d.logo === 'string' && d.logo.startsWith('data:image/')) { merk(dauer, 'logo', d.logo); logoLaden(d.logo); }
  status('Einstellungen übernommen.');
};

/* ---------- Start ---------- */
alle('#tabs button').forEach(b => { b.onclick = () => { seite = b.dataset.t; status(''); zeigen(); scrollTo(0, 0); }; });
const alt = lies(kurz, 'entwurf', null);
D = { ...leer(), ...alt?.D }; schritt = alt?.schritt || 0;
if (D.druck) archiv[D.druck.id] = JSON.parse(JSON.stringify(D));
linienZeigen(); felderZeigen(); zeigen();
if (lies(dauer, 'logo', null)) logoLaden(lies(dauer, 'logo', null));
setTimeout(async () => { await pauseMessen(); $('version').textContent += ` Druckpause ${pause.zahl}, ${pause.gemessen ? 'gemessen' : 'geschätzt'}.`; }, 800);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// Texterkennung (rund 7 MB) einmal im Hintergrund laden, damit der Scan auch ohne Internet geht
if ('caches' in window) setTimeout(async () => {
  try { const c = await caches.open('ausweis-1'); for (const f of ['tesseract.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'mrz.traineddata.gz', 'deu.traineddata.gz']) if (!await c.match('scan/' + f)) await c.add('scan/' + f); } catch { /* beim nächsten Start */ }
}, 2000);
}

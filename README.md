# Prüfdienst

Web-App für Fahrausweisprüfer auf dem iPhone, Druck auf Bixolon SPP-R310 über mPrint (Teilen-Menü).

- **Erfassen:** Fahrt, Grund, Person, Zahlung, Beleg. Zahlungsaufforderung oder Quittung, dazu eine Ausfertigung für das Unternehmen.
- **Schicht:** Zähler, Quote, Kasse, Belegliste mit Nachdruck und Storno, Schichtbericht.
- **Einstellungen:** Unternehmen, Konto, Fristen, Belegtexte, Testdruck.

Solange Angaben fehlen oder Musterdaten enthalten, druckt die App nur Belege mit „TEST – NICHT GÜLTIG“. Sind Prüfer-Nr., Unternehmen, Konto, Kontakt und Datenschutztext vollständig, läuft sie im Echtbetrieb. Belegnummern haben die Form Jahr-Prüfer-laufende Nummer, deshalb braucht jeder Prüfer eine eigene Prüfer-Nr. und ein festes Gerät.

Es gibt keinen Server. Personendaten liegen nur in der Sitzung (`sessionStorage`) und werden mit „Nächster Fahrgast“ gelöscht. Für den Nachdruck bleiben sie im Arbeitsspeicher, bis die Schicht endet oder die App geschlossen wird. Dauerhaft gespeichert werden Einstellungen, zuletzt benutzte Linien und Haltestellen und die Belegliste ohne Personendaten.

- Beleglänge „Kompakt“ (höchstens 1500 Druckzeilen, rund 19 cm, ein Druckvorgang, ohne QR-Code) ist auf dem SPP-R310 erprobt (Stand 83d75c5). Längere Belege verrutschen als erster Druck nach einer Pause, direkt nach einem anderen Druck kommen sie sauber.
- Beleglänge „Lang“ (rund 29 cm) druckt deshalb zuerst die kurze Ausfertigung für das Unternehmen (ohne Logo) und danach den langen Beleg für den Fahrgast. Liegt der letzte Druck mehr als 3 Minuten zurück, kommt der Beleg kompakt.
- `druck.js`: Druckbild (576 Punkte = 72 mm bei 203 dpi), PNG und PDF
- `app.js`: Belege und Oberfläche
- `sw.js`: Nutzung ohne Internet
- `scan.js`, `scan/`: Ausweis lesen mit Tesseract.js, vollständig auf dem Gerät. Das Foto wird nicht gespeichert.
- `plz.js`: Postleitzahlen Stuttgart, Esslingen, Göppingen, Rems-Murr (GeoNames, CC BY 4.0)
- `qrcode.js`: qrcode-generator 2.0.4 (MIT, Kazuhiko Arase)

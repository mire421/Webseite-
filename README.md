# Prüfdienst

Web-App für Fahrausweisprüfer auf dem iPhone, Druck auf Bixolon SPP-R310 über mPrint (Teilen-Menü).

- **Erfassen:** Fahrt, Grund, Person, Zahlung, Beleg. Zahlungsaufforderung oder Quittung, dazu eine Ausfertigung für das Unternehmen.
- **Schicht:** Zähler, Quote, Kasse, Belegliste mit Nachdruck und Storno, Schichtbericht.
- **Einstellungen:** Unternehmen, Konto, Fristen, Belegtexte, Testdruck.

Solange Angaben fehlen oder Musterdaten enthalten, druckt die App nur Belege mit „TEST – NICHT GÜLTIG“. Sind Prüfer-Nr., Unternehmen, Konto, Kontakt und Datenschutztext vollständig, läuft sie im Echtbetrieb. Belegnummern haben die Form Jahr-Prüfer-laufende Nummer, deshalb braucht jeder Prüfer eine eigene Prüfer-Nr. und ein festes Gerät.

Es gibt keinen Server. Personendaten liegen nur in der Sitzung (`sessionStorage`) und werden mit „Nächster Fahrgast“ gelöscht. Für den Nachdruck bleiben sie im Arbeitsspeicher, bis die Schicht endet oder die App geschlossen wird. Dauerhaft gespeichert werden Einstellungen, zuletzt benutzte Linien und Haltestellen und die Belegliste ohne Personendaten.

- Beleglänge „Kompakt“ (höchstens 1460 Druckzeilen, rund 18 cm, ein Druckvorgang, ohne QR-Code) ist auf dem SPP-R310 erprobt (Stand 83d75c5). Der Druckspeicher lief frühestens nach etwa 1540 Zeilen über, ein kurzer Druck vorweg hilft nicht.
- Beleglänge „Lang“ (rund 29 cm) ist eine PDF-Datei mit kurzen Seiten, deren Zeichnen das iPhone absichtlich Zeit kostet, damit der Drucker aufholt. Mit 7 Teilen kam der Beleg auf dem SPP-R310 sauber heraus (Stand 97e5321, Version 14, hierher zurück, falls etwas nicht mehr geht). „4 Teile“ lädt schneller und ist ein Versuch. Der Längentest nutzt die gewählte Einstellung, bei „Kompakt“ 7 Teile.
- `druck.js`: Druckbild (576 Punkte = 72 mm bei 203 dpi), PNG und PDF
- `app.js`: Belege und Oberfläche
- `sw.js`: Nutzung ohne Internet
- `scan.js`, `scan/`: Ausweis lesen mit Tesseract.js, vollständig auf dem Gerät. Das Foto wird nicht gespeichert.
- `plz.js`: Postleitzahlen Stuttgart, Esslingen, Göppingen, Rems-Murr (GeoNames, CC BY 4.0)
- `qrcode.js`: qrcode-generator 2.0.4 (MIT, Kazuhiko Arase)

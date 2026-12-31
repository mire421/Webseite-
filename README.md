# Prüfdienst

Web-App für Fahrausweisprüfer auf dem iPhone, Druck auf Bixolon SPP-R310 über mPrint (Teilen-Menü).

- **Erfassen:** Fahrt, Grund, Person, Zahlung, Beleg. Zahlungsaufforderung oder Quittung, dazu eine Ausfertigung für das Unternehmen.
- **Schicht:** Zähler, Quote, Kasse, Belegliste mit Nachdruck und Storno, Schichtbericht.
- **Einstellungen:** Unternehmen, Konto, Fristen, Belegtexte, Testdruck.

Alle Belege sind fest als „TEST – NICHT GÜLTIG“ gekennzeichnet. Vor echtem Einsatz muss das Verkehrsunternehmen Texte, Fristen und Datenschutz freigeben.

Es gibt keinen Server. Personendaten liegen nur in der Sitzung (`sessionStorage`) und werden mit „Nächster Fahrgast“ gelöscht. Für den Nachdruck bleiben sie im Arbeitsspeicher, bis die Schicht endet oder die App geschlossen wird. Dauerhaft gespeichert werden Einstellungen, zuletzt benutzte Linien und Haltestellen und die Belegliste ohne Personendaten.

- `druck.js`: Druckbild (576 Punkte = 72 mm bei 203 dpi), PNG und PDF
- `app.js`: Belege und Oberfläche
- `sw.js`: Nutzung ohne Internet
- `qrcode.js`: qrcode-generator 2.0.4 (MIT, Kazuhiko Arase)

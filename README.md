# Belegdruck

Testversion einer Web-App für iPhone und Bixolon SPP-R310: Testbeleg, Prüfbeleg, Kassenbon und Freitext.

1. App in Safari öffnen, „Teilen“ → „Zum Home-Bildschirm“.
2. Beleg ausfüllen und auf „Drucken“ tippen.
3. Im Teilen-Menü mPrint wählen.

Nach dem ersten Öffnen läuft die App auch ohne Internet (`sw.js`).
Die App hat keinen Server. Eingaben bleiben auf dem Gerät. Personendaten im Prüfbeleg werden nicht gespeichert.
Alle Prüfbelege und Kassenbons sind in dieser Version als Test gekennzeichnet.

- `index.html`, `style.css`: Oberfläche
- `app.js`: Belege, Druckbild (576 Punkte = 72 mm bei 203 dpi), PDF und Teilen
- `qrcode.js`: QR-Bibliothek qrcode-generator 2.0.4 (MIT, Kazuhiko Arase)

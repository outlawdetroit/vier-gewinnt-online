# Vier Gewinnt Online · 2.1.0

## Freiwillige Konten

Als Gast bleiben deine Daten in diesem Browser. Die Kontobilanz beginnt bei null. Melde dich auf einem anderen Gerät mit demselben Konto an, um Siege, Niederlagen, Remis, Serien, Level und die letzten 25 Runden zu sehen. Für einen Sieg erhältst du 30 XP, für ein Remis 15 und für eine Niederlage 5. Alle 100 XP steigst du ein Level auf. Die lokalen Farben, Geräteeinstellungen und Abzeichen bleiben gerätespezifisch.

Kontonamen sind eindeutig und über den exakten Namen auffindbar. Freunde sehen den Online-Status und können zu einem privaten Raum einladen. Die Einladung verfällt nach drei Minuten. Bei offenen Spielseiten wird die Freundesliste alle 20 Sekunden aktualisiert. Der Online-Status erlischt nach 70 Sekunden ohne Aktivität.

Die Weltrangliste zeigt die ersten 100 freiwillig öffentlichen Profile. Nur Online-Ergebnisse mit gegenseitig passenden Meldungen beider Konten zählen. Die Partien selbst laufen auf den Geräten. Das verhindert doppelte Meldungen, bietet aber keinen Schutz gegen Absprachen. Gäste, Bots und Partien am selben Gerät bleiben außerhalb der Weltrangliste.

## Betrieb

- In einem eigenen Supabase-Projekt einmalig `account.sql` als Migration einspielen. Nur die Funktion `vg_account` ist für angemeldete Spieler freigegeben.
- In den Supabase-URL-Einstellungen die Spielseite einschließlich abschließendem Schrägstrich als Site URL und zulässiges Weiterleitungsziel setzen. E-Mail-Bestätigung und Passwort-Reset im selben Browser abschließen. Für öffentlichen E-Mail-Betrieb einen eigenen SMTP-Anbieter konfigurieren.
- In `account-config.js` ausschließlich Projekt-URL und Publishable Key setzen. Google erst nach Einrichtung des OAuth-Clients in Supabase aktivieren. Keine vertraulichen Schlüssel ins Repository eintragen.
- Datenbanktests mit `node account.test.cjs` und dem Node-Paket `@electric-sql/pglite` ausführen. Die Tests verwenden ausschließlich eine temporäre lokale Datenbank.

Öffne die [Spielseite](https://outlawdetroit.github.io/vier-gewinnt-online/). Nach dem ersten vollständigen Laden kannst du auch ohne Netz gegen Bots oder zu zweit am selben Gerät spielen. Der Browser muss dafür den Offline-Speicher behalten.

## Spielregeln

- Wähle eine Spalte, um einen Stein zu setzen. Vier in einer Reihe gewinnen, auch diagonal. Ein Punkt markiert den letzten Zug.
- Best of 3 endet nach zwei Siegen, Best of 5 nach drei. Remis zählen bei der Siegzahl nicht mit. Der Startspieler wechselt nach jeder Runde.
- Im Blitzmodus verliert, wer die Zeit überschreitet. Bei Netzunterbrechung pausiert die Uhr, sobald der Gastgeber den Verbindungsverlust erkennt.
- Die Tagesaufgabe wechselt um 00:00 UTC. Sie zählt als geschafft, sobald du den Tagesbot in einer Runde mit 20 Sekunden pro Zug besiegt hast.

## Online

Teile den Raumcode, den Link oder den QR-Code. Ein eingeladener Gast kann mitspielen oder zuschauen. Ein Raum unterstützt bis zu zehn Zuschauer. Beide Spieler brauchen Version 2. Beim schnellen Spiel werden zeitgleich Suchende in der Reihenfolge ihrer Verbindung zu einem Blitzduell zusammengebracht. Es gibt keine Garantie für eine Wartezeit.

Das Spiel läuft statisch auf GitHub Pages. PeerJS vermittelt die Verbindung. Für direkte Verbindungen können andere Teilnehmer die Netzwerkadresse des Geräts erfahren. Wähle einen öffentlichen Spitznamen. QR-Codes entstehen im Browser. WhatsApp öffnet sich erst nach Klick auf den Teilen-Button.

Der Gastgeber verwaltet die Partie. Bei kurzzeitigem Verbindungsverlust versucht der Gast, sich erneut mit dem offenen Raum zu verbinden. Beide Seiten müssen geöffnet bleiben. Nach Neuladen oder Schließen des Gastgeberfensters muss ein neuer Raum erstellt werden.

## Profil und Punkte

Name, Avatar, Designs, Statistiken und Erfolge bleiben im lokalen Browserprofil. Die Rangliste zählt Bot- und Online-Runden mit drei Punkten pro Sieg und einem Punkt pro Remis. Siege im gemeinsamen Spiel auf einem Gerät werden keinem Profil zugeschrieben. Diese lokale Rangliste ist von der Weltrangliste getrennt. Ein Sieg schaltet Violett und Pink/Mint frei, drei Siege Türkis und Orange/Eis.

## Tests

Mit Node.js 20 oder neuer im Projektordner `node review.test.cjs` ausführen. Für die manuelle Prüfung die App über localhost oder HTTPS öffnen. Zwei getrennte Browserprofile für Spieler und ein weiteres Fenster für Zuschauer verwenden. Einmal den Gast trennen und die Verbindung wiederherstellen. Anschließend eine Runde beenden, Revanche starten und die gespeicherte Bilanz prüfen.

export const surface =
  'Dunkle Tinte auf hellem Papier liest sich sehr gut, und Statistik, Spiele und Decks wirken wie Seiten desselben Buchs. Die Lesefläche ist heller und ruhiger als das heutige Blatt. Pergament löst damit die Bronzetafeln (#446) ab.'
export const screens = [
  { key: 'statistik', route: 'statistik', name: 'Statistik: Einstieg' },
  { key: 'spieler', route: 'spieler', name: 'Statistik: Rangliste' },
  { key: 'profil', route: 'spieler-mara', name: 'Statistik: Spielerprofil' },
  { key: 'decks', route: 'decks', name: 'Statistik: Decks' },
  { key: 'deck', route: 'deck-muldrotha', name: 'Statistik: Einzelnes Deck' },
  { key: 'startplatz', route: 'startplatz', name: 'Statistik: Startplätze' },
  { key: 'mana', route: 'mana', name: 'Statistik: Manafarben' },
  { key: 'dauer', route: 'dauer', name: 'Statistik: Spieldauer' },
  { key: 'uebersicht', route: 'uebersicht', name: 'Übersicht' },
  { key: 'spiele', route: 'spiele', name: 'Spielehistorie' },
  { key: 'spiel', route: 'spiel-81', name: 'Spieldetails' },
  { key: 'mitglieder', route: 'mitglieder', name: 'Mitglieder' },
  { key: 'meine', route: 'meine', name: 'Meine Decks' },
]
const fair = 'Siege und Partien liefert die API schon. Der faire Anteil über gemischte Tischgrößen müsste dazukommen.'
export const notes: Record<string, { points: string[]; data: string }> = {
  statistik: {
    points: [
      'Jede Tafel nennt zuerst die Erkenntnis und zeigt dann das passende Diagramm.',
      'Alle fünf Berichte sind direkt erreichbar. Die Zwischenseite „Alle Statistiken“ entfällt.',
      'Der Strich im Balken ist der faire Anteil. So sieht man, ob eine Siegrate gut ist.',
    ],
    data: `${fair} Für die Verteilung der Spieldauer fehlen Einzelwerte oder Klassen.`,
  },
  spieler: {
    points: [
      'Überschrift und Filter teilen sich ein kompaktes Blatt, die Liste beginnt viel weiter oben.',
      'Balken nutzen eine gemeinsame Skala, die beim höchsten Wert endet. Unterschiede werden sichtbar.',
      'Wer unter 10 Partien hat, steht getrennt und ohne Rang.',
      'Jede Zeile öffnet das Spielerprofil.',
    ],
    data: fair,
  },
  profil: {
    points: [
      'Neuer Screen: Siegrate, Verlauf, Platzierungen, direkter Vergleich und Decks.',
      'Im Verlauf ziehen oder mit den Pfeiltasten einzelne Stände ablesen.',
      'Mit ‹ und › zum nächsten Spieler wechseln.',
    ],
    data: 'Verlauf, Platzierungen und direkter Vergleich brauchen neue API-Felder. Die Partien enthalten alles Nötige.',
  },
  decks: {
    points: [
      'Decks unter 10 Partien stehen getrennt. Ein Deck mit 1 von 1 Siegen führt nicht mehr die Liste an.',
      'Nach Besitzer filtern.',
      'Artwork, Commander, Deckname und Farben bleiben erhalten.',
    ],
    data: fair,
  },
  deck: {
    points: ['Neuer Screen mit großem Artwork und den letzten Platzierungen.', 'Jede Platzierung öffnet die Partie.'],
    data: 'Die letzten Platzierungen je Deck brauchen einen neuen Endpunkt.',
  },
  startplatz: {
    points: [
      'Die Linie zeigt den fairen Anteil der Tischgröße. Vorteile fallen sofort auf.',
      'Breite Säulen mit großen Zahlen statt schmaler Röhren.',
      'Unter 10 Partien steht das in der Überschrift.',
    ],
    data: 'Vollständig vorhanden. Der faire Anteil ergibt sich aus der Tischgröße.',
  },
  mana: {
    points: ['Umschalten zwischen Siegrate und Häufigkeit.', 'Buchstabe, Name und Farbe zusammen, nie Farbe allein.'],
    data: `${fair} Für die Häufigkeit fehlt die Zahl aller gespielten Decks.`,
  },
  dauer: {
    points: [
      'Die mittlere Partie bleibt die Hauptzahl aus #582. Neu sind die Verteilung und der Vergleich der Tischgrößen.',
      'Säule antippen zeigt die Anzahl, eine Tischgröße antippen filtert.',
    ],
    data: 'Median und Zahl der Messungen gibt es. Verteilung und mittlere Hälfte müssten dazukommen.',
  },
  uebersicht: {
    points: [
      'Der letzte Spieleabend steht oben, danach der Stand der Runde.',
      'Reiter auf Deutsch, wie der Rest der App.',
    ],
    data: 'Vorhanden. Die Abende entstehen aus dem Spieldatum.',
  },
  spiele: {
    points: [
      'Partien sind nach Spieleabend gruppiert.',
      'Nach Sieger filtern.',
      'Tischgröße und Dauer stehen direkt in der Zeile.',
    ],
    data: 'Gruppieren geht mit vorhandenen Daten. Der Filter braucht einen API-Parameter.',
  },
  spiel: {
    points: [
      'Der Sieger steht in der Überschrift, danach folgt die Reihenfolge der Platzierungen.',
      'Die Sitzordnung zeigt die Startplätze am runden Tisch.',
      'Bearbeiten, Löschen und Kennungen habe ich hier weggelassen. Sie kämen darunter.',
    ],
    data: 'Vollständig vorhanden.',
  },
  mitglieder: {
    points: [
      'Jede Karte zeigt die meistgespielten Decks und öffnet das Spielerprofil.',
      'Einladen, Filter und Aktionen bleiben wie heute und fehlen hier.',
    ],
    data: 'Vorhanden, müsste aus zwei Abfragen zusammengeführt werden.',
  },
  meine: {
    points: [
      'Großes Artwork und die Siegrate direkt auf der Karte.',
      'Erstellen, Suche und Archiv bleiben wie heute und fehlen hier.',
    ],
    data: 'Die eigene Siegrate über alle Playgroups gibt es noch nicht.',
  },
}

// The server answers with short codes (GameError in backend/live_quiz/game.py
// and the refusals in server.py). These are the words shown for them.

const messages: Partial<Record<string, string>> = {
  'nickname-invalid': 'Nimimerkin pituus on 1–20 merkkiä.',
  'nickname-taken': 'Nimimerkki on jo käytössä. Valitse toinen.',
  'game-full': 'Peli on täynnä.',
  'no-players': 'Peliin ei ole vielä liittynyt yhtään pelaajaa.',
  'no-questions': 'Valitussa aiheessa ei ole kysymyksiä.',
  'quiz-not-found': 'Valittua tietovisaa ei enää ole.',
  'wrong-phase': 'Tämä ei onnistu pelin tässä vaiheessa.',
  'not-allowed': 'Vain pelin vetäjä voi tehdä tämän.',
  'not-joined': 'Liity ensin peliin nimimerkillä.',
  'already-answered': 'Olet jo vastannut tähän kysymykseen.',
  timeout: 'Palvelin ei vastannut. Yritä uudelleen.',
}

const closedReasons: Partial<Record<string, { title: string; text: string }>> =
  {
    'game-not-found': {
      title: 'Peliä ei löytynyt',
      text: 'Tarkista PIN-koodi. Peli on voinut myös jo päättyä.',
    },
    'host-ended': {
      title: 'Peli on päättynyt',
      text: 'Vetäjä lopetti pelin. Kiitos pelaamisesta!',
    },
    expired: {
      title: 'Peli on vanhentunut',
      text: 'Pelissä ei tapahtunut mitään pitkään aikaan, joten se suljettiin.',
    },
    'invalid-token': {
      title: 'Et ole tämän pelin vetäjä',
      text: 'Voit liittyä peliin pelaajana PIN-koodilla.',
    },
  }

const unknownClosedReason = {
  title: 'Yhteys peliin katkesi',
  text: 'Peliin ei saatu enää yhteyttä. Yritä liittyä uudelleen.',
}

export function errorMessage(code: string): string {
  return messages[code] ?? 'Jokin meni vikaan. Yritä uudelleen.'
}

export function closedReasonMessage(code: string | null) {
  return (code && closedReasons[code]) || unknownClosedReason
}

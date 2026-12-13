// Question bank for the practice game against bots, copied from the IALA and
// COLREG quizzes so that practising works without the backend. A real game
// gets its questions from the database instead (backend/live_quiz/questions.py)
// and, unlike here, keeps the correct answers on the server.

import type { PublicOption, QuizChoice } from './types'

export interface ServerQuestion {
  id: string
  hint?: string
  prompt: string
  options: PublicOption[]
  correctOptionId: string
  explanation?: string
}

const ialaQuestions: ServerQuestion[] = [
  {
    id: 'iala-1',
    hint: 'Lateraalimerkit',
    prompt:
      'Mitä väriä on paapuurin lateraalimerkki IALA-A-alueella, johon Suomi kuuluu?',
    options: [
      { id: 'a', label: 'Punainen' },
      { id: 'b', label: 'Vihreä' },
      { id: 'c', label: 'Keltainen' },
      { id: 'd', label: 'Musta-keltainen' },
    ],
    correctOptionId: 'a',
    explanation:
      "IALA-A-alueella paapuurin (vasemman puolen) merkki on punainen tynnyripoiju punaisella valolla. Muistisääntö on 'punainen paapuuriin, vihreä styyrpuuriin'. IALA-B-alueella, esimerkiksi Amerikoissa ja Japanissa, värit ovat päinvastoin.",
  },
  {
    id: 'iala-2',
    hint: 'Kardinaalimerkit',
    prompt:
      'Poijussa on kaksi ylöspäin osoittavaa kartiota huippumerkkinä. Miltä puolelta merkki ohitetaan?',
    options: [
      { id: 'b', label: 'Eteläpuolelta' },
      { id: 'a', label: 'Pohjoispuolelta' },
      { id: 'c', label: 'Itäpuolelta' },
      { id: 'd', label: 'Länsipuolelta' },
    ],
    correctOptionId: 'a',
    explanation:
      'Kaksi ylöspäin osoittavaa kartiota merkitsee pohjoiskardinaalia: kulje merkin pohjoispuolelta. Kartiot osoittavat samaan suuntaan kuin se ilmansuunta, jolta merkki ohitetaan.',
  },
  {
    id: 'iala-3',
    hint: 'Loistojen rytmit',
    prompt: "Mitä lyhenne 'Iso' tarkoittaa loiston tunnuksessa?",
    options: [
      { id: 'b', label: 'Nopea välkky, 50–60 välähdystä minuutissa' },
      { id: 'c', label: 'Kiinteä, katkeamaton valo' },
      { id: 'a', label: 'Isofaasi — yhtä pitkät valo- ja pimeäjaksot' },
      { id: 'd', label: 'Pimennetty, jossa valo palaa pimeyttä kauemmin' },
    ],
    correctOptionId: 'a',
    explanation:
      'Isofaasiloistossa valo palaa täsmälleen puolet ajasta ja on sammuneena puolet. Täysin tasapainoinen rytmi tekee siitä helposti tunnistettavan merellä.',
  },
  {
    id: 'iala-4',
    hint: 'Kardinaalimerkit',
    prompt:
      'Eteläkardinaalin loistotunnus on Np(6)+PVl. Miksi välähdyksiä on juuri kuusi?',
    options: [
      { id: 'b', label: 'Merkin syvyys on kuusi metriä' },
      { id: 'c', label: 'Merkki ohitetaan kuuden solmun nopeudella' },
      { id: 'd', label: 'Kuusi tarkoittaa kuutta turvallista väylää' },
      {
        id: 'a',
        label: 'Kello kuusi on kellotaulun alhaalla eli etelässä',
      },
    ],
    correctOptionId: 'a',
    explanation:
      'Kardinaalimerkkien välähdysmäärät noudattavat kellotaulua: kolme idässä (kello 3), kuusi etelässä (kello 6) ja yhdeksän lännessä (kello 9). Etelämerkin pitkä välkky erottaa sen läntisestä yhdeksän välähdyksen merkistä.',
  },
  {
    id: 'iala-5',
    hint: 'Turvavesimerkki',
    prompt:
      'Punavalkoinen pystyraidallinen pallopoiju, jonka valo on Mo(A). Mitä se tarkoittaa?',
    options: [
      { id: 'a', label: 'Turvallista kulkuvettä joka suuntaan' },
      { id: 'b', label: 'Eristetty vaara, jonka ympäri kuljetaan' },
      { id: 'c', label: 'Erikoisalue, esimerkiksi kaapeli tai putkisto' },
      { id: 'd', label: 'Väylän styyrpuurin puoli' },
    ],
    correctOptionId: 'a',
    explanation:
      'Turvavesimerkki osoittaa, että sen ympärillä on turvallista kulkuvettä joka suuntaan. Se merkitsee usein väylän keskilinjan tai maatumiskohdan. Valo on Morse A, pitkä välkky tai isofaasi, aina valkoinen.',
  },
  {
    id: 'iala-6',
    hint: 'Eristetty vaaramerkki',
    prompt:
      'Poijussa on kaksi mustaa palloa päällekkäin huippumerkkinä. Mikä merkki on kyseessä?',
    options: [
      { id: 'b', label: 'Turvavesimerkki' },
      { id: 'a', label: 'Eristetty vaaramerkki' },
      { id: 'c', label: 'Pohjoiskardinaali' },
      { id: 'd', label: 'Erikoismerkki' },
    ],
    correctOptionId: 'a',
    explanation:
      'Kaksi mustaa palloa päällekkäin on eristetyn vaaramerkin huippumerkki. Runko on musta-punainen vaakaraidallinen ja valo valkoinen ryhmävälkky Vl(2). Merkin ympärillä on turvallista vettä.',
  },
  {
    id: 'iala-7',
    hint: 'Erikoismerkit',
    prompt: 'Minkä värinen on erikoismerkin runko ja valo?',
    options: [
      { id: 'b', label: 'Musta runko ja valkoinen valo' },
      { id: 'c', label: 'Vihreä runko ja vihreä valo' },
      { id: 'a', label: 'Keltainen runko ja keltainen valo' },
      { id: 'd', label: 'Punavalkoinen runko ja valkoinen valo' },
    ],
    correctOptionId: 'a',
    explanation:
      'Erikoismerkki on keltainen ja sen valo on keltainen. Huippumerkkinä on keltainen X. Se merkitsee merikortissa mainittua erityisaluetta, kuten kaapelia, putkistoa, vesiviljelyä tai harjoitusaluetta.',
  },
  {
    id: 'iala-8',
    hint: 'Loistojen rytmit',
    prompt: "Loiston tunnus on 'Vl(3) 7s'. Mitä se kertoo valon rytmistä?",
    options: [
      { id: 'b', label: 'Kolmen sekunnin välähdys 7 kertaa minuutissa' },
      { id: 'c', label: 'Seitsemän välähdystä kolmen sekunnin välein' },
      { id: 'd', label: 'Valo palaa 3 sekuntia ja on pimeänä 7 sekuntia' },
      {
        id: 'a',
        label: 'Kolme välähdystä ryhmässä, jakso toistuu 7 sekunnin välein',
      },
    ],
    correctOptionId: 'a',
    explanation:
      'Suluissa oleva luku kertoo ryhmän välähdysten määrän ja perässä oleva aika koko jakson pituuden. Vl(3) 7s tarkoittaa siis kolmea nopeaa välähdystä, joiden jälkeen seuraa pimeä jakso, ja koko kuvio toistuu 7 sekunnin välein.',
  },
  {
    id: 'iala-9',
    hint: 'IALA-alueet',
    prompt: 'Mikä on ainoa ero IALA-A- ja IALA-B-alueiden välillä?',
    options: [
      {
        id: 'a',
        label: 'Punaisen ja vihreän värin sijoittelu lateraalimerkeissä',
      },
      { id: 'b', label: 'Kardinaalimerkkien huippumerkkien suunta' },
      { id: 'c', label: 'Turvavesimerkin väritys' },
      { id: 'd', label: 'Loistojen välähdysrytmit' },
    ],
    correctOptionId: 'a',
    explanation:
      'Kardinaali-, turvavesi-, erikois- ja vaaramerkit ovat samanlaisia kaikkialla. Ainoastaan lateraalimerkkien punainen ja vihreä vaihtavat paikkaa: IALA-A-alueella punainen on paapuurissa, IALA-B-alueella styyrpuurissa.',
  },
  {
    id: 'iala-10',
    hint: 'Loistojen rytmit',
    prompt:
      'Mikä loistotyyppi palaa kauemmin kuin on pimeänä, eli lyhyt pimennys katkaisee tasaisen valon?',
    options: [
      { id: 'b', label: 'Välkkyvä (Vl)' },
      { id: 'a', label: 'Pimennetty (Pim)' },
      { id: 'c', label: 'Nopea (Np)' },
      { id: 'd', label: 'Pitkä välkky (PVl)' },
    ],
    correctOptionId: 'a',
    explanation:
      'Pimennetty loisto on välkkyvän vastakohta: valoa on enemmän kuin pimeyttä. Sitä käytetään yleisesti johtoloistoissa ja sektorivaroitusloistoissa.',
  },
]

const colregQuestions: ServerQuestion[] = [
  {
    id: 'colreg-1',
    hint: 'Kulkuvalot',
    prompt:
      'Näet pimeällä edessäsi sekä punaisen että vihreän sivuvalon ja niiden yläpuolella valkoisen valon. Mitä se kertoo?',
    options: [
      { id: 'a', label: 'Alus tulee suoraan kohti' },
      { id: 'b', label: 'Alus menee poispäin' },
      { id: 'c', label: 'Alus on ankkurissa' },
      { id: 'd', label: 'Alus risteää oikealta vasemmalle' },
    ],
    correctOptionId: 'a',
    explanation:
      'Molemmat sivuvalot näkyvät vain suoraan edestä. Punainen on aluksen paapuurissa ja vihreä styyrpuurissa, joten alus on tulossa kohti — kyseessä on vastaantulotilanne.',
  },
  {
    id: 'colreg-2',
    hint: 'Väistämissäännöt',
    prompt:
      'Kaksi konealusta kohtaa suoraan vastakkain. Mitä sääntö 14 edellyttää?',
    options: [
      { id: 'b', label: 'Molemmat kääntyvät vasemmalle eli paapuuriin' },
      { id: 'a', label: 'Molemmat kääntyvät oikealle eli styyrpuuriin' },
      { id: 'c', label: 'Pienempi alus väistää aina' },
      { id: 'd', label: 'Kumpikaan ei muuta kurssia' },
    ],
    correctOptionId: 'a',
    explanation:
      'Vastaantulotilanteessa molemmat alukset kääntävät kurssiaan oikealle, jolloin ne ohittavat toisensa paapuuri paapuuria vasten. Sääntö on symmetrinen: kumpikaan ei jää odottamaan toisen liikettä.',
  },
  {
    id: 'colreg-3',
    hint: 'Väistämissäännöt',
    prompt: 'Kaksi konealusta risteää. Kumpi väistää sääntö 15:n mukaan?',
    options: [
      {
        id: 'b',
        label: 'Se, jolla toinen alus on omalla paapuurin puolella',
      },
      { id: 'c', label: 'Nopeampi alus' },
      {
        id: 'a',
        label: 'Se, jolla toinen alus on omalla styyrpuurin puolella',
      },
      { id: 'd', label: 'Se, joka havaitsi toisen ensin' },
    ],
    correctOptionId: 'a',
    explanation:
      'Risteävässä tilanteessa väistää se alus, jolla toinen on oikealla eli styyrpuurin puolella — se näkee toisen punaisen sivuvalon. Väistämisen tulee olla selvä ja ajoissa tehty.',
  },
  {
    id: 'colreg-4',
    hint: 'Kulkuvalot',
    prompt: 'Mitkä valot purjealus näyttää purjeilla kulkiessaan?',
    options: [
      { id: 'b', label: 'Sivuvalot, perävalo ja mastovalo' },
      { id: 'c', label: 'Pelkkä ympärinäkyvä valkoinen valo' },
      { id: 'd', label: 'Kaksi punaista ympärinäkyvää valoa' },
      { id: 'a', label: 'Sivuvalot ja perävalo, ei mastovaloa' },
    ],
    correctOptionId: 'a',
    explanation:
      'Purjealus näyttää vain sivuvalot ja perävalon. Valkoinen mastovalo kuuluu konealukselle, joten sen puuttuminen erottaa purjealuksen konealuksesta. Jos purjealus käyttää konetta, se on konealus ja näyttää myös mastovalon.',
  },
  {
    id: 'colreg-5',
    hint: 'Valosektorit',
    prompt: 'Kuinka laajalla sektorilla sivuvalot näkyvät?',
    options: [
      { id: 'a', label: '112,5° kummallakin puolella' },
      { id: 'b', label: '225° kummallakin puolella' },
      { id: 'c', label: '135° kummallakin puolella' },
      { id: 'd', label: '360° eli ympärinäkyvästi' },
    ],
    correctOptionId: 'a',
    explanation:
      'Sivuvalot näkyvät 112,5° sektorilla keulasta taaksepäin kummallakin puolella. Mastovalon sektori on 225° ja perävalon 135°. Yhdessä ne kattavat täyden ympyrän.',
  },
  {
    id: 'colreg-6',
    hint: 'Kulkuvalot',
    prompt:
      'Alus näyttää kaksi punaista ympärinäkyvää valoa päällekkäin. Mitä se tarkoittaa?',
    options: [
      { id: 'b', label: 'Ankkurissa oleva alus' },
      { id: 'a', label: 'Ohjailukyvytön alus' },
      { id: 'c', label: 'Kalastava alus' },
      { id: 'd', label: 'Luotsialus' },
    ],
    correctOptionId: 'a',
    explanation:
      'Kaksi punaista ympärinäkyvää valoa päällekkäin tarkoittaa ohjailukyvytöntä alusta, joka ei poikkeuksellisen tilanteen vuoksi pysty väistämään. Jos alus liikkuu vedessä, se näyttää lisäksi sivuvalot ja perävalon.',
  },
  {
    id: 'colreg-7',
    hint: 'Väistämissäännöt',
    prompt:
      'Alus lähestyy toista takaviistosta yli 22,5° peräsuunnan takaa. Kuka väistää?',
    options: [
      { id: 'b', label: 'Ohitettava alus väistää aina' },
      { id: 'c', label: 'Konealus väistää purjealusta' },
      { id: 'a', label: 'Ohittava alus väistää aina' },
      { id: 'd', label: 'Kumpikaan ei väistä' },
    ],
    correctOptionId: 'a',
    explanation:
      'Kyseessä on ohittaminen, ja sääntö 13 on yksiselitteinen: ohittava alus väistää ohitettavaa, kunnes se on selvästi ohitse. Ohittava alus näkee ohitettavan perävalon eikä sivuvaloja.',
  },
  {
    id: 'colreg-8',
    hint: 'Kulkuvalot',
    prompt:
      'Alus näyttää ympärinäkyvän vihreän valon valkoisen yläpuolella. Mikä alus on kyseessä?',
    options: [
      { id: 'b', label: 'Luotsialus' },
      { id: 'c', label: 'Ohjailukyvytön alus' },
      { id: 'd', label: 'Syväyksensä vuoksi rajoittunut alus' },
      { id: 'a', label: 'Troolaava kalastusalus' },
    ],
    correctOptionId: 'a',
    explanation:
      'Vihreä valkoisen päällä tarkoittaa troolaavaa alusta. Muu kuin troolaava kalastusalus näyttää punaisen valkoisen päällä, ja luotsialus valkoisen punaisen päällä.',
  },
  {
    id: 'colreg-9',
    hint: 'Kulkuvalot',
    prompt: 'Alle 50-metrinen alus on ankkurissa. Mitä valoa se näyttää?',
    options: [
      { id: 'a', label: 'Yhtä ympärinäkyvää valkoista valoa keulassa' },
      { id: 'b', label: 'Kahta punaista valoa päällekkäin' },
      { id: 'c', label: 'Sivuvaloja ja perävaloa' },
      { id: 'd', label: 'Mastovaloa ja perävaloa' },
    ],
    correctOptionId: 'a',
    explanation:
      'Ankkurissa oleva alle 50-metrinen alus näyttää yhden ympärinäkyvän valkoisen valon siellä, missä se parhaiten näkyy. Vähintään 50-metrinen alus näyttää lisäksi toisen, alemman valon perässä.',
  },
  {
    id: 'colreg-10',
    hint: 'Kulkuvalot',
    prompt:
      'Näet aluksen perästä pelkän valkoisen valon etkä lainkaan sivuvaloja. Mitä se kertoo?',
    options: [
      { id: 'b', label: 'Alus tulee suoraan kohti' },
      { id: 'a', label: 'Näet aluksen perävalon eli alus menee poispäin' },
      { id: 'c', label: 'Alus on ohjailukyvytön' },
      { id: 'd', label: 'Alus risteää vasemmalta oikealle' },
    ],
    correctOptionId: 'a',
    explanation:
      'Perävalo näkyy 135° sektorilla suoraan takaa, eivätkä sivuvalot ulotu sinne. Pelkkä valkoinen valo ilman sivuvaloja tarkoittaa siis, että katsot alusta takaa ja olet mahdollisesti ohittamassa sitä.',
  },
]

export const QUESTIONS_PER_GAME = 8

function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/** The quizzes the practice game offers; picking none mixes the two. */
export const practiceQuizChoices: QuizChoice[] = [
  { id: 'iala', name: 'IALA', questionCount: ialaQuestions.length },
  { id: 'colreg', name: 'COLREG', questionCount: colregQuestions.length },
]

/** A random set of questions for one game; a mix takes half from each quiz. */
export function pickQuestions(quizId: string | null): ServerQuestion[] {
  if (quizId === 'iala')
    return shuffle(ialaQuestions).slice(0, QUESTIONS_PER_GAME)
  if (quizId === 'colreg')
    return shuffle(colregQuestions).slice(0, QUESTIONS_PER_GAME)

  const half = QUESTIONS_PER_GAME / 2
  return shuffle([
    ...shuffle(ialaQuestions).slice(0, half),
    ...shuffle(colregQuestions).slice(0, half),
  ])
}

# Livevisa – Kahootin tyylinen tietovisa

Suunnitelma Majakan moninpelitietovisasta: tausta, kolme toteutusvaihtoehtoa,
valinta perusteluineen ja backendin rajapintasopimus. Valitusta vaihtoehdosta
on toimiva demo osoitteessa `/live-quiz`
(koodi: `frontend/src/features/live-quiz/`).

---

## 1. Tausta: mitä Kahoot tekee ja mitä siitä kannattaa ottaa

### Pelin kulku

1. **Aula.** Opettaja avaa pelin isolle näytölle, ja näytölle tulee PIN-koodi.
   Pelaajat syöttävät PIN-koodin ja nimimerkin omilla laitteillaan, ja nimet
   ilmestyvät näytölle. Myöhästyneet pääsevät mukaan niin kauan kuin PIN on
   näkyvissä eikä peliä ole lukittu.
2. **Kysymys.** Iso näyttö näyttää kysymyksen ja ajastimen, pelaajien
   laitteet näyttävät vastausvaihtoehdot.
3. **Tulostaulu** kunkin kysymyksen jälkeen ja lopuksi **palkintokoroke**
   (kolme parasta). Jokainen pelaaja näkee oman sijoituksensa laitteellaan.

Lähde: Kahootin ohjeet pelin vetämiseen.

### Pisteytys

Kahootin julkaisema kaava: vastausaika jaetaan kysymyksen aikarajalla, tulos
puolitetaan ja vähennetään yhdestä, ja se kerrotaan maksimipisteillä (1000).
Viime hetken oikea vastaus tuo siis vielä 500 pistettä. Alle 0,5 sekunnin
vastaus saa täydet pisteet.

```
pisteet = round(1000 × (1 − (vastausaika / aikaraja) / 2))
```

- **Putket (streak):** Kahoot kokeili vuonna 2017 putkibonusta (+100 / oikea
  vastaus putkessa, enintään +500). Nykyisen ohjeen mukaan putki **ei** tuo
  lisäpisteitä. Me näytämme putken (🔥), mutta emme anna siitä pisteitä.
- **Tarkkuustila:** Kahootissa on myös tila, jossa nopeus ei vaikuta
  pisteisiin. Otamme sen mukaan (ks. oppimisnäkökulma alla).

### Saavutettavuus

Kahoot yhdistää jokaiseen vastausväriin oman muodon (kolmio, vinoneliö,
ympyrä, neliö), jotta värisokeat pystyvät erottamaan vaihtoehdot. Kritiikkiä
on tullut siitä, että pelaajan laitteella näkyy vain muoto ilman vastauksen
tekstiä, mikä hankaloittaa ruudunlukijan käyttöä. Lisäksi valkoinen teksti
keltaisella pohjalla on vaikealukuinen. Meillä näkyy aina sekä muoto että
teksti, ja kaikki väriyhdistelmät täyttävät WCAG AA -kontrastin.

### Oppimisnäkökulma

- **Vaikutus oppimiseen:** Kahootin vaikutuksista on tehty laaja
  kirjallisuuskatsaus (Wang & Tahir 2020, 93 tutkimusta). Sen mukaan
  vaikutus oppimistuloksiin on useimmiten myönteinen, mutta osassa
  tutkimuksista vaikutusta ei ole lainkaan. Uudemman meta-analyysin
  (Jurado-Castro ym. 2023) mukaan konsensusta ei vielä ole. Peli siis
  motivoi, mutta ei automaattisesti opeta.
- **Matalan panoksen testaus:** Usein toistuvat, matalan panoksen
  harjoitustestit vähentävät keskimäärin testiahdistusta (meta-analyysi,
  24 tutkimusta).
- **Kilpailu ja aikaraja:** Kilpailu ja aikapaine voivat lisätä ahdistusta.
  Pisteet ja edistymispalkit nostavat motivaatiota, mutta eivät yksinään
  paranna muistamista (Computers in Human Behavior 2025).

**Johtopäätökset Majakalle:**

1. Jokaisen kysymyksen jälkeen näytetään oikea vastaus **perusteluineen**
   (meidän tietovisoissa ne on jo valmiina). Opettaja tai pelin vetäjä
   siirtyy eteenpäin vasta, kun perustelu on luettu. Tämä on se osa, joka
   opettaa.
2. **Tarkkuustila** tarjotaan nopeustilan rinnalla, kun halutaan harjoitella
   ilman kiirettä.
3. Putki näkyy, mutta ei kasvata pistekuilua.

---

## 2. Lähtökohdat ja rajaukset

- **Tekniikka:** React + TypeScript, TanStack Router ja Tailwind kuten muualla
  sivustolla. Tyylit tulevat sivuston nykyisestä teemasta
  (`features/profile/profileStyles.ts`: tummansininen tausta ja ruudukko,
  `#1D90F4`-korostus, `#1E2839`-kortit, viistetyt pääpainikkeet).
- **Backend:** tiimin backend-kehittäjä toteuttaa backendin. Frontend ei saa
  odottaa sitä, mutta sen pitää olla valmis kytkettäväksi.
- **Sisältö:** olemassa olevat IALA- ja COLREG-kysymykset vastausvaihtoehtoineen
  ja perusteluineen.

---

## 3. Kolme vaihtoehtoa

### Vaihtoehto A – Täysi live-moninpeli heti (WebSocket ensin)

Rakennetaan heti oikea Kahoot. Opettajalla on ison näytön näkymä
(`/live-quiz/host`), ja pelaajat liittyvät puhelimillaan (`/live-quiz/join`).
Frontend ja backend tehdään yhtä aikaa WebSocket-yhteyden varaan.

- **Frontend:** socket-asiakas, kaksi erillistä näkymäkokonaisuutta (vetäjä ja
  pelaaja), yhteyskatkojen käsittely.
- **Backend:** pelihuoneet, PIN-koodit, palvelimen ajastin, pisteytys ja
  WebSocket-palvelin. Kaikki tarvitaan ennen kuin mitään voi kokeilla.
- **Plussat:** aito luokkahuonekokemus heti, eniten osallistavaa.
- **Miinukset:** frontend on täysin riippuvainen backendistä. Mitään ei voi
  testata tai demota ennen kuin palvelin toimii. Suurin työmäärä ja riski:
  yhteyskatkot, viiveet, huijaaminen ja samanaikaisuus tulevat vastaan
  yhtä aikaa. Kurssin aikataulussa suurin riski jäädä keskeneräiseksi.

### Vaihtoehto B – Yksinpeliareena nykyisen REST-rajapinnan päällä

Lisätään nykyiseen tietovisaan Kahoot-mausteet: ajastin, värilliset
muotovastaukset, nopeuspisteet, putket sekä oma ennätys ja yhteinen
ennätyslista. Ei reaaliaikaista moninpeliä.

- **Frontend:** laajennetaan `QuizRunner`ia tai tehdään sen rinnalle uusi
  näkymä.
- **Backend:** lähes valmis: kysymykset, vastauksen tarkistus ja
  suorituskerrat ovat jo olemassa. Lisäksi tarvitaan ennätyslistan
  rajapinta.
- **Plussat:** pienin työ, valmistuu nopeasti, ei uutta infraa.
- **Miinukset:** Kahootin ydin, eli yhtäaikainen kilpailu kavereita vastaan,
  puuttuu. Ajastin on selaimessa, joten nopeuspisteitä on helppo huijata.
  Kun live-moninpeli halutaan myöhemmin, pelin tilalogiikka joudutaan
  kirjoittamaan uudelleen.

### Vaihtoehto C – Pelimoottori ja vaihdettava yhteyskerros (valittu)

Käyttöliittymä rakennetaan rajapinnan `GameTransport` varaan. Palvelin
lähettää aina koko pelitilan (snapshot), ja käyttöliittymä vain piirtää sen
ja lähettää pelaajan toiminnot viesteinä. Tila on palvelimen vastuulla.

- **Vaihe 1 (tehty, demo):** `LocalGameServer` ajaa koko pelin selaimessa
  simuloituja vastustajia (botteja) vastaan samalla viestirajapinnalla.
  Peli on pelattavissa nyt, ilman backendiä.
- **Vaihe 2:** backend toteuttaa saman viestisopimuksen WebSocketilla.
  Frontendiin tulee `WebSocketGameTransport` (noin sata riviä) sekä vetäjän
  ja pelaajan näkymäjako. Näkymiin ei tarvitse koskea.
- **Plussat:** frontend ei odota backendiä. Viestisopimus (`types.ts`) toimii
  backendin määrittelynä. Käyttöliittymä on valmiiksi testattu, kun backend
  kytketään. Edetään pienin askelin. Bottitila jää hyödylliseksi
  itsenäiseksi harjoittelutilaksi.
- **Miinukset:** viestisopimus pitää suunnitella etukäteen. Pelilogiikka
  (pisteytys, vaiheet) on demossa selaimessa ja tehdään backendiin uudelleen.
  Pisteytys on erillinen puhdas funktio, joten sen voi siirtää sellaisenaan.
  Botit ovat vain korvike oikeille vastustajille.

### Vertailu

| Kriteeri                         | A: Live heti | B: Yksinpeli | C: Moottori + kerros |
| -------------------------------- | :----------: | :----------: | :------------------: |
| Kahoot-kokemus (yhtäaikaisuus)   |    ★★★★★     |      ★★      |  ★★★★ (★★★★★ vaihe 2)  |
| Oppimisarvo (perustelut, tila)   |     ★★★★     |     ★★★★     |        ★★★★★         |
| Riippuvuus backendistä           |  suuri  ✗    |   pieni ✓    |     ei vaiheessa 1 ✓     |
| Demottavissa nyt                 |      ✗       |      ✓       |          ✓           |
| Frontendin työmäärä              |     suuri    |    pieni     |        keskikokoinen        |
| Riski kurssin aikataululle       |    suuri     |    pieni     |        pieni         |
| Laajennettavuus moninpeliin      |   (valmis)   | uudelleenkirjoitus | kytketään vaihdolla |
| Huijauksenkesto                  |      ✓       |      ✗       | ✓ (palvelimen ajastin) |

### Valinta: C

C on ainoa vaihtoehto, joka täyttää samaan aikaan kaikki kolme vaatimusta:

1. **Toimiva demo heti**, vaikka backend ei ole valmis (B:n vahvuus).
2. **Aito moninpeli tavoitteena** ilman uudelleenkirjoitusta (A:n vahvuus).
3. **Selkeä työnjako:** `types.ts` on yksiselitteinen sopimus, jonka backend
   toteuttaa. Frontend ja backend voivat edetä rinnakkain ja kohdata
   rajapinnassa.

Lisäksi C:n arkkitehtuuri, jossa palvelin päättää ja asiakas vain näyttää,
on sama kuin oikeissa reaaliaikaisissa visapeleissä: palvelin pitää ajan ja
tilan, jotta viive tai selaimen muokkaus ei anna etua. Siksi vaiheen 1 koodi
ei mene hukkaan.

---

## 4. Valitun ratkaisun toteutus

### Tiedostot (`frontend/src/features/live-quiz/`)

| Tiedosto                  | Tehtävä                                                        |
| ------------------------- | -------------------------------------------------------------- |
| `types.ts`                | **Viestisopimus** frontendin ja palvelimen välillä             |
| `scoring.ts`              | Pisteytyskaava ja sijoitukset (puhtaita funktioita)             |
| `localGameServer.ts`      | Selaimessa ajettava palvelin + botit (demo / harjoitustila)     |
| `demoQuestions.ts`        | Kysymykset oikeine vastauksineen (oikeassa versiossa palvelimella) |
| `useLiveGame.ts`          | Hook, joka kytkee näkymät mihin tahansa `GameTransport`iin      |
| `answerStyles.tsx`        | Vastausruutujen värit ja muodot                                 |
| `screens/*.tsx`           | Aula, valmistautuminen, kysymys, vastaus, tulostaulu, palkintokoroke |
| `LiveQuizPage.tsx`        | Valitsee näkymän pelin vaiheen mukaan                           |

### Pelin vaiheet

```
 lobby ──start──▶ countdown ──3 s──▶ question ──aika loppuu / kaikki vastanneet──▶ reveal
   ▲                  ▲                                                          │ next
   │                  └──────────────next────── leaderboard ◀──(ei viimeinen)──┤
   └──playAgain── podium ◀──────────────────────────────────(viimeinen)─────────┘
```

- **countdown:** näyttää aiheen ja kysymyksen ilman vaihtoehtoja, joten
  kysymyksen ehtii lukea ennen kuin aika alkaa kulua.
- **question:** 20 s. Päättyy heti, kun kaikki ovat vastanneet.
- **reveal:** oikea vastaus, vastausjakauma ja perustelu. Vetäjä siirtyy
  eteenpäin itse, ei ajastettuna.

### Viestisopimus lyhyesti (tarkka määrittely: `types.ts`)

**Asiakas → palvelin** (`ClientMessage`):

| Viesti      | Kuka    | Milloin           |
| ----------- | ------- | ----------------- |
| `join`      | pelaaja | aulassa           |
| `configure` | vetäjä  | aulassa (aihe, pisteytystila) |
| `start`     | vetäjä  | aulassa           |
| `answer`    | pelaaja | kysymyksen aikana, kerran |
| `next`      | vetäjä  | reveal → leaderboard → seuraava kysymys / podium |
| `playAgain` | vetäjä  | palkintokorokkeella |

**Palvelin → asiakas:** aina koko `GameSnapshot`, räätälöitynä vastaanottajalle
(`you`, `yourAnswerId`, `reveal.you`). Koko tilan lähettäminen tekee
uudelleenyhdistämisestä triviaalia: yhdistä uudelleen ja vastaanota uusin
tila.

### Saavutettavuus (toteutettu)

- Jokaisella vastauksella on oma värinsä **ja** muotonsa, ja teksti näkyy
  aina. Kaikkien vastausvärien kontrasti tekstiin on vähintään 4,5:1:
  punainen 4,8, sininen 5,1, keltainen 7,5 ja vihreä 5,0.
- Näppäimet **1–4** valitsevat vastauksen. Jatka-painikkeet saavat
  kohdistuksen automaattisesti, joten koko pelin voi pelata näppäimistöllä.
- Ruudunlukijalle: `aria-label` kertoo vastauksen numeron, muodon ja tekstin.
  Ajastimella on `role="timer"`. Tulokset ilmoitetaan `role="status"`-alueella.
  Sijoituksen nousu ja lasku kerrotaan myös tekstinä.
- Animaatiot pois päältä, kun käyttöjärjestelmässä on valittu
  `prefers-reduced-motion`.

---

## 5. Backendin vastuut (vaihe 2)

Ehdotus. Polut ja nimet voi vapaasti muuttaa, kunhan viestien muoto pysyy
`types.ts`:n mukaisena.

**Rajapinta**

- `POST /live-games`: vetäjä luo pelin (`{ quizId? , settings }`). Palauttaa
  `{ pin, hostToken }`. Kirjautuminen vaaditaan.
- `WS /live-games/{pin}/ws?token=…`: kaikki pelin viestit. Vetäjä käyttää
  `hostToken`ia, pelaaja saa oman `playerToken`in `join`-viestin jälkeen.
  Tunnisteella pelaaja voi yhdistää uudelleen samaan paikkaan.

**Palvelimen pitää**

1. **Pitää ajan:** kysymyksen alku ja `phaseEndsAt` palvelimen kellosta.
   Liitä jokaiseen viestiin myös `serverNow`, jotta asiakas voi korjata oman
   kellonsa poikkeaman (`offset = serverNow − Date.now()`).
2. **Pitää oikean vastauksen piilossa:** `correctOptionId` ja `explanation`
   lähetetään vasta `reveal`-vaiheessa.
3. **Tarkistaa vastaukset:** oikea vaihe, oikea kysymys, yksi vastaus per
   pelaaja ja olemassa oleva vaihtoehto. Vastausaika mitataan palvelimella.
4. **Laskea pisteet** samalla kaavalla (`scoring.ts`).
5. **Tarkistaa oikeudet:** vain vetäjä saa lähettää viestit `configure`,
   `start`, `next` ja `playAgain`.
6. **Hoitaa aulan:** nimimerkkien yksilöllisyys ja pituusraja, pelaajamäärän
   yläraja, pelin lukitus alkamisen jälkeen (tai myöhäinen liittyminen
   nollapisteillä).
7. **Siivota:** pelit vanhenevat, kun niissä ei ole tapahtunut mitään
   (esim. 2 h).
8. **Tallentaa tulokset:** kirjautuneiden pelaajien vastaukset nykyisiin
   `quiz_attempts`- ja `quiz_responses`-tauluihin, jotta livevisa näkyy myös
   profiilin tilastoissa.

---

## 6. Frontendin jatkotyöt

1. `WebSocketGameTransport`, joka toteuttaa `GameTransport`-rajapinnan ja
   käsittelee kellon poikkeaman ja uudelleenyhdistämisen. `LiveQuizPage`ssa
   vaihdetaan yksi rivi (`createTransport`).
2. Vetäjän ja pelaajan näkymät: `/live-quiz/host` (iso näyttö: kysymys,
   ajastin, tulostaulu) ja `/live-quiz/join?pin=` (puhelin: vastausruudut ja
   oma tulos). Nykyiset näkymät jakautuvat näiden kesken
   `snapshot.you.isHost`-tiedon avulla.
3. Kysymykset backendistä `demoQuestions.ts`:n sijaan.
4. Yksikkötestit `scoring.ts`:lle ja `LocalGameServer`in vaihesiirtymille.
5. Botit jäävät talteen harjoitustilaksi (”Harjoittele bottien kanssa”).

---

## 7. Demo

```bash
cd frontend
npm install
npm run dev
```

Avaa http://localhost:3000/live-quiz, tai kun backend on käynnissä,
tietovisojen valintasivulla on Livevisa-kortti.

Demossa sinä olet sekä vetäjä että pelaaja, ja neljä bottia
(Merikarhu, Majakanvartija, Perämies ja Kansipoika) pelaa vastaan eri
taitotasoilla. Botit vastaavat satunnaisessa ajassa, joskus väärin ja
joskus eivät ehdi vastata ollenkaan. Peli toimii kokonaan selaimessa,
eikä mitään tallenneta.

---

## 8. Avoimet kysymykset tiimille

- **Kirjautuminen:** vaaditaanko pelaajilta kirjautuminen, vai riittääkö
  nimimerkki? Ehdotus: vetäjältä vaaditaan, pelaajilta ei.
- **Aikaraja:** sama kaikille kysymyksille (20 s), vai kysymyskohtainen?
- **Tilastot:** näkyvätkö livevisan tulokset profiilin tilastoissa?
- **Myöhästyneet:** saako peliin liittyä kesken pelin?
- **Nimimerkit:** suodatetaanko sopimattomat nimimerkit?

---

## Lähteet

- [Kahoot – How points work](https://support.kahoot.com/hc/articles/115002303908)
- [Kahoot – Experimenting with Answer Streaks (2017)](https://medium.com/inside-kahoot/experimenting-with-answer-streaks-to-help-make-learning-awesome-3b3357e42595)
- [Kahoot – Accuracy experience](https://support.kahoot.com/hc/articles/39818967108627)
- [Kahoot – Tips for hosting a live game](https://support.kahoot.com/hc/articles/360039900153)
- [Kahoot – How to host a live kahoot](https://support.kahoot.com/hc/articles/360039422694)
- [Kahoot – Does Kahoot! meet accessibility standards?](https://support.kahoot.com/hc/en-us/articles/115004537447)
- [Kahoot-yhteisö: valkoinen teksti keltaisella on vaikealukuinen](https://support.kahoot.com/hc/en-us/community/posts/360020924093-White-text-on-yellow-background-is-impossible-to-read)
- [The Mighty – Kahoot ja sokeat oppilaat (2018)](https://themighty.com/2018/09/kahoot-education-app-inaccessible-blind-students)
- [Wang & Tahir (2020): The effect of using Kahoot! for learning – A literature review](https://research.gold.ac.uk/id/eprint/39435)
- [Jurado-Castro ym. (2023), PeerJ Computer Science](https://peerj.com/articles/cs-1310)
- [Meta-analyysi: harjoitustestit ja testiahdistus (Educational Psychology Review)](https://link.springer.com/article/10.1007/s10648-023-09801-w)
- [Retrieval Practice: kilpailu ja aikaraja voivat lisätä ahdistusta](https://www.retrievalpractice.org/strategies/2019/1/30/retrieval-tic-tac-toe-a-no-stakes-no-anxiety-game-for-retrieval-practice)
- [Pelillistetyt pisteet ja muistaminen (Computers in Human Behavior 2025)](https://research-portal.uu.nl/ws/portalfiles/portal/277804433/1-s2.0-S0747563225003097-main.pdf)
- [Reaaliaikaisen visa-alustan arkkitehtuuri](https://levelup.gitconnected.com/uber-design-a-real-time-quiz-platform-like-kahoot-the-quiz-isnt-the-hard-part-6176cda1dca8)

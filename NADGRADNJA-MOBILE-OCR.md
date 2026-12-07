# Testna nadgradnja – brez sprememb Minimax API

- PWA: manifest, namestitev na začetni zaslon, mobilna navigacija, ikona. Ne shranjuje računov ali API podatkov v service-worker cache; brez interneta je prikazano obvestilo, ne obljubljamo offline obdelave. Kamera uporablja obstoječ foto-vnos. Večstranski sken združi do 30 fotografij v nov PDF; ročno urediš vrstni red. Napredni samodejni obrez/perspektiva še nista implementirana. Navadni PDF uvoz ostaja nespremenjen.
- OCR v ozadju: izbirno, dokument se shrani pred obdelavo; šele po sprejemu vseh datotek lahko uporabnik zapre brskalnik. Čakalna vrsta v bazi se po restartu nadaljuje; zastareli lease se ponovno prevzame po 20 minutah. Na Render Free delovanje 24/7 ni zagotovljeno. Za produkcijo uporabiti trajno PostgreSQL bazo in vedno aktiven servis; preveriti sočasnost, limite in porabo AI. Ob napaki je original shranjen.
- Predlaganje stranke: ob natančnem ujemanju veljavne slovenske davčne številke in samo eni stranki v celotni bazi; ne razkrije nedostopne stranke. Dodelitev zahteva človeško potrditev. Ne ugiba pri dveh ujemanjih. OCR ne zagotavlja pravilnosti davčne številke. Izbirni filter prejeti/izdani/nerazvrščeni. OCR vir je samo ocena AI.
- Brez posega v Minimax API, eSLOG, obstoječi ZIP, produkcijsko bazo ali Render nastavitve.
- Portal: ločen /portal.html in vloga stranka z natanko eno dodeljeno stranko. Stranka vidi samo svoje oddaje in status, ne računovodskih podatkov. Administrator ustvari račun v Sodelavci. Portal ne uporablja skupnega dostopa.
- E-pošta: pripravljena avtenticirana vhodna točka za namenski predal. Privzeto zaprta; v Renderju je treba nastaviti EMAIL_INGEST_CONFIG in povezati zunanji predal/posrednik. Ni aktivnega e-poštnega računa.
- Učenje: predlogi na osnovi vsaj dveh skladnih potrjenih računov iste stranke in dobavitelja (brez samodejnega prepisovanja). Interni konto lahko potrdi računovodja; ni knjiženje in se ne prenese v Minimax.
- Odprto: napredni OCR s koordinatami, samodejno učenje modela, napredni obrez/perspektiva, varnostna nadgradnja in dejanski backup/restore. Za produkcijo najprej test na ločeni bazi in anonimiziranih dokumentih; pred migracijo preverjena kopija in obnovitev. Za e-pošto ni dovoljeno uporabiti produkcijskih ključev v repozitoriju.
- CI preverja testno SQLite bazo z lažnim OCR/Minimax in frontend build. Produkcijski PostgreSQL in resnični mobilni brskalniki niso preverjeni.

## Namenski e-poštni predal (izbirno)
Nastavi namenski portal račun z natanko eno stranko in zunanji predal ali posrednik, ki preveri izvor pošte. Za vsak namenski predal ustvari naključni žeton (vsaj 32 znakov) in v varni strežniški spremenljivki EMAIL_INGEST_CONFIG nastavi JSON npr. {"stranka-a":{"user_id":123,"token_sha256":"<64 hex znakov SHA256 žetona>"}}. Žetona ne shranjuj v GitHub. Posrednik pošlje priponke multipart/form-data v files na POST /api/email-ingest/stranka-a z Authorization: Bearer <žeton>. Brez pravilne konfiguracije in žetona je zahteva zavrnjena. Predal je vezan na točno eno podjetje; ne preusmerjaj po nezanesljivi From glavi. Ne uporabljaj resničnih dokumentov pred varnostnim pregledom.

## Varnostne kopije PostgreSQL
Skripta scripts/backup-postgres.sh izdela lokalni custom-format pg_dump z omejenimi pravicami in preveri berljivost arhiva. Potrebuje PostgreSQL klient, varno nastavljene PGHOST/PGDATABASE/PGUSER in PGPASSFILE ali varno lokalno avtentikacijo. Zagon: scripts/backup-postgres.sh /var/backups/racun-ai. Datoteke vsebujejo občutljive podatke; hrani jih na šifrirani lokaciji izven Renderja/GitHuba, omeji dostop, nastavi politiko hrambe. Nastavi cron ali upravljano opravilo na ločenem varnem strežniku; nič ni samodejno nastavljeno na produkciji. Redno preveri obnovitev v izolirano testno bazo. pg_restore --list ni poln test obnove.

## Dodatni regresijski pregled
CI vsebuje tudi izoliran PostgreSQL 16, migracijo stare sheme, sočasno nalaganje in obnovitev sintetične kopije. To ne nadomešča kopije produkcijske baze. API odgovori imajo no-store/private in zaščitne glave. Produkcijski dostop še ni preverjen.

Pri obnovitvi uporabi pg_dump/pg_restore iste glavne različice kot ciljni PostgreSQL (v CI 16); novejša orodja lahko ustvarijo ukaze, ki jih starejši strežnik ne podpira. Preveri različico produkcijske baze pred izdelavo kopije.

CI zdaj uporablja PostgreSQL 16 in 18, orodja za varnostno kopijo in obnovitev pa neposredno iz istega PostgreSQL kontejnerja. Produkcijski PostgreSQL na Renderju je različice 18; preizkus na sintetični bazi ne pomeni, da je narejena kopija produkcije.

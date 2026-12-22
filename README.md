# Račun AI — razvojna nadgradnja 2.0

Nadgradnja obstoječega FastAPI/React projekta za en računovodski servis, več zaposlenih in več poslovnih strank. **To je testna izdaja, ne potrjena produkcijska izdaja.**

## Varna nadgradnja obstoječega Docker strežnika

1. Na GitHubu ustvari novo vejo `racun-ai-v2-test`. V njo prenesi vse datoteke iz ZIP (vključno s skritimi datotekami), ne nalagaj `.env`.
2. Pred spremembo produkcije naredi varnostno kopijo in preveri obnovo na ločenem testnem strežniku. Na obstoječem strežniku v trenutni projektni mapi za PostgreSQL izvedeš `umask 077; docker compose exec -T db pg_dump -U app -d app -Fc > racun-ai-before-v2.dump`. Kopijo shrani izven GitHuba in varno izven strežnika. Preveri, da je datoteka neprazna in jo obnovi v ločeno testno bazo. Ne uporabljaj `docker compose down -v`.
3. V ločenem klonu testne veje uporabi ločen Docker Compose project (`docker compose -p racun-ai-test ...`), druga vrata (v testni kopiji compose spremeni `8000:8000` v `8001:8000`), ločeno bazo in testno Minimax organizacijo. Ne priklapljaj produkcijskega volumna. Po potrebi obnovi anonimizirano kopijo v testno bazo. `pg_restore` izvajaj samo proti preverjeni ločeni testni bazi.
4. Obdrži obstoječi `JWT_SECRET`, `POSTGRES_PASSWORD`, `ANTHROPIC_API_KEY` na dejanskem strežniku. V `.env` dodaj `ADMIN_EMAIL` z e-naslovom zaupanja vrednega obstoječega računa. Ta račun dobi polne pravice nad servisom. Pred zagonom preveri naslov. Če račun še ne obstaja, nastavi močno naključno `INVITE_CODE`, registriraj administratorja in nato odstrani kodo ter ponovno ustvari app container. Koda je potrebna za registracijo; administrator lahko zaposlene ustvari neposredno. Ne omogočaj javne registracije.
5. Nastavi Minimax spremenljivke iz `.env.example` samo na strežniku. Model Claude je ohranjen iz izvorne aplikacije, po potrebi nastavi svoj veljaven model.
6. Testni zagon: `docker compose -p racun-ai-test up -d --build` in `docker compose -p racun-ai-test logs --tail=100 app`. Migracija se izvede ob zagonu; dodaja tabele in stolpce, ne briše računov.
7. Prijavi se kot administrator. V zavihku Stranke dodaj podjetja in njihove pravilne davčne številke ter Minimax ID-je. V Zaposleni nastavi vloge in dodelitve. Stare račune lahko administrator dodeli stranki, če niso že preneseni ali zaklenjeni. Najprej izberi stranko, nato naloži račun. Preveri podatke in opozorila; potrdi samo po ročnem pregledu.
8. Preizkusi najmanj dostop dveh različnih zaposlenih, OCR na različnih testnih računih, izvoz in Minimax v testni organizaciji. Šele po uspešni obnovi kopije, preverjenem Docker buildu, varnostnem pregledu in uporabniških testih združi vejo v produkcijo. Na produkciji po sveži kopiji `git pull` in `docker compose up -d --build` (isti Compose project in isti volumen). Za rollback ohrani staro vejo in kopijo baze; ne obnavljaj čez nove podatke brez načrta.

## Minimax

Prenos je omejen na **osnutek prejetega računa** (glava in priloga), ne končno knjiženje. Uradni model ReceivedInvoice ima Status samo za branje, modul ne objavlja metode potrditve. Vrstice DDV in konte je treba dopolniti v Minimaxu. Izdani računi ostajajo pri obstoječem izvozu XML, ki ni validiran proti XSD. Določitev prejeti/izdani zahteva ujemanje davčne številke izbrane stranke; brez tega je prenos blokiran. Za staro enostransko konfiguracijo nastavi `MINIMAX_OWN_TAX_NUMBER` in `MINIMAX_ORG_ID`. Poverilnice so skupne za organizacije, za katere ima API uporabnik dostop. Podvojenost se preveri z dokumentirano kombinacijo CustomerID + DocumentReference. Če izid POST ni potrjen, je prenos zaklenjen; administrator mora preveriti Minimax, nato razvijalec nadzorovano razreši zapis. Samodejnega ponavljanja POST ni.

Uradni viri: https://moj.minimax.si/SI/API/Home/ModuleDetails/ReceivedInvoice ; https://moj.minimax.si/SI/API/Help/Api/GET-api-orgs-organisationId-receivedinvoices ; https://moj.minimax.si/SI/API/Home/ClassDetails/SAOP_API_Models_ReceivedInvoice_ReceivedInvoice?actionId=POST-api-orgs-organisationId-receivedinvoices&moduleId=ReceivedInvoice

## Testi

`cd backend && python -m unittest discover -s tests -v` (namesti requirements.txt v virtualno okolje). Testi uporabljajo začasno SQLite bazo in simulirana Claude/Minimax klica. Frontend: `cd frontend && npm install && npm run build` in `npx tsc --noEmit`.

## Varnost pred produkcijo

HTTPS reverse proxy z omejitvijo nalaganja, rate limiting, preverjanje zlonamernih datotek, politika hrambe, varnostne kopije z rednimi testi obnovitve, pogodbe z obdelovalci podatkov in varnostni pregled so nujni. Omejitev prijav v aplikaciji je lokalna posameznemu procesu, JWT ostaja v localStorage. Glej POROCILO.md za odprte omejitve.

## Samodejna e-pošta za uporabnike

Registracija in obnova gesla potrebujeta ponudnika za pošiljanje e-pošte. Na brezplačnem Renderju uporabi Resend prek HTTPS, saj standardna vrata SMTP niso na voljo. V Resendu preveri domeno (priporočena je ločena poddomena za obvestila), ustvari ključ z dovoljenjem za pošiljanje in na storitvi Render nastavi spremenljivki `RESEND_API_KEY` in `RESEND_FROM` (npr. `Račun AI <noreply@obvestila.example.com>`). Ključa ne vstavljaj v repozitorij. Po uvedbi preveri, da testna registracija prejme 10-mestno kodo; koda velja 15 minut. Ob neuspešni oddaji se podatki o napaki zapišejo v strežniški dnevnik brez vsebine kode, naslova prejemnika ali ključa. Obstoječi transport SMTP ostane podprt, če je ustrezno nastavljen.

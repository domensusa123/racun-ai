# Račun AI · nadaljevanje nadgradnje po PR #9

To poglavje nadomešča starejše podatke o odprtih nalogah in preverjanjih spodaj. Izhodišče je 082fe1c. Aktivacija zunanjih storitev je ločen korak. Izključeni ostajajo pošiljanje brez SMTP, javni preizkusi brez TRIAL_SIGNUP, produkcijska plačila brez izrecne konfiguracije in produkcijske kopije brez nastavitev. V izvorno kodo niso dodani produkcijski ključi. Minimax in eSLOG ostajata nespremenjena.

## Šest področij

1. **Varnost.** Registracija preizkusa in registracija stranke po API zahtevata namensko enkratno 10-mestno kodo. V bazi je HMAC. Koda poteče po 15 minutah, omejene so izdaje, poskusi in preizkusi na IP. Identiteta za preizkus združuje naslove s plus oznakami in pike pri Gmailu. To ne ustavi vseh načinov zlorabe, posebej različnih domen ali naslovov. Obnovitev gesla na /?recover prekliče seje in ohrani 2FA. Za /?platform je dodana možnost obstoječe prijave administratorja organizacije 1 z izrecnim PLATFORM_OWNER_ID in vključenim TOTP. Rezervni PLATFORM_TOKEN deluje neodvisno, zato ga po prehodu odstranite. Izveden je tehnični [pregled zasebnosti](PREGLED-ZASEBNOSTI.md). Pravno mnenje in pregled produkcijskih nastavitev ostajata odprta.
2. **OCR.** Razdeli PDF v brskalniku dobi predlog začetnih strani na podlagi številk računov iz besedilne plasti. Strežnik izvede pypdf v ločenem procesu z omejitvama časa in pomnilnika. Uporabnik potrdi ali popravi predlog. Za skene brez besedila, šifrirane dokumente, obsežne PDF nad 150 strani ter nepodprte vzorce je potreben ročni vnos. Izboljšana so navodila za tuje izraze, DDV, negativne zneske in izpiske. Velike fotografije imajo manjšo različico za AI. Nezanesljiva polja so poudarjena, nizko zaupanje povzroči opozorilo. Predlogi iz istih potrjenih strank in dobaviteljev so razširjeni na državo in matično številko. Brez treniranja zunanjega modela na podatkih strank. Natančnost na pravih računih in prihranek tokenov nista izmerjena.
3. **Portal.** Dodani so fotografiranje, poskus samodejne poravnave svetlega papirja na kontrastni podlagi s predogledom in izbiro originala, zadnjih 12 mesecev s podatki, izbira meseca in do 100 dokumentov na stran, skupinski ZIP, logotip servisa ter poizvedbe in pogovor o posameznem dokumentu. Pri izbiri skena se shrani potrjena različica. Fotografija za predogled gre na strežnik. Neuspešna poravnava zahteva pregled uporabnika. Podprti so JPEG, WEBP in PNG.
4. **Računovodstvo.** Zavihki za vrste dokumentov, Obvestila in roki, razvrščanje po datumih, pregled po podjetju in mesecu, interne naloge ter zahteve strankam. Rok določi servis, zakonski koledar ni uvožen. Administratorski pregled aktivnosti po zaposlenih kaže število dejanj in različnih dokumentov v zadnjih 30 dneh. Zajetih je največ 250 zadnjih postavk s prednostjo odprtih. Gre za obvestila v aplikaciji s periodičnim osveževanjem. Seznam dokumentov se ob nespremenjeni različici ne prenaša ponovno, najmanj enkrat na minuto se obnovi celoten posnetek. Prvi prenos v računovodskem vmesniku še ni strežniško paginiran.
5. **Lastnik in Stripe.** Upravljanje dostopa organizacij s preklicem sej, dodajanje kreditov do konca obdobja, vnos stroškov, 50 zadnjih napak 5xx trenutnega procesa brez vsebine zahtev, Stripe Checkout, Customer Portal, enkratni odstotni popusti, podpisani dogodki in evidenca plačanih računov z zaščito pred podvajanjem. Prejemki zajemajo samo prejete produkcijske invoice.paid dogodke v tekočem mesecu UTC. Ne vključujejo uskladitve vračil, davkov, sporov in bančnih izplačil. Ročne spremembe naročnine so ločene od Stripe. Nastavitve Stripe Customer Portal omejite na preklic in upravljanje plačilnega sredstva. Spremembe cen že sklenjenih naročnin in sorazmerni poračuni niso avtomatizirani. Pred pravimi plačili so potrebni preverjanje dogodkov na dejanskem Stripe testnem računu, uskladitev neuspelih in zapoznelih plačil ter računovodski pregled.
6. **Ekonomika.** Lastniški kalkulator uporablja nastavljive tokene, klice na dokument, tarife in dodatne stroške. Mesečna razlika v EUR je plačani bruto promet minus evidentiran strošek modela po USD_TO_EUR minus ročno vneseni drugi stroški. To ni računovodski dobiček. Privzeti tečaj 1 je ilustrativen. Pri 15.000 vhodnih in 3.000 izhodnih tokenih ter enem klicu je strošek 0,06 USD. Pri pariteti brez drugih stroškov je meja za START 331, BUSINESS 831 in PRO 1665 dokumentov. Obstoječih cen in kvot nisem spremenil. Pred prodajo preverite dolg rep dragih računov in omejite obseg ali zvišajte cene. Osnovni vir in drugi scenarij sta spodaj.

## Vklop in povrnitev

- Najprej preverite obnovljivost kopije ter postopek iz spodnjega poglavja. Aditivna migracija ob zagonu ustvari mail_challenges, request_limits, trial_claims, work_items, branding, merchant_accounts, stripe_receipts, credit_bonuses in indekse. Poslovne tabele so vključene v RLS. Pred vrnitvijo stare kode onemogočite registracijo in plačila ter ohranite evidenco dogodkov za uskladitev.
- Za varno preizkušanje pošte nastavite SMTP_HOST, SMTP_PORT (privzeto 465, implicitni TLS), SMTP_USER, SMTP_PASSWORD in SMTP_FROM. Potrdite prejem testne kode in nastavitev SPF, DKIM in DMARC. Šele nato TRIAL_SIGNUP=1. Zadostnost pošiljanja je odvisna od ponudnika in omejitev Renderjevega paketa. Brez SMTP ostane obstoječa prijava omogočena. Za zunanji odjemalec portala uporabite POST /api/auth/code s purpose client in pri registraciji pošljite verification.
- Za testni Stripe nastavite APP_ORIGIN na HTTPS izvor, STRIPE_SECRET na testni ključ in STRIPE_WEBHOOK_SECRET na podpisno skrivnost. TEST_BILLING=0, ENABLE_LIVE_BILLING=0. Končna točka /api/stripe/events sprejema invoice.paid, invoice.payment_failed in customer.subscription.deleted. Odgovor po preusmeritvi ne daje kreditov. Klici API uporabljajo Stripe različico 2024-06-20. Pred prehodom na živa plačila je potrebna ločitev testnih in produkcijskih podatkov, vključno s customer in subscription ID. Ne preklapljajte iste testne baze na žive ključe.
- Urnik GitHub Actions je pripravljen za 02.17 UTC. Uporabite ločene GitHub Secrets BACKUP_PGHOST, BACKUP_PGDATABASE, BACKUP_PGUSER, BACKUP_PGPASSWORD, dostop po TLS z verify-full in namensko vlogo za branje celotne baze. Nastavite GitHub variable BACKUP_AGE_RECIPIENT na javni ključ age, zasebni ključ hranite izven GitHuba. ENABLE_DB_BACKUP=1 omogoči urnik in ročni preizkus. Šifrirani artefakt ima hrambo 14 dni. Preizkusite age -d -i /varna/pot/key -o kopija.dump database.dump.age in obnovitev v izolirano bazo po spodnjih navodilih. Potrdite vse organizacije in datoteke. Odprti so preizkus šifriranega urnika na infrastrukturi, obveščanje ob izpadu in neodvisna dolgoročna hramba.
- Zunanje nastavitve za lastnika, SMTP, kopije in Stripe med razvojem niso bile vnesene. Aktivacija potrebuje ustrezen Render prostor in dejanske konfiguracije. Skrivnosti sodijo v namensko shrambo ponudnika.

## Preverjanje nadgradnje

- Lokalno Python 3.12 in SQLite 34 testov, 30 uspešnih, 4 preskočeni. PostgreSQL 16.2 z običajno vlogo 33 uspešnih od 34, skupinski izvoz se izvede v lastnem podprocesu. Obnovitev 18 sintetičnih dokumentov z enako kontrolno vsoto. Preverjeni so med drugim enkratnost kod, obnova in preklic seje, omejitve preizkusa, lastnik z 2FA, ločevanje zahtev, skeniranje testnega lista, omejitev ZIP na lasten račun, Stripe s simuliranim HTTP, podvajanje dogodkov, dodatni krediti in blokada.
- Vite in TypeScript uspešna. Lokalni Chromium s simulirano pošto in testnimi dokumenti pri 320, 390, 768 in 1440 px, registracija, navigacija, prikaz rokov, portal in filtri. Ni preizkusa kamere na fizičnem telefonu. Lokalna SQLite meritev 3.000 sintetičnih vrstic je dala 1.048.183 bajtov v 0,771 s ter 95 bajtov v 0,059 in 0,034 s ob nespremenjenih podatkih. To ni meritev več sto sočasnih organizacij.
- Ni pravih plačil, pošiljanja prave e-pošte ali plačljivih klicev. Starejša poročila in kontrolni seznam za Render sledijo spodaj.

### Datoteke
- .env.example
- .github/workflows/encrypted-backup.yml
- POROCILO.md
- PREGLED-ZASEBNOSTI.md
- backend/billing.py
- backend/main.py
- backend/payments.py
- backend/requirements.txt
- backend/scan.py
- backend/tests/test_z_saas.py
- backend/verification.py
- frontend/src/App.tsx
- frontend/src/Camera.tsx
- frontend/src/ClientPortal.tsx
- frontend/src/Recovery.tsx
- frontend/src/SaaS.tsx
- frontend/src/Work.tsx
- frontend/src/main.tsx

### Implementacijski commiti

- 70fd826 Require verified trials, rate-limit one-use email codes, revoke reset sessions and support owner MFA
- 3651ed4 Prepare opt-in scheduled age-encrypted PostgreSQL backups
- f2eb2e7 Detect invoice boundaries, enhance photos and OCR review, paginate portal and isolate batch exports
- 30908ac Add account-specific requests and document discussions, tasks, calendar, branding and employee totals
- e107f24 Integrate gated Stripe Checkout, signed invoice receipts, promotions and monthly margin controls
- a233df8 Avoid unchanged invoice snapshots and expose redacted server failures
- d7b3385 Bind verification codes to purpose and protect preview, login and owner access

---

# Račun AI · razvojna nadgradnja SaaS

Veja `dev/saas-upgrade` iz `9193551`. Stanje za pregled, še brez odobritve za prodajo. Prejšnje poročilo je dostopno z `git show 9193551:POROCILO.md`. Main, produkcijska baza in Render so ostali brez sprememb. Pred izdelavo veje sem pregledal edini GitHub workflow, Dockerfile, Compose, skript za varnostno kopiranje in render.yaml. Workflow teče ob PR in ob pushu na racun-ai-mobile-ocr-test. Zunanjih webhookov iz repozitorija ni mogoče potrditi.

## Obseg in izvedba

Prednostni seznam je bil izolacija → naročnine in kvote → registracija in prodajna stran → vmesniki, sinhronizacija in OCR → datoteke → testna plačila → optimizacija in preverjanje.

- Organizacija ima lasten imenik, stranke, dodelitve, dokumente, dnevnik, nastavitve in naročnino. Obstoječi uporabniki ohranijo vloge, vključno s pregledovalcem. Prijava določi organizacijo iz uporabnika. Poizvedbe SQLAlchemy in zapisovanje so omejeni na organizacijo. PostgreSQL uporablja prisilne politike RLS ter sestavljene tuje ključe. SQLite ima preverjanje povezav s sprožilci in filtriranje ORM, brez RLS. Za SaaS uporabite PostgreSQL.
- Obstoječe prijave, 2FA, začasna gesla, revizije, original ob podatkih, pregled strank, čakalna vrsta z obnovo, arhiv, statistika, filtri, periodično osveževanje, portal, bančni izpiski, preverjanje IBAN, DDV in datumov ter izvoz so ostali v obstoječi aplikaciji. Datoteki backend/minimax.py in backend/eslog.py sta nespremenjeni. Avtorizacija omeji skupne poverilnice Minimax na izvirno organizacijo. Za nove organizacije lahko v navigaciji ostane vidna nedostopna možnost.
- Javna stran / vsebuje ponazoritev branja, cenik iz baze, FAQ, kontakt po konfiguraciji in šest pravnih osnutkov. Prijava je na /?login, stranke na /?portal. Registracija preizkusa ustvari novo organizacijo in administratorja v isti transakciji. Stara registracija z vabilom in javna registracija stranke pripadata izvirni organizaciji. Za druge organizacije stranke dodaja njihov administrator.
- V razdelku AI krediti so kvota, stanje, pragovi 80/90/100 %, konec obdobja, zgodovina in nastavitve imena ter obvezne 2FA za administratorje. Preizkus privzeto traja 14 dni s 25 dokumenti. Brez avtomatske pretvorbe v plačljiv paket. START, BUSINESS in PRO imajo 200, 1000 in 2500 kreditov, ENTERPRISE zahteva ročno kvoto. Obdobja so v UTC. Sprememba rednega paketa ohrani že porabljene kredite. Individualna kvota ima prednost. Preklic ustavi obnovitev po izteku obdobja.
- Neposredni OCR, delavec ter ponovni OCR uporabljajo transakcijsko rezervacijo pod zaklepom naročnine. Po neuspehu se rezervacija sprosti. Obnova že plačanega opravila ne odšteje dodatnega kredita. Izrecen nov OCR z novo revizijo je novo opravilo. Ob izčrpanju ostane izvirnik dostopen. Uporaba se sešteva po prejetih odgovorih, vključno s popravki JSON. Prompt upošteva več strani, prenose, valute in nezaupanja vredna navodila v dokumentih.
- Testni nakup in preklic ter POST /api/test/webhook zahtevajo TEST_BILLING=1. Podpis je HMAC-SHA256 v šestnajstiškem zapisu za časovni žig v sekundah, piko in nespremenjene bajte telesa. Glavi timestamp in signature, toleranca 300 sekund. Telo vsebuje org, action in event. Ključ dogodka velja za organizacijo. Ponovitev je brez dodatne knjižbe. Testna zgodovina beleži nominalno vrednost sprememb. Ni dejanskih plačil, računov ali prenosa sredstev Anthropic.
- Lastnik uporablja /?platform z ločenim strežniškim žetonom. Pregled vsebuje organizacije, statuse, uporabniške ID in vloge, porabo, stroške, napake OCR, stanje lokalnega delavca, testni promet in zgodovino. Omogočeni so sprememba paketa, cene, kvote in trajanja preizkusa, deaktivacija uporabnika s preklicem sej ter ročna naročnina. Brez prikaza vsebine računov ali sporočil.
- V portalu in pri administratorju pod Stranke je pogovor za posamezen račun stranke, omejen na zadnjih 100 sporočil. Osvežuje se na 20 sekund. Delovni prostor prikazuje zadnjega urednika ali potrjevalca in nalagatelja. Skupinske poizvedbe za uporabnike, prenose, podjetja in revizije zmanjšajo število ponavljajočih se SQL poizvedb.
- Razvrščanje, strani po 30 vrstic v brskalniku, množična nastavitev vrste s kontrolo različice in množično potrjevanje brez opozoril po posamičnih zahtevkih. Izbor vseh zajame vse filtrirane strani. Razdelitev PDF je ročna po začetnih straneh, običajni PDF ostane cel. ZIP sprejema ravne arhive PDF in slik brez poti ali podmap, podvojenih imen, povezav in šifriranja. Privzeto 50 datotek, do 50 MiB posamezno, do 100 MiB razširjeno in do 100-kratne kompresije. Obstoječi skupinski prenos PDF in XML je regresijsko preverjen.

## Migracija in preizkusi

Zagon backend/main.py samodejno izvede migracijo. Ustvari organizations, organization_settings, portal_messages, plans, subscriptions, periods, subscription_events in ai_attempts. Doda org_id obstoječim poslovnim tabelam, invoices.ocr_job, indekse, omejitve in politike. Obstoječi podatki so dodeljeni organizaciji 1 z mesečnim paketom PRO v stanju legacy. Pred uporabo preverite ustreznost kvote in da vsi stari podatki res pripadajo enemu servisu. PostgreSQL nadomesti standardno omejitev clients_tax_key z enoličnostjo davčne številke znotraj organizacije. Pri starem SQLite lahko ostane globalna omejitev davčne številke. E-naslov je globalno enoličen.

| Preverjanje | Rezultat |
|---|---|
| Python 3.12, SQLite | 26 odkritih, 22 uspešnih, 4 preskočeni |
| PostgreSQL 16.2, začasna baza in vloga brez superuser/BYPASSRLS | 26 odkritih, 25 uspešnih, 1 preskočen |
| PostgreSQL dump in obnovitev v drugo bazo | 15 dokumentov na obeh straneh, enaka kontrolna vsota vsebine |
| Vite build in tsc --noEmit | oba uspešna |
| Chromium, lokalni strežnik | širine 390/768/1440 brez vodoravnega preliva, registracija, ime, test BUSINESS, tristranski PDF v dve simulirani oddaji |

Preskočeni skupinski izvoz se izvede v ločenem procesu prek drugega testa. SQLite dodatno preskoči tri PostgreSQL preverjanja. Preverjeni so ponovna migracija stare sheme, ohranjeni bajti, neposreden SQL po commitih, nedostopnost tujih dokumentov in sporočil, vloge, 2FA, portal, nastavitve, spremembe paketa, podpis in podvajanje dogodkov, tekma desetih zahtev za en kredit, sprostitev rezervacije, seštevek tokenov, dostop do originalov po izčrpanju, ZIP, izvoz in primerjava XML ter imenski prostor urn:eslog:2.00 in M_INVOIC. Uporabljeni so sintetični podatki in simulirani zunanji odgovori. Starejši poskus znotraj peskovnika je obstal v TestClient, navedeni rezultati so iz dokončanih lokalnih zagonov. Brez preverjanja XSD, PostgreSQL 18, pravih AI klicev ali produkcijskih dokumentov.

Ponovitev v ločenem okolju s Python 3.12 in Node 20 ali novejšim. TEST_DATABASE_URL sme kazati izključno na novo prazno testno bazo. Brez nje se uporabi začasni SQLite.

```sh
python -m pip install -r backend/requirements.txt
python -m unittest discover -s backend/tests -v
cd frontend
npm ci
npx tsc --noEmit
npm run build
```

## Ekonomika

[Uradni cenik Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) za privzeti claude-sonnet-5-5 navaja 2 USD na milijon vhodnih in 10 USD na milijon izhodnih tokenov po osnovni tarifi. Dejanskega produkcijskega modela in pogodbenih pogojev nisem preverjal. Spodaj sta scenarija polne porabe, brez popustov, davkov, ponovitev, provizij, podpore in gostovanja. Za primerjavo je uporabljen ilustrativen tečaj 1 USD = 1 EUR.

| Paket | Cena EUR | 4000 vhodnih in 1000 izhodnih na dokument | 15000 vhodnih in 3000 izhodnih |
|---|---:|---:|---:|
| START | 19,90 | 3,60 USD | 12 USD |
| BUSINESS | 49,90 | 18 USD | 60 USD |
| PRO | 99,90 | 45 USD | 150 USD |

Pri drugem scenariju BUSINESS in PRO že z AI presegata prihodke. Zgornje meje vseh stroškov na dokument so 0,0995, 0,0499 in 0,03996 EUR. Pred prodajo merite dolge račune in neuspele ponovitve, odštejte gostovanje, davke in operativne stroške ter prilagodite kvote. En kredit trenutno ni omejitev stroška po straneh ali tokenih. Za modele brez cene je strošek lahko neznan, vsota ocen zato lahko podcenjuje porabo.

## Konfiguracija in varen prehod na Render

1. Pred kakršnim koli združevanjem izvedite pregled kode, varnostni pregled in ločen staging. Obstoječi main se objavlja samodejno. Za staging ustvarite ločen servis in novo bazo, izklopite samodejne objave ter zunanje integracije. Nikoli ne povežite razvojne veje s produkcijskimi skrivnostmi.
2. V Render secrets nastavite DATABASE_URL za PostgreSQL in dolg naključen JWT_SECRET. Za dejanski OCR je potreben ANTHROPIC_API_KEY in preverjen CLAUDE_MODEL. Ohranite obstoječe nastavitve iz .env.example, posebej ADMIN_EMAIL, INVITE_CODE, REQUIRE_ADMIN_2FA, EMAIL_INGEST_CONFIG, MAX_PER_DAY in Minimax. Ne kopirajte produkcijskih vrednosti v test. MAX_FILES je 1–100. CONTACT_EMAIL nastavite na dejanski naslov. TRIAL_SIGNUP=1 odpre preizkuse, privzeto so zaprti. PLATFORM_TOKEN naj bo naključen z vsaj 40 znaki, brez njega je konzola zaprta. TEST_BILLING=0 zunaj testov. TEST_WEBHOOK_SECRET je samo za teste, vsaj 32 znakov. Za preglasitev cen nastavite skupaj PRICED_MODEL, INPUT_USD_MTOK, OUTPUT_USD_MTOK.
3. Zahtevana je običajna PostgreSQL vloga brez superuser ali BYPASSRLS. Preverite pravice za migracijo, lastništvo tabel in delovanje RLS tudi po vrnitvi povezave v sklad. Vzdrževalna opravila in avtentikacija uporabljajo kontekst service. RLS ni zaščita pred zlorabo privilegiranih poverilnic. Pred množično uporabo ločite migracijsko in aplikacijsko vlogo ter omejite servisni kontekst.
4. Pred prehodom ustavite pisanje in delavce, označite prejšnji commit in konfiguracijo, izdelajte Render snapshot in logično kopijo. Nastavite PGHOST, PGDATABASE, PGUSER, PGPORT in varno avtentikacijo. Z ustrezno različico pg_dump izvedite `sh scripts/backup-postgres.sh /varna/pot`. Kopijo šifrirajte zunaj servisa. Preizkusite `pg_restore --exit-on-error --no-owner --no-acl -d NOVA_PRAZNA_BAZA kopija.dump`. V servisnem kontekstu primerjajte število vseh tabel in kontrolne vsote datotek po organizacijah. Preverite obnovljene pravice in politike. Kopija vsebuje občutljive podatke.
5. Šele po odobritvi objavite odobreni commit v vzdrževalnem oknu. Zaženite eno instanco, preverite migracije, prijavo, izolacijo dveh organizacij, portal, OCR s simulacijo, PDF/XML, kvote in dnevnike. Spremljajte porabo pomnilnika, zaklepe ter čakalno vrsto. Brez uspešnih preverjanj ne odprite dostopa.
6. Povrnitev zahteva ustavitev vseh instanc, shranitev novih zapisov za nadzorovano uskladitev, obnovitev predhodne kopije v ločeno prazno bazo in vrnitev prejšnje kode s pripadajočo konfiguracijo. Stare kode ne priklopite na večorganizacijsko bazo. Pred preklopom preverite vsebino in seje. Zapisi po času kopije se brez uskladitve izgubijo.

## Odprto pred prodajo

- Potrebni so neodvisen pregled izolacije vseh poti, preverjanje e-naslovov, preprečevanje zlorab preizkusov, porazdeljene omejitve prijav, varen samopostrežni reset, rotacija skrivnosti in individualna prijava lastnika z MFA. Konzola trenutno uporablja en skupni žeton. JWT ostaja v shrambi brskalnika. Žetoni Bearer omejujejo običajni CSRF, XSS ostaja tveganje. CSP, glave, obstoječi scrypt, preverjanje podpisov in vloge niso celovit varnostni audit. Preveriti je treba tudi CSP za vse predoglede.
- Vhodne datoteke potrebujejo antivirusni pregled, strožje preverjanje strukture, omejitve celotnega HTTP telesa na posredniku in preskus velikih dokumentov. 50 MiB sprejema še ne zagotavlja uspeha pri zunanjem ponudniku. Razdelitev PDF ni avtomatska. Posebne izboljšave bančnega OCR, primerjava kakovosti slovenskih in tujih računov in potrditev eSLOG proti XSD ostajajo odprte.
- Delavec je še vedno lokalna nit na proces. Potrebni so pravično razporejanje, omejitve stalno neuspelih poskusov, uskladitev starih rezervacij po sesutju in obremenitveni testi. Ob prekinitvi med odgovorom AI in zapisom se lahko ponovi strošek ponudnika. Delovni prostor še pošilja celoten seznam. Manjkajo strežniška paginacija celotnega pogleda, preizkus več sto organizacij, celovit center obvestil in zbiranje vseh sistemskih napak. Ročno potrjevanje serije zahteva dodatni E2E preizkus.
- Pred pravim obračunom manjkajo ponudnik, poravnave, davek, vračila, pravila sorazmernih sprememb in preverjanje dejanskih prihodkov. Testni dogodki in ročne naročnine ne dokazujejo plačila. Potrebni so pravni pregled šestih osnutkov, dejanski kontakt, DPA, roki hrambe, podobdelovalci, lokacija prenosa, postopki izbrisa in preverjanje GDPR. Skladnost ni potrjena.
- Stara kopija App.tsx v korenu se ne gradi. Spremembe so v frontend/src. Testni Chromium je tekel z lokalnim začasnim skriptom. Testni podatki in skrivnosti niso v repozitoriju.

## Spremenjene datoteke
- .env.example
- POROCILO.md
- backend/archive.py
- backend/billing.py
- backend/main.py
- backend/tenancy.py
- backend/tests/test_batch_export.py
- backend/tests/test_workflow.py
- backend/tests/test_z_saas.py
- frontend/index.html
- frontend/package-lock.json
- frontend/src/App.tsx
- frontend/src/ClientPortal.tsx
- frontend/src/SaaS.tsx
- frontend/src/main.tsx
- frontend/tsconfig.json
- scripts/backup-postgres.sh

## Implementacijski commiti

- 3cccbfe Scope authenticated ORM operations and client references by organization, add trial signup and isolation tests
- 75f2f8b Meter all OCR entry points with locked monthly periods, trial plans and usage accounting
- b2257df Add opt-in signed sandbox billing, owner metadata and quota controls, recover paid jobs
- df4473b Integrate responsive trial landing, legal drafts, credit display and platform console
- 26498ce Validate bounded ZIP imports and batch kind edits, add PDF splits, sorting and batch confirmation
- 41d552e Isolate portal conversations by account and batch workspace lookups for reviewers and transfers
- 2b09e2e Enforce transaction-local PostgreSQL row policies, verify restore and price Sonnet usage
- 7c4440f Manage account access and manual plans from the metadata console
- 891ae7a Protect public trials, add organization settings, verify eSLOG and preserve serialized history

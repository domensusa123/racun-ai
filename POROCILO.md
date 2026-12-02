# Poročilo o nadgradnji Račun AI

## Pregled izvornega ZIP
- Obstoječi React/Vite, FastAPI, scrypt/JWT, PostgreSQL/SQLite, AI ekstrakcija, shranjevanje originalov v bazi, izvoz e-SLOG ter Minimax klient. Ni bilo upravljanja zaposlenih/strank, revizijske sledi ali prikaza originala. Minimax helper je bil definiran pod napačnim imenom; uspešen prenos osnutka je bil označen kot knjižen. Compose ni posredoval Minimax okoljskih spremenljivk.

## Implementirano
- `backend/main.py`: dodatni modeli ClientCompany, Assignment, Audit; aditivna migracija starih baz; vloge, deaktivacija, ponastavitev gesla in preklic sej; dodelitve strank; izolacija dostopa do računov in dokumentov; API nadzorne plošče; varno arhiviranje/obnova; ponovni OCR; shranjevanje originala tudi pri OCR napaki; revizija urejanja; ročna potrditev; prenos z rezervacijo in blokado negotovega izida; Excel/CSV izvoz.
- `backend/validation.py`: datumi, IBAN mod 97, slovenske davčne številke, neto/DDV/bruto, razčlenitev DDV in vsote postavk. Manjkajoči datumi niso ugibani. OCR prompt loči kupca/dobavitelja, datume in zahteva dodatna polja, oceno AI ter vir po strani, kadar je razviden.
- `backend/minimax.py`: popravek helperja v main, organizacija po poslovni stranki, cache valut po organizaciji, dokumentirani filtri podvojenosti, brez samodejnega retry pri POST, redakcija novih API dnevnikov, brez izmišljanja datumov.
- `frontend/src/App.tsx` in kopija `App.tsx`: nadzorna plošča z dejanskimi podatki, stranke, zaposleni, zgodovina, iskanje in filtri, original ob podatkih na širokih zaslonih, dodatna polja in urejanje vrstic, opozorila, izvoz Excel, ponovni OCR, potrditev, arhiv. Ohranjen obstoječi vizualni slog in footer.
- `docker-compose.yml`, `.env.example`, `.gitignore`, `.dockerignore`, `backend/requirements.txt`, `README.md`: konfiguracija in navodila za varno nadgradnjo. Obstoječi Dockerfile, e-SLOG modul in ostali deli ohranjeni.

## Preverjanje
- Python compileall: uspešno.
- 4 unittest testi z lokalno SQLite bazo: uspešno (migracija, validacije, dostop/odobritev/podvajanje/arhiv/Excel, OCR napaka in ponovitev). Testni dokumenti in API odgovori so sintetični, ne dejanski računi. SQLite migracija preverjena dvakrat; PostgreSQL migracija in večprocesna sočasnost nista izvedbeno testirani.
- TypeScript/JSX transpileModule: 0 sintaktičnih napak. Polnega npm/Vite builda in typechecka ni bilo mogoče izvesti, ker paketi React/Vite niso prisotni v lokalnem npm cache. Docker ni na voljo v tem okolju.
- Pravi Claude/Minimax klici, XSD validacija in test na dejanskih računih niso izvedeni. Ni bilo posega v GitHub ali strežnik.

## Odprte zahteve in pomembne omejitve
- Minimax osnutek ni knjiženje. Dejanska potrditev/knjiženje, postavke DDV in konti ter prenos izdanih računov niso implementirani. Uradni ReceivedInvoice modul ne objavlja metode potrditve; Status je readonly. Potrebna je dodatna preverjena pot (npr. podprti uvoz v Minimax) in test na ločeni organizaciji. Obstoječi e-SLOG izvoz ni potrjen proti XSD.
- Zaupanje AI je nekalibrirana samoocena, lokacija/vir je AI podatek, ni neodvisnega OCR s koordinatami. Ni garancije pravilnosti. Ponovni OCR je sinhron; čakalna vrsta, množično potrjevanje, samodejna obnovitev prekinjenega OCR, kalibracija in napredna statistika uspešnosti še manjkajo.
- Arhitektura za en servis z več strankami, ne več neodvisnih računovodskih servisov (SaaS tenantov). Stari uporabniki obdržijo račune in privzeto vlogo računovodja; administrator vidi vse račune. Stare račune je treba po pregledu dodeliti strankam. Revizijska sled beleži imena spremenjenih vrhnjih polj, ne popolne zgodovine prejšnjih vrednosti. Starih dnevnikov ne čistimo samodejno.
- Minimax uporablja skupne strežniške poverilnice; ni ločenih šifriranih povezav za posameznega uporabnika. Nadzorovana razrešitev negotovega POST/ponovna priponka potrebuje nadaljnji razvoj. Minimax partner ID in preslikave organizacije mora uporabnik preveriti.
- Aplikacija preverja magic bytes in velikost, ne izvaja antivirusnega skeniranja. JWT ostaja v localStorage, rate limit je le pomnilniški. HTTPS, šifriranje shrambe, backup/restore, omejitev velikosti HTTP zahtevka, celovit varnostni audit in GDPR niso avtomatsko zagotovljeni. Varnostnih kopij nisem izvedel na vašem strežniku. Ne uporabljajte še z realnimi občutljivimi računi.
- Izvozi zajamejo vse uporabniku dostopne račune, ne samo trenutnega filtra. Seznam in statistike brez paginacije so primerni za manjše testno okolje; za večje obsege so potrebne optimizacije. Ni obvestil, nastavitev sistema v UI ali ločenih tabel za vsako vrsto OCR polja; strukturirani podatki ostanejo v JSON.
- Izvorni prompt se v naloženi datoteki konča sredi stavka. Implementacija temelji na prejetih 10 poglavjih, ne na neznanem nadaljevanju.

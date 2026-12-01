# Račun AI

Račun (PDF/foto) → Claude → pregled/popravek/potrditev → ZIP (original + XML za Minimax).
Več uporabnikov (prijava z e-naslovom), PostgreSQL, API ključ samo na strežniku.

## Zagon (lokalno ali na strežniku z Dockerjem)
1. `cp .env.example .env` in vpiši ANTHROPIC_API_KEY, JWT_SECRET (dolg naključen niz), POSTGRES_PASSWORD.
2. `docker compose up -d --build` → aplikacija je na http://localhost:8000
3. Javno: postavi na VPS (Hetzner, DigitalOcean) ali Render/Fly.io in daj pred aplikacijo HTTPS (Caddy ali ponudnikov proxy).

## Varnost (kaj je že vgrajeno)
Ključ je le v okolju strežnika; gesla z scrypt; JWT 12 ur; preverjanje vrste datoteke (magic bytes), največ 10 MB in 10 datotek;
dnevna omejitev obdelav na uporabnika (MAX_PER_DAY); vsak uporabnik vidi samo svoje račune; Docker brez root uporabnika.
Pred javno objavo dodaj: HTTPS, omejitev hitrosti prijav (npr. na proxyju), varnostne kopije baze, pogoje uporabe/GDPR.

## Še odprto
- XML shema: `build_xml` v backend/main.py ima začasna imena elementov. Uskladi z miniMAXUvozKnjigovodstvo.xsd.
- Aplikacija še ni bila zagnana ali testirana na pravih računih.

## Javna objava (za druge uporabnike), Render.com
1. Naloži mapo na GitHub (zasebni repozitorij). `.env` NE nalagaj.
2. Na render.com: New → Blueprint → izberi repozitorij (prebere `render.yaml`).
3. Vpiši `ANTHROPIC_API_KEY` in `INVITE_CODE` (kodo daš samo uporabnikom, ki jim zaupaš; brez nje bi se lahko registriral kdorkoli in porabljal tvoj kredit).
4. Po zagonu dobiš javno HTTPS povezavo. Cene in načrte preveri na render.com (strežnik in baza sta plačljiva).
5. Alternativa: VPS (npr. Hetzner) z `docker compose` in Caddy za HTTPS.

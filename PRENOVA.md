# Račun AI: prenova delovnega prostora

- Glavna dejanja: **Naloži račun → preveri prebrane podatke in organizacijo → izvozi XML + PDF ali preglej prenos v Minimax**. Claude OCR ostaja v obstoječem toku. Datoteka `backend/eslog.py` in obstoječa oblika XML ostaneta nespremenjeni.
- **Moj profil**: prikazno ime, tema, gostota in barvni poudarek. Nastavitve se shranjujejo ločeno za vsakega prijavljenega uporabnika. Obstoječe vloge in dodelitve ostanejo v veljavi.
- Samodejna dodelitev uporablja natančno ujemanje davčne številke s strankami, ki jih uporabnik sme videti. Ob nejasnem ujemanju račun ostane za ročni pregled. Pred prenosom se davčna številka primerja tudi z organizacijo, ki jo vrne Minimax. Obstoječih računov se ne prerazporeja v ozadju.
- Izvoz vsebuje obstoječi e-SLOG XML in PDF. Pri nalaganju PDF se ohrani izvirni PDF; pri fotografiji se za paket pripravi PDF iz slike, fotografija pa ostane v aplikaciji.
- Privzeti prenos v Minimax je **osnutek prejetega računa** z obema prilogama. Za ločeno testno okolje obstaja možnost `MINIMAX_INBOX_XML_ENABLED=1`, ki pošlje XML in PDF v nabiralnik izbrane organizacije. Nabiralnik in osnutek nista končno knjiženje. Izdani računi ostanejo v izvoznem toku. Pri nejasnem rezultatu prenosa se ga ne ponovi avtomatsko.

## Preizkus pred produkcijo

1. Zaženi ločeno kopijo z ločeno bazo in izmišljenimi dokumenti, ne s produkcijskimi poverilnicami.
2. Dvema testnima uporabnikoma dodeli isto testno stranko. Naloži testni račun in preveri zaznavo stranke, prikaz pri drugem uporabniku ter izvoz. Preveri še neujemajoči in dvoumni račun.
3. V testni organizaciji Minimax preveri usklajenost davčne številke, obe prilogi in rezultat v nabiralniku ali osnutku. Šele nato se odloči za produkcijsko objavo. Pred migracijo obstoječe baze naredi preverjeno varnostno kopijo.

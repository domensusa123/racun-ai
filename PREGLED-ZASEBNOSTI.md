# Račun AI · tehnični pregled varstva podatkov

Delovni dokument za pravni pregled pred prodajo. Pregled kode ne potrjuje skladnosti. Podlaga za preverjanje je [Uredba (EU) 2016/679](https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=sl). Za vsako vrsto storitve je treba opredeliti dejanske pogodbene stranke, vloge in veljavne nacionalne predpise.

## Popis obdelav in odprte odločitve

| Sklop | Podatki in pot | Preveriti pred uporabo |
|---|---|---|
| Registracija | E-naslov, naziv, zgoščeno geslo, prijavni časi, nastavitve 2FA, poštni ponudnik za kode | Upravljavec platforme, obvestilo po čl. 13 in 14, pravna podlaga po čl. 6, pogodba s ponudnikom, izbris opuščenih računov |
| Zlorabe | HMAC identifikatorjev za omejevanje zahtev, evidenca unovčenih preizkusov | Tudi psevdonimizirani podatki so lahko osebni. Določiti rok pregleda evidenc, zakonit interes in test sorazmernosti. Kode potečejo po 15 minutah. Čiščenje potečenih zapisov se sproži ob novih zahtevah. |
| Dokumenti | Izvirnik, metapodatki, izločena polja, slike in zgodovina. Obravnava fotografij in mej PDF poteka na strežniku. Prepoznava dokumentov pošlje vsebino Anthropic. | Opredeliti vloge naročnika, računovodje in platforme, navodila, namene, morebitne posebne vrste podatkov, roke hrambe po dokumentnih razredih, zahteve za brisanje in zakonske izjeme. Brez avtomatskega knjiženja na podlagi AI. |
| Sodelovanje | Sporočila, naloge, roki, identiteta uporabnika, 30-dnevni agregati aktivnosti | Pooblastila znotraj servisa in obveščanje zaposlenih. Število akcij ne meri kakovosti dela. Presoditi potrebo po oceni učinka po čl. 35. |
| Plačila | Gostovani Stripe Checkout prejme e-naslov in metapodatke naročila. Lokalno ostanejo ID, znesek in datum računa. | Potrditi razmerje s Stripe, vračila, davke, obračunske evidence in roke. Nikoli zapisovati številke kartice v aplikacijo ali dnevnike. |
| Infrastruktura | Render, PostgreSQL, poštni ponudnik, Anthropic, morebitni Stripe, GitHub Actions pri vključenih kopijah in obstoječi Minimax | Pred uporabo evidentirati lokacijo, podobdelovalce, morebitne prenose iz EGP, podlago prenosa in dopolnilne ukrepe po čl. 44–49. Preveriti pogodbe, regionalne nastavitve in dejansko hrambo ponudnikov. |

## Kontrolni postopek

1. V javnih informacijah dopolniti polno firmo, naslov, dejanski kontakt za zasebnost, namene, podlage, prejemnike, roke, pravice, nadzorni organ ter podatke o pooblaščencu, če je potreben. Preveriti dostop do lokalne in sejne shrambe ter tehnologije tretjih ponudnikov.
2. S strankami skleniti DPA po čl. 28. Priložiti navodila obdelave, vrste podatkov in posameznikov, seznam podobdelovalcev, način ugovora spremembam, postopek revizij in izbrisa po prenehanju pogodbe.
3. Določiti odgovorno osebo za pravice po čl. 12–22, varno identifikacijo, sled zahteve, izvoz in popravek. Pred izbrisom preveriti druge osebe na dokumentu, računovodsko hrambo in kopije. Preizkusiti odziv v enem mesecu ter evidentirati morebitno dovoljeno podaljšanje.
4. Izvesti preizkus incidenta. Obdelovalec obvesti upravljavca brez nepotrebnega odlašanja. Upravljavec presodi tveganje in obveznost prijave pristojnemu organu po čl. 33, kadar je izvedljivo v 72 urah po seznanitvi, ter obveščanje posameznikov ob velikem tveganju po čl. 34.
5. Preveriti TLS, šifriranje diskov in kopij, obnovitev, ločenost ključev, izbris po poteku hrambe, omejitev dostopa servisne vloge, revizijo dostopov in preklic zaposlenih. Za produkcijo uporabiti vlogo brez BYPASSRLS. Pregledati dnevnike gostitelja in zunanjih storitev. Uvesti omejitve gostitelja ter zaščito pred okuženimi datotekami.
6. Pred javno prodajo pridobiti dokumentirano pravno mnenje in neodvisen varnostni pregled. Odprti so življenjski cikel podatkov po odpovedi, hramba identifikatorjev preizkusov, pogodbe in dejanske konfiguracije produkcije.

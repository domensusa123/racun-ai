# Račun AI – skupno delovno okolje

Popravek temelji na prejšnjem ZIP-u Račun-AI-uporabniki. Kopiraj vsebino ZIP-a v koren obstoječega projekta; ohrani .env, obstoječo podatkovno bazo in nastavitev DATABASE_URL. Pred deployem naredi varnostno kopijo baze. Migracija doda stolpec shared_access, ne briše zapisov.

Po deployu: kot administrator odpri Uporabniki. Za posameznega zaupanja vrednega sodelavca izberi »Omogoči skupni dostop« ali, če so vsi aktivni registrirani uporabniki res pooblaščeni zaposleni, »Omogoči skupni dostop vsem aktivnim sodelavcem«. Potrdi. Novi uporabniki privzeto nimajo dostopa do vseh strank; dodeli jim ga posebej. Pravice do potrjevanja in urejanja ostanejo odvisne od vloge.

Gumba Računi in Aktivnost odpreta filtrirane sezname po zaposlenem. Računi prikazujejo prvotnega nalagalca, revizijska sled pa osebo, ki je opravila dejanje. Starih nezabeleženih dogodkov ne rekonstruiramo. Revizijski prikaz prikazuje zadnjih 500 dogodkov za izbrani filter.

Podatki se ob vidnem zavihku osvežujejo vsakih 10 sekund in ob vrnitvi v zavihek; ob aktivni obdelavi se osveževanje začasno ustavi. Neshranjeni popravki se ob spremembi drugega sodelavca ne prepišejo; uporabnik mora naložiti zadnjo različico. Backend preverja revizijo pri shranjevanju. Minimax status povezave se preverja ločeno, ne ob vsakem osveževanju.

Vsi zaposleni morajo uporabljati isti Render Web Service z isto podatkovno bazo. PostgreSQL je priporočljiv; če je DATABASE_URL nenastavljen, aplikacija uporablja lokalni SQLite, ki na Renderju brez trajnega diska ni trajna shramba. Ne spreminjaj baze na slepo, ker bi se lahko prikazal prazen seznam. Najprej preveri konfiguracijo brez razkrivanja poverilnic.

Testi: 8 lokalnih backend testov (SQLite, simuliran OCR in Minimax); TypeScript/JSX sintaksa preverjena. Produkcijski PostgreSQL, celotni frontend build in dejanska namestitev na Renderju niso preverjeni.

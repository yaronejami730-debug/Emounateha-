# DÉPLOIEMENT — PORTE OBLIGATOIRE

## Contrôles obligatoires avant déploiement

> Demandé par Yarone le 29 novembre 2026. S'ajoute à toute la procédure ci-dessous (paiements, CERFA, mensuels), ne la remplace pas.
> **Un seul KO = pas de déploiement.**

### Règle n° 1 — Cover (pochette) JAMAIS coupé (BLOQUANT, PRIORITÉ ABSOLUE)
- Sur la page de chaque musique (`/musique/<slug>/`), le cover s'affiche **toujours en entier**, sur tous les téléphones.
- Son **ratio d'origine** est conservé, identique partout.
- Seule adaptation autorisée : le **réduire proportionnellement**.
- Interdit : rogner, zoomer, étirer, déformer. Donc **pas de `object-fit: cover`**, **pas de hauteur fixe**, **pas de `overflow: hidden`** sur le conteneur du cover.
- S'applique automatiquement à toute nouvelle musique (ajout d'une ligne dans `PISTES` de `public/musique/index.html`, puis `node scripts/pages-musique.js`), sans réglage au cas par cas.
- Même règle partout où le cover apparaît : « À la une », liste des titres, mini-lecteur, lecteur plein écran, aperçu de partage (`public/apercus/musique-<slug>.jpg`).

**Taille et ratio du cover relevés (29 nov 2026)** :
| Fichier | Taille | Ratio |
|---|---|---|
| `public/musique/yud-tet-kislev.jpg` | 1000 × 1000 px | 1:1 |
| `public/musique/oufaratsta.jpg` | 1200 × 1200 px | 1:1 |
| `public/apercus/musique-<slug>.jpg`, `public/apercus/musique.jpg` (partage WhatsApp/Facebook) | 1200 × 1200 px | 1:1 |

Tous les covers sont **carrés (1:1)**. Le code n'impose pourtant aucun ratio : un cover d'un autre format (portrait, paysage) s'affiche lui aussi en entier (contrôle automatique avec des covers d'essai 3:4 et 16:9).

Affichage (dans `public/musique/index.html`, copié dans chaque page de titre) :
- À la une : largeur de la colonne (≤ 394 px sur téléphone, 440 px sur ordinateur), hauteur automatique.
- Liste des titres : tient dans 54 × 54 px ; mini-lecteur : tient dans 44 × 44 px (`max-width`/`max-height`, ratio conservé).
- Lecteur plein écran : largeur de l'écran moins 48 px, réduit si l'écran est trop bas pour que les boutons restent visibles.

### Règle n° 2 — Responsive sur tout le site
- Même mise en page et même hiérarchie sur tous les téléphones, simplement adaptées à la taille de l'écran.
- **Aucun débordement horizontal**, aucun texte, bouton ou image coupé.

### Procédure de vérification (à chaque déploiement qui touche `public/`)
```bash
cd /Users/yarone/Emounateha
node scripts/verifier-affichage-telephones.js --gamme toutes --sortie /tmp/affichage-telephones
```
- Le script sert `public/` par un serveur statique **jetable** (jamais `server.js` : base de production ; `/api/*` répond 404).
- Il teste **toutes les pages du site** (tous les `public/**/index.html`) et **la page de chaque musique**, plus : lecteur ouvert depuis la liste, covers d'essai portrait 3:4 et paysage 16:9.
- Une quarantaine de modèles, aux dimensions réelles d'écran, en portrait, par gamme (`--gamme iphone|samsung|pixel|huawei|xiaomi`) :
  - **iPhone** : SE 1re gén., SE 2/3, 8 Plus, X/XS/11 Pro, XR/11, XS Max/11 Pro Max, 12/13 mini, 12/13/14, 14 Pro/15/16, 14/15/16 Plus, 15 Pro Max, 16 Pro, 16/17 Pro Max ;
  - **Samsung** : Galaxy S8/S9, S20/S21, S22/S23/S24, S23/S24 Ultra, S25 Ultra, A12/A13, A34/A35, A54/A55, Z Fold 5 fermé et ouvert, Z Flip 5/6 ;
  - **Google Pixel** : 3, 4a/5, 6/6a/7, 7 Pro, 8, 8 Pro/9 Pro XL, 9/9 Pro, Fold fermé ;
  - **Huawei / Honor** : P30/P30 Pro, P40, Mate 20 Pro, Nova 9, Honor 50/70/90, Honor X8, Magic 5 Pro ;
  - **Xiaomi / Oppo / OnePlus** : Redmi Note 10/11, Redmi Note 12/13, Xiaomi 13/14, Poco X5/X6, Oppo A57/A78, Find X5, OnePlus 9/Nord 2, OnePlus 11/12.
- Chaque écran est contrôlé à deux hauteurs sur le même chargement : hauteur utile du navigateur (barres d'adresse et de navigation visibles), puis écran entier. Les modèles qui ont exactement le même écran (largeur, hauteur, système) sont contrôlés une seule fois : le résultat vaut pour chacun.
- Contrôles automatiques : cover entièrement visible (non rogné par un conteneur ni par l'écran), pas d'`object-fit: cover`, ratio affiché = ratio d'origine (± 1,5 %), page pas plus large que l'écran, aucun texte/bouton/image coupé ou sorti de l'écran, tous les boutons du lecteur plein écran visibles.
- **Quand l'affichage d'une page a été modifié** (mise en page, images, pochettes) : avant de committer, lancer le contrôle avec `--captures toutes` et **regarder les captures** des pages modifiées (au minimum sur le plus petit et sur un grand téléphone, et toujours la page musique et le lecteur ouvert) : un défaut visible que le script n'a pas vu est aussi un KO. Dans la porte, seules les pages KO sont capturées (`--captures ko`), pour tenir les 10 minutes.
- Résultat : tableau OK / KO par modèle et par page (`resultats.json` dans le dossier de sortie). Le script sort avec le code 1 au moindre KO.
- **Un seul KO = pas de déploiement.** On corrige, on relance la gamme concernée, jusqu'à zéro KO.
- Options : `--paralleles N` (navigateurs en même temps, 6 par défaut : ≈ 2 min 30 pour tous les modèles), `--captures toutes|ko|non` (toutes les captures, seulement les pages KO, aucune), `--modele "<nom>"` et `--page /chemin/` (relance rapide après une correction).
- Sont aussi des KO : une image cassée (fichier introuvable), un bouton ou un texte caché en bas de page par un élément fixe (pastille de langue…), une page musique où aucune pochette n'a pu être contrôlée.
- Ce contrôle est **lancé automatiquement par la porte** (`scripts/verifier-avant-deploiement.js`) : chaque page, chaque téléphone, à chaque déploiement.

### Règle n° 3 — L'argent et les reçus, vérifiés À CHAQUE déploiement (Yarone, 29 nov 2026)
Tout est lancé par la porte ; un seul échec = pas de déploiement.
- **Dons particuliers et professionnels** conformes (Cerfa 11580 / art. 200 CGI ; Cerfa 16216 / art. 238 bis CGI ; numéraire, mode de versement) : `tous-les-dons.js`, `moyens.js`, `recu-a-la-demande.js`.
- **Règles d'argent figées** (`regles-argent.js`) — elles ne bougent jamais sans l'accord écrit de Yarone :
  - dons généraux : **7 %** du net pour le prestataire ;
  - cagnottes : **88 %** du don entier à la personne ; le reste, après frais Stripe, moitié prestataire / moitié association (100 € → 88 € / 5,25 € / 5,25 €) ;
  - commission encaissée **automatiquement** par carte après l'arrivée du virement Stripe ; **relevé chaque semaine** (lundi → dimanche) ;
  - virements du compte du prestataire **dès que le solde est disponible**, sauf **30 %** de réserve URSSAF, virée le dernier jour du mois (« URSSAF mm/aaaa »).
  - À vérifier aussi à la main : aucune variable `COMMISSION_TAUX`, `COMMISSION_TAUX_BESOIN` ou `COMMISSION_RESERVE` ne doit exister sur Vercel (elles remplaceraient les valeurs du code) : `vercel env ls` sur les deux projets.
- **Donateur hors de France** (`hors-france.js`, et de vrais dons de test dans `tous-les-dons.js` et `boutons-pages.js`) — règle de Yarone du 1er déc 2026 : domicilié hors de France (l'outre-mer compte comme la France) → **ATTESTATION DE PAIEMENT, jamais de reçu fiscal**.
  - C'est le donateur qui le dit : adresse choisie dans les suggestions de la Base Adresse Nationale = France (reçu fiscal, aucune question) ; adresse tapée à la main → « Votre adresse est-elle en France ? Oui / Non ». Oui = reçu fiscal (code postal à 5 chiffres exigé) ; Non = attestation.
  - L'attestation (`templates/attestation.html`) dit « Ce document n'est pas un reçu fiscal », sans numéro Cerfa ni article du CGI ; elle a sa **propre numérotation** (`ATT2026/00001`), la suite des reçus fiscaux n'est jamais touchée. Le mail dit « attestation de paiement », jamais « reçu fiscal », dans la langue du donateur.
  - Don professionnel (SIREN) : toujours le reçu fiscal. Sans réponse (anciens dons, reçus du CRM) : reçu fiscal. Don mensuel : la réponse est gardée dans Stripe (`en_france`) et vaut pour chaque mensualité.
- **Veille Légifrance** (`scripts/veille-legifrance.js`, API officielle PISTE) : compare le texte en vigueur des articles 200, 238 bis, 1740 A, 222 bis du CGI et L14 A du LPF à la référence `scripts/legifrance-reference.json`.
  - Changement détecté → **e-mail d'alerte à l'association** (« le système a détecté un changement sur la génération des CERFA »), le déploiement continue (décision de Yarone). Après lecture : `node scripts/veille-legifrance.js --accepter`, puis commit.
  - Identifiants PISTE **absents** → veille **non faite**, affichée en **avertissement** par la porte, sans la fermer. Décision de Yarone du 29 nov 2026 (« pousse sans Légifrance cette fois »), valable tant que le compte PISTE n'existe pas. L'avertissement doit être répété à Yarone dans le rapport de chaque déploiement, jusqu'à ce que les identifiants (`PISTE_CLIENT_ID`, `PISTE_CLIENT_SECRET` dans `local-stripe-test/.env`) soient en place.
  - Identifiants présents mais contrôle impossible (PISTE refuse, API injoignable, article introuvable) → **porte fermée**.

### Règle n° 4 — Tout doit être rapide (Yarone, 29 nov 2026)
Chaque page, et la page qui s'ouvre quand on appuie sur un bouton (dont la page de don), doit arriver vite sur un téléphone moyen en 4G.
Contrôle automatique lancé par la porte : `node scripts/verifier-rapidite.js` (téléphone moyen, processeur ×4, 4G 80 ms / 9 Mbit/s). Un seuil dépassé = KO = pas de déploiement :
- 1er affichage ≤ 1,8 s ; page complète ≤ 3,5 s ; poids ≤ 1,5 Mo (hors son/vidéo) ; processeur bloqué ≤ 300 ms ;
- aucune image de plus de 100 Ko affichée 4 fois plus petite que son fichier → faire sa version légère : `python3 scripts/images-web.py` (logos, colis, vignettes des fêtes, pochettes : `<titre>-web.webp` et `<titre>-vignette.webp`). Les fichiers d'origine restent pour les reçus, les mails et les aperçus de partage.
- Les liens vers la page de don ont `<link rel="preconnect" href="https://don.emounateha.fr">` (connexion préparée avant le clic).

### Règle n° 5 — Le déploiement dure 10 minutes au maximum (Yarone, 29 nov 2026)
De « je lance la porte » à « le site en ligne est contrôlé » : **10 minutes au plus**. Répartition visée : porte ≈ 5 min, déploiement des deux projets ≈ 2 min, contrôle du site en ligne ≈ 1 à 2 min.
- La porte lance tout **en même temps** : les tests de paiement entre eux (deux tests qui utilisent le même port local passent l'un après l'autre), le contrôle des téléphones à côté, puis la rapidité, machine au calme. Mesuré le 29 nov 2026 : 4 min 07 s pour 661 contrôles.
- Téléphones : les modèles qui ont **exactement le même écran** (largeur, hauteur, système) sont contrôlés une seule fois, le résultat vaut pour chacun (47 modèles = 31 écrans différents). Chaque page est chargée une fois et contrôlée aux deux hauteurs (hauteur utile, puis écran entier).
- **Interdit de gagner du temps en retirant ou en allégeant un contrôle.** Si la porte dépasse 6 minutes, on cherche ce qui a ralenti (`--serie` relance tout l'un après l'autre pour repérer un test instable) et on prévient Yarone.
- Les deux déploiements Vercel (site et dons) se lancent en même temps.

### Règle n° 6 — Les mêmes polices partout (Yarone, 29 nov 2026)
- **Français** : toujours la police du mot « Émounatéha » en français sur l'accueil (aujourd'hui **Cinzel**, déclarée dans le site sous le nom `EmouFr`, fichier `/polices/cinzel-latin*.woff2`).
- **Hébreu** : toujours la police de « אמונתך » sur l'accueil (aujourd'hui **Frank Ruhl Libre**, nom `EmouHe`, fichier `/polices/frankruhl-hebrew.woff2`).
- Sur **chaque page du site, la page de don et l'espace donateur**, textes chargés compris (Houmach, Rachi, Tanya…).
- Seules exceptions : chiffres, €, %, @, adresses e-mail, sites et téléphones (police Inter : la police française n'a pas de chiffres) ; symboles (→, ♥, ✉) et emojis.
- Dans le CSS, ne jamais écrire `font-family: 'Cinzel'` ou `'Frank Ruhl Libre'` seuls : ces noms n'existent pas sur le site, le navigateur prend alors Georgia ou Times. Toujours `'EmouFr','EmouHe','Inter',…`.
- Contrôle automatique lancé par la porte : `node scripts/verifier-polices.js`. Il relève la police de l'accueil, puis demande à Chrome la police **réellement affichée** pour chaque texte de chaque page. La page Torah reçoit un Houmach d'essai avec Rachi pour contrôler aussi ces textes. Un seul texte dans une autre police = KO = pas de déploiement.
- Le CRM (back-office) n'est pas concerné.
- **Attention au JavaScript** : quand le style est écrit dans un texte JavaScript entre apostrophes, écrire les noms de police sans apostrophes (`EmouFr,EmouHe,Inter,Georgia,serif`). Le 29 nov 2026, des apostrophes ajoutées ont cassé 6 scripts : la porte l'a bloqué. Depuis, elle vérifie la **syntaxe de tout le JavaScript** (`node scripts/verifier-syntaxe.js`), et le contrôle des téléphones met KO toute page qui a une **erreur JavaScript**.

### Règle n° 7 — Les horaires de Chabbat = l'ENTRÉE de Chabbat, toujours (Yarone, 4 déc 2026)
- L'heure d'allumage affichée (page Horaires, accueil, application) et envoyée (mail Chabbat) est **la ligne « Allumage des bougies » de l'entrée de Chabbat** du flux fr.chabad.org. Jamais une autre ligne qui contient aussi « allumage » ou « bougies ».
- Panne du 4 déc 2026 : veille de Hanouka, Chabad a ajouté « Plag Hamin'ha | Allumage des bougies de 'Hanouka au plus tôt » (16 h 07) avant « Allumage des bougies » (16 h 37) ; le site prenait la première ligne et affichait **16 h 07**. Yarone : « une erreur qui ne doit plus jamais arriver ».
- Quand Chabbat tombe pendant une fête, l'heure affichée reste **celle de Chabbat**. Un allumage particulier (Nerot de 'Hanouka…) va sur **une ligne à part** du mail (« Nerot de 'Hanouka » : vendredi avant l'allumage de Chabbat, samedi après la sortie, en semaine dès le coucher du soleil), jamais à la place de l'heure de Chabbat.
- Règle du code : une ligne qui contient « Plag » ou « au plus tôt » n'est jamais l'allumage. Interdit de revenir à « première ligne qui contient Allumage ».
- Contrôle automatique lancé par la porte : `local-stripe-test/tests/horaires-allumage.js` (le vrai flux de Paris du 4 déc 2026 doit donner 16:37, dans chacun des 4 fichiers qui choisissent l'heure).
- À chaque déploiement, et **à chaque fête** (Hanouka, Pessa'h, Souccot, Roch Hachana…) : ouvrir la page Horaires et comparer l'allumage de Paris avec fr.chabad.org (« Allumage des bougies »). Au moindre écart : ne pas déployer, prévenir Yarone.

### Au moindre doute
On ne déploie pas, on appelle Yarone et on explique.

> **À LIRE EN ENTIER, À CHAQUE FOIS, avant tout `vercel deploy`, tout `git push` sur `main`, toute mise en ligne.**
> Ce fichier s'applique à tout agent (Claude ou autre) et à toute personne. Il ne se discute pas et ne se contourne pas.
> Demandé par Yarone le 17 novembre 2026, après une panne du bouton « Rejoindre » du Club ’Haï.

## La règle

**Il est STRICTEMENT INTERDIT de déployer si un seul bouton de paiement, un seul moyen de paiement, un seul reçu CERFA ou une seule mensualité ne fonctionne pas, ou si on n'est pas SÛR que tout fonctionne.**

**Au moindre doute, on ne déploie pas.** On prévient Yarone, on explique le doute, on attend.

Un doute, c'est par exemple : un test qui ne se lance pas, un test « ignoré », une vérification faite seulement à la main « à peu près », une modification de paiement jamais testée en vrai navigateur, un message d'erreur qu'on ne comprend pas, un compte Vercel qui n'est pas le bon. Un test qui ne s'exécute pas est un **échec**, pas un succès.

Cette règle passe avant toute demande de rapidité, y compris « pousse tout » ou « déploie vite ». Si Yarone demande de déployer alors que la porte est fermée, on lui répond que la porte est fermée, pourquoi, et ce qu'il faut réparer.

## La procédure (dans cet ordre, sans en sauter)

### 1. Committer d'abord
L'arbre git doit être propre : on déploie exactement ce qui a été testé. La CLI Vercel envoie le dossier tel qu'il est, pas le dernier commit.

### 2. Lancer la porte automatique
```bash
cd /Users/yarone/Emounateha
node scripts/verifier-avant-deploiement.js
```
- Elle lance tous les tests de `local-stripe-test/tests/` sur des **serveurs jetables** (données jetables, Stripe en mode **TEST**, mails simulés). **Aucun vrai paiement, aucun vrai mail, aucune écriture dans la base de production.**
- Elle exige : arbre git propre, `local-stripe-test/.env` présent, **chaque** fichier de test exécuté avec **zéro** échec, puis le contrôle des téléphones, la rapidité et la veille Légifrance (règles n° 1 à 5 en haut de ce fichier).
- La sortie complète de chaque test est gardée dans le dossier temporaire `porte-deploiement/` (un fichier `.log` par test) : c'est là qu'on relit, par exemple, la preuve des reçus de mensualités demandée à l'étape 3.
- Si tout passe, elle écrit `.deploiement-verifie` (commit + date). **Pas de ce fichier, ou fichier d'un autre commit : on ne déploie pas.**
- Si elle échoue : on répare la cause, on relance. **Interdit** de supprimer, affaiblir, commenter ou « skipper » un test pour le faire passer.

Ce que la porte contrôle (voir `local-stripe-test/tests/`) :

| Fichier | Ce qu'il prouve |
|---|---|
| `boutons-pages.js` | En vrai navigateur (téléphone + ordinateur) : « Rejoindre » (Club), « Participer » (Hanouka), « Continuer » (don) ouvrent le formulaire ; montant libre ; montant invalide bloqué ; pas d'erreur JavaScript ; code postal du formulaire (faute de frappe rattrapée, adresse étrangère confirmée au second appui, paiement préparé) ; **relevé de tous les boutons et champs** comparé à la référence |
| `moyens.js` | Carte, PayPal, Klarna, prélèvement SEPA, en don ponctuel **et** mensuel ; SEPA : reçu seulement après versement ; **mensualités suivantes** (événement Stripe `invoice.paid` / `subscription_cycle` rejoué et signé) : chaque prélèvement crée son propre reçu et son mail, sans doublon |
| `campagnes.js` | Club (18 €/26 € par mois, abonnement actif, sans date de fin) et Hanouka : montant et fréquence imposés par le serveur ; compteur |
| `tous-les-dons.js` | Tous les types de dons (particulier, entreprise, affectations, mensuel…), reçus créés |
| `recu-a-la-demande.js` | Un reçu CERFA redemandé ressort identique (contenu et image), y compris après correction |
| `echecs.js` | Mensualité refusée par la banque : traitement et e-mails |
| `commission-*.js`, `virements.js` | Commission de 7 % et e-mails de virement |
| `cagnottes-calcul.js` | Calcul des mini-cagnottes |
| `rattrapage.js` | **Filet PayPal / Klarna** : un paiement payé dont le donateur n'est jamais revenu sur le site (et sans webhook) reçoit quand même son reçu, son e-mail et sa place dans le compteur, sans doublon ; un don abandonné n'a pas de reçu |
| `pixel-meta.js` | **Pixel Meta (3623623251140424)** : chargé seulement avec l'accord (em_ok=2), jamais avant / après refus / en local ; bandeau pour les visiteurs `fbclid` ; retrait de l'accord ; CSP du serveur de dons ; événement « Donate » une seule fois par don (montant + devise + identifiant du paiement, rien d'autre) branché sur Apple/Google Pay, carte et retour PayPal/Klarna. Le test coupe toute requête vers Meta : il n'envoie jamais de faux événement à ta campagne |
| `rachi-francais.js` | **Rachi en français** (page Torah) : traductions faites à l'avance depuis l'hébreu et livrées avec le site (`contenu/rachi-fr/<Livre>.json`, lues par `rachi-fr.js`) — il n'existe aucune traduction française de Rachi gratuite et libre de droits ; aucun service payant, aucun appel extérieur. Affiché sous l'hébreu de Rachi, police du site, petit et discret ; un verset dont le nombre de commentaires ne correspond pas à l'hébreu n'affiche rien (jamais de décalage). Les 5 carrés des études sont côte à côte sur une ligne, téléphone compris |
| `abby-factures.js` (règles du 1er déc 2026) | **Facture Abby irréprochable** : un mois civil au plus, émise après la fin de période (dernier jour du mois : le soir), en-tête « prestation technique, aucun fonds détenu », deux lignes avec taux ET base, carte bancaire seule, « payée » seulement si débits = total au centime (sinon bloquée + alerte), jamais de remise (avoir + remboursement), cite les `pi_…` jamais les factures Stripe. Régularisation de novembre : aperçu, puis remboursement + facture seulement après l'avoir fait dans Abby avec l'accord de Yarone |
| `commission-encaissement.js` | **Commission = simple paiement par carte, JAMAIS de facture Stripe** (Yarone, 1er déc 2026 : une seule facture, celle d'Abby). Le test échoue si une facture ou une ligne de facture Stripe est créée ; un paiement par virement (jamais deux), refus de carte = nouvel essai sur le même paiement, montant au centime |
| `abby-factures.js` | **Factures Abby de la commission** (YJ SOLUTION → Émounatéha, `local-stripe-test/abby.js`) : UNE facture par semaine (lundi → dimanche), jamais deux, aucune pour une semaine sans encaissement ; régularisation unique du 13 au 29/11/2026 ; deux lignes (« commission sur les dons » 7 % HT, « commission sur les cagnottes Besoins » selon les CGV, sans pourcentage) + déduction du trop-perçu ; total au centime = commissions réellement prélevées (sinon rien n'est créé) ; sans TVA (« TVA non applicable »), pénalités de retard, indemnité de 40 €. Verrous : `ABBY_API_KEY` et `ABBY_FACTURES` = `brouillon` (défaut : préparée dans Abby, rien d'envoyé) ou `envoi` (finalisée, marquée payée par carte, envoyée par Abby à l'association) — `envoi` activé le 30/11/2026 avec l'accord de Yarone (variables `ABBY_API_KEY` et `ABBY_FACTURES=envoi` sur le projet `emounateha-don`). Mention TVA : réglage Abby `not_subject` = « TVA non applicable, art. 293 B du CGI » (vérifié sur le PDF). Ce qui est facturé est noté sur les prélèvements Stripe (pas de verrou sur la base des dons). Abby et Stripe simulés |
| `conjoint.js` (règle du 1er déc 2026) | **Reçu au nom de qui ?** Seulement la personne qui donne, son **conjoint** (mariage, PACS) ou sa société ; jamais un ami, un enfant, un parent. Un seul conjoint par compte, case « mon conjoint » obligatoire ; un ancien « proche » non confirmé est refusé avant tout paiement ; le reçu reste dans le compte de celui qui a donné : **plus aucun lien entre comptes** |
| `connexion-code.js` (règle du 1er déc 2026) | **Connexion par code** : la personne choisit e-mail ou SMS (Brevo, expéditeur « Emounateha ») ; SMS seulement vers un numéro déjà enregistré sur le compte ; sans numéro ou SMS impossible → e-mail ; le code ouvre le compte |
| `versements-cagnottes.js` | **Versements des cagnottes** (CRM, lecture du code seulement : le serveur du site travaille sur la base de production) : référence facultative EMOV<année>-<n°> créée quand on note le versement, avant le virement ; e-mail du bénéficiaire facultatif |
| `horaires-allumage.js` (règle n° 7, 4 déc 2026) | **Horaires de Chabbat** : l'allumage pris dans le flux Chabad est toujours l'entrée de Chabbat (« Allumage des bougies »), jamais la ligne « Plag Hamin'ha / allumage de 'Hanouka au plus tôt » ; vrai flux de Paris du 4 déc 2026 → 16:37 dans le site, l'accueil, le mail Chabbat et l'application |
| `pages-site.js` | Boutons de l'accueil (« Club ’Haï ») et de la page des colis (« Là où il y en a le plus besoin ») : présents, visibles, en or brillant (couleur du logo hébreu), sans animation, bons liens |

#### Tous les parcours d'argent doivent être couverts — rien n'est « hors champ »
| Parcours | Où | Couvert par |
|---|---|---|
| Don général (ponctuel et mensuel, particulier et professionnel, toutes les affectations : colis, toit, vêtements, réinsertion, soutien…) | `don.emounateha.fr`, `/don-cerfa/` | `tous-les-dons.js`, `boutons-pages.js` |
| **Club ’Haï** (18 €, 26 €, montant libre, par mois ; compteur par tranches de 18 €, 10 membres au plus par don) | `clubhai.emounateha.fr`, `/campagne/club` | `campagnes.js`, `boutons-pages.js` |
| **Hanouka** (18 € ponctuel) et autres fêtes | `/campagne/hanouka` | `campagnes.js`, `boutons-pages.js` |
| Mini-cagnottes « besoin » | `/besoin/<slug>` | `cagnottes-calcul.js` (calcul) — page à vérifier à la main si on la modifie |
| Moyens de paiement : **carte** (dont Apple Pay / Google Pay), **PayPal**, **Klarna**, **prélèvement SEPA** | tous les formulaires | `moyens.js` (ponctuel **et** mensuel) |
| **Dons PayPal / Klarna jamais finalisés** : passage de rattrapage toutes les 15 min (`/api/rattrapage`, cron de `local-stripe-test/vercel.json`) | serveur | `rattrapage.js` ; vérifier à la main dans les journaux Vercel de `emounateha-don` que le passage tourne (« [rattrapage] ») |
| Dons en espèces, chèque ou virement (reçu manuel) | formulaire, option « Générer le reçu » | `tous-les-dons.js` |
| **Envoi du reçu CERFA par e-mail**, PDF joint, et reçu redemandé identique | après chaque don | `tous-les-dons.js`, `recu-a-la-demande.js` (mails simulés : on vérifie le contenu et la pièce jointe) |
| **Chaque mensualité** = un nouveau reçu envoyé | webhook `invoice.paid` | `moyens.js`, `campagnes.js`, `echecs.js` (mensualité refusée) |
| Espace donateur : code à 6 chiffres par e-mail et SMS, arrêt du don mensuel | `/espace` | `tous-les-dons.js` — SMS à vérifier à la main si on touche `accounts.js` / `mailer.js` |
| Commission de 7 % du prestataire (tous moyens de paiement : calculée sur le solde Stripe, net des frais) | serveur | `commission-*.js`, `virements.js` |

**Si on crée un nouveau parcours de paiement** (nouvelle campagne, nouveau moyen, nouvelle page de don), il est interdit de déployer tant qu'il n'a pas **son** test dans `local-stripe-test/tests/` ET sa page dans le relevé des boutons.

#### Règle du bouton qui change
`boutons-pages.js` compare, pour chaque page de paiement, la liste de **tous** les boutons et champs (texte, nom, présence) à `local-stripe-test/tests/boutons-reference.json`.
**Un bouton ajouté, retiré, renommé, déplacé ou dont la page change = DOUTE = la porte se ferme.** Il faut alors : (1) tester à la main le clic du bouton concerné, sur téléphone et ordinateur ; (2) montrer le changement à Yarone et obtenir son accord ; (3) seulement ensuite `node local-stripe-test/tests/boutons-pages.js --maj`, dans un commit séparé « Relevé des boutons : … » . Jamais de `--maj` pour « faire passer » un test sans avoir compris pourquoi le relevé a changé.

### 3. Contrôles que les tests ne peuvent pas faire seuls (à faire à chaque fois qu'on touche au paiement)
Si la modification touche l'un de ces fichiers : `local-stripe-test/public/index.html`, `local-stripe-test/server.js`, `accounts.js`, `mailer.js`, `store.js`, `vault.js`, `local-stripe-test/vercel.json`, `middleware.js`, `vercel.json`, ou la page d'un Club/campagne — alors **en plus** de la porte :

1. **Reçus CERFA** : un don ponctuel de test produit un reçu (numéro, PDF). Un don mensuel produit **un reçu à chaque mensualité** (événement Stripe `invoice.paid`, motif `subscription_cycle`, traité par `fabriquer()` dans `server.js`). Le test `moyens.js`/`campagnes.js` doit le prouver — relire sa sortie, pas seulement « vert ».
2. **Dons mensuels** : l'abonnement créé est actif, au bon montant, **sans date de fin**, et le donateur peut l'arrêter depuis son espace.
3. **Webhook Stripe réel** (non testable hors ligne) : dans le tableau de bord Stripe **du projet** (pas le compte personnel de Yarone), le point d'entrée du webhook existe et écoute au minimum `payment_intent.succeeded`, `payment_intent.payment_failed`, `invoice.paid`. Si un doute : on ne déploie pas, on demande à Yarone de vérifier.
4. **Clés** : on ne change jamais les clés (`STRIPE_*`, `DATABASE_URL`, `DATA_KEY`) sans accord explicite de Yarone. Mode test/réel : ne jamais le basculer sans accord. Numérotation des reçus : série réelle `A2026/…` en production, série `TEST-…` seulement en test (`NUM_PREFIX`) — ne jamais les mélanger.
5. **Pixel Meta** : on ne fait JAMAIS de vrai don ni d'essai qui enverrait des événements à la vraie campagne. Pour vérifier la réception côté Meta, Yarone ouvre le Gestionnaire d'événements → « Tester les événements », accepte le bandeau sur le vrai site (`?fbclid=essai`) et voit PageView ; l'événement « Donate » se vérifie sur le premier vrai don. Si le pixel ou son texte de consentement change : relire `consentement.js` et `/confidentialite/`, et ne jamais charger le pixel sans em_ok=2.
6. **Connexion donateur** : le code à 6 chiffres part par e-mail **et** par SMS (`accounts.js`).

### 4. Déployer (seulement si 1, 2 et 3 sont verts)
- Vérifier le compte : `vercel whoami` doit afficher `emounateha770-1135`. Sinon : **stop**, demander à Yarone de se reconnecter (`vercel login`).
- Site : `vercel deploy --prod --yes --scope emounateha` (depuis la racine du dépôt).
- Dons et Club ’Haï (projet `emounateha-don`, racine `local-stripe-test`) :
  `VERCEL_ORG_ID=team_DLgzh4RgtfmyUGYGd6cY1UHL VERCEL_PROJECT_ID=prj_gixnHFI6kbrHWNcQjwuD9JZSKXm1 vercel deploy --prod --yes`
- Un `git push` sur `main` peut aussi déclencher un déploiement : **la porte s'applique avant le push**.
- Ne jamais lancer `server.js` de la racine en local : il travaille sur la base de production (voir la note du projet).

### 5. Contrôle immédiat du site EN LIGNE
```bash
node scripts/verifier-apres-deploiement.js
```
Il ouvre les vraies pages (Club ’Haï, page de dons, site), clique sur les boutons, vérifie que le formulaire s'ouvre, que Stripe est configuré, que le webhook répond. Il ne paie rien.
Si le premier passage échoue (le déploiement finit parfois de se propager), il refait de lui-même **un seul** second passage complet 30 secondes plus tard. Deux passages en échec = site cassé.
**S'il échoue : retour arrière IMMÉDIAT** (ci-dessous), puis on prévient Yarone.

### 6. Rapport honnête à Yarone
Dire précisément : ce qui a été testé, ce qui a passé, ce qui n'a **pas** pu être testé (ex. prochain prélèvement mensuel réel). Ne jamais écrire « tout marche » sans les résultats des étapes 2 et 5.

## Retour arrière
1. `vercel ls --scope emounateha` : repérer le dernier déploiement qui marchait.
2. `vercel rollback <url-du-déploiement> --scope emounateha` (pour `emounateha-don`, mêmes variables `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` que ci-dessus).
3. Relancer `node scripts/verifier-apres-deploiement.js`.
4. Prévenir Yarone, corriger, et rejouer toute la procédure depuis l'étape 1.

## Si on ajoute ou modifie un moyen de paiement, un reçu, une mensualité
Le même commit **doit** contenir le test correspondant dans `local-stripe-test/tests/` (qui affiche des lignes `ok` / `ECHEC`, sort avec le code 1 en cas d'échec, tourne sur serveur jeté, sans vrai paiement). Sans test, la fonctionnalité n'est pas déployable.

## Interdits absolus
- Déployer ou pousser sur `main` avec la porte fermée, ou sans laissez-passer du commit courant.
- Supprimer, affaiblir, renommer ou ignorer un test pour passer la porte.
- Utiliser de vrais paiements, de vraies cartes, de vraies clés « live », ou le compte Stripe personnel de Yarone pour tester.
- Envoyer de vrais e-mails/SMS de test à de vrais donateurs.
- Faire tourner le serveur de la racine en local (base de production).
- Dire « c'est bon » sans preuve.

## Journal des pannes (pour ne pas recommencer)
- **4 déc 2026** : page Horaires (et mail Chabbat) à **16 h 07** au lieu de **16 h 37** pour l'entrée de Chabbat à Paris. Cause : veille de Hanouka, le flux Chabad avait une ligne « Plag Hamin'ha | Allumage des bougies de 'Hanouka au plus tôt » avant « Allumage des bougies », et le code prenait la première ligne contenant « Allumage ». Réparé dans les 4 fichiers ; règle n° 7 ; test `horaires-allumage.js` dans la porte.
- **17 nov 2026** : le bouton « Rejoindre pour 18 € par mois » du Club ne faisait rien (le formulaire de don restait caché). Cause : en ajoutant le champ « Autre montant », 5 lignes voisines ont été supprimées par erreur (passage page d'accueil → formulaire, couleur de la barre, case « Afficher mon nom »). Les tests ne cliquaient pas sur le bouton. Réparé le jour même ; `tests/boutons-pages.js` et `scripts/verifier-apres-deploiement.js` ajoutés pour que cela ne se reproduise plus.

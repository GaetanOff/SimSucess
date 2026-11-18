# SimSuccess — simulateur de succession (droit français)

Site vitrine et espace client, 100 % côté client. Le simulateur (dans l’espace client) calcule la
dévolution civile puis les droits de succession de chaque bénéficiaire, avec un détail pas à pas
qui cite les articles du Code civil et du CGI. Il compare les options du conjoint survivant en chiffrant
aussi le second décès, quand le conjoint transmet à son tour ses biens aux enfants communs.

> **Simulation indicative, ne remplace pas l’avis d’un notaire.**

## Lancer

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests Vitest
npm run lint       # analyse statique (oxlint)
npm run build      # vérification TypeScript, build de production et pré-génération des pages publiques
```

L’intégration continue (`.github/workflows/ci.yml`) exécute le typage, le lint, les tests et le build à chaque push sur `main` et sur chaque pull request.

## Plan du site

| Zone | Routes |
|---|---|
| Vitrine | `/`, `/fonctionnalites`, `/guide`, `/guide/:fiche`, `/faq`, `/contact` |
| Légal | `/mentions-legales`, `/confidentialite`, `/avertissement`, `/conditions-utilisation` |
| Accès | `/espace/connexion`, `/espace/inscription` (+ compte de démonstration) |
| Espace client (protégé) | `/espace` (dossiers), `/espace/dossiers/:id` (simulateur), `/espace/comparer?a=…&b=…`, `/espace/profil` |

Les pages publiques (vitrine, guide, pages légales) sont pré-générées en HTML au build
(`scripts/prerendre.mjs`) puis hydratées dans le navigateur ; `SITE_URL=https://… npm run build` génère
aussi `sitemap.xml`. Les autres routes (espace client) sont rendues côté navigateur : l’hébergeur doit
renvoyer `app.html` pour toute route sans fichier (règle « SPA fallback », fournie pour Netlify dans
`public/_redirects`).

## Architecture

```
src/services/                accès aux données, derrière des interfaces (sans React)
  auth.ts                    ServiceAuth + implémentation locale (PBKDF2, localStorage)
  dossiers.ts                DepotDossiers + implémentation locale
  format.ts                  export / import de dossiers, lecture défensive d'une situation
                             et des hypothèses du second décès
  stockage.ts                localStorage protégé, repli mémoire
src/ui/
  marque.ts                  nom, coordonnées, mentions légales (valeurs [à compléter])
  site/                      vitrine : pages, guide (barèmes lus depuis le moteur)
  espace/                    session, accès, tableau de bord, dossier, comparaison, profil
  simulateur/                formulaire en 5 étapes et résultats (composant contrôlé) ;
                             comparateur des options du conjoint à l'étape « Options »,
                             repris dans les résultats (resultats/ComparaisonOptions.tsx)
  composants/                éléments d'interface partagés
src/engine/                  moteur pur, sans React
  config/bareme-2026.ts      tous les barèmes, abattements, taux et quotités (vérifiés le 17/11/2026)
  simuler.ts                 orchestrateur : saisie → Resultat
  secondDeces.ts             comparateur des options du conjoint : construit la saisie du second
                             décès à partir du résultat du premier et rejoue simuler (aucune règle dupliquée)
  validation.ts              contrôles de saisie (erreurs bloquantes / avertissements)
  perimetre.ts               cas « non géré »
  liquidation.ts             régime matrimonial, indivision, actif net
  reserve.ts                 masse de calcul, réserve, quotité disponible, legs
  devolution.ts              ordres d’héritiers, droits du conjoint
  souches.ts                 représentation, partage par souche
  rapport.ts                 rapport civil des donations entre descendants
  demembrement.ts            barème de l’usufruit (CGI art. 669)
  fiscalite.ts               profils fiscaux, barèmes progressifs, rappel des 15 ans
  fraction.ts / money.ts     fractions exactes, centimes entiers
  __tests__/                 Vitest (7 cas imposés, calculés sans forfait funéraire, + tests unitaires)
src/ui/__tests__/             tests d’interface (Testing Library + happy-dom)
```

Pour brancher un vrai backend : fournir d’autres implémentations de `ServiceAuth` et
`DepotDossiers` dans `src/main.tsx` ; l’interface utilisateur ne change pas.

Les quotes-parts sont calculées en fractions exactes ; les montants en centimes entiers. Les droits
sont arrondis à l’euro à la fin.

## Choix juridiques retenus

| # | Sujet | Traitement |
|---|---|---|
| A | Testament | Legs de la quotité disponible, d’une fraction de l’actif net ou d’une somme. Prélevés avant la dévolution légale, réduits au marc l’euro s’ils dépassent la quotité disponible restante (art. 926). Sans descendant, la réserve du conjoint (art. 914-1) lui est garantie avant toute part des père et mère. |
| B | Donation au dernier vivant | Options de l’art. 1094-1 (usufruit total, 1/4 PP + 3/4 US, quotité disponible en PP) ; sans descendant, totalité au conjoint. |
| C | Rapport civil | Donations en avancement de part rapportées en moins prenant, entre descendants, à leur montant nominal. Toutes les donations entrent dans la masse de calcul (art. 922). |
| D | Ordres 3 et 4 | Grands-parents avec fente (art. 746-748) et art. 738-1 ; collatéraux ordinaires « non gérés ». |
| E | Demi-frères et demi-sœurs | Mêmes droits que les germains depuis la loi du 3 décembre 2001 : partage par tête, ou par souche en cas de représentation (art. 752-2, 753). |
| F | Communauté universelle | Clause d’attribution intégrale optionnelle ; action en retranchement signalée. |
| G | Séparation de biens, PACS, concubinage | Biens indivis à hauteur d’une quote-part saisie (50 % par défaut). |
| H | Représentation (fiscal) | Les représentants se partagent l’abattement et supportent le rappel des donations du représenté ; les neveux représentants ont le tarif des frères et sœurs. En ligne collatérale, la représentation fiscale suppose plusieurs souches : les descendants d’un frère ou d’une sœur unique sont taxés de leur chef (BOI-ENR-DMTG-10-50-80 § 330). |
| I | CGI art. 796-0 ter | Case à cocher par frère ou sœur. |
| J | Frais funéraires | Montant réel déduit pour le partage civil ; pour les droits, déduction forfaitaire de 1 500 € sans justificatif (CGI art. 775), option cochée par défaut. L’écart est réparti entre les bénéficiaires de la masse à proportion de ce qu’ils y prennent. |
| K | Base du 1/4 du conjoint | Masse de l’art. 758-5 : biens existants et donations rapportables à des successibles ; le droit ne s’exerce que sur les biens non légués. |
| L | Art. 669 | Âge en années révolues : 70 ans → usufruit 40 %. |
| M | Second décès (comparateur) | Le conjoint transmet aux seuls enfants communs (et à leurs descendants par représentation), qui bénéficient d’un nouvel abattement (CGI art. 779 I). L’usufruit s’éteint sans droits (CGI art. 1133). Les donations du conjoint de moins de 15 ans à la date du second décès (premier décès + délai saisi) sont rappelées (CGI art. 784). Net transmis aux enfants : nue-propriété comptée en pleine propriété, moins les droits des deux décès. |

## Limites connues et simplifications

**Civil**
- Imputation des libéralités reçues par le conjoint (art. 758-6) : en option usufruit, l’usufruit est valorisé au barème fiscal de l’art. 669 (approximation de la valeur civile).
- Rapport : entre descendants uniquement, valeur nominale sans réévaluation au jour du partage (art. 860). Une donation à un petit-enfant est proposée « hors part » (art. 846) ; marquée « en avancement de part », elle est rapportée et une information le rappelle. Une donation excédant les droits du donataire donne lieu à une indemnité de rapport, reçue en pleine propriété par les cohéritiers.
- Réduction des libéralités : seuls les legs sont réduits (proportionnellement). La réduction des donations (ordre chronologique, art. 923) est seulement signalée. L’imputation fine des libéralités sur la réserve individuelle n’est pas faite.
- Legs et droits du conjoint : les droits en pleine propriété du conjoint sont limités à la quotité disponible restante (art. 758-5 al. 2 et 1094-1) ; avec une donation au dernier vivant, les legs sont supposés s’exécuter en priorité.
- Non calculés (signalés quand la situation les déclenche) : droit de retour des parents (738-2) et de la fratrie (757-3), créance d’aliments des ascendants (758), droits au logement du conjoint (763, 764), action en retranchement (1527).
- Récompenses entre la communauté et les patrimoines propres : non gérées (à intégrer dans la saisie des masses).
- Collatéraux ordinaires (oncles, cousins…) et déshérence : non gérés.
- Renonciation d’un héritier et représentation du renonçant (art. 754) : non gérées ; seul le prédécès ouvre la représentation.

**Fiscal**
- Un seul barème (2026) : un avertissement s’affiche si l’année du décès est différente.
- Le rappel des donations utilise le barème et les abattements actuels (pas ceux en vigueur au jour de chaque donation) ; chaque donation est réputée avoir utilisé l’abattement de sa catégorie (art. 779, 790 B ou 790 D), sans entamer celui de l’art. 788 IV, propre aux successions.
- Les dons exonérés (dons familiaux de sommes d’argent, art. 790 G ; dons pour un logement, art. 790 A bis) se déclarent comme « part exonérée » d’une donation : ils ne sont pas rappelés.
- Non appliqués : exonérations particulières (victimes de guerre, etc.), régimes spéciaux (Dutreil, bois et forêts, monuments historiques…). La réduction pour charges de famille (art. 780) est abrogée pour les successions ouvertes depuis le 1er janvier 2017.
- Un petit-enfant ou un neveu gratifié sans venir par représentation reçoit l’abattement de 1 594 € (ou 7 967 € pour un neveu).
- Neveu ou nièce venant par représentation et également légataire : double liquidation (part légale au tarif des frères et sœurs, legs au tarif personnel sous le reliquat d’abattement), par analogie avec la doctrine administrative sur l’assurance-vie (BOI-ENR-DMTG-10-50-80 § 320 et 390) — à confirmer.

**Comparateur des options du conjoint (second décès)**
- Estimation : valeurs du premier décès, sans revalorisation, consommation ni capitalisation des revenus entre les deux décès ; le barème en vigueur est appliqué au second décès quel que soit le délai saisi.
- Patrimoine du conjoint au second décès : patrimoine propre saisi en un seul montant net, sa part de communauté ou d’indivision et les biens reçus en pleine propriété (ces deux postes peuvent être exclus). Mêmes frais funéraires qu’au premier décès.
- Héritiers du conjoint : ses descendants issus des deux époux. Un enfant non commun n’hérite pas de lui (signalé) ; sans enfant commun, le second décès n’est pas chiffré. Ni testament, ni remariage, ni assurance-vie au second décès.
- Donations du conjoint : en avancement de part, sans part exonérée.
- Quasi-usufruit sur des sommes d’argent : la créance de restitution des enfants au second décès n’est pas prise en compte.
- Hypothèses enregistrées avec le dossier, à côté de la situation, et dans le fichier d’export ; un dossier ou un fichier d’une version antérieure reçoit les hypothèses par défaut. Le tableau comparatif et le rappel des hypothèses sont repris dans les résultats et leur impression.
- La page « Comparer deux scénarios » ne porte que sur le premier décès.

**Hors périmètre V1** (message « non géré », calcul effectué sans en tenir compte) : assurance-vie, SCI, démembrements préexistants, successions internationales, adoption simple (traitée comme une filiation par le sang), pactes Dutreil.

**Espace client (démonstration)**
- Authentification simulée : comptes et dossiers stockés dans le navigateur. Les mots de passe sont dérivés (PBKDF2-SHA-256, 120 000 itérations, sel aléatoire), jamais stockés en clair, mais toute personne ayant accès au navigateur accède aux données : **aucune sécurité réelle**.
- Pas de synchronisation entre appareils ni de récupération de mot de passe ; l’export de dossier est le seul moyen de sauvegarde.
- Même dossier ouvert dans deux onglets : l’enregistrement d’une version périmée est refusé (contrôle de concurrence optimiste) et l’utilisateur choisit de recharger ou d’écraser.
- Le formulaire de contact prépare un e-mail (`mailto:`) ; rien n’est envoyé par le site.
- Mentions légales : les informations d’éditeur et d’hébergeur sont à compléter dans `src/ui/marque.ts`.

**Interface**
- Export PDF par la boîte d’impression du navigateur (« Enregistrer en PDF »).
- Thème clair uniquement.

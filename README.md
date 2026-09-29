# Simulateur de succession (droit français)

Application web 100 % côté client : saisie de la situation familiale et du patrimoine du défunt,
calcul de la dévolution civile puis des droits de succession de chaque bénéficiaire, avec un
détail pas à pas qui cite les articles du Code civil et du CGI.

> **Simulation indicative, ne remplace pas l’avis d’un notaire.**

## Lancer

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests Vitest du moteur
npm run build      # vérification TypeScript + build de production
```

## Architecture

```
src/engine/                  moteur pur, sans React
  config/bareme-2026.ts      tous les barèmes, abattements, taux et quotités (// À VÉRIFIER)
  simuler.ts                 orchestrateur : saisie → Resultat
  validation.ts              contrôles de saisie (erreurs bloquantes / avertissements)
  perimetre.ts               cas « non géré »
  liquidation.ts             régime matrimonial, indivision, actif net
  reserve.ts                 masse de calcul, réserve, quotité disponible, legs
  devolution.ts              ordres d’héritiers, droits du conjoint
  souches.ts                 représentation, partage par souche, demi-frères et demi-sœurs
  rapport.ts                 rapport civil des donations entre descendants
  demembrement.ts            barème de l’usufruit (CGI art. 669)
  fiscalite.ts               profils fiscaux, barèmes progressifs, rappel des 15 ans
  fraction.ts / money.ts     fractions exactes, centimes entiers
  __tests__/                 Vitest (7 cas imposés + tests unitaires)
src/ui/                      React + Tailwind, branché uniquement sur l’API du moteur
```

Les quotes-parts sont calculées en fractions exactes ; les montants en centimes entiers. Les droits
sont arrondis à l’euro à la fin.

## Choix juridiques retenus

| # | Sujet | Traitement |
|---|---|---|
| A | Testament | Legs de la quotité disponible, d’une fraction de l’actif net ou d’une somme. Prélevés avant la dévolution légale, réduits au marc l’euro s’ils dépassent la quotité disponible restante (art. 926). |
| B | Donation au dernier vivant | Options de l’art. 1094-1 (usufruit total, 1/4 PP + 3/4 US, quotité disponible en PP) ; sans descendant, totalité au conjoint. |
| C | Rapport civil | Donations en avancement de part rapportées en moins prenant, entre descendants, à leur montant nominal. Toutes les donations entrent dans la masse de calcul (art. 922). |
| D | Ordres 3 et 4 | Grands-parents avec fente (art. 746-748) et art. 738-1 ; collatéraux ordinaires « non gérés ». |
| E | Demi-frères et demi-sœurs | Division par lignes (art. 752-2). |
| F | Communauté universelle | Clause d’attribution intégrale optionnelle ; action en retranchement signalée. |
| G | Séparation de biens, PACS, concubinage | Biens indivis à hauteur d’une quote-part saisie (50 % par défaut). |
| H | Représentation (fiscal) | Les représentants se partagent l’abattement et supportent le rappel des donations du représenté ; les neveux représentants ont le tarif des frères et sœurs. |
| I | CGI art. 796-0 ter | Case à cocher par frère ou sœur. |
| J | Frais funéraires | Déduits dans la limite de 1 500 €. |
| K | Base du 1/4 du conjoint | 1/4 de la masse restant après legs (voir limites). |
| L | Art. 669 | Âge en années révolues : 70 ans → usufruit 40 %. |

## Limites connues et simplifications

**Civil**
- Le 1/4 du conjoint est calculé sur la masse restant après legs, et non sur la masse de l’art. 758-5 (qui inclut les libéralités rapportables) ; l’imputation des libéralités reçues par le conjoint (art. 758-6) n’est pas vérifiée.
- Rapport : entre descendants uniquement, valeur nominale sans réévaluation au jour du partage (art. 860). Une donation excédant la part du donataire est signalée, mais l’indemnité de rapport n’est pas calculée.
- Réduction des libéralités : seuls les legs sont réduits (proportionnellement). La réduction des donations (ordre chronologique, art. 923) est seulement signalée. L’imputation fine des libéralités sur la réserve individuelle n’est pas faite.
- Legs et droits du conjoint : le respect du disponible spécial entre époux en présence de legs à des tiers n’est pas vérifié.
- Non calculés (signalés quand la situation les déclenche) : droit de retour des parents (738-2) et de la fratrie (757-3), créance d’aliments des ascendants (758), droits au logement du conjoint (763, 764), action en retranchement (1527).
- Récompenses entre la communauté et les patrimoines propres : non gérées (à intégrer dans la saisie des masses).
- Collatéraux ordinaires (oncles, cousins…) et déshérence : non gérés.
- Renonciation d’un héritier et représentation du renonçant (art. 754) : non gérées ; seul le prédécès ouvre la représentation.
- Les frais funéraires sont plafonnés à 1 500 € aussi dans le calcul civil (une seule masse nette, par simplicité).

**Fiscal**
- Le rappel des donations utilise le barème et les abattements actuels (pas ceux en vigueur au jour de chaque donation).
- Non appliqués : réduction pour charges de famille (CGI art. 780), abattements spécifiques aux donations (petits-enfants, dons familiaux de sommes d’argent), exonérations particulières (victimes de guerre, etc.), régimes spéciaux (Dutreil, bois et forêts, monuments historiques…).
- Neveux et nièces venant par représentation : abattement de 15 932 € partagé et tarif des frères et sœurs (lecture de CGI art. 777 et 779 IV à confirmer).
- Un petit-enfant ou un neveu gratifié sans venir par représentation reçoit l’abattement de 1 594 € (ou 7 967 € pour un neveu).

**Hors périmètre V1** (message « non géré », calcul effectué sans en tenir compte) : assurance-vie, SCI, démembrements préexistants, successions internationales, adoption simple (traitée comme une filiation par le sang), pactes Dutreil.

**Interface**
- La saisie est conservée dans le navigateur (localStorage), à titre de confort seulement.
- Export PDF par la boîte d’impression du navigateur (« Enregistrer en PDF »).
- Thème clair uniquement.

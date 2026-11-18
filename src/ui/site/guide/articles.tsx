import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { BAREME_2026, calculerDroits, euros, formatEuros, simuler, type Tranche } from '../../../engine';
import { EXEMPLES } from '../../simulateur/exemples';
import { Encadre, TableauSimple } from '../composants';

/**
 * Fiches du guide. Tous les chiffres (abattements, barèmes, quotités) proviennent de BAREME_2026 :
 * une mise à jour du barème met le guide à jour automatiquement.
 */
export interface Article {
  slug: string;
  rubrique: string;
  titre: string;
  resume: string;
  references: string[];
  Contenu: () => ReactNode;
}

const B = BAREME_2026;
const e = (montant: number) => formatEuros(euros(montant));
const frac = ([n, d]: readonly [number, number]) => `${n}/${d}`;
/** Réserve complémentaire d'une quotité disponible (1/3 → 2/3). */
const reserveDe = ([n, d]: readonly [number, number]) => `${d - n}/${d}`;

function lignesBareme(tarif: readonly Tranche[]): ReactNode[][] {
  let bas = 0;
  return tarif.map((t) => {
    const ligne = [t.plafond === null ? `Au-delà de ${e(bas)}` : bas === 0 ? `Jusqu’à ${e(t.plafond)}` : `De ${e(bas)} à ${e(t.plafond)}`, `${t.tauxPourcent} %`];
    bas = t.plafond ?? bas;
    return ligne;
  });
}

function TableauUsufruit() {
  return (
    <TableauSimple
      entetes={['Âge de l’usufruitier', 'Usufruit', 'Nue-propriété']}
      alignDroite={[1, 2]}
      lignes={B.usufruit.map((t, i) => {
        const precedent = i > 0 ? (B.usufruit[i - 1]!.ageMaximum ?? -1) : -1;
        const age = t.ageMaximum === null ? `${precedent + 1} ans et plus` : precedent < 0 ? `Moins de ${t.ageMaximum + 1} ans` : `De ${precedent + 1} à ${t.ageMaximum} ans`;
        return [age, `${t.usufruitPourcent} %`, `${100 - t.usufruitPourcent} %`];
      })}
    />
  );
}

function ExempleDroitsEnfant() {
  const valeur = 250_000;
  const c = calculerDroits({ valeurRecue: euros(valeur), abattement: euros(B.abattements.ligneDirecte), donationsRappelees: 0, tarif: B.tarifs.ligneDirecte });
  return (
    <Encadre titre="Exemple chiffré" ton="marine">
      <p>
        Un enfant reçoit {e(valeur)}. Après l’abattement de {e(B.abattements.ligneDirecte)}, la base taxable est de {formatEuros(c.baseTaxable)}.
      </p>
      <ul>
        {c.tranches.map((t) => (
          <li key={t.de}>
            {formatEuros(t.base)} à {t.tauxPourcent} % = {formatEuros(t.droits, t.droits % 100 !== 0)}
          </li>
        ))}
      </ul>
      <p>
        Droits dus : <strong>{formatEuros(c.droits)}</strong> (arrondis à l’euro), soit un net perçu de {formatEuros(euros(valeur) - c.droits)}.
      </p>
    </Encadre>
  );
}

function ComparaisonOptionsConjoint() {
  const ex = EXEMPLES.find((x) => x.id === 'communaute-usufruit')!;
  const lignes = (['usufruit_total', 'quart_pp'] as const).map((option) => {
    const r = simuler({ ...ex.creer(), optionConjoint: option });
    const c = r.heritiers.find((h) => h.lien === 'Conjoint marié');
    const enfant = r.heritiers.find((h) => h.lien.startsWith('Enfant'));
    return [option === 'usufruit_total' ? 'Usufruit de la totalité' : '1/4 en pleine propriété', formatEuros(c?.valeurRecue ?? 0), formatEuros(enfant?.valeurRecue ?? 0), formatEuros(r.totalDroits)];
  });
  return (
    <>
      <p>
        Exemple : époux mariés sous le régime légal, deux enfants communs, 600 000 € de biens communs (300 000 € entrent dans la succession), conjoint survivant âgé de
        70 ans. Valeurs fiscales :
      </p>
      <TableauSimple entetes={['Option', 'Conjoint', 'Chaque enfant', 'Droits totaux']} alignDroite={[1, 2, 3]} lignes={lignes} />
    </>
  );
}

export const ARTICLES: Article[] = [
  {
    slug: 'ordres-heritiers',
    rubrique: 'Dévolution',
    titre: 'Qui hérite ? Les ordres d’héritiers',
    resume: 'En l’absence de testament, la loi désigne les héritiers selon quatre ordres successifs, puis selon la proximité du degré de parenté.',
    references: ['C. civ. art. 731 à 755', 'C. civ. art. 539', 'C. civ. art. 724', 'C. civ. art. 811'],
    Contenu: () => (
      <>
        <p>
          Lorsqu’une personne décède sans avoir organisé sa succession, c’est la loi qui désigne ses héritiers. Le Code civil les classe en <strong>ordres</strong> : un
          ordre n’hérite que si aucun héritier de l’ordre précédent n’existe. À l’intérieur d’un même ordre, le parent le plus proche en degré l’emporte.
        </p>
        <ol>
          <li>
            <strong>Les descendants</strong> : enfants, et à défaut petits-enfants, arrière-petits-enfants… Les enfants héritent à parts égales, qu’ils soient issus
            ou non du mariage.
          </li>
          <li>
            <strong>Les père et mère, frères et sœurs</strong> et les descendants de ces derniers (neveux, nièces). Chaque parent survivant reçoit en principe 1/4, le
            reste revenant à la fratrie.
          </li>
          <li>
            <strong>Les autres ascendants</strong> : grands-parents, arrière-grands-parents. La succession est alors divisée par moitié entre la branche paternelle et
            la branche maternelle (la « fente »).
          </li>
          <li>
            <strong>Les autres collatéraux</strong> : oncles, tantes, cousins, jusqu’au {B.civil.degreMaxSuccessible}e degré. Comme pour les grands-parents, la
            succession est divisée par moitié entre la branche paternelle et la branche maternelle ; dans chaque branche, le parent le plus proche en degré
            l’emporte, et les parents au même degré partagent par tête. Une branche sans parent successible laisse tout à l’autre.
          </li>
        </ol>
        <h2>Compter les degrés</h2>
        <p>
          Chaque génération compte pour un degré. En ligne collatérale, on remonte du défunt jusqu’à l’ancêtre commun, sans le compter, puis on redescend jusqu’au
          parent concerné (C. civ. art. 741 à 743). Un frère est au 2e degré, un oncle ou un neveu au 3e, un cousin germain ou un grand-oncle au 4e, un cousin
          issu de germain au 6e. Au-delà du {B.civil.degreMaxSuccessible}e degré, on n’hérite plus (art. 745).
        </p>
        <h2>À défaut d’héritier</h2>
        <p>
          Sans héritier ni légataire universel, ou si tous renoncent, la succession revient à l’<strong>État</strong>. C’est la déshérence (art. 539 et 724). L’État
          doit demander au tribunal l’envoi en possession (art. 811).
        </p>
        <h2>Et le conjoint ?</h2>
        <p>
          Le conjoint marié n’entre pas dans ces ordres : il vient <em>en concours</em> avec eux. Il partage la succession avec les descendants ou avec les père et
          mère, et exclut tous les autres héritiers (frères et sœurs, grands-parents, collatéraux). Voir{' '}
          <Link to="/guide/conjoint-survivant">les droits du conjoint survivant</Link>.
        </p>
        <h2>Les demi-frères et demi-sœurs</h2>
        <p>
          Depuis la loi du 3 décembre 2001, les demi-frères et demi-sœurs (issus du même père ou de la même mère seulement) ont exactement les mêmes droits
          que les frères et sœurs « germains » (mêmes père et mère) : la part de la fratrie est partagée à égalité entre tous, par souche en cas de représentation.
        </p>
        <Encadre titre="À retenir">
          <p>Le partenaire de PACS et le concubin ne sont pas héritiers : sans testament, ils ne reçoivent rien.</p>
        </Encadre>
      </>
    ),
  },
  {
    slug: 'conjoint-survivant',
    rubrique: 'Dévolution',
    titre: 'Les droits du conjoint survivant',
    resume: 'Usufruit de la totalité ou quart en pleine propriété : l’option du conjoint dépend de la composition de la famille.',
    references: ['C. civ. art. 756 à 758-6', 'C. civ. art. 1094-1', 'CGI art. 796-0 bis'],
    Contenu: () => (
      <>
        <p>
          Le conjoint survivant — c’est-à-dire l’époux marié, non divorcé — est héritier. Ses droits varient selon les autres membres de la famille présents au décès.
        </p>
        <h2>En présence d’enfants</h2>
        <ul>
          <li>
            <strong>Si tous les enfants sont issus des deux époux</strong>, le conjoint choisit entre l’usufruit de la totalité des biens et le quart en pleine propriété.
            À défaut de choix dans les trois mois suivant l’invitation écrite d’un héritier (art. 758-3), il est réputé avoir opté pour l’usufruit.
          </li>
          <li>
            <strong>Si au moins un enfant est né d’une autre union</strong>, le conjoint reçoit obligatoirement le quart en pleine propriété.
          </li>
        </ul>
        <ComparaisonOptionsConjoint />
        <h2>Sans enfant</h2>
        <ul>
          <li>
            Avec les deux parents du défunt : le conjoint reçoit {frac(B.civil.conjointAvecDeuxParents)}, chaque parent 1/4.
          </li>
          <li>Avec un seul parent : le conjoint reçoit {frac(B.civil.conjointAvecUnParent)}.</li>
          <li>Sans parent : le conjoint recueille toute la succession, les frères et sœurs étant exclus (sous réserve d’un droit de retour sur les biens de famille).</li>
        </ul>
        <h2>La donation au dernier vivant</h2>
        <p>
          Une donation entre époux élargit les options : usufruit de la totalité, quotité disponible en pleine propriété, ou 1/4 en pleine propriété et 3/4 en
          usufruit — même en présence d’enfants d’une autre union.
        </p>
        <Encadre titre="Fiscalité">
          <p>Le conjoint marié et le partenaire de PACS sont totalement exonérés de droits de succession.</p>
        </Encadre>
      </>
    ),
  },
  {
    slug: 'droits-de-succession',
    rubrique: 'Fiscalité',
    titre: 'Calculer les droits de succession',
    resume: 'Abattement selon le lien de parenté, puis barème progressif ou taux fixe : le calcul se fait héritier par héritier.',
    references: ['CGI art. 777', 'CGI art. 779', 'CGI art. 788', 'CGI art. 796-0 bis', 'CGI art. 796-0 ter'],
    Contenu: () => (
      <>
        <p>
          Les droits de succession se calculent séparément pour chaque bénéficiaire, sur la valeur qu’il reçoit. On applique d’abord un <strong>abattement</strong>{' '}
          qui dépend du lien avec le défunt, puis un <strong>barème</strong> sur le solde.
        </p>
        <h2>Les abattements</h2>
        <TableauSimple
          entetes={['Bénéficiaire', 'Abattement']}
          alignDroite={[1]}
          lignes={[
            ['Conjoint marié, partenaire de PACS', 'Exonération totale'],
            ['Enfant, parent (ligne directe)', e(B.abattements.ligneDirecte)],
            ['Frère ou sœur', e(B.abattements.freresSoeurs)],
            ['Neveu ou nièce', e(B.abattements.neveuxNieces)],
            ['Autre bénéficiaire (à défaut d’autre abattement)', e(B.abattements.defaut)],
            ['Personne handicapée (cumulable)', `+ ${e(B.abattements.handicap)}`],
          ]}
        />
        <h2>Barème en ligne directe</h2>
        <TableauSimple entetes={['Part taxable après abattement', 'Taux']} alignDroite={[1]} lignes={lignesBareme(B.tarifs.ligneDirecte)} />
        <ExempleDroitsEnfant />
        <h2>Frères et sœurs, autres parents, non-parents</h2>
        <TableauSimple
          entetes={['Bénéficiaire', 'Taux']}
          alignDroite={[1]}
          lignes={[
            ...lignesBareme(B.tarifs.freresSoeurs).map(([tranche, taux]) => [<>Frère ou sœur — {tranche}</>, taux]),
            [`Parents jusqu’au ${B.degreMaxParentFiscal}e degré (neveux, oncles, cousins germains…)`, `${B.tarifs.parentsJusquAu4eDegre[0]!.tauxPourcent} %`],
            ['Au-delà, et non-parents (concubin, ami…)', `${B.tarifs.auDelaEtNonParents[0]!.tauxPourcent} %`],
          ]}
        />
        <Encadre titre="Exonération des frères et sœurs">
          <p>
            Un frère ou une sœur est exonéré s’il est célibataire, veuf, divorcé ou séparé de corps, âgé de plus de 50 ans ou atteint d’une infirmité l’empêchant
            de subvenir par son travail aux nécessités de l’existence, et s’il a été constamment domicilié avec le défunt pendant les cinq années précédant le décès
            (CGI art. 796-0 ter).
          </p>
        </Encadre>
      </>
    ),
  },
  {
    slug: 'reserve-hereditaire',
    rubrique: 'Dévolution',
    titre: 'Réserve héréditaire et quotité disponible',
    resume: 'Une partie de la succession est réservée aux enfants : seul le reste, la quotité disponible, peut être librement donné ou légué.',
    references: ['C. civ. art. 912 à 914-1', 'C. civ. art. 920 et s.'],
    Contenu: () => (
      <>
        <p>
          La <strong>réserve héréditaire</strong> est la part de la succession dont on ne peut pas priver ses enfants. La <strong>quotité disponible</strong> est le
          reste : elle peut être donnée ou léguée librement, à un enfant, au conjoint ou à un tiers.
        </p>
        <TableauSimple
          entetes={['Nombre d’enfants', 'Réserve', 'Quotité disponible']}
          alignDroite={[1, 2]}
          lignes={[
            ['1 enfant', reserveDe(B.civil.quotiteDisponible.unEnfant), frac(B.civil.quotiteDisponible.unEnfant)],
            ['2 enfants', reserveDe(B.civil.quotiteDisponible.deuxEnfants), frac(B.civil.quotiteDisponible.deuxEnfants)],
            ['3 enfants et plus', reserveDe(B.civil.quotiteDisponible.troisEnfantsEtPlus), frac(B.civil.quotiteDisponible.troisEnfantsEtPlus)],
          ]}
        />
        <p>
          Un enfant prédécédé ou renonçant représenté par ses propres enfants compte pour un ; un enfant renonçant non représenté n’est en principe pas compté
          (art. 913 al. 2). En l’absence de descendant, le conjoint marié est réservataire pour{' '}
          {frac(B.civil.reserveConjointSansDescendant)}. Les parents ne sont plus réservataires.
        </p>
        <h2>Sur quelle masse ?</h2>
        <p>
          La réserve se calcule sur une masse qui réunit fictivement les biens existants au décès (dettes déduites) et toutes les donations consenties de son vivant
          par le défunt, quelle que soit leur date.
        </p>
        <h2>En cas de dépassement</h2>
        <p>
          Si les donations ou les legs excèdent la quotité disponible, les héritiers réservataires peuvent en demander la <strong>réduction</strong>. Les legs sont
          réduits en premier, proportionnellement ; les donations ensuite, en commençant par la plus récente.
        </p>
      </>
    ),
  },
  {
    slug: 'representation',
    rubrique: 'Dévolution',
    titre: 'La représentation : quand un héritier est prédécédé ou renonce',
    resume: 'Les enfants d’un héritier prédécédé ou renonçant prennent sa place et se partagent sa part : c’est le partage par souche.',
    references: ['C. civ. art. 751 à 755', 'C. civ. art. 805', 'C. civ. art. 845', 'C. civ. art. 913', 'CGI art. 779'],
    Contenu: () => (
      <>
        <p>
          Lorsqu’un enfant est décédé avant son parent, ses propres enfants viennent à la succession <strong>à sa place</strong>. Ils ne reçoivent pas une part chacun
          comme s’ils étaient des enfants du défunt : ils se partagent la part qu’aurait reçue leur parent. On parle de partage <strong>par souche</strong>.
        </p>
        <Encadre titre="Exemple" ton="marine">
          <p>
            Deux enfants, Alice et Bruno. Bruno est décédé en laissant deux enfants, Emma et Félix. Alice reçoit 1/2 ; Emma et Félix se partagent l’autre moitié, soit
            1/4 chacun.
          </p>
        </Encadre>
        <p>
          La représentation joue sans limite de degré en ligne descendante (arrière-petits-enfants…) et, en ligne collatérale, au profit des descendants des frères
          et sœurs (neveux et nièces).
        </p>
        <h2>Quand un héritier renonce</h2>
        <p>
          L’héritier qui renonce est censé n’avoir jamais été héritier (C. civ. art. 805). Depuis le 1er janvier 2007, ses descendants peuvent le représenter,
          comme s’il était prédécédé (art. 754). S’il n’a pas de descendant, sa part <strong>accroît</strong> à ses cohéritiers ; s’il était seul, la
          succession passe au degré ou à l’ordre suivant. Si tous les enfants renoncent sans postérité, le conjoint marié peut ainsi recueillir toute la
          succession, à défaut de père et mère.
        </p>
        <p>
          Le renonçant peut garder les donations reçues, dans la limite de la quotité disponible (art. 845). Un enfant renonçant n’est compté pour calculer la
          réserve que s’il est représenté ou tenu au rapport (art. 913). S’il n’est pas représenté, sa donation est traitée comme faite hors part et s’impute sur
          la quotité disponible (art. 919-1). S’il est représenté, elle s’impute sur la part de réserve qui lui serait revenue (art. 754).
        </p>
        <h2>Fiscalité</h2>
        <p>
          Les représentants se partagent l’abattement dont aurait bénéficié la personne représentée : dans l’exemple, Emma et Félix disposent chacun de la moitié de
          l’abattement de {e(B.abattements.ligneDirecte)}, soit {e(B.abattements.ligneDirecte / 2)}. Il en va de même pour les représentants d’un renonçant
          (CGI art. 779 I et IV). Si la fraction de chacun est inférieure à {e(B.abattements.defaut)}, c’est ce dernier montant qui s’applique.
        </p>
        <p>
          En ligne collatérale, l’administration n’admet la représentation fiscale que s’il y a plusieurs souches. Les enfants d’un frère ou d’une sœur unique
          sont donc taxés comme neveux et nièces. C’est aussi le cas lorsque les autres frères et sœurs ont renoncé. Les cohéritiers qui recueillent la part
          d’un renonçant par accroissement sont taxés selon leur propre lien de parenté avec le défunt.
        </p>
      </>
    ),
  },
  {
    slug: 'regimes-matrimoniaux',
    rubrique: 'Liquidation',
    titre: 'Régime matrimonial : ce qui entre dans la succession',
    resume: 'Avant de partager la succession, il faut liquider le régime matrimonial pour isoler la part du conjoint.',
    references: ['C. civ. art. 1401 et s.', 'C. civ. art. 1475', 'C. civ. art. 1524 à 1527', 'C. civ. art. 1536'],
    Contenu: () => (
      <>
        <p>
          Pour un défunt marié, la première étape consiste à <strong>liquider le régime matrimonial</strong> : déterminer ce qui appartenait au défunt et ce qui
          appartenait à son conjoint. Seuls les biens du défunt entrent dans la succession.
        </p>
        <h2>Communauté réduite aux acquêts (régime légal)</h2>
        <p>
          Les biens acquis pendant le mariage sont communs ; ceux possédés avant le mariage ou reçus par donation ou succession restent propres. La communauté est
          partagée par moitié : la moitié revient au conjoint, l’autre moitié entre dans la succession avec les biens propres du défunt.
        </p>
        <h2>Séparation de biens</h2>
        <p>Chaque époux reste propriétaire de ses biens. Les biens achetés ensemble sont indivis, à proportion de la part de chacun.</p>
        <h2>Communauté universelle</h2>
        <p>
          Tous les biens sont communs, à l’exception des biens propres par nature (vêtements, droits personnels…) et de ceux exclus par le contrat. Assortie d’une <strong>clause d’attribution intégrale</strong>, elle transmet toute la communauté au survivant, hors
          succession : les enfants n’héritent qu’au second décès. Les enfants d’une autre union peuvent toutefois agir en retranchement pour protéger leur réserve.
        </p>
        <Encadre titre="PACS et concubinage">
          <p>Les biens achetés ensemble sont en indivision : la quote-part du défunt entre dans la succession.</p>
        </Encadre>
      </>
    ),
  },
  {
    slug: 'usufruit-nue-propriete',
    rubrique: 'Fiscalité',
    titre: 'Usufruit et nue-propriété : le barème fiscal',
    resume: 'Quand le conjoint reçoit l’usufruit, la valeur fiscale de chaque droit dépend de son âge.',
    references: ['CGI art. 669'],
    Contenu: () => (
      <>
        <p>
          L’<strong>usufruit</strong> donne le droit d’utiliser un bien ou d’en percevoir les revenus ; la <strong>nue-propriété</strong> est le droit de devenir
          plein propriétaire à l’extinction de l’usufruit, c’est-à-dire au décès de l’usufruitier. Les droits de succession de chacun sont calculés sur une valeur
          qui dépend de l’âge de l’usufruitier au jour du décès.
        </p>
        <TableauUsufruit />
        <Encadre titre="Exemple" ton="marine">
          <p>
            Le conjoint âgé de 70 ans reçoit l’usufruit d’une succession de 300 000 €. Son usufruit vaut 40 %, soit 120 000 € (exonéré). Les deux enfants se partagent
            la nue-propriété, valorisée à 60 % : 90 000 € chacun, sous l’abattement de {e(B.abattements.ligneDirecte)} — aucun droit à payer.
          </p>
        </Encadre>
        <p>Au décès de l’usufruitier, les nus-propriétaires deviennent pleins propriétaires sans nouveaux droits.</p>
      </>
    ),
  },
  {
    slug: 'donations-anterieures',
    rubrique: 'Donations',
    titre: 'Donations antérieures : rapport civil et rappel fiscal',
    resume: 'Une donation faite à un enfant compte deux fois : dans le partage civil, et dans le calcul des droits si elle a moins de 15 ans.',
    references: ['C. civ. art. 843 et s.', 'CGI art. 784'],
    Contenu: () => (
      <>
        <h2>Le rapport civil</h2>
        <p>
          Une donation faite à un enfant est présumée être une <strong>avance sur sa part d’héritage</strong>. Au décès, elle est « rapportée » : on la réintègre
          fictivement pour calculer la part de chacun, puis on la déduit de la part du donataire. L’égalité entre enfants est ainsi préservée. Le donateur peut en
          décider autrement en consentant la donation <strong>hors part</strong> : elle s’impute alors sur la quotité disponible.
        </p>
        <h2>Le rappel fiscal</h2>
        <p>
          Fiscalement, les donations consenties moins de {B.rappelFiscalAnnees} ans avant le décès sont rappelées : elles ont déjà consommé tout ou partie de
          l’abattement, et éventuellement les premières tranches du barème.
        </p>
        <Encadre titre="Exemple" ton="marine">
          <p>
            Un enfant a reçu 80 000 € il y a dix ans. À la succession, son abattement n’est plus que de {e(B.abattements.ligneDirecte - 80_000)} (
            {e(B.abattements.ligneDirecte)} − 80 000 €).
          </p>
        </Encadre>
        <p>
          Passé ce délai, la donation n’est plus rappelée fiscalement : l’abattement est reconstitué. Elle reste en revanche prise en compte civilement, pour le
          rapport et le calcul de la réserve.
        </p>
      </>
    ),
  },
];

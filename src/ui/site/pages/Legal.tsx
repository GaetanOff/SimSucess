import { Link } from 'react-router';
import { BAREME_2026 } from '../../../engine';
import { useTitre } from '../../composants/useTitre';
import { DESCRIPTIONS } from '../descriptions';
import { aCompleter, MARQUE } from '../../marque';
import { EnTetePage, Prose, Section } from '../composants';

export function MentionsLegales() {
  useTitre('Mentions légales', DESCRIPTIONS.mentionsLegales);
  const { editeur } = MARQUE;
  return (
    <>
      <EnTetePage surtitre="Informations légales" titre="Mentions légales" />
      <Section>
        <Prose>
          {Object.values({ ...editeur, ...MARQUE.hebergeur, email: MARQUE.email }).some(aCompleter) && (
            <p className="rounded-md border border-avert/30 bg-avert-fond px-4 py-3 text-sm">
              Les informations entre crochets doivent être complétées par l’éditeur avant toute mise en ligne (loi n° 2004-575 du 21 juin 2004, art. 1-1).
            </p>
          )}
          <h2>Éditeur du site</h2>
          <p>
            {editeur.raisonSociale}
            <br />
            {editeur.formeEtCapital}
            <br />
            Siège : {editeur.siege}
            <br />
            Téléphone : {editeur.telephone}
            <br />
            E-mail : {aCompleter(MARQUE.email) ? '[Adresse de contact — à compléter]' : MARQUE.email}
            <br />
            {editeur.rcs}
            <br />
            {editeur.tva}
          </p>
          <p>Directeur de la publication : {editeur.directeurPublication}</p>
          <h2>Hébergement</h2>
          <p>
            {MARQUE.hebergeur.nom}
            <br />
            {MARQUE.hebergeur.adresse}
            <br />
            Téléphone : {MARQUE.hebergeur.telephone}
          </p>
          <h2>Propriété intellectuelle</h2>
          <p>
            Les textes, le moteur de calcul et les éléments graphiques du site sont protégés. Les textes de loi cités relèvent du domaine public.
          </p>
          <h2>Nature du service</h2>
          <p>
            {MARQUE.nom} est un outil de simulation à visée pédagogique. Il ne constitue ni une consultation juridique ni un acte notarié. Voir l’
            <Link to="/avertissement">avertissement</Link>.
          </p>
          <p className="text-sm text-encre-3">Dernière mise à jour : {MARQUE.miseAJourMentions}.</p>
        </Prose>
      </Section>
    </>
  );
}

export function Confidentialite() {
  useTitre('Confidentialité', DESCRIPTIONS.confidentialite);
  const { editeur } = MARQUE;
  const contact = aCompleter(MARQUE.email) ? '[adresse de contact — à compléter]' : MARQUE.email;
  return (
    <>
      <EnTetePage surtitre="Informations légales" titre="Confidentialité et données personnelles">
        Vos simulations restent sur votre appareil.
      </EnTetePage>
      <Section>
        <Prose>
          <h2>Responsable du traitement</h2>
          <p>
            {editeur.raisonSociale}, {editeur.siege}. Contact pour toute question relative à vos données : {contact}.
          </p>

          <h2>Données traitées</h2>
          <h3>Simulations et espace client : uniquement dans votre navigateur</h3>
          <p>
            Le simulateur fonctionne entièrement dans votre navigateur. Les informations saisies (situation familiale, patrimoine, donations) et votre compte d’espace
            client (nom, adresse e-mail, empreinte du mot de passe) sont enregistrés dans le stockage local de votre navigateur (localStorage), sur votre appareil.
            Elles ne sont ni transmises, ni collectées, ni analysées par l’éditeur, qui n’y a pas accès.
          </p>
          <h3>Messages envoyés depuis la page Contact</h3>
          <p>
            Le formulaire prépare un e-mail dans votre propre messagerie ; rien ne transite par le site. Si vous l’envoyez, votre nom, votre adresse e-mail et le
            contenu du message sont utilisés uniquement pour vous répondre, sur le fondement de l’intérêt légitime de l’éditeur à traiter les demandes qui lui sont
            adressées (RGPD, art. 6, 1, f). Ils sont conservés le temps nécessaire au traitement de la demande, puis au plus trois ans après le dernier échange.
          </p>
          <h3>Journaux techniques de l’hébergeur</h3>
          <p>
            Comme tout site, l’hébergeur enregistre des données de connexion (adresse IP, date, page demandée) pour assurer la sécurité du service. Elles sont
            conservées par l’hébergeur dans la limite de ses obligations légales (un an au plus).
          </p>

          <h2>Destinataires</h2>
          <p>Aucune donnée n’est vendue, cédée ni partagée. L’hébergeur n’intervient qu’en qualité de prestataire technique.</p>

          <h2>Stockage local, cookies et mesure d’audience</h2>
          <p>
            Le site n’utilise ni cookie publicitaire ni outil de mesure d’audience. Le stockage local sert uniquement au fonctionnement du service que vous demandez
            (session, dossiers) : strictement nécessaire, il n’est pas soumis à votre consentement (loi n° 78-17 du 6 janvier 1978, art. 82).
          </p>

          <h2>Sécurité de votre compte</h2>
          <ul>
            <li>Le mot de passe n’est jamais conservé en clair : seule une empreinte dérivée (PBKDF2) est stockée.</li>
            <li>
              Ce mécanisme ne protège pas contre une personne ayant accès à votre session sur l’appareil. N’utilisez pas l’espace client sur un ordinateur partagé.
            </li>
          </ul>

          <h2>Usage professionnel</h2>
          <p>
            Si vous saisissez des informations concernant vos clients, vous êtes responsable de ce traitement. Ces informations restent sur votre appareil : veillez
            à sa sécurité et supprimez les dossiers dont vous n’avez plus besoin.
          </p>

          <h2>Vos droits</h2>
          <p>
            Vous disposez des droits d’accès, de rectification, d’effacement, de limitation, d’opposition et de portabilité (RGPD, art. 15 à 21). Les données
            stockées dans votre navigateur sont entièrement sous votre contrôle :
          </p>
          <ul>
            <li>Pour les conserver ou les transférer sur un autre appareil, utilisez l’export de dossier (fichier).</li>
            <li>
              Pour tout supprimer, ouvrez <Link to="/espace/profil">votre profil</Link> puis « Supprimer mon compte », ou effacez les données du site dans votre
              navigateur.
            </li>
          </ul>
          <p>
            Pour les messages que vous nous avez adressés, écrivez à {contact}. Si vous estimez que vos droits ne sont pas respectés, vous pouvez adresser une
            réclamation à la CNIL (www.cnil.fr).
          </p>
          <p className="text-sm text-encre-3">Dernière mise à jour : {MARQUE.miseAJourMentions}.</p>
        </Prose>
      </Section>
    </>
  );
}

export function Avertissement() {
  useTitre('Avertissement', DESCRIPTIONS.avertissement);
  return (
    <>
      <EnTetePage surtitre="Informations légales" titre="Avertissement sur les résultats">
        Les simulations sont indicatives et ne remplacent pas l’avis d’un notaire.
      </EnTetePage>
      <Section>
        <Prose>
          <p>
            Le simulateur applique les règles générales du Code civil et du Code général des impôts à la situation que vous décrivez. Le résultat dépend entièrement
            des informations saisies et des simplifications ci-dessous. Il ne tient pas compte des éléments que seul l’examen complet d’un dossier permet d’établir.
          </p>
          <h2>Barèmes</h2>
          <p>
            Les abattements, barèmes et taux utilisés sont ceux du millésime {BAREME_2026.millesime}, vérifiés au regard des textes en vigueur et de la doctrine
            administrative. Pour un décès survenu une autre année, un avertissement invite à vérifier les règles alors applicables.
          </p>
          <h2>Situations non traitées</h2>
          <ul>
            <li>Assurance-vie, parts de SCI, démembrements préexistants, successions internationales, adoption simple, pacte Dutreil.</li>
            <li>Indignité successorale et représentation de l’indigne.</li>
            <li>Clause imposant au renonçant le rapport de ses donations (C. civ. art. 845), et volonté contraire du donateur quant à l’imputation (art. 754).</li>
            <li>Récompenses entre la communauté et les biens propres, clauses particulières du contrat de mariage (préciput, partage inégal).</li>
            <li>Régimes fiscaux particuliers : exonérations spécifiques, bois et forêts, monuments historiques…</li>
          </ul>
          <h2>Simplifications</h2>
          <ul>
            <li>Les donations sont retenues pour leur montant déclaré, sans réévaluation au jour du partage ni du décès.</li>
            <li>Le rapport civil n’est calculé qu’entre descendants.</li>
            <li>
              Les legs excédant la quotité disponible sont réduits proportionnellement ; la réduction des donations est seulement signalée, et l’imputation des
              libéralités sur la réserve de chaque héritier n’est pas détaillée.
            </li>
            <li>
              Les droits en pleine propriété du conjoint sont limités à la quotité disponible restante ; avec une donation au dernier vivant, les legs sont supposés
              s’exécuter en priorité. L’usufruit est valorisé au barème fiscal (CGI art. 669), y compris pour l’imputation civile des libéralités reçues par le
              conjoint.
            </li>
            <li>
              Les droits de retour (parents, frères et sœurs), la créance d’aliments des ascendants, les droits au logement du conjoint et l’action en retranchement
              sont signalés mais non chiffrés.
            </li>
            <li>
              Le rappel fiscal des donations utilise le barème et les abattements actuels ; chaque donation est réputée avoir utilisé l’abattement de sa catégorie.
            </li>
            <li>
              Renonciation : elle est supposée valablement faite par chaque renonçant. La donation d’un renonçant représenté est rapportée par ses représentants,
              comme celle d’un prédécédé (C. civ. art. 848, appliqué par analogie). L’enfant d’une autre union qui renonce sans être représenté n’est pas retenu
              pour fermer au conjoint l’option pour l’usufruit (lecture à confirmer).
            </li>
            <li>
              Collatéraux ordinaires : un parent relevant des deux branches (paternelle et maternelle) n’est pris en compte que dans la branche choisie. En cas de
              déshérence, la part de l’État est indiquée sans calcul des frais de la procédure d’envoi en possession.
            </li>
            <li>
              Neveu ou nièce venant par représentation et également légataire : la part légale et le legs sont taxés séparément, par analogie avec la doctrine
              administrative sur l’assurance-vie (interprétation à confirmer).
            </li>
          </ul>
          <p>
            L’éditeur ne saurait être tenu responsable d’une décision prise sur la seule base d’une simulation. Pour toute situation réelle, consultez un notaire.
          </p>
        </Prose>
      </Section>
    </>
  );
}

export function ConditionsUtilisation() {
  useTitre('Conditions d’utilisation', DESCRIPTIONS.conditions);
  return (
    <>
      <EnTetePage surtitre="Informations légales" titre="Conditions générales d’utilisation" />
      <Section>
        <Prose>
          <h2>Objet</h2>
          <p>
            Les présentes conditions encadrent l’utilisation du site {MARQUE.nom} et de son simulateur de succession. Utiliser le site, et en particulier créer un
            espace client, vaut acceptation de ces conditions.
          </p>
          <h2>Service proposé</h2>
          <p>
            {MARQUE.nom} propose une estimation indicative de la dévolution d’une succession et des droits de succession, selon les règles générales du droit
            français et les barèmes du millésime {BAREME_2026.millesime}. Le service ne constitue ni une consultation juridique, ni un conseil fiscal, ni un acte
            notarié ; ses limites sont détaillées dans l’<Link to="/avertissement">avertissement</Link>.
          </p>
          <h2>Accès et espace client</h2>
          <ul>
            <li>Le site est accessible gratuitement, sans garantie de disponibilité permanente.</li>
            <li>
              L’espace client est enregistré dans le navigateur de l’utilisateur : celui-ci est seul responsable de la confidentialité de son appareil, de son mot
              de passe et de la sauvegarde de ses dossiers (export).
            </li>
            <li>La suppression des données du navigateur entraîne la perte définitive des dossiers non exportés.</li>
          </ul>
          <h2>Responsabilité</h2>
          <p>
            Les résultats dépendent des informations saisies et des simplifications retenues. L’éditeur ne saurait être tenu responsable d’une décision prise sur
            la seule base d’une simulation, ni d’une perte de données stockées dans le navigateur. Pour toute situation réelle, consultez un notaire.
          </p>
          <h2>Propriété intellectuelle</h2>
          <p>
            Les textes, le moteur de calcul et les éléments graphiques du site sont protégés. Toute reproduction non autorisée est interdite. Les textes de loi
            cités relèvent du domaine public.
          </p>
          <h2>Données personnelles</h2>
          <p>
            Voir la <Link to="/confidentialite">politique de confidentialité</Link>.
          </p>
          <h2>Droit applicable</h2>
          <p>Les présentes conditions sont régies par le droit français.</p>
          <p className="text-sm text-encre-3">Dernière mise à jour : {MARQUE.miseAJourMentions}.</p>
        </Prose>
      </Section>
    </>
  );
}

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
  return (
    <>
      <EnTetePage surtitre="Informations légales" titre="Confidentialité et données personnelles">
        Vos simulations restent sur votre appareil.
      </EnTetePage>
      <Section>
        <Prose>
          <h2>Aucune transmission à un serveur</h2>
          <p>
            Le simulateur fonctionne entièrement dans votre navigateur. Les informations saisies (situation familiale, patrimoine, donations) et votre compte d’espace
            client sont enregistrés dans le stockage local de votre navigateur (localStorage), sur votre appareil. Elles ne sont ni transmises, ni collectées, ni
            analysées par l’éditeur.
          </p>
          <h2>Votre compte</h2>
          <ul>
            <li>Le nom et l’adresse e-mail servent uniquement à identifier votre espace dans ce navigateur.</li>
            <li>Le mot de passe n’est jamais conservé en clair : seule une empreinte dérivée (PBKDF2) est stockée.</li>
            <li>
              Ce mécanisme ne protège pas contre une personne ayant accès à votre session sur l’appareil. N’utilisez pas l’espace client sur un ordinateur partagé.
            </li>
          </ul>
          <h2>Cookies et mesure d’audience</h2>
          <p>Le site ne dépose aucun cookie publicitaire et n’utilise aucun outil de mesure d’audience.</p>
          <h2>Conserver ou supprimer vos données</h2>
          <ul>
            <li>Pour conserver un dossier ou le transférer sur un autre appareil, utilisez l’export de dossier (fichier).</li>
            <li>
              Pour tout supprimer, ouvrez <Link to="/espace/profil">votre profil</Link> puis « Supprimer mon compte », ou effacez les données du site dans votre
              navigateur.
            </li>
          </ul>
          <h2>Formulaire de contact</h2>
          <p>
            Le formulaire prépare un e-mail dans votre propre messagerie ; les informations ne transitent par le site que si vous envoyez cet e-mail. Elles sont alors
            utilisées uniquement pour vous répondre.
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
            Les abattements, barèmes et taux utilisés sont ceux du millésime {BAREME_2026.millesime}. Ils doivent être vérifiés au regard des textes en vigueur à la
            date du décès.
          </p>
          <h2>Situations non traitées</h2>
          <ul>
            <li>Assurance-vie, parts de SCI, démembrements préexistants, successions internationales, adoption simple, pacte Dutreil.</li>
            <li>Collatéraux ordinaires (oncles, tantes, cousins) en l’absence d’héritiers plus proches.</li>
            <li>Renonciation d’un héritier, récompenses entre communauté et biens propres.</li>
          </ul>
          <h2>Simplifications</h2>
          <ul>
            <li>Les donations sont retenues pour leur montant déclaré, sans réévaluation au jour du partage.</li>
            <li>Le rapport civil n’est calculé qu’entre descendants.</li>
            <li>Les legs excédant la quotité disponible sont réduits proportionnellement ; la réduction des donations est seulement signalée.</li>
            <li>Les droits de retour, la créance d’aliments et les droits au logement du conjoint ne sont pas chiffrés.</li>
            <li>Le rappel fiscal des donations utilise le barème actuel.</li>
            <li>Les réductions de droits pour charges de famille ne sont pas appliquées.</li>
          </ul>
          <p>
            L’éditeur ne saurait être tenu responsable d’une décision prise sur la seule base d’une simulation. Pour toute situation réelle, consultez un notaire.
          </p>
        </Prose>
      </Section>
    </>
  );
}

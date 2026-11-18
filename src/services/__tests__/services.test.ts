import { describe, expect, it } from 'vitest';
import { situationVierge } from '../../engine';
import { EXEMPLES } from '../../ui/simulateur/exemples';
import { creerServiceAuthLocal, ErreurAuth } from '../auth';
import { creerDepotLocal, ErreurConflit } from '../dossiers';
import { ErreurFormat, exporterDossier, importerDossier, nomFichierExport, normaliserSituation } from '../format';
import { ErreurStockage, stockageMemoire, stockageNavigateur } from '../stockage';

const auth = (stockage = stockageMemoire()) => creerServiceAuthLocal(stockage, { iterations: 1_000 });

describe('Stockage navigateur', () => {
  const faux = (setItem: (k: string, v: string) => void) => {
    const donnees = new Map<string, string>([['k', 'ancienne']]);
    return {
      donnees,
      ls: { getItem: (k: string) => donnees.get(k) ?? null, setItem, removeItem: (k: string) => void donnees.delete(k) } as unknown as Storage,
    };
  };

  it('quota dépassé : l’échec est remonté au lieu d’être masqué', () => {
    const { ls } = faux(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    const s = stockageNavigateur(ls);
    expect(() => s.ecrire('k', 'nouvelle')).toThrow(ErreurStockage);
    expect(s.lire('k')).toBe('ancienne');
  });

  it('écrit et relit normalement', () => {
    const { ls, donnees } = faux((k, v) => void donnees.set(k, v));
    const s = stockageNavigateur(ls);
    s.ecrire('k', 'nouvelle');
    expect(s.lire('k')).toBe('nouvelle');
  });

  it('sans localStorage utilisable : mémoire volatile', () => {
    const s = stockageNavigateur(null);
    s.ecrire('k', 'v');
    expect(s.lire('k')).toBe('v');
  });
});

describe('Authentification locale', () => {
  it('inscrit, ouvre la session et ne stocke pas le mot de passe en clair', async () => {
    const stockage = stockageMemoire();
    const service = auth(stockage);
    const u = await service.inscrire({ nom: ' Jeanne Martin ', email: 'Jeanne@Exemple.fr', motDePasse: 'motdepasse-solide' });
    expect(u).toMatchObject({ nom: 'Jeanne Martin', email: 'jeanne@exemple.fr', demo: false });
    expect(await service.utilisateurCourant()).toEqual(u);
    expect(stockage.lire('simsuccess:comptes')).not.toContain('motdepasse-solide');
  });

  it('refuse les saisies invalides et les doublons', async () => {
    const service = auth();
    await expect(service.inscrire({ nom: 'A', email: 'pas-un-email', motDePasse: 'motdepasse' })).rejects.toMatchObject({ code: 'email_invalide' });
    await expect(service.inscrire({ nom: 'A', email: 'a@b.fr', motDePasse: 'court' })).rejects.toMatchObject({ code: 'mot_de_passe_trop_court' });
    await expect(service.inscrire({ nom: ' ', email: 'a@b.fr', motDePasse: 'motdepasse' })).rejects.toMatchObject({ code: 'nom_requis' });
    await service.inscrire({ nom: 'A', email: 'a@b.fr', motDePasse: 'motdepasse' });
    await expect(service.inscrire({ nom: 'B', email: 'A@B.FR', motDePasse: 'motdepasse' })).rejects.toMatchObject({ code: 'email_deja_utilise' });
  });

  it('connecte, déconnecte et rejette un mauvais mot de passe', async () => {
    const service = auth();
    await service.inscrire({ nom: 'A', email: 'a@b.fr', motDePasse: 'motdepasse' });
    await service.deconnecter();
    expect(await service.utilisateurCourant()).toBeNull();
    await expect(service.connecter('a@b.fr', 'mauvais-mdp')).rejects.toBeInstanceOf(ErreurAuth);
    await expect(service.connecter('inconnu@b.fr', 'motdepasse')).rejects.toMatchObject({ code: 'identifiants_invalides' });
    const u = await service.connecter('A@b.fr', 'motdepasse');
    expect(u.email).toBe('a@b.fr');
  });

  it('change le mot de passe et le profil', async () => {
    const service = auth();
    const u = await service.inscrire({ nom: 'A', email: 'a@b.fr', motDePasse: 'motdepasse' });
    await expect(service.changerMotDePasse(u.id, 'faux-ancien', 'nouveau-mdp')).rejects.toMatchObject({ code: 'identifiants_invalides' });
    await service.changerMotDePasse(u.id, 'motdepasse', 'nouveau-mdp');
    await service.deconnecter();
    await expect(service.connecter('a@b.fr', 'motdepasse')).rejects.toBeInstanceOf(ErreurAuth);
    await service.connecter('a@b.fr', 'nouveau-mdp');
    const maj = await service.mettreAJourProfil(u.id, { nom: 'Alice', email: 'alice@b.fr' });
    expect(maj).toMatchObject({ nom: 'Alice', email: 'alice@b.fr' });
  });

  it('supprime le compte après vérification du mot de passe', async () => {
    const service = auth();
    const u = await service.inscrire({ nom: 'A', email: 'a@b.fr', motDePasse: 'motdepasse' });
    await expect(service.supprimerCompte(u.id, 'faux')).rejects.toBeInstanceOf(ErreurAuth);
    await service.supprimerCompte(u.id, 'motdepasse');
    expect(await service.utilisateurCourant()).toBeNull();
    await expect(service.connecter('a@b.fr', 'motdepasse')).rejects.toBeInstanceOf(ErreurAuth);
  });

  it('ouvre toujours le même compte de démonstration, inaccessible par mot de passe', async () => {
    const service = auth();
    const a = await service.ouvrirSessionDemo();
    const b = await service.ouvrirSessionDemo();
    expect(a.demo).toBe(true);
    expect(b.id).toBe(a.id);
    await expect(service.connecter(a.email, '')).rejects.toBeInstanceOf(ErreurAuth);
  });
});

describe('Dépôt local des dossiers', () => {
  let n = 0;
  const depot = (stockage = stockageMemoire()) => {
    let t = Date.UTC(2026, 0, 1);
    return creerDepotLocal(stockage, { horloge: () => new Date((t += 1000)), genererId: () => `d${++n}` });
  };

  it('crée, liste (plus récent d’abord), enregistre, duplique et supprime', async () => {
    const d = depot();
    const a = await d.creer('u1', 'Dossier A', situationVierge('2026-09-29'));
    const b = await d.creer('u1', 'Dossier B', situationVierge('2026-09-29'));
    expect((await d.lister('u1')).map((x) => x.nom)).toEqual(['Dossier B', 'Dossier A']);

    await d.enregistrer({ ...a, nom: 'Dossier A modifié' });
    expect((await d.lister('u1'))[0]?.nom).toBe('Dossier A modifié');

    const copie = await d.dupliquer('u1', b.id);
    expect(copie.nom).toBe('Dossier B (copie)');
    expect(copie.id).not.toBe(b.id);

    await d.supprimer('u1', a.id);
    expect(await d.obtenir('u1', a.id)).toBeNull();
    expect(await d.lister('u1')).toHaveLength(2);
  });

  it('cloisonne les dossiers par utilisateur', async () => {
    const d = depot();
    const a = await d.creer('u1', 'A', situationVierge());
    expect(await d.lister('u2')).toEqual([]);
    expect(await d.obtenir('u2', a.id)).toBeNull();
    await d.supprimerTout('u1');
    expect(await d.lister('u1')).toEqual([]);
  });

  it('ignore les dossiers illisibles', async () => {
    const stockage = stockageMemoire({ 'simsuccess:dossiers:u1': JSON.stringify([{ id: 'x', nom: 'Cassé', situation: 42 }, { pas: 'un dossier' }]) });
    expect(await depot(stockage).lister('u1')).toEqual([]);
  });
});

describe('Concurrence entre onglets', () => {
  it('refuse d’enregistrer une version périmée (ErreurConflit)', async () => {
    let t = 0;
    const d = creerDepotLocal(stockageMemoire(), { horloge: () => new Date(Date.UTC(2026, 0, 1, 0, 0, t++)) });
    const cree = await d.creer('u1', 'Dossier', situationVierge('2026-01-01'));
    const ongletA = await d.enregistrer({ ...cree, nom: 'Onglet A' });
    await expect(d.enregistrer({ ...cree, nom: 'Onglet B' })).rejects.toBeInstanceOf(ErreurConflit);
    await expect(d.enregistrer({ ...ongletA, nom: 'Onglet A bis' })).resolves.toMatchObject({ nom: 'Onglet A bis' });
  });
});

describe('Export et import de dossiers', () => {
  it('fait un aller-retour sans perte pour chaque exemple', () => {
    for (const ex of EXEMPLES) {
      const situation = ex.creer();
      const { nom, situation: relue } = importerDossier(exporterDossier(ex.titre, situation));
      expect(nom).toBe(ex.titre);
      expect(relue).toEqual(situation);
    }
  });

  it('rejette les fichiers qui ne sont pas des dossiers', () => {
    expect(() => importerDossier('pas du json')).toThrow(ErreurFormat);
    expect(() => importerDossier(JSON.stringify({ format: 'autre' }))).toThrow(ErreurFormat);
    expect(() => importerDossier(JSON.stringify({ format: 'simsuccess-dossier', version: 99, situation: {} }))).toThrow(/plus récente/);
    expect(() => importerDossier(JSON.stringify({ format: 'simsuccess-dossier', version: 1, situation: { famille: 1 } }))).toThrow(ErreurFormat);
  });

  it('complète et assainit une situation partielle ou altérée', () => {
    const s = normaliserSituation({
      defunt: { age: 'quatre-vingts', regime: 'inconnu' },
      famille: { enfants: [{ nom: 'Alice' }, 'intrus'], conjoint: { statut: 'marie', age: 70 } },
      patrimoine: { biensPropres: 100_000, dettesPropres: null },
      optionConjoint: 'option-fantaisiste',
    });
    expect(s.defunt.age).toBe(75);
    expect(s.defunt.regime).toBe('communaute_reduite_aux_acquets');
    expect(s.famille.enfants).toHaveLength(1);
    expect(s.famille.enfants[0]).toMatchObject({ nom: 'Alice', vivant: true, commun: true, descendants: [] });
    expect(s.famille.enfants[0]?.id).toBeTruthy();
    expect(s.patrimoine).toMatchObject({ biensPropres: 100_000, dettesPropres: 0 });
    expect(s.optionConjoint).toBe('usufruit_total');
  });

  it('lit la renonciation et les collatéraux ordinaires, avec des valeurs par défaut sûres', () => {
    const s = normaliserSituation({
      defunt: {},
      patrimoine: {},
      famille: {
        enfants: [
          { nom: 'Alice', renonce: true, descendants: [{ nom: 'Emma', renonce: 'oui' }] },
          { nom: 'Bruno', vivant: false, renonce: true },
        ],
        collateraux: [
          { nom: 'Oncle', branche: 'maternelle', generationsAuteurCommun: 2, generationsDepuisAuteurCommun: 1, renonce: true },
          { nom: 'Altéré', branche: 'inconnue', generationsAuteurCommun: 1.5, generationsDepuisAuteurCommun: -3 },
          'intrus',
        ],
      },
    });
    expect(s.famille.enfants[0]).toMatchObject({ vivant: true, renonce: true });
    expect(s.famille.enfants[0]?.descendants[0]).toMatchObject({ nom: 'Emma', renonce: false });
    // Un prédécédé ne peut pas renoncer.
    expect(s.famille.enfants[1]).toMatchObject({ vivant: false, renonce: false });
    expect(s.famille.collateraux).toHaveLength(2);
    expect(s.famille.collateraux[0]).toMatchObject({ branche: 'maternelle', generationsAuteurCommun: 2, generationsDepuisAuteurCommun: 1, renonce: true });
    expect(s.famille.collateraux[1]).toMatchObject({ branche: 'paternelle', generationsAuteurCommun: 2, generationsDepuisAuteurCommun: 1, renonce: false });
    // Dossier d'une version antérieure : ni renonciation ni collatéraux.
    const ancien = normaliserSituation({ defunt: {}, patrimoine: {}, famille: { enfants: [{ nom: 'Alice' }] } });
    expect(ancien.famille.enfants[0]?.renonce).toBe(false);
    expect(ancien.famille.collateraux).toEqual([]);
  });

  it('produit un nom de fichier sûr', () => {
    expect(nomFichierExport('Succession Dupont — été 2026')).toBe('succession-dupont-ete-2026.simsuccess.json');
    expect(nomFichierExport('   ')).toBe('dossier.simsuccess.json');
  });
});

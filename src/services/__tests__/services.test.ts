import { describe, expect, it } from 'vitest';
import { hypothesesSecondDecesParDefaut, situationVierge, type HypothesesSecondDeces } from '../../engine';
import { EXEMPLES } from '../../ui/simulateur/exemples';
import { creerServiceAuthLocal, ErreurAuth } from '../auth';
import { creerDepotLocal, ErreurConflit } from '../dossiers';
import { ErreurFormat, exporterDossier, importerDossier, nomFichierExport, normaliserHypothesesSecondDeces, normaliserSituation } from '../format';
import { ErreurStockage, stockageMemoire, stockageNavigateur } from '../stockage';

const auth = (stockage = stockageMemoire()) => creerServiceAuthLocal(stockage, { iterations: 1_000 });

/** Hypothèses du second décès différentes de celles par défaut sur chaque champ. */
const hypothesesTest = (): HypothesesSecondDeces => ({
  patrimoinePropre: 150_000,
  inclurePartCommunaute: false,
  inclureBiensRecus: false,
  delaiAnnees: 8,
  donationsConjoint: [{ id: 'don-1', beneficiaireId: 'e1', montant: 50_000, montantExonere: 0, date: '2024-03-01', nature: 'avancement_de_part' }],
});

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

  it('enregistre les hypothèses du second décès avec le dossier et les copie à la duplication', async () => {
    const stockage = stockageMemoire();
    const d = depot(stockage);
    expect((await d.creer('u1', 'Par défaut', situationVierge())).hypothesesSecondDeces).toEqual(hypothesesSecondDecesParDefaut());

    const cree = await d.creer('u1', 'Dossier', situationVierge('2026-09-29'), hypothesesTest());
    await d.enregistrer({ ...cree, hypothesesSecondDeces: { ...cree.hypothesesSecondDeces, delaiAnnees: 12 } });
    // Relecture par un nouveau dépôt sur le même stockage : rien n'est gardé en mémoire.
    const relu = await depot(stockage).obtenir('u1', cree.id);
    expect(relu?.hypothesesSecondDeces).toEqual({ ...hypothesesTest(), delaiAnnees: 12 });

    const copie = await d.dupliquer('u1', cree.id);
    expect(copie.hypothesesSecondDeces).toEqual(relu?.hypothesesSecondDeces);
    expect(copie.hypothesesSecondDeces).not.toBe(relu?.hypothesesSecondDeces);
  });

  it('dossier enregistré par une version antérieure : hypothèses par défaut, ou assainies si altérées', async () => {
    const ancien = { id: 'a', nom: 'Ancien', creeLe: '2026-01-01T00:00:00.000Z', modifieLe: '2026-01-01T00:00:00.000Z', situation: situationVierge('2026-09-29') };
    const altere = { ...ancien, id: 'b', hypothesesSecondDeces: { patrimoinePropre: '200000', delaiAnnees: 5, donationsConjoint: 'aucune' } };
    const d = depot(stockageMemoire({ 'simsuccess:dossiers:u1': JSON.stringify([ancien, altere]) }));
    expect((await d.obtenir('u1', 'a'))?.hypothesesSecondDeces).toEqual(hypothesesSecondDecesParDefaut());
    expect((await d.obtenir('u1', 'b'))?.hypothesesSecondDeces).toEqual({ ...hypothesesSecondDecesParDefaut(), delaiAnnees: 5 });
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

  it('fait un aller-retour des hypothèses du second décès', () => {
    const situation = EXEMPLES.find((e) => e.id === 'communaute-usufruit')!.creer();
    const texte = exporterDossier('Succession Dupont', situation, hypothesesTest());
    expect(JSON.parse(texte)).toMatchObject({ format: 'simsuccess-dossier', version: 1, hypothesesSecondDeces: hypothesesTest() });
    const relu = importerDossier(texte);
    expect(relu.situation).toEqual(situation);
    expect(relu.hypothesesSecondDeces).toEqual(hypothesesTest());
  });

  it('lit un fichier de l’ancien format, sans hypothèses du second décès', () => {
    // Fichier tel qu'exporté avant l'ajout des hypothèses : mêmes format et version, sans le champ.
    const ancien = JSON.stringify({ format: 'simsuccess-dossier', version: 1, exporteLe: '2026-06-01T08:00:00.000Z', nom: 'Ancien', situation: situationVierge('2026-05-15') });
    const { nom, situation, hypothesesSecondDeces } = importerDossier(ancien);
    expect(nom).toBe('Ancien');
    expect(situation.dateDeces).toBe('2026-05-15');
    expect(hypothesesSecondDeces).toEqual(hypothesesSecondDecesParDefaut());
  });

  it('assainit des hypothèses du second décès altérées', () => {
    const h = normaliserHypothesesSecondDeces(
      {
        patrimoinePropre: 'beaucoup',
        inclurePartCommunaute: false,
        inclureBiensRecus: 'oui',
        delaiAnnees: Number.NaN,
        donationsConjoint: [{ beneficiaireId: 'e1', montant: 20_000 }, 'intrus', null],
        inconnu: true,
      },
      situationVierge('2026-05-15'),
    );
    expect(h).toMatchObject({ patrimoinePropre: 0, inclurePartCommunaute: false, inclureBiensRecus: true, delaiAnnees: 0 });
    expect(h).not.toHaveProperty('inconnu');
    expect(h.donationsConjoint).toHaveLength(1);
    expect(h.donationsConjoint[0]).toMatchObject({ beneficiaireId: 'e1', montant: 20_000, montantExonere: 0, date: '2026-05-15', nature: 'avancement_de_part' });
    expect(h.donationsConjoint[0]?.id).toBeTruthy();
    expect(normaliserHypothesesSecondDeces('pas un objet')).toEqual(hypothesesSecondDecesParDefaut());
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

  it('produit un nom de fichier sûr', () => {
    expect(nomFichierExport('Succession Dupont — été 2026')).toBe('succession-dupont-ete-2026.simsuccess.json');
    expect(nomFichierExport('   ')).toBe('dossier.simsuccess.json');
  });
});

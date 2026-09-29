import { ecrireJson, lireJson, type Stockage } from './stockage';

/**
 * Authentification de l'espace client.
 *
 * ⚠️ L'implémentation fournie (`creerServiceAuthLocal`) est une DÉMONSTRATION : les comptes sont
 * stockés dans le navigateur de l'utilisateur. Les mots de passe sont dérivés (PBKDF2-SHA-256, sel
 * aléatoire) et jamais conservés en clair, mais cela n'offre aucune sécurité réelle : toute personne
 * ayant accès au navigateur accède aux données. Pour une mise en production, remplacer cette
 * implémentation par un service serveur respectant la même interface `ServiceAuth`.
 */

export interface Utilisateur {
  id: string;
  nom: string;
  email: string;
  creeLe: string;
  demo: boolean;
}

export interface ServiceAuth {
  utilisateurCourant(): Promise<Utilisateur | null>;
  inscrire(params: { nom: string; email: string; motDePasse: string }): Promise<Utilisateur>;
  connecter(email: string, motDePasse: string): Promise<Utilisateur>;
  ouvrirSessionDemo(): Promise<Utilisateur>;
  deconnecter(): Promise<void>;
  mettreAJourProfil(id: string, params: { nom: string; email: string }): Promise<Utilisateur>;
  changerMotDePasse(id: string, ancien: string, nouveau: string): Promise<void>;
  supprimerCompte(id: string, motDePasse: string | null): Promise<void>;
}

export type CodeErreurAuth =
  | 'email_invalide'
  | 'email_deja_utilise'
  | 'mot_de_passe_trop_court'
  | 'nom_requis'
  | 'identifiants_invalides'
  | 'compte_introuvable';

export const LONGUEUR_MIN_MOT_DE_PASSE = 8;

const MESSAGES: Record<CodeErreurAuth, string> = {
  email_invalide: 'Adresse e-mail invalide.',
  email_deja_utilise: 'Un compte existe déjà avec cette adresse e-mail.',
  mot_de_passe_trop_court: `Le mot de passe doit comporter au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.`,
  nom_requis: 'Le nom est obligatoire.',
  identifiants_invalides: 'Adresse e-mail ou mot de passe incorrect.',
  compte_introuvable: 'Compte introuvable.',
};

export class ErreurAuth extends Error {
  constructor(readonly code: CodeErreurAuth) {
    super(MESSAGES[code]);
    this.name = 'ErreurAuth';
  }
}

interface CompteStocke {
  id: string;
  nom: string;
  email: string;
  sel: string;
  empreinte: string;
  iterations: number;
  creeLe: string;
  demo: boolean;
}

const CLE_COMPTES = 'simsuccess:comptes';
const CLE_SESSION = 'simsuccess:session';
const EMAIL_DEMO = 'demo@simsuccess.example';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function creerServiceAuthLocal(
  stockage: Stockage,
  options: { iterations?: number; crypto?: Crypto; horloge?: () => Date } = {},
): ServiceAuth {
  const iterations = options.iterations ?? 120_000;
  const cr = options.crypto ?? globalThis.crypto;
  const maintenant = () => (options.horloge?.() ?? new Date()).toISOString();

  const comptes = () => lireJson<CompteStocke[]>(stockage, CLE_COMPTES, []);
  const enregistrerComptes = (c: CompteStocke[]) => ecrireJson(stockage, CLE_COMPTES, c);
  const publier = (c: CompteStocke): Utilisateur => ({ id: c.id, nom: c.nom, email: c.email, creeLe: c.creeLe, demo: c.demo });
  const ouvrirSession = (c: CompteStocke) => ecrireJson(stockage, CLE_SESSION, { utilisateurId: c.id, ouverteLe: maintenant() });

  async function deriver(motDePasse: string, selB64: string, iter: number): Promise<string> {
    const cle = await cr.subtle.importKey('raw', new TextEncoder().encode(motDePasse), 'PBKDF2', false, ['deriveBits']);
    const bits = await cr.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: versOctets(selB64), iterations: iter }, cle, 256);
    return versBase64(new Uint8Array(bits));
  }

  async function nouveauSecret(motDePasse: string) {
    const sel = versBase64(cr.getRandomValues(new Uint8Array(16)));
    return { sel, empreinte: await deriver(motDePasse, sel, iterations), iterations };
  }

  async function verifier(c: CompteStocke, motDePasse: string): Promise<boolean> {
    return egaliteConstante(await deriver(motDePasse, c.sel, c.iterations), c.empreinte);
  }

  function controlerIdentite(nom: string, email: string): { nom: string; email: string } {
    const n = nom.trim();
    const e = email.trim().toLowerCase();
    if (!n) throw new ErreurAuth('nom_requis');
    if (!EMAIL.test(e)) throw new ErreurAuth('email_invalide');
    return { nom: n, email: e };
  }

  function controlerMotDePasse(m: string) {
    if (m.length < LONGUEUR_MIN_MOT_DE_PASSE) throw new ErreurAuth('mot_de_passe_trop_court');
  }

  return {
    async utilisateurCourant() {
      const session = lireJson<{ utilisateurId?: string } | null>(stockage, CLE_SESSION, null);
      const c = session?.utilisateurId ? comptes().find((x) => x.id === session.utilisateurId) : undefined;
      return c ? publier(c) : null;
    },

    async inscrire({ nom, email, motDePasse }) {
      const identite = controlerIdentite(nom, email);
      controlerMotDePasse(motDePasse);
      const liste = comptes();
      if (liste.some((c) => c.email === identite.email)) throw new ErreurAuth('email_deja_utilise');
      const compte: CompteStocke = { id: cr.randomUUID(), ...identite, ...(await nouveauSecret(motDePasse)), creeLe: maintenant(), demo: false };
      enregistrerComptes([...liste, compte]);
      ouvrirSession(compte);
      return publier(compte);
    },

    async connecter(email, motDePasse) {
      const c = comptes().find((x) => x.email === email.trim().toLowerCase() && !x.demo);
      // Dérivation effectuée même si le compte n'existe pas, pour ne pas révéler son existence par le temps de réponse.
      const ok = c ? await verifier(c, motDePasse) : (await deriver(motDePasse, versBase64(new Uint8Array(16)), iterations), false);
      if (!c || !ok) throw new ErreurAuth('identifiants_invalides');
      ouvrirSession(c);
      return publier(c);
    },

    async ouvrirSessionDemo() {
      const liste = comptes();
      let c = liste.find((x) => x.demo);
      if (!c) {
        // Mot de passe aléatoire jamais communiqué : le compte de démonstration ne s'ouvre que par ce bouton.
        const secret = versBase64(cr.getRandomValues(new Uint8Array(24)));
        c = { id: cr.randomUUID(), nom: 'Compte de démonstration', email: EMAIL_DEMO, ...(await nouveauSecret(secret)), creeLe: maintenant(), demo: true };
        enregistrerComptes([...liste, c]);
      }
      ouvrirSession(c);
      return publier(c);
    },

    async deconnecter() {
      stockage.supprimer(CLE_SESSION);
    },

    async mettreAJourProfil(id, { nom, email }) {
      const identite = controlerIdentite(nom, email);
      const liste = comptes();
      const c = liste.find((x) => x.id === id);
      if (!c) throw new ErreurAuth('compte_introuvable');
      if (liste.some((x) => x.id !== id && x.email === identite.email)) throw new ErreurAuth('email_deja_utilise');
      const maj = { ...c, ...identite };
      enregistrerComptes(liste.map((x) => (x.id === id ? maj : x)));
      return publier(maj);
    },

    async changerMotDePasse(id, ancien, nouveau) {
      const liste = comptes();
      const c = liste.find((x) => x.id === id);
      if (!c) throw new ErreurAuth('compte_introuvable');
      if (!(await verifier(c, ancien))) throw new ErreurAuth('identifiants_invalides');
      controlerMotDePasse(nouveau);
      const maj = { ...c, ...(await nouveauSecret(nouveau)) };
      enregistrerComptes(liste.map((x) => (x.id === id ? maj : x)));
    },

    async supprimerCompte(id, motDePasse) {
      const liste = comptes();
      const c = liste.find((x) => x.id === id);
      if (!c) throw new ErreurAuth('compte_introuvable');
      if (!c.demo && (motDePasse === null || !(await verifier(c, motDePasse)))) throw new ErreurAuth('identifiants_invalides');
      enregistrerComptes(liste.filter((x) => x.id !== id));
      stockage.supprimer(CLE_SESSION);
    },
  };
}

function versBase64(octets: Uint8Array): string {
  let s = '';
  for (const o of octets) s += String.fromCharCode(o);
  return btoa(s);
}

function versOctets(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const octets = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) octets[i] = s.charCodeAt(i);
  return octets;
}

function egaliteConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

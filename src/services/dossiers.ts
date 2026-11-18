import { hypothesesSecondDecesParDefaut, type HypothesesSecondDeces, type SimulationInput } from '../engine';
import { normaliserHypothesesSecondDeces, normaliserSituation } from './format';
import { ecrireJson, lireJson, type Stockage } from './stockage';

export interface Dossier {
  id: string;
  proprietaireId: string;
  nom: string;
  creeLe: string;
  modifieLe: string;
  situation: SimulationInput;
  /**
   * Hypothèses du comparateur des options du conjoint (second décès). Rangées à côté de la situation, et non
   * dedans : elles ne servent pas au calcul du premier décès. Un dossier enregistré sans elles (version
   * antérieure) reçoit les hypothèses par défaut à la lecture.
   */
  hypothesesSecondDeces: HypothesesSecondDeces;
}

/** Le dossier a été modifié ailleurs (autre onglet, autre appareil) depuis sa lecture. */
export class ErreurConflit extends Error {
  constructor() {
    super('Ce dossier a été modifié dans un autre onglet depuis son ouverture.');
    this.name = 'ErreurConflit';
  }
}

/**
 * Dépôt des dossiers de simulation d'un utilisateur. Interface asynchrone pour pouvoir brancher
 * un service distant sans modifier l'interface utilisateur.
 *
 * `enregistrer` applique un contrôle de concurrence optimiste : le dossier transmis doit porter la date
 * de modification de la version enregistrée, sinon une `ErreurConflit` est levée.
 */
export interface DepotDossiers {
  lister(proprietaireId: string): Promise<Dossier[]>;
  obtenir(proprietaireId: string, id: string): Promise<Dossier | null>;
  /** Sans hypothèses du second décès, le dossier reçoit `hypothesesSecondDecesParDefaut()`. */
  creer(proprietaireId: string, nom: string, situation: SimulationInput, hypothesesSecondDeces?: HypothesesSecondDeces): Promise<Dossier>;
  enregistrer(dossier: Dossier): Promise<Dossier>;
  dupliquer(proprietaireId: string, id: string): Promise<Dossier>;
  supprimer(proprietaireId: string, id: string): Promise<void>;
  supprimerTout(proprietaireId: string): Promise<void>;
}

const cle = (proprietaireId: string) => `simsuccess:dossiers:${proprietaireId}`;

export function creerDepotLocal(
  stockage: Stockage,
  options: { horloge?: () => Date; genererId?: () => string } = {},
): DepotDossiers {
  const maintenant = () => (options.horloge?.() ?? new Date()).toISOString();
  const genererId = options.genererId ?? (() => globalThis.crypto.randomUUID());

  const charger = (p: string): Dossier[] =>
    lireJson<unknown[]>(stockage, cle(p), []).flatMap((brut) => {
      // Un dossier illisible (version antérieure, stockage altéré) est ignoré plutôt que de bloquer l'espace.
      try {
        const d = brut as Dossier;
        if (typeof d.id !== 'string') return [];
        const situation = normaliserSituation(d.situation);
        return [
          {
            ...d,
            proprietaireId: p,
            nom: String(d.nom ?? 'Sans titre'),
            situation,
            hypothesesSecondDeces: normaliserHypothesesSecondDeces(d.hypothesesSecondDeces, situation),
          },
        ];
      } catch {
        return [];
      }
    });
  const sauver = (p: string, dossiers: Dossier[]) => ecrireJson(stockage, cle(p), dossiers);
  const parDateDecroissante = (a: Dossier, b: Dossier) => b.modifieLe.localeCompare(a.modifieLe);

  return {
    async lister(p) {
      return charger(p).toSorted(parDateDecroissante);
    },
    async obtenir(p, id) {
      return charger(p).find((d) => d.id === id) ?? null;
    },
    async creer(p, nom, situation, hypothesesSecondDeces = hypothesesSecondDecesParDefaut()) {
      const t = maintenant();
      const d: Dossier = { id: genererId(), proprietaireId: p, nom: nom.trim() || 'Sans titre', creeLe: t, modifieLe: t, situation, hypothesesSecondDeces };
      sauver(p, [...charger(p), d]);
      return d;
    },
    async enregistrer(dossier) {
      const liste = charger(dossier.proprietaireId);
      const actuel = liste.find((d) => d.id === dossier.id);
      if (!actuel) throw new Error('Dossier introuvable');
      if (actuel.modifieLe !== dossier.modifieLe) throw new ErreurConflit();
      const maj: Dossier = { ...dossier, nom: dossier.nom.trim() || 'Sans titre', modifieLe: maintenant() };
      sauver(dossier.proprietaireId, liste.map((d) => (d.id === dossier.id ? maj : d)));
      return maj;
    },
    async dupliquer(p, id) {
      const source = charger(p).find((d) => d.id === id);
      if (!source) throw new Error('Dossier introuvable');
      return this.creer(p, `${source.nom} (copie)`, structuredClone(source.situation), structuredClone(source.hypothesesSecondDeces));
    },
    async supprimer(p, id) {
      sauver(p, charger(p).filter((d) => d.id !== id));
    },
    async supprimerTout(p) {
      stockage.supprimer(cle(p));
    },
  };
}

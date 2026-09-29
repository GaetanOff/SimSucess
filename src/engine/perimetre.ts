import type { Alerte, CasHorsPerimetre, SimulationInput } from './types';

export const LIBELLES_HORS_PERIMETRE: Record<CasHorsPerimetre, { titre: string; message: string }> = {
  assuranceVie: {
    titre: 'Contrat(s) d’assurance-vie',
    message:
      'Assurance-vie : non gérée. Les capitaux sont hors succession (C. assur. art. L132-12) et relèvent d’une fiscalité propre (CGI art. 757 B et 990 I) ; ils ne sont pas pris en compte.',
  },
  sci: {
    titre: 'Parts de SCI',
    message: 'SCI : non gérée. La valorisation des parts sociales (décote, comptes courants) n’est pas calculée ; saisir le cas échéant la valeur des parts en biens propres ou communs.',
  },
  demembrementPreexistant: {
    titre: 'Démembrement préexistant',
    message: 'Démembrement préexistant (usufruit ou nue-propriété détenus par le défunt) : non géré (CGI art. 1133 notamment).',
  },
  international: {
    titre: 'Élément d’extranéité',
    message: 'Succession internationale : non gérée (règlement UE n° 650/2012, conventions fiscales, CGI art. 750 ter).',
  },
  adoptionSimple: {
    titre: 'Enfant adopté en la forme simple',
    message: 'Adoption simple : non gérée (C. civ. art. 368 ; fiscalité de CGI art. 786). L’enfant adopté simple est traité comme un enfant par le sang.',
  },
  dutreil: {
    titre: 'Pacte Dutreil',
    message: 'Pacte Dutreil : non géré (exonération partielle de CGI art. 787 B et 787 C non appliquée).',
  },
};

/** Signale les situations hors du périmètre de la V1 : le calcul est effectué sans en tenir compte. */
export function verifierPerimetre(input: SimulationInput): Alerte[] {
  return (Object.keys(LIBELLES_HORS_PERIMETRE) as CasHorsPerimetre[])
    .filter((cas) => input.horsPerimetre[cas])
    .map((cas) => ({
      niveau: 'hors_perimetre' as const,
      code: `hors_perimetre_${cas}`,
      message: LIBELLES_HORS_PERIMETRE[cas].message,
      etape: 'defunt' as const,
    }));
}

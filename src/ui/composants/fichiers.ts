/** Propose au navigateur d'enregistrer un fichier texte. */
export function telecharger(nomFichier: string, contenu: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nomFichier;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function lireFichierTexte(fichier: File): Promise<string> {
  return fichier.text();
}

/**
 * Pré-génération HTML des pages publiques, après `vite build` et `vite build --ssr src/entree-serveur.tsx`.
 *
 * - dist/<chemin>/index.html : page rendue (contenu, titre, description), hydratée côté navigateur ;
 * - dist/app.html : coquille vide, à servir pour toutes les autres routes (espace client) — règle
 *   « SPA fallback » de l'hébergeur (voir public/_redirects et le README) ;
 * - dist/robots.txt et, si la variable SITE_URL est définie, dist/sitemap.xml.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(racine, 'dist');
const serveur = join(racine, 'dist-serveur', 'entree-serveur.js');

const { rendre, PAGES_PUBLIQUES, titreComplet } = await import(pathToFileURL(serveur).href);
const gabarit = await readFile(join(dist, 'index.html'), 'utf8');
const echapper = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function remplacer(html, motif, valeur) {
  if (!motif.test(html)) throw new Error(`Gabarit inattendu : ${motif} introuvable dans dist/index.html`);
  return html.replace(motif, valeur);
}

await writeFile(join(dist, 'app.html'), gabarit);

for (const page of PAGES_PUBLIQUES) {
  const contenu = await rendre(page.chemin);
  const titre = echapper(titreComplet(page.titre));
  const description = echapper(page.description);
  let html = gabarit;
  html = remplacer(html, /<title>[^<]*<\/title>/, `<title>${titre}</title>`);
  html = remplacer(html, /(<meta\s+name="description"\s+content=")[^"]*(")/, `$1${description}$2`);
  html = remplacer(html, /(<meta\s+property="og:title"\s+content=")[^"]*(")/, `$1${titre}$2`);
  html = remplacer(html, /(<meta\s+property="og:description"\s+content=")[^"]*(")/, `$1${description}$2`);
  html = remplacer(html, /<div id="root"><\/div>/, `<div id="root" data-chemin="${page.chemin}">${contenu}</div>`);
  const fichier = page.chemin === '/' ? join(dist, 'index.html') : join(dist, page.chemin, 'index.html');
  await mkdir(dirname(fichier), { recursive: true });
  await writeFile(fichier, html);
}

const site = process.env.SITE_URL?.replace(/\/+$/, '');
const robots = ['User-agent: *', 'Disallow: /espace/', ...(site ? [`Sitemap: ${site}/sitemap.xml`] : [])].join('\n');
await writeFile(join(dist, 'robots.txt'), `${robots}\n`);
if (site) {
  const urls = PAGES_PUBLIQUES.map((p) => `  <url><loc>${site}${p.chemin}</loc></url>`).join('\n');
  await writeFile(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
}

await rm(join(racine, 'dist-serveur'), { recursive: true, force: true });
console.log(`Pré-génération : ${PAGES_PUBLIQUES.length} pages publiques${site ? ' + sitemap.xml' : ' (définir SITE_URL pour générer sitemap.xml)'}.`);

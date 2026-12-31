import type { Db } from '../db/client.ts';
import { CATALOG } from '../scenarios/catalog.ts';
import { resolveFaceIds } from './assign.ts';
import { faceRequest } from './prospect.ts';

// Photos des prospects du catalogue public, attribuées au démarrage, juste après la synchronisation du catalogue
// et avant le premier affichage. Vus de tous, ils prennent en premier les photos HD de leur persona (le gérant
// pressé a son téléphone à l'oreille), quel que soit l'écran ouvert en premier après une mise en ligne ; les
// prospects des équipes prennent ensuite les autres, sans montrer deux fois la même. Déjà attribuées : une
// lecture, rien d'écrit. Base injoignable : rien d'enregistré, chaque page retombe sur un visage tiré de la clé.
export async function reserveCatalogFaces(db: Db): Promise<number[]> {
  return resolveFaceIds(
    db,
    CATALOG.map((entry) => faceRequest(entry.meta.language, entry.content.prospect, entry.content.context, null)),
  );
}

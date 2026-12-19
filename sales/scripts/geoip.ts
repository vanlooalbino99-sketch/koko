// Lancé avant « next build » : télécharge la base de localisation « IP to City Lite » de DB-IP (CC BY 4.0) dans
// GEOIP_DIR (.geoip par défaut). Ne bloque jamais la construction : sans base, les visites sont enregistrées sans
// ville (le pays vient alors de l'hébergeur s'il le fournit). GEOIP_DOWNLOAD=0 pour ne rien télécharger.
import { mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASN_FILES, GEOIP_FILES, geoipDir } from '../lib/analytics/geo.ts';
import { Mmdb } from '../lib/analytics/mmdb.ts';

const SOURCE = process.env.GEOIP_SOURCE || 'https://github.com/sapics/ip-location-db/releases/download/latest/';
const FRESH_DAYS = 20;

async function fetchOne(file: string, dir: string) {
  const dest = join(dir, file);
  try {
    if (Date.now() - statSync(dest).mtimeMs < FRESH_DAYS * 86_400_000) return `${file} : déjà à jour`;
  } catch {}
  const res = await fetch(SOURCE + file, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`${file} : HTTP ${res.status}`);
  const tmp = dest + '.part';
  writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
  try {
    const db = new Mmdb(tmp);
    db.close();
  } catch (error) {
    rmSync(tmp, { force: true });
    throw new Error(`${file} : fichier illisible (${(error as Error).message})`);
  }
  renameSync(tmp, dest);
  return `${file} : ${(statSync(dest).size / 1e6).toFixed(0)} Mo`;
}

if (process.env.GEOIP_DOWNLOAD === '0') {
  console.log('[geoip] téléchargement désactivé (GEOIP_DOWNLOAD=0).');
} else {
  const dir = geoipDir();
  mkdirSync(dir, { recursive: true });
  for (const file of [...Object.values(GEOIP_FILES), ...Object.values(ASN_FILES)]) {
    try {
      console.log('[geoip] ' + (await fetchOne(file, dir)));
    } catch (error) {
      console.warn('[geoip] ' + (error as Error).message + ' : les visites seront localisées au pays seulement.');
    }
  }
}

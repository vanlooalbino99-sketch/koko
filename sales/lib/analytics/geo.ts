import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ipBytes, Mmdb } from './mmdb.ts';

// Localisation d'un visiteur à la ville près, d'après son adresse IP, avec la base libre « IP to City Lite » de
// DB-IP (licence CC BY 4.0, https://db-ip.com), téléchargée pendant la construction (scripts/geoip.ts) dans
// GEOIP_DIR. L'adresse IP sert seulement à cette recherche : elle n'est jamais enregistrée.

export type Geo = { country: string | null; region: string | null; city: string | null; lat: number | null; lon: number | null };

const EMPTY: Geo = { country: null, region: null, city: null, lat: null, lon: null };

export const GEOIP_FILES = { v4: 'dbip-city-ipv4.mmdb', v6: 'dbip-city-ipv6.mmdb' } as const;
// Réseau (numéro d'AS) d'une adresse : base libre « IP to ASN Lite » de DB-IP (CC BY 4.0), même téléchargement.
export const ASN_FILES = { v4: 'dbip-asn-ipv4.mmdb', v6: 'dbip-asn-ipv6.mmdb' } as const;

export function geoipDir(): string {
  return process.env.GEOIP_DIR || join(process.cwd(), '.geoip');
}

type Readers = { v4: Mmdb | null; v6: Mmdb | null };
const holder = globalThis as typeof globalThis & { __bsGeoip?: Readers; __bsAsn?: Readers };

function open(file: string): Mmdb | null {
  const path = join(geoipDir(), file);
  if (!existsSync(path)) return null;
  try {
    return new Mmdb(path);
  } catch {
    return null;
  }
}

function readers(): Readers {
  holder.__bsGeoip ??= { v4: open(GEOIP_FILES.v4), v6: open(GEOIP_FILES.v6) };
  return holder.__bsGeoip;
}

function asnReaders(): Readers {
  holder.__bsAsn ??= { v4: open(ASN_FILES.v4), v6: open(ASN_FILES.v6) };
  return holder.__bsAsn;
}

export function geoipReady(): { v4: boolean; v6: boolean; asn: boolean } {
  const r = readers();
  const a = asnReaders();
  return { v4: Boolean(r.v4), v6: Boolean(r.v6), asn: Boolean(a.v4 && a.v6) };
}

// Réseaux de centres de données qui ne portent pas de vrais visiteurs : les robots de Meta (aperçu des liens publiés
// sur Facebook, Instagram, WhatsApp, vérification des publicités) arrivent avec un navigateur ordinaire, mais depuis
// le réseau de Meta. Les autres sont les grands hébergeurs (navigateurs automatiques loués). Les réseaux qui portent
// de vrais internautes (Cloudflare WARP, Akamai et Fastly pour le relais privé d'Apple) ne sont pas dans la liste.
export const DATACENTER_ASNS: ReadonlyMap<number, string> = new Map([
  [32934, 'Meta'],
  [63293, 'Meta'],
  [54115, 'Meta'],
  [16509, 'Amazon AWS'],
  [14618, 'Amazon AWS'],
  [8987, 'Amazon AWS'],
  [396982, 'Google Cloud'],
  [19527, 'Google'],
  [15169, 'Google'],
  [8075, 'Microsoft Azure'],
  [14061, 'DigitalOcean'],
  [16276, 'OVH'],
  [24940, 'Hetzner'],
  [63949, 'Linode'],
  [20473, 'Vultr'],
  [31898, 'Oracle Cloud'],
  [45102, 'Alibaba Cloud'],
  [132203, 'Tencent Cloud'],
  [12876, 'Scaleway'],
]);

const asnCache = new Map<string, number | null>();

export function asnOf(ip: string): number | null {
  if (!isPublicIp(ip)) return null;
  if (asnCache.has(ip)) return asnCache.get(ip)!;
  const b = ipBytes(ip);
  const a = asnReaders();
  const db = b && b.length === 4 ? a.v4 : a.v6;
  let asn: number | null = null;
  try {
    const rec = db?.get(ip) as Record<string, unknown> | null | undefined;
    const n = rec && typeof rec === 'object' ? rec.autonomous_system_number : null;
    asn = typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : null;
  } catch {
    asn = null;
  }
  asnCache.set(ip, asn);
  if (asnCache.size > 5000) asnCache.delete(asnCache.keys().next().value as string);
  return asn;
}

// Nom du réseau de centre de données d'où vient l'adresse (« Meta », « Amazon AWS »…), sinon null.
export function datacenterOf(ip: string): string | null {
  const asn = asnOf(ip);
  return asn ? (DATACENTER_ASNS.get(asn) ?? null) : null;
}

// Adresses privées, locales ou réservées : rien à localiser.
export function isPublicIp(ip: string): boolean {
  const b = ipBytes(ip);
  if (!b) return false;
  if (b.length === 4) {
    const [a, c] = b;
    return !(a === 0 || a === 10 || a === 127 || (a === 100 && c >= 64 && c <= 127) || (a === 169 && c === 254) || (a === 172 && c >= 16 && c <= 31) || (a === 192 && c === 168) || a >= 224);
  }
  if (b.every((x, i) => x === 0 || (i === 15 && x === 1))) return false; // :: et ::1
  if ((b[0] & 0xfe) === 0xfc) return false; // fc00::/7
  if (b[0] === 0xfe && (b[1] & 0xc0) === 0x80) return false; // fe80::/10
  return (b[0] & 0xe0) === 0x20; // seules les adresses mondiales 2000::/3
}

const str = (v: unknown, max = 80) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const coord = (v: unknown, limit: number) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit ? Math.round(v * 100) / 100 : null);

// Petit cache des dernières adresses (un visiteur envoie un signal toutes les 25 secondes).
const cache = new Map<string, Geo>();

export function locateIp(ip: string, fallbackCountry?: string | null): Geo {
  const country = fallbackCountry && /^[A-Z]{2}$/.test(fallbackCountry) && fallbackCountry !== 'XX' && fallbackCountry !== 'T1' ? fallbackCountry : null;
  if (!isPublicIp(ip)) return { ...EMPTY, country };
  const hit = cache.get(ip);
  if (hit) return hit;
  const b = ipBytes(ip);
  const r = readers();
  const db = b && b.length === 4 ? r.v4 : r.v6;
  let geo: Geo = { ...EMPTY, country };
  try {
    const rec = db?.get(ip) as Record<string, unknown> | null | undefined;
    if (rec && typeof rec === 'object') {
      const cc = str(rec.country_code, 2)?.toUpperCase() ?? null;
      geo = {
        country: cc && /^[A-Z]{2}$/.test(cc) && cc !== 'ZZ' ? cc : country,
        region: str(rec.state1),
        city: str(rec.city)?.replace(/\s*\(.*\)$/, '') || null,
        lat: coord(rec.latitude, 90),
        lon: coord(rec.longitude, 180),
      };
    }
  } catch {
    // Base illisible : on garde au moins le pays fourni par l'hébergeur.
  }
  cache.set(ip, geo);
  if (cache.size > 5000) cache.delete(cache.keys().next().value as string);
  return geo;
}

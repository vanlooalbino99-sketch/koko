// ElevenLabs dans le CRM : une seule clé pour la voix off de la formation et pour la voix des prospects des
// Simulations IA. La clé collée par un administrateur (chiffrée dans settings `voix_eleven`) passe avant la variable
// ELEVENLABS_API_KEY du serveur : on peut donc toujours en mettre une depuis le CRM, et la retirer rend la main à la
// variable. La clé n'est jamais renvoyée au navigateur.
import { getSetting, setSetting } from './store.js';
import { coffre } from './coffre.js';

export const API_ELEVEN = 'https://api.elevenlabs.io';
export const ID_VOIX = /^[A-Za-z0-9]{8,40}$/;
// Clés de l'API ElevenLabs : « sk_ » suivi de lettres et de chiffres (les anciennes n'ont pas de préfixe).
export const CLE_ELEVEN = /^[A-Za-z0-9_-]{20,200}$/;
const LISTE_MS = 10 * 60 * 1000;

const CANADA = /canad|qu[ée]b[ée]c|acadi|montr[ée]al|fr-ca\b/i;
const FRANCE = /parisian|paris|france|metropolitan|fr-fr\b/i;
// Français parlé nativement par une voix du compte : 'france', 'canada' ou null. Les voix toutes faites d'ElevenLabs
// sont anglaises : elles savent lire le français (« fr » parmi leurs langues vérifiées) mais avec leur accent, que
// l'on entend comme québécois. Elles ne comptent donc pas comme françaises (même règle que le SaaS).
export function francais(v) {
  const verifiees = Array.isArray(v.verified_languages) ? v.verified_languages : [];
  const fr = verifiees.filter((l) => String((l && l.language) || '').toLowerCase().startsWith('fr'));
  const l = v.labels || {};
  const propre = [l.accent, l.language, l.locale, v.name, v.description].filter(Boolean).join(' | ');
  const verifie = fr.flatMap((x) => [x.accent, x.locale]).filter(Boolean).join(' | ');
  if (CANADA.test(propre) || CANADA.test(verifie)) return 'canada';
  const accent = String(l.accent || '').toLowerCase().trim();
  const etiquette = FRANCE.test(propre) || accent === 'french' || accent === 'standard french' || /^fr\b/i.test(String(l.language || '').trim());
  return etiquette || (fr.length > 0 && fr.length === verifiees.length) ? 'france' : null;
}

export function elevenlabs({ db, dataDir, appel = fetch }) {
  const { chiffrer, dechiffrer } = coffre(dataDir);
  let liste = null; // { at, cle, voix } : voix du compte, relues au plus toutes les 10 minutes

  async function cle() {
    const g = await getSetting(db, 'voix_eleven', null);
    if (g && g.cle) {
      try { return { cle: dechiffrer(g.cle), source: 'crm', at: g.at }; } catch { /* chiffrée avec un autre secret : on passe à la variable */ }
    }
    const env = String(process.env.ELEVENLABS_API_KEY || '').trim();
    return env ? { cle: env, source: 'env' } : null;
  }

  async function eleven(k, chemin, opts = {}) {
    const rep = await appel(API_ELEVEN + chemin, { ...opts, headers: { 'xi-api-key': k, ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) }, signal: opts.signal || AbortSignal.timeout(90000) });
    if (!rep.ok) {
      let d = null; try { d = (await rep.json()).detail; } catch { /* corps vide ou non JSON */ }
      const e = new Error((d && (d.message || d.status)) || 'HTTP ' + rep.status);
      e.status = rep.status; e.code = d && d.status;
      throw e;
    }
    return rep;
  }

  const lisible = (e) => {
    if (e.code === 'quota_exceeded') return 'Crédit ElevenLabs du mois épuisé : il revient au renouvellement (ou avec un plan payant).';
    if (e.code === 'api_key_id_used_as_api_key') return 'C’est l’identifiant de la clé, pas la clé : sur elevenlabs.io, créez une clé et copiez-la tout de suite (elle commence par sk_ et ne s’affiche qu’une fois).';
    if (e.status === 401) return 'Clé ElevenLabs refusée : vérifiez-la sur elevenlabs.io (Developers, API Keys).';
    if (e.status === 402 || e.code === 'paid_plan_required') return 'Cette voix demande un plan ElevenLabs payant : choisissez une voix de votre compte.';
    if (e.code === 'voice_not_found') return 'Cette voix n’est plus dans le compte ElevenLabs : choisissez-en une autre.';
    if (e.status === 429) return 'ElevenLabs est saturé pour le moment : réessayez dans un instant.';
    return 'ElevenLabs ne répond pas (' + (e.message || 'erreur') + ').';
  };

  async function voixDuCompte(k, { frais = false } = {}) {
    if (!frais && liste && liste.cle === k && Date.now() - liste.at < LISTE_MS) return liste.voix;
    const b = await (await eleven(k, '/v1/voices')).json();
    const voix = (b.voices || []).filter((v) => v && ID_VOIX.test(String(v.voice_id || ''))).map((v) => ({
      id: v.voice_id, nom: String(v.name || v.voice_id).slice(0, 80), categorie: v.category || '', genre: (v.labels && v.labels.gender) || '',
      accent: (v.labels && v.labels.accent) || '', langue: (v.labels && v.labels.language) || '', apercu: v.preview_url || '',
      francais: francais(v), moderee: !!(v.sharing && v.sharing.live_moderation_enabled),
    }));
    liste = { at: Date.now(), cle: k, voix };
    return voix;
  }

  // Nouvelle clé collée : vérifiée en lisant les voix du compte, puis gardée chiffrée. Les voix choisies qui ne sont
  // pas dans ce compte-là (autre compte ElevenLabs) sont oubliées : le CRM en reprend une du compte.
  async function enregistrer(k, par) {
    const voix = await voixDuCompte(k, { frais: true });
    await setSetting(db, 'voix_eleven', { cle: chiffrer(k), at: new Date().toISOString(), par });
    const ids = new Set(voix.map((v) => v.id));
    const f = await getSetting(db, 'voix_eleven_reglage', null);
    if (f && f.voix && !ids.has(f.voix)) await db.run('DELETE FROM settings WHERE key = ?', 'voix_eleven_reglage');
    const s = await getSetting(db, 'simulation_voix', null);
    if (s && ['f', 'h'].some((g) => s[g] && !ids.has(s[g].id))) {
      await setSetting(db, 'simulation_voix', { ...s, f: s.f && ids.has(s.f.id) ? s.f : null, h: s.h && ids.has(s.h.id) ? s.h : null });
    }
    return voix;
  }
  async function retirer() {
    await db.run('DELETE FROM settings WHERE key = ?', 'voix_eleven');
    liste = null;
  }

  // Crédits du mois (abonnement ElevenLabs), relus au plus une fois par minute.
  let credits = null;
  async function creditsDu(k) {
    if (credits && credits.cle === k && Date.now() - credits.at < 60000) return credits.valeur;
    const s = await (await eleven(k, '/v1/user/subscription')).json();
    const valeur = { utilises: s.character_count, limite: s.character_limit, plan: s.tier, renouvellement: s.next_character_count_reset_unix };
    credits = { at: Date.now(), cle: k, valeur };
    return valeur;
  }
  const oublierCredits = () => { credits = null; };

  return { cle, eleven, lisible, voixDuCompte, enregistrer, retirer, creditsDu, oublierCredits };
}

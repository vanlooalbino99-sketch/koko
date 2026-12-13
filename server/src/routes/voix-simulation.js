// /api/ia/voix : voix ElevenLabs du prospect dans les Simulations IA.
// Un administrateur colle la clé ElevenLabs (la même que pour la voix off de la formation, voir eleven.js), active
// les voix réalistes et peut fixer une voix de femme et une voix d'homme. Sinon, les voix françaises du compte sont
// réparties entre les prospects : un même prospect garde toujours la même voix. Chaque réplique est lue à la demande
// et n'est pas gardée. Garde-fous de crédit : l'interrupteur des administrateurs, 200 répliques par membre et par jour,
// 400 caractères par réplique. En cas d'échec, le navigateur reprend avec sa propre voix (bs-entrainement.js).
import express, { Router } from 'express';
import { getSetting, setSetting } from '../store.js';
import { peut } from '../acces.js';
import { elevenlabs, ID_VOIX, CLE_ELEVEN } from '../eleven.js';

const MODELE = process.env.ELEVENLABS_SIMULATION_MODEL || 'eleven_flash_v2_5';
const PAR_JOUR = 200, MAX_TEXTE = 400;
const ECHANTILLON = 'Allô, oui ? Je vous écoute, mais faites vite : j’ai une réunion dans cinq minutes.';
const texte = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
// FNV-1a 32 bits : la même graine (le nom du prospect) donne toujours la même voix.
function empreinte(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
}
// Voix que le CRM choisit seul pour un genre : jamais une voix clonée (souvent celle du vendeur) ni une voix dont
// l'auteur a activé la modération ; d'abord les voix de France, puis du Québec, puis les autres du même genre.
export function voixAuto(voix, genre) {
  const ok = voix.filter((v) => !v.moderee && v.categorie !== 'cloned');
  const g = genre === 'f' ? 'female' : 'male';
  const du = ok.filter((v) => String(v.genre).toLowerCase() === g);
  const fr = du.filter((v) => v.francais === 'france'), ca = du.filter((v) => v.francais === 'canada');
  const liste = fr.length ? fr : ca.length ? ca : du.length ? du : ok;
  return liste.slice().sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

export function voixSimulationRoutes({ db, dataDir, appel = fetch }) {
  const r = Router();
  const el = elevenlabs({ db, dataDir, appel });
  const quotas = new Map(); // membre → { jour, n }

  const admin = (req, res) => { if (req.user.role === 'admin') return true; res.status(403).json({ error: 'Réservé aux administrateurs.' }); return false; };
  const entrainement = (req, res) => { if (peut(req.user, 'entrainement')) return true; res.status(403).json({ error: 'Accès aux Simulations IA non autorisé.' }); return false; };
  const reglage = async () => ({ actif: false, f: null, h: null, ...(await getSetting(db, 'simulation_voix', {})) });
  function quota(req, res) {
    const jour = new Date().toISOString().slice(0, 10), q = quotas.get(req.user.id);
    const n = q && q.jour === jour ? q.n + 1 : 1;
    if (n > PAR_JOUR) { res.status(429).json({ error: 'Limite du jour atteinte pour les voix réalistes (garde-fou de crédit).', code: 'LIMITE' }); return false; }
    quotas.set(req.user.id, { jour, n });
    return true;
  }

  async function voixPour(k, g, genre, graine) {
    if (g[genre] && g[genre].id) return g[genre];
    const liste = voixAuto(await el.voixDuCompte(k), genre);
    if (!liste.length) throw Object.assign(new Error('aucune voix'), { code: 'aucune_voix' });
    const v = liste[empreinte(texte(graine, 120) || genre) % liste.length];
    return { id: v.id, nom: v.nom };
  }
  async function lire(k, voix, t) {
    const corps = { text: t, model_id: MODELE, voice_settings: { stability: 0.4, similarity_boost: 0.8, style: 0.2, use_speaker_boost: true } };
    if (/flash_v2_5|turbo_v2_5/.test(MODELE)) corps.language_code = 'fr';
    for (let essai = 0; ; essai++) {
      try {
        const rep = await el.eleven(k, `/v1/text-to-speech/${voix}?output_format=mp3_44100_64`, { method: 'POST', body: JSON.stringify(corps), signal: AbortSignal.timeout(30000) });
        const data = Buffer.from(await rep.arrayBuffer());
        if (!data.length) throw new Error('réponse vide');
        const type = String(rep.headers.get('content-type') || '').split(';')[0].trim();
        return { data, type: /^audio\/[a-z0-9.+-]+$/i.test(type) ? type : 'audio/mpeg' };
      } catch (e) {
        // Trop de lectures à la fois pour le plan ElevenLabs : on patiente un peu, deux fois au plus.
        if (e.status === 429 && e.code !== 'quota_exceeded' && essai < 2) { await new Promise((ok) => setTimeout(ok, 700 * (essai + 1))); continue; }
        throw e;
      }
    }
  }

  // État pour l'écran : les membres savent seulement si la voix réaliste est en service ; les administrateurs
  // voient aussi l'origine de la clé, l'interrupteur, les voix fixées et les crédits du mois.
  r.get('/etat', async (req, res) => {
    const c = await el.cle(), g = await reglage();
    const out = { cle: !!c, actif: !!(c && g.actif), admin: req.user.role === 'admin' };
    if (out.admin) {
      Object.assign(out, { source: c ? c.source : null, depuis: (c && c.at) || null, voulu: !!g.actif, voix: { f: g.f, h: g.h }, modele: MODELE });
      if (c) { try { out.credits = await el.creditsDu(c.cle); } catch (e) { out.credits = null; out.creditsErreur = el.lisible(e); } }
    }
    res.set('Cache-Control', 'no-store').json(out);
  });

  r.put('/cle', express.json({ limit: '4kb' }), async (req, res) => {
    if (!admin(req, res)) return;
    const k = String((req.body && req.body.cle) || '').replace(/\s+/g, '').slice(0, 200);
    if (!CLE_ELEVEN.test(k)) return res.status(400).json({ error: 'Ce n’est pas une clé ElevenLabs : elle commence en général par sk_ (elevenlabs.io, Developers, API Keys).' });
    try { await el.enregistrer(k, req.user.id); } catch (e) { return res.status(400).json({ error: el.lisible(e) }); }
    el.oublierCredits();
    // Coller une clé ici, c'est vouloir les voix réalistes : l'interrupteur passe sur « activé ».
    await setSetting(db, 'simulation_voix', { ...(await reglage()), actif: true });
    res.json({ cle: true, source: 'crm', actif: true });
  });

  r.delete('/cle', async (req, res) => {
    if (!admin(req, res)) return;
    await el.retirer(); el.oublierCredits();
    const c = await el.cle();
    res.json({ cle: !!c, source: c ? c.source : null });
  });

  // Interrupteur et voix fixées : { actif?: bool, f?: id ou '' (automatique), h?: id ou '' }.
  r.put('/reglage', express.json({ limit: '4kb' }), async (req, res) => {
    if (!admin(req, res)) return;
    const b = req.body || {}, suite = await reglage();
    if (typeof b.actif === 'boolean') suite.actif = b.actif;
    for (const genre of ['f', 'h']) {
      if (!(genre in b)) continue;
      const id = String(b[genre] || '');
      if (!id) { suite[genre] = null; continue; }
      if (!ID_VOIX.test(id)) return res.status(400).json({ error: 'Voix inconnue.' });
      const c = await el.cle();
      if (!c) return res.status(409).json({ error: 'Collez d’abord la clé ElevenLabs.' });
      let v;
      try { v = (await el.voixDuCompte(c.cle)).find((x) => x.id === id && !x.moderee); } catch (e) { return res.status(502).json({ error: el.lisible(e) }); }
      if (!v) return res.status(400).json({ error: 'Cette voix n’est pas utilisable dans le compte ElevenLabs.' });
      suite[genre] = { id: v.id, nom: v.nom };
    }
    await setSetting(db, 'simulation_voix', suite);
    res.json({ actif: !!suite.actif, voix: { f: suite.f, h: suite.h } });
  });

  // Voix du compte que l'on peut fixer (sans les voix modérées), et celles que le CRM répartit en automatique.
  r.get('/voix', async (req, res) => {
    if (!admin(req, res)) return;
    const c = await el.cle();
    if (!c) return res.status(409).json({ error: 'Collez d’abord la clé ElevenLabs.' });
    try {
      const voix = await el.voixDuCompte(c.cle, { frais: true });
      const court = (v) => ({ id: v.id, nom: v.nom });
      res.json({
        voix: voix.filter((v) => !v.moderee).map((v) => ({ id: v.id, nom: v.nom, genre: v.genre, accent: v.accent, langue: v.langue, francais: v.francais, clonee: v.categorie === 'cloned' })),
        auto: { f: voixAuto(voix, 'f').map(court), h: voixAuto(voix, 'h').map(court) },
      });
    } catch (e) { res.status(502).json({ error: el.lisible(e) }); }
  });

  // Court essai d'une voix (non gardé), pour choisir à l'oreille.
  r.post('/echantillon', express.json({ limit: '4kb' }), async (req, res) => {
    if (!admin(req, res)) return;
    const c = await el.cle(), v = String((req.body && req.body.voix) || '');
    if (!c) return res.status(409).json({ error: 'Collez d’abord la clé ElevenLabs.' });
    if (!ID_VOIX.test(v)) return res.status(400).json({ error: 'Voix inconnue.' });
    try { const a = await lire(c.cle, v, ECHANTILLON); res.set('Cache-Control', 'no-store').type(a.type).send(a.data); }
    catch (e) { res.status(502).json({ error: el.lisible(e) }); }
  });

  // Une réplique du prospect, lue par ElevenLabs : { texte, genre: 'f' | 'h', graine: nom du prospect }.
  // Réponse : le fichier audio, et le nom de la voix dans l'en-tête X-Voix (encodé pour les accents).
  r.post('/dire', express.json({ limit: '8kb' }), async (req, res) => {
    if (!entrainement(req, res)) return;
    const b = req.body || {}, t = texte(b.texte, MAX_TEXTE), genre = b.genre === 'f' ? 'f' : 'h';
    if (!t) return res.status(400).json({ error: 'Rien à lire.' });
    const c = await el.cle();
    let g = await reglage();
    if (!c || !g.actif) return res.status(409).json({ error: 'Les voix réalistes ne sont pas activées.', code: 'SANS_VOIX' });
    if (!quota(req, res)) return;
    for (let essai = 0; ; essai++) {
      let v;
      try { v = await voixPour(c.cle, g, genre, b.graine); }
      catch (e) { return res.status(e.code === 'aucune_voix' ? 409 : 502).json({ error: e.code === 'aucune_voix' ? 'Aucune voix utilisable dans le compte ElevenLabs.' : el.lisible(e), code: 'VOIX' }); }
      try {
        const a = await lire(c.cle, v.id, t);
        return res.set({ 'Cache-Control': 'no-store', 'X-Voix': encodeURIComponent(v.nom) }).type(a.type).send(a.data);
      } catch (e) {
        // Voix fixée retirée du compte entre-temps : on l'oublie et on reprend une voix automatique, une fois.
        if (e.code === 'voice_not_found' && g[genre] && g[genre].id === v.id && !essai) {
          g = { ...g, [genre]: null };
          await setSetting(db, 'simulation_voix', g);
          continue;
        }
        const grave = !(e.code === 'quota_exceeded' || e.status === 401 || e.status === 402 || e.status === 429);
        if (grave) console.error('[voix simulation]', e.status || '', e.code || '', e.message);
        return res.status(grave ? 502 : 409).json({ error: el.lisible(e), code: 'ELEVEN' });
      }
    }
  });

  return r;
}

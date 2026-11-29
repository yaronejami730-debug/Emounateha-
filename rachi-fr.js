// Rachi en français (Yarone, 29 nov 2026) : traduction du Rachi HÉBREU du Houmach du jour, affichée sous l'hébreu de Rachi, page Torah.
// Il n'existe pas de Rachi en français chez Sefaria : la traduction est faite depuis l'hébreu par le modèle de langue (Vercel AI Gateway),
// une seule fois par portion, puis gardée en base (même table que le Tanya). En cas d'échec : Rachi en hébreu seul, rien ne casse.
// Module séparé de server.js pour pouvoir être testé sans lancer le serveur (qui travaille sur la base de production).

const CONSIGNE = "Tu traduis en français le commentaire de Rachi sur le Houmach, pour des lecteurs juifs francophones (habad) qui étudient chaque jour. " +
  "Tu reçois un tableau JSON de commentaires ; chacun a « dh » (les mots du verset commentés, le « dibour hamat'hil ») et « he » (le commentaire en hébreu). " +
  "Pour chacun, rends { \"dh\": …, \"fr\": … } : « dh » = traduction française des mots commentés ; « fr » = traduction française complète et fidèle du commentaire. " +
  "Règles : traduis tout l'hébreu, sans rien ajouter, retrancher ni expliquer ; garde l'ordre des idées de Rachi ; phrases françaises claires et soignées. " +
  "Traduis aussi les versets et passages cités, avec leur référence entre parenthèses si Rachi la donne. " +
  "Le Nom divin : « Hachem » (pas « l'Éternel » ni « Dieu » pour le Tétragramme) ; « Elokim » quand Rachi commente ce nom. " +
  "Noms propres et termes en transcription française habituelle : Moché, Aharon, Avraham, Its'hak, Ya'akov, Yossef, Myriam, Pharaon, Israël, Torah, Michna, Guemara, Midrach, Targoum, Onkelos, Chabbat, mitsva (mitsvot), korban (korbanot), Michkan, Kohen (Kohanim), Lévi (Léviim), Erets Israël, Hakadoch Baroukh Hou. " +
  "Réponds UNIQUEMENT par le tableau JSON, de la même longueur que celui reçu, sans texte autour.";

const nettoyer = s => String(s || '').replace(/\s+/g, ' ').trim();

// traduit un lot de commentaires ; envoyer = fonction (corps) → réponse JSON du modèle (remplaçable dans les tests)
async function traduireLot(lot, envoyer) {
  const j = await envoyer({ temperature: 0.2, max_tokens: 12000, messages: [{ role: 'system', content: CONSIGNE }, { role: 'user', content: JSON.stringify(lot.map(c => ({ dh: c.dh, he: c.he }))) }] });
  const txt = String(j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || '');
  const arr = JSON.parse(txt.slice(txt.indexOf('['), txt.lastIndexOf(']') + 1));
  if (!Array.isArray(arr) || arr.length !== lot.length) throw new Error('traduction de Rachi incomplète (' + (Array.isArray(arr) ? arr.length : '?') + '/' + lot.length + ')');
  return arr.map((x, k) => { const fr = nettoyer(x && x.fr); if (!fr) throw new Error('commentaire ' + (k + 1) + ' non traduit'); return { dh: nettoyer(x && x.dh), fr }; });
}

// commentaires = [{ dh, he }] dans l'ordre de la portion → [{ dh, fr }] même ordre. Lots de 20 commentaires, traduits en parallèle.
async function traduireRachi(commentaires, envoyer, taille = 20) {
  const lots = []; for (let i = 0; i < commentaires.length; i += taille) lots.push(commentaires.slice(i, i + taille));
  return (await Promise.all(lots.map(l => traduireLot(l, envoyer)))).flat();
}

// envoi réel au modèle (Vercel AI Gateway)
const envoyeurGateway = (jeton, modele) => async corps => {
  if (!jeton) throw new Error('pas de jeton AI Gateway');
  const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', { method: 'POST', headers: { authorization: 'Bearer ' + jeton, 'content-type': 'application/json' }, signal: AbortSignal.timeout(120000), body: JSON.stringify({ model: modele, ...corps }) });
  if (!r.ok) { const e = new Error('AI Gateway ' + r.status + ' ' + (await r.text()).slice(0, 200)); e.refus = [401, 402, 403].includes(r.status); throw e; }
  return r.json();
};

// Avec cache : lire(cle) / ecrire(cle, valeur) = base de données (table etude_trad). Une seule traduction à la fois par portion.
// Service refusé (pas de carte sur AI Gateway, jeton invalide) : on ne réessaie qu'au bout de 15 minutes, pour ne pas ralentir chaque visite.
const enCours = new Map(); let pauseJusqua = 0;
async function rachiFrancais(cle, commentaires, { envoyer, lire, ecrire, maintenant = Date.now }) {
  if (!commentaires.length) return [];
  const deja = lire ? await lire(cle).catch(() => null) : null;
  if (Array.isArray(deja) && deja.length === commentaires.length) return deja;
  if (maintenant() < pauseJusqua) throw new Error('traduction de Rachi en pause (service refusé), nouvel essai dans ' + Math.ceil((pauseJusqua - maintenant()) / 60000) + ' min');
  if (enCours.has(cle)) return enCours.get(cle);
  const p = traduireRachi(commentaires, envoyer).catch(e => { if (e && e.refus) pauseJusqua = maintenant() + 15 * 60000; throw e; }).then(async fr => { if (ecrire) await ecrire(cle, fr).catch(e => console.error('[rachi] écriture', e.message)); return fr; }).finally(() => enCours.delete(cle));
  enCours.set(cle, p); return p;
}

module.exports = { CONSIGNE, traduireLot, traduireRachi, envoyeurGateway, rachiFrancais, _reinitialiser: () => { pauseJusqua = 0; enCours.clear(); } };

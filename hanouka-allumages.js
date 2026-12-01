// Tournée de Hanouka — allumages publics et trajets en voiture (page /tournee-de-hanouka/).
// Base Supabase (Postgres) : tables public.allumages (lecture publique, écriture admin) et public.allumages_trajets (matrice des durées + tracés).
// Remplies au premier appel à partir de contenu/hanouka-allumages-2026.json et contenu/hanouka-trajets-2026.json (géocodage et trajets calculés UNE fois, en amont).
// Aucune clé d'API : itinéraires OSRM appelés seulement par le serveur (recalcul la veille). Les départs (141 av. Jean-Jaurès, 38 rue de Crimée) sont calculés à l'avance.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = __dirname;
const SRC_PTS = path.join(ROOT, 'contenu', 'hanouka-allumages-2026.json'), SRC_TR = path.join(ROOT, 'contenu', 'hanouka-trajets-2026.json'), SRC_TRAFIC = path.join(ROOT, 'contenu', 'hanouka-trafic-2026.json');
const OSRM = process.env.OSRM_URL || 'https://router.project-osrm.org';
const UA = { 'user-agent': 'emounateha-tournee-hanouka/1.0' };
const SRC_DEP = path.join(ROOT, 'contenu', 'hanouka-departs-2026.json');
let DEPARTS = null; const departs = () => DEPARTS || (DEPARTS = (() => { try { return JSON.parse(fs.readFileSync(SRC_DEP, 'utf8')).departs.map(({ id, nom, lat, lon }) => ({ id, nom, lat, lon })); } catch (e) { return []; } })());
const SOIR = /^2026-12-(0[5-9]|10)$/, ID = /^[a-z0-9-]{6,90}$/, HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutes = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };

const pointsSource = () => JSON.parse(fs.readFileSync(SRC_PTS, 'utf8'));
const traficSource = () => { try { return JSON.parse(fs.readFileSync(SRC_TRAFIC, 'utf8')); } catch (e) { return {}; } };
// [secondes, mètres, tracé, trafic] : la durée avec le trafic prévu à l'heure du trajet (Mapbox) remplace celle d'OSRM (sans trafic) quand elle existe
const SRC_RUES = path.join(ROOT, 'contenu', 'hanouka-rues-2026.json');
const ruesSource = () => { try { return JSON.parse(fs.readFileSync(SRC_RUES, 'utf8')); } catch (e) { return {}; } };
// la voiture doit se montrer dans Paris : le trajet « par les rues » (scripts/hanouka-rues.js) est retenu s'il ne coûte presque rien
// (au plus 25 % et 2 min de plus que le plus rapide, qui prend le périphérique) ; sinon on garde le plus rapide
const choisir = (rapide, rue) => rue && rue[0] <= rapide[0] * 1.25 + 120 ? [rue[0], rue[1], rue[2] || rapide[2] || null, 1, 1] : [rapide[0], rapide[1], rapide[2] || null, 1];
const trajetsSource = () => {
  let t = {}; try { t = JSON.parse(fs.readFileSync(SRC_TR, 'utf8')); } catch (e) {}
  const trafic = traficSource(), rues = ruesSource();
  for (const k of Object.keys(t)) t[k] = trafic[k] ? choisir(trafic[k], rues[k]) : [t[k][0], t[k][1], t[k][2] || null, 0];
  return t;
};
// trajets depuis les prises en charge et vers les fins de tournée : { "jaures>idAllumage": …, "idAllumage>ringuet": … }
const lieuxSource = () => {
  let d = { departs: [], trajets: {} }; try { d = JSON.parse(fs.readFileSync(SRC_DEP, 'utf8')); } catch (e) {}
  const ids = new Set(d.departs.map(x => x.id)), trafic = traficSource(), rues = ruesSource(), t = {};
  for (const [k, v] of Object.entries(d.trajets || {})) t[k] = [v[0], v[1], v[2] || null, 0];
  for (const [k, v] of Object.entries(trafic)) { const [a, b] = k.split('>'); if (ids.has(a) || ids.has(b)) t[k] = choisir(v, rues[k]); }
  return t;
};
const estAuber = p => /aubervilliers/i.test((p.commune || '') + ' ' + p.precision + ' ' + p.adresse) && !/75019/.test(p.adresse);
const pointPublic = p => ({ id: p.id, date: typeof p.date === 'string' ? p.date.slice(0, 10) : new Date(p.date).toISOString().slice(0, 10), heure: p.heure || null, lieu: p.lieu, precision: p.precision || '', adresse: p.adresse, lat: p.lat, lon: p.lon, grand: !!(p.grand_allumage), confirme: !!p.horaire_confirme && !!p.heure, a_verifier: !!p.a_verifier, auber: estAuber(p) });

let pret = null;
const SCHEMA = `
create table if not exists public.allumages (
  id text primary key,
  date date not null,
  heure text check (heure is null or heure ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  lieu text not null,
  precision text not null default '',
  adresse text not null,
  lat double precision,
  lon double precision,
  grand_allumage boolean not null default false,
  horaire_confirme boolean not null default false,
  a_verifier boolean not null default false,
  commune text,
  maj timestamptz not null default now()
);
create index if not exists allumages_date on public.allumages (date);
create table if not exists public.allumages_trajets (
  de text not null, a text not null,
  duree_s integer not null, distance_m integer not null,
  trace text,
  calcule_le timestamptz not null default now(),
  primary key (de, a)
);
alter table public.allumages_trajets add column if not exists trafic boolean not null default false;
create table if not exists public.allumages_meta (cle text primary key, valeur text not null);
alter table public.allumages_meta enable row level security;
-- rappels de la tournée (notifications) : un abonnement par téléphone, avec ses rappels datés et la dernière position connue du chauffeur
create table if not exists public.allumages_rappels (
  endpoint text primary key,
  abonnement jsonb not null,
  soir date not null,
  rappels jsonb not null default '[]',
  envoyes jsonb not null default '[]',
  position jsonb,
  maj timestamptz not null default now()
);
alter table public.allumages_rappels enable row level security;
-- 1er déc 2026 : un téléphone garde les rappels de CHAQUE soir (clé téléphone + soir), changer d'onglet n'efface plus les rappels d'un autre soir
do $$ begin
  if exists (select 1 from pg_constraint where conrelid = 'public.allumages_rappels'::regclass and contype = 'p' and array_length(conkey, 1) = 1) then
    alter table public.allumages_rappels drop constraint allumages_rappels_pkey;
    alter table public.allumages_rappels add primary key (endpoint, soir);
  end if;
end $$;
-- suivi du soir : le chauffeur (un seul, désigné par un lien qui porte sa clé), sa position, les étapes atteintes, la fin de la tournée
create table if not exists public.allumages_suivi (
  soir date not null,
  vehicule text not null default 'voiture' check (vehicule in ('voiture', 'cortege')),
  cle_hash text not null,
  position jsonb,
  plan jsonb,
  etapes jsonb not null default '{}',
  termine timestamptz,
  fin_annoncee boolean not null default false,
  maj timestamptz not null default now(),
  primary key (soir, vehicule)
);
alter table public.allumages_suivi enable row level security;
alter table public.allumages enable row level security;
alter table public.allumages_trajets enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'allumages' and policyname = 'allumages_lecture_publique') then
    create policy allumages_lecture_publique on public.allumages for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'allumages_trajets' and policyname = 'allumages_trajets_lecture_publique') then
    create policy allumages_trajets_lecture_publique on public.allumages_trajets for select using (true);
  end if;
end $$;`;
// écriture : aucune politique pour anon/authenticated → seul le serveur (rôle de service), derrière la connexion admin du CRM, peut modifier.

async function preparer(pool) {
  if (pret) return pret;
  pret = (async () => {
    const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query('select pg_advisory_xact_lock(7390151)'); await cl.query(SCHEMA); await cl.query('commit'); }
    catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
    const src = pointsSource(), n = +(await pool.query('select count(*) from public.allumages')).rows[0].count;
    if (n < src.length) {   // nouvelles lignes seulement : une heure corrigée en base n'est jamais écrasée
      await pool.query(`insert into public.allumages (id, date, heure, lieu, precision, adresse, lat, lon, grand_allumage, horaire_confirme, a_verifier, commune)
        select * from unnest($1::text[], $2::date[], $3::text[], $4::text[], $5::text[], $6::text[], $7::float8[], $8::float8[], $9::bool[], $10::bool[], $11::bool[], $12::text[]) on conflict (id) do nothing`,
      [src.map(p => p.id), src.map(p => p.date), src.map(p => p.heure), src.map(p => p.lieu), src.map(p => p.precision), src.map(p => p.adresse), src.map(p => p.lat), src.map(p => p.lon), src.map(p => !!p.grand_allumage), src.map(p => !!p.horaire_confirme), src.map(p => !!p.a_verifier), src.map(p => p.commune || null)]);
    }
    // trajets : la base suit les fichiers. Une signature des durées livrées avec le site est gardée en base ; si elle change (durées recalculées,
    // trajets « par les rues »…), toutes les durées de la base sont remplacées par celles des fichiers.
    const t = Object.entries(trajetsSource()), sig = crypto.createHash('sha1').update(JSON.stringify(t.map(x => [x[0], x[1][0], x[1][1], x[1][3]]))).digest('hex').slice(0, 20);
    const vu = (await pool.query("select valeur from public.allumages_meta where cle = 'trajets'")).rows[0];
    if (!vu || vu.valeur !== sig) {
      for (let i = 0; i < t.length; i += 1500) {
        const L = t.slice(i, i + 1500);
        await pool.query(`insert into public.allumages_trajets (de, a, duree_s, distance_m, trace, trafic) select * from unnest($1::text[], $2::text[], $3::int[], $4::int[], $5::text[], $6::bool[])
          on conflict (de, a) do update set duree_s = excluded.duree_s, distance_m = excluded.distance_m, trace = coalesce(excluded.trace, allumages_trajets.trace), trafic = excluded.trafic, calcule_le = now()`,
          [L.map(x => x[0].split('>')[0]), L.map(x => x[0].split('>')[1]), L.map(x => x[1][0]), L.map(x => x[1][1]), L.map(x => x[1][2] || null), L.map(x => !!x[1][3])]);
      }
      await pool.query("insert into public.allumages_meta (cle, valeur) values ('trajets', $1) on conflict (cle) do update set valeur = excluded.valeur", [sig]);
    }
  })().catch(e => { pret = null; throw e; });
  return pret;
}

async function points(pool) { await preparer(pool); return (await pool.query('select * from public.allumages order by date, heure nulls last, id')).rows.map(pointPublic); }
async function trajets(pool, soir) {
  await preparer(pool);
  const r = await pool.query(`select t.de, t.a, t.duree_s, t.distance_m, t.trace, t.trafic from public.allumages_trajets t
    join public.allumages x on x.id = t.de and x.date = $1 join public.allumages y on y.id = t.a and y.date = $1`, [soir]);
  const o = {}; for (const x of r.rows) o[x.de + '>' + x.a] = [x.duree_s, x.distance_m, x.trace || 0, x.trafic ? 1 : 0]; return o;
}

// --- appels aux services d'itinéraire (serveur seulement) : 1 requête par seconde au plus vers le serveur public OSRM
let dernierOsrm = 0;
async function osrm(chemin) {
  const att = dernierOsrm + 1100 - Date.now(); if (att > 0) await new Promise(r => setTimeout(r, att)); dernierOsrm = Date.now();
  const r = await fetch(OSRM + chemin, { headers: UA, signal: AbortSignal.timeout(15000) }); const j = await r.json();
  if (j.code !== 'Ok') throw new Error('itinéraire : ' + (j.code || r.status)); return j;
}
// trafic en direct (Mapbox, profil driving-traffic) : seulement côté serveur, jeton dans MAPBOX_TOKEN (variable Vercel)
async function mapbox(envVar, a, b) {
  const T = envVar('MAPBOX_TOKEN'); if (!T) throw new Error('trafic indisponible');
  const r = await fetch('https://api.mapbox.com/directions/v5/mapbox/driving-traffic/' + a.lon + ',' + a.lat + ';' + b.lon + ',' + b.lat + '?overview=simplified&geometries=polyline&access_token=' + encodeURIComponent(T), { headers: UA, signal: AbortSignal.timeout(10000) });
  const j = await r.json(); if (j.code !== 'Ok' || !j.routes || !j.routes[0]) throw new Error('trafic : ' + (j.code || j.message || r.status));
  return { s: Math.round(j.routes[0].duration), m: Math.round(j.routes[0].distance), trace: j.routes[0].geometry };
}
const cacheVers = new Map();
async function versDepart(envVar, pos, depId) {   // position du chauffeur → point de prise en charge, trafic du moment (2 min de cache, à 200 m près)
  const d = departs().find(x => x.id === depId); if (!d) throw new Error('départ inconnu');
  const k = depId + ':' + pos.lat.toFixed(3) + ',' + pos.lon.toFixed(3), c = cacheVers.get(k);
  if (c && Date.now() - c.t < 120000) return c.v;
  const v = await mapbox(envVar, pos, d); cacheVers.set(k, { t: Date.now(), v }); if (cacheVers.size > 2000) cacheVers.clear(); return v;
}

// recalcul d'un soir (la veille, ou après une correction) : matrice complète, puis tracés manquants dans la limite du temps donné
async function recalculer(pool, soir, budgetMs = 50000) {
  await preparer(pool); const t0 = Date.now();
  const P = (await pool.query('select * from public.allumages where date = $1 and lat is not null order by id', [soir])).rows;
  if (P.length < 2) return { soir, points: P.length, paires: 0, traces: 0, reste: 0 };
  const j = await osrm('/table/v1/driving/' + P.map(p => p.lon + ',' + p.lat).join(';') + '?annotations=duration,distance');
  const de = [], a = [], d = [], m = [];
  P.forEach((x, i) => P.forEach((y, k) => { if (i !== k && j.durations[i][k] != null) { de.push(x.id); a.push(y.id); d.push(Math.round(j.durations[i][k])); m.push(Math.round(j.distances[i][k])); } }));
  await pool.query(`insert into public.allumages_trajets (de, a, duree_s, distance_m) select * from unnest($1::text[], $2::text[], $3::int[], $4::int[])
    on conflict (de, a) do update set duree_s = excluded.duree_s, distance_m = excluded.distance_m, calcule_le = now() where not allumages_trajets.trafic`, [de, a, d, m]);   // une durée avec trafic prévu n'est jamais remplacée par OSRM
  const sans = (await pool.query(`select t.de, t.a, x.lat as la1, x.lon as lo1, y.lat as la2, y.lon as lo2 from public.allumages_trajets t
    join public.allumages x on x.id = t.de join public.allumages y on y.id = t.a
    where x.date = $1 and y.date = $1 and t.trace is null and x.heure is not null and y.heure is not null and y.heure >= x.heure`, [soir])).rows;
  let n = 0;
  for (const s of sans) {
    if (Date.now() - t0 > budgetMs) break;
    const r = await osrm('/route/v1/driving/' + s.lo1 + ',' + s.la1 + ';' + s.lo2 + ',' + s.la2 + '?overview=simplified&geometries=polyline');
    await pool.query('update public.allumages_trajets set trace = $3 where de = $1 and a = $2', [s.de, s.a, r.routes[0].geometry]); n++;
  }
  return { soir, points: P.length, paires: de.length, traces: n, reste: sans.length - n };
}

// la veille de chaque soir, vers 20 h (heure de Paris) : appelé par la tâche de chaque minute du serveur
let veilleFaite = '';
async function veille(pool, parisDay, parisHour) {
  const auj = parisDay(Date.now()); if (parisHour() !== 20 || veilleFaite === auj) return null;
  const demain = parisDay(Date.now() + 86400000); if (!SOIR.test(demain)) return null;
  veilleFaite = auj;
  try { const r = await recalculer(pool, demain, 40000); console.log('[tournée] veille', JSON.stringify(r)); return r; }
  catch (e) { veilleFaite = ''; console.error('[tournée] veille', e.message); return null; }
}

// --- envoi des rappels (tâche de chaque minute). Avant l'heure de départ du chauffeur, sa durée de trajet est recalculée avec le trafic du moment
//     depuis sa dernière position connue (toutes les 5 min, dans les 2 h qui précèdent la prise en charge).
let webpush = null;
// Hors des soirs de Hanouka (5 → 11 déc, le 11 pour finir la nuit du 10), la tâche de chaque minute ne fait rien pour la tournée :
// aucune lecture de la base. Seule exception : une répétition générale lancée depuis l'ordinateur (valable 30 min, vérifiée au plus toutes les 2 min).
const HANOUKA_DU = '2026-12-05', HANOUKA_AU = '2026-12-11';
let repet = { lu: 0, jusqua: 0 };
async function actif(pool) {
  const j = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  if (j >= HANOUKA_DU && j <= HANOUKA_AU) return true;
  if (!process.env.VERCEL && process.env.TOURNEE_TOUJOURS) return true;   // tests locaux seulement (jamais sur Vercel)
  if (Date.now() < repet.jusqua) return true;
  if (Date.now() - repet.lu < 120000) return false;
  repet.lu = Date.now();
  try { const v = (await pool.query("select valeur from public.allumages_meta where cle = 'repetition'")).rows[0]; repet.jusqua = v ? +v.valeur || 0 : 0; } catch (e) { repet.jusqua = 0; }
  return Date.now() < repet.jusqua;
}
async function envoyerRappels(pool, envVar) {
  const pub = envVar('VAPID_PUBLIC'), priv = envVar('VAPID_PRIVATE'); if (!pub || !priv) return null;
  if (!(await actif(pool))) return null;
  await preparer(pool);
  if (!webpush) { webpush = require('web-push'); }
  webpush.setVapidDetails('mailto:' + (envVar('VAPID_CONTACT') || 'contact@emounateha.fr'), pub, priv);
  const now = Date.now(), r = (await pool.query(`select * from public.allumages_rappels where soir between (now() at time zone 'Europe/Paris')::date - 1 and (now() at time zone 'Europe/Paris')::date + 1`)).rows;
  // fin de tournée : si personne ne l'a close, on considère l'équipe bien arrivée 90 min après le retour prévu, et au plus tard à minuit
  const parisMin = d => { const t = new Date(d).toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }); return [t.slice(0, 10), +t.slice(11, 13) * 60 + +t.slice(14, 16)]; };
  const [jour, minute] = parisMin(now), suivis = (await pool.query(`select * from public.allumages_suivi where vehicule = 'voiture' and soir between (now() at time zone 'Europe/Paris')::date - 1 and (now() at time zone 'Europe/Paris')::date`)).rows;
  const termines = new Set();
  for (const sv of suivis) {
    const soirTxt = typeof sv.soir === 'string' ? sv.soir.slice(0, 10) : new Date(sv.soir.getTime() - sv.soir.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    let fin = sv.termine;
    if (!fin && (jour > soirTxt || (sv.plan && sv.plan.retour != null && minute > sv.plan.retour + 90))) { fin = new Date().toISOString(); await pool.query("update public.allumages_suivi set termine = $2 where soir = $1 and vehicule = 'voiture'", [sv.soir, fin]); }
    if (fin) { termines.add(soirTxt); if (!sv.fin_annoncee) { await pool.query("update public.allumages_suivi set fin_annoncee = true where soir = $1 and vehicule = 'voiture'", [sv.soir]); sv.annoncer = true; } }
  }
  let envoyes = 0;
  for (const x of r) {
    const soirX = typeof x.soir === 'string' ? x.soir.slice(0, 10) : new Date(x.soir.getTime() - x.soir.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    if (termines.has(soirX)) {   // tournée terminée : plus aucun rappel, un dernier message une seule fois
      const sv = suivis.find(z => (typeof z.soir === 'string' ? z.soir.slice(0, 10) : new Date(z.soir.getTime() - z.soir.getTimezoneOffset() * 60000).toISOString().slice(0, 10)) === soirX);
      if (sv && sv.annoncer && !(x.envoyes || []).includes('fin-tournee')) {
        try { await webpush.sendNotification(x.abonnement, JSON.stringify({ titre: 'Tournée terminée ✓', corps: 'Bien arrivés. Hanouka saméa\'h !', tag: 'fin-tournee', url: '/tournee-de-hanouka/?soir=' + soirX }), { TTL: 3600 }); envoyes++; } catch (e) {}
        await pool.query('update public.allumages_rappels set envoyes = envoyes || \'["fin-tournee"]\'::jsonb where endpoint = $1 and soir = $2', [x.endpoint, x.soir]);
      }
      continue;
    }
    const deja = new Set(x.envoyes || []), rap = x.rappels || [];
    let modif = false;
    // heure de départ du chauffeur recalculée avec le trafic du moment
    const p = x.position, partir = rap.filter(y => y.type === 'partir' && y.arrivee && y.dest);
    if (p && partir.length) {   // versDepart garde le résultat 2 min : au plus un appel Mapbox toutes les 2 min par téléphone
      const arr = Date.parse(partir[0].arrivee);
      if (arr - now < 2 * 3600000 && arr > now) {
        try {
          const v = await versDepart(envVar, p, partir[0].dest), dureeMs = (Math.ceil(v.s / 60) + 5) * 60000;   // + 5 min (rejoindre la voiture, se garer)
          for (const y of partir) { let at = new Date(arr - dureeMs - y.avance * 60000).toISOString(); if (y.auPlusTot && at < y.auPlusTot) at = y.auPlusTot;   /* samedi : jamais avant la sortie de Chabbat */ if (at !== y.at && !deja.has(y.id)) { y.at = at; y.corps = y.corps.replace(/\(\d+ min de route[^)]*\)/, '(' + Math.ceil(v.s / 60) + ' min de route avec le trafic actuel)'); modif = true; } }
        } catch (e) {}
      }
    }
    const dus = rap.filter(y => !deja.has(y.id) && Date.parse(y.at) <= now && Date.parse(y.at) > now - 20 * 60000);
    for (const y of dus) {
      try {
        await webpush.sendNotification(x.abonnement, JSON.stringify({ titre: y.titre, corps: y.corps, tag: y.id, url: '/tournee-de-hanouka/?soir=' + (typeof x.soir === 'string' ? x.soir.slice(0, 10) : new Date(x.soir).toISOString().slice(0, 10)) }), { TTL: 900, urgency: 'high' });
        deja.add(y.id); envoyes++; modif = true;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) { await pool.query('delete from public.allumages_rappels where endpoint = $1', [x.endpoint]); modif = false; break; }
        console.error('[tournée] notification', e.statusCode || e.message);
      }
    }
    if (modif) await pool.query('update public.allumages_rappels set rappels = $2, envoyes = $3 where endpoint = $1 and soir = $4', [x.endpoint, JSON.stringify(rap), JSON.stringify([...deja]), x.soir]);
  }
  return { abonnes: r.length, envoyes };
}

// --- routes HTTP. publiques(...) avant la zone protégée du serveur, admin(...) après la vérification de connexion
const limites = new Map();
const tropDeDemandes = (ip, max) => { const t = Date.now(), L = (limites.get(ip) || []).filter(x => t - x < 60000); L.push(t); limites.set(ip, L); if (limites.size > 5000) limites.clear(); return L.length > max; };
const lireJson = (req, max = 32768) => new Promise((ok, ko) => { let b = ''; req.on('data', c => { b += c; if (b.length > max) { ko(new Error('trop gros')); req.destroy(); } }); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch (e) { ko(e); } }); req.on('error', ko); });
// les notifications ne partent que vers les services officiels des navigateurs (jamais vers une adresse quelconque donnée par un visiteur)
const PUSH_HOTES = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/i;
const pushOk = ep => { try { const u = new URL(ep); return u.protocol === 'https:' && (PUSH_HOTES.test(u.hostname) || (!process.env.VERCEL && !!process.env.TOURNEE_PUSH_ESSAI && process.env.TOURNEE_PUSH_ESSAI === u.host)); } catch (e) { return false; } };
const hacher = c => crypto.createHash('sha256').update('tournee-hanouka|' + String(c)).digest('hex');
const distanceM = (a, b, c, d) => { const R = 6371000, r = x => x * Math.PI / 180, x = r(d - b) * Math.cos(r((a + c) / 2)), y = r(c - a); return Math.sqrt(x * x + y * y) * R; };
// plan envoyé par le chauffeur : les lieux à atteindre (prise en charge, allumages, fin) et l'heure de retour prévue
function nettoyerPlan(p) {
  if (!p || !Array.isArray(p.cibles)) return null;
  const cibles = p.cibles.slice(0, 40).map(c => ({ id: texte(c.id, 90), nom: texte(c.nom, 120), lat: +c.lat, lon: +c.lon, heure: c.heure == null ? null : Math.max(0, Math.min(1500, +c.heure || 0)) })).filter(c => isFinite(c.lat) && isFinite(c.lon));
  const ids = Array.isArray(p.ids) ? p.ids.slice(0, 40).map(x => texte(x, 90)).filter(x => ID.test(x)) : [];
  const reg = p.reglages || {}, nb = (x, a, b) => x == null || !isFinite(+x) ? null : Math.max(a, Math.min(b, +x));
  return { cibles, ids, retour: nb(p.retour, 0, 1800), reglages: { depart: /^[a-z0-9]{3,20}$/.test(reg.depart) ? reg.depart : null, fin: /^[a-z0-9]{3,20}$/.test(reg.fin) ? reg.fin : null,
    niveau: /^(normal|plus|max)$/.test(reg.niveau) ? reg.niveau : null } };
}
const texte = (x, n) => String(x == null ? '' : x).replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
async function publiques(req, res, url, { pool, send, authorized, envVar }) {
  const p = url.pathname;
  if (!p.startsWith('/api/allumages')) return false;
  if (!pool) { send(res, 503, { error: 'Base indisponible' }); return true; }
  const json = (code, o, cache) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache || 'no-store' }); res.end(JSON.stringify(o)); return true; };
  if (p === '/api/allumages' && req.method === 'GET') return json(200, { points: await points(pool), lu: new Date().toISOString() }, 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
  if (p === '/api/allumages/trajets' && req.method === 'GET') {
    const soir = String(url.searchParams.get('soir') || ''); if (!SOIR.test(soir)) return json(400, { error: 'soir invalide' });
    return json(200, { soir, trajets: await trajets(pool, soir) }, 'public, max-age=120, s-maxage=600, stale-while-revalidate=3600');
  }
  if (p === '/api/allumages/moi' && req.method === 'GET') return json(200, { admin: !!(await authorized(req)) });
  const ip = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim();
  if (p === '/api/allumages/push-cle' && req.method === 'GET') return json(200, { cle: envVar('VAPID_PUBLIC') || null }, 'public, max-age=300');
  if (p === '/api/allumages/vers-depart' && req.method === 'GET') {   // chauffeur : sa position → point de prise en charge, trafic du moment
    const lat = +url.searchParams.get('lat'), lon = +url.searchParams.get('lon'), d = String(url.searchParams.get('d') || '');
    if (!(lat > 41 && lat < 51.5 && lon > -5.5 && lon < 9.6) || !/^(jaures|crimee|jaures180)$/.test(d)) return json(400, { error: 'position ou départ invalide' });
    if (tropDeDemandes(ip, 20)) return json(429, { error: 'Trop de demandes, réessayez dans une minute' });
    try { return json(200, await versDepart(envVar, { lat, lon }, d)); } catch (e) { return json(502, { error: 'Trafic indisponible pour le moment' }); }
  }
  if ((p === '/api/allumages/chauffeur' || p === '/api/allumages/position') && req.method === 'POST') {
    if (tropDeDemandes(ip, 40)) return json(429, { error: 'Trop de demandes' });
    let b; try { b = await lireJson(req, 16384); } catch (e) { return json(400, { error: 'demande invalide' }); }
    const soir = String(b.soir || ''); if (!SOIR.test(soir)) return json(400, { error: 'soir invalide' });
    const veh = b.vehicule === 'cortege' ? 'cortege' : 'voiture', nomV = veh === 'cortege' ? 'Le cortège principal' : 'Un chauffeur';
    await preparer(pool);
    const row = (await pool.query('select * from public.allumages_suivi where soir = $1 and vehicule = $2', [soir, veh])).rows[0], bonne = row && b.cle && hacher(b.cle) === row.cle_hash;
    if (p === '/api/allumages/chauffeur') {   // désigner le chauffeur (ou le cortège) du soir : une seule clé ; celui qui l'a la redonne, un admin connecté peut la changer
      if (row && !bonne && !(b.nouveau && await authorized(req))) return json(409, { error: nomV + ' est déjà désigné pour ce soir' });
      if (bonne && !b.nouveau) return json(200, { cle: b.cle });
      const cle = crypto.randomBytes(18).toString('base64url');
      await pool.query(`insert into public.allumages_suivi (soir, vehicule, cle_hash) values ($1, $2, $3) on conflict (soir, vehicule) do update set cle_hash = excluded.cle_hash, maj = now()`, [soir, veh, hacher(cle)]);
      return json(200, { cle });
    }
    if (!bonne) return json(403, { error: 'Seul le lien du ' + (veh === 'cortege' ? 'cortège' : 'chauffeur') + ' partage cette position' });
    const plan = veh === 'voiture' ? nettoyerPlan(b.plan) : null, maintenant = new Date().toISOString();
    if (b.lat == null) { if (plan) await pool.query('update public.allumages_suivi set plan = $3, maj = now() where soir = $1 and vehicule = $2', [soir, veh, plan]); return json(200, { ok: true, etapes: row.etapes || {}, termine: row.termine }); }   // tournée mise à jour, sans position
    const lat = +b.lat, lon = +b.lon; if (!(lat > 41 && lat < 51.5 && lon > -5.5 && lon < 9.6)) return json(400, { error: 'position invalide' });
    const etapes = Object.assign({}, row.etapes || {}), cib = (plan || row.plan || {}).cibles || [];
    if (veh === 'voiture') for (const c of cib) if (!etapes[c.id] && distanceM(lat, lon, c.lat, c.lon) < 250 && (c.id !== 'fin' || cib.filter(x => x.id !== 'fin' && x.id !== 'prise').every(x => etapes[x.id]))) etapes[c.id] = maintenant;
    const fini = !row.termine && veh === 'voiture' && etapes.fin ? maintenant : row.termine;
    await pool.query('update public.allumages_suivi set position = $3, plan = coalesce($4, plan), etapes = $5, termine = $6, maj = now() where soir = $1 and vehicule = $2', [soir, veh, { lat, lon, t: maintenant }, plan, etapes, fini]);
    return json(200, { ok: true, etapes, termine: fini });
  }
  if (p === '/api/allumages/suivi' && req.method === 'GET') {   // l'équipe voit où est le chauffeur et les étapes atteintes
    const soir = String(url.searchParams.get('soir') || ''); if (!SOIR.test(soir)) return json(400, { error: 'soir invalide' });
    await preparer(pool);
    const rows = (await pool.query('select vehicule, position, plan, etapes, termine from public.allumages_suivi where soir = $1', [soir])).rows;
    const r = rows.find(x => x.vehicule === 'voiture'), c = rows.find(x => x.vehicule === 'cortege');
    const visible = (x, fini) => x && x.position && !fini && Date.now() - Date.parse(x.position.t) < 3 * 3600000 ? x.position : null;   // position montrée seulement pendant la tournée
    return json(200, { chauffeur: !!r, position: r ? visible(r, r.termine) : null, etapes: r ? r.etapes || {} : {}, termine: r ? r.termine : null, plan: r ? r.plan : null,
      cortege: c ? { position: visible(c, r && r.termine) } : null }, 'no-store');
  }
  // notification d'essai à TOUS les téléphones abonnés, déclenchée depuis l'ordinateur de Yarone (1er déc 2026).
  // Protégée par la clé privée des notifications (connue seulement de Vercel et de son ordinateur) : en-tête x-essai = sha256("essai-tous:" + VAPID_PRIVATE).
  // RÉPÉTITION GÉNÉRALE (même protection) : programme sur chaque téléphone abonné 6 rappels de 2 en 2 minutes, envoyés par la VRAIE tâche
  // de chaque minute, comme pendant une tournée. Enregistrés pour le soir d'aujourd'hui ; la répétition reste active 30 min.
  if (p === '/api/allumages/rappels/repetition' && req.method === 'POST') {
    if (tropDeDemandes(ip, 3)) return json(429, { error: 'Trop d\'essais, réessayez dans une minute' });
    const priv = envVar('VAPID_PRIVATE'); if (!priv || !envVar('VAPID_PUBLIC')) return json(503, { error: 'Notifications pas encore configurées sur le serveur' });
    const attendu = crypto.createHash('sha256').update('essai-tous:' + priv).digest(), recu = Buffer.from(String(req.headers['x-essai'] || ''), 'hex');
    if (recu.length !== attendu.length || !crypto.timingSafeEqual(recu, attendu)) return json(403, { error: 'refusé' });
    await preparer(pool);
    const t0 = Date.now(), at = m => new Date(t0 + m * 60000).toISOString(), auj = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    const rap = [
      { id: 'rep-1', at: at(2), titre: 'Répétition · Prise en charge dans 30 minutes', corps: 'Au 141 avenue Jean-Jaurès. Premier allumage : Porte de la Villette.' },
      { id: 'rep-2', at: at(4), titre: 'Répétition · C\'est parti : Porte de la Villette', corps: 'Allumage à l\'heure prévue (12 min de route). 5 allumages ce soir.' },
      { id: 'rep-3', at: at(6), titre: 'Répétition · Dans 5 min : on repart vers Place des Fêtes', corps: 'Allumage suivant (9 min de route).' },
      { id: 'rep-4', at: at(8), titre: 'Répétition · C\'est l\'heure : on part vers Place des Fêtes', corps: 'Départ maintenant pour arriver à l\'heure.' },
      { id: 'rep-5', at: at(10), titre: 'Répétition · Fin de la tournée', corps: 'Retour au 141 avenue Jean-Jaurès. Hanouka saméa\'h !' },
    ].map(x => Object.assign(x, { type: '', arrivee: null, dest: null }));
    const tels = (await pool.query('select distinct on (endpoint) endpoint, abonnement from public.allumages_rappels order by endpoint, maj desc')).rows;
    for (const x of tels) await pool.query(`insert into public.allumages_rappels (endpoint, abonnement, soir, rappels, envoyes) values ($1, $2, $3, $4, '[]')
      on conflict (endpoint, soir) do update set rappels = excluded.rappels, envoyes = '[]'::jsonb, maj = now()`, [x.endpoint, x.abonnement, auj, JSON.stringify(rap)]);
    const fin = t0 + 30 * 60000; repet = { lu: Date.now(), jusqua: fin };
    await pool.query("insert into public.allumages_meta (cle, valeur) values ('repetition', $1) on conflict (cle) do update set valeur = excluded.valeur", [String(fin)]);
    return json(200, { telephones: tels.length, rappels: rap.map(x => x.at.slice(11, 16) + ' UTC · ' + x.titre) });
  }
  if (p === '/api/allumages/rappels/essai-tous' && req.method === 'POST') {
    if (tropDeDemandes(ip, 3)) return json(429, { error: 'Trop d\'essais, réessayez dans une minute' });
    const pub = envVar('VAPID_PUBLIC'), priv = envVar('VAPID_PRIVATE'); if (!pub || !priv) return json(503, { error: 'Notifications pas encore configurées sur le serveur' });
    const attendu = crypto.createHash('sha256').update('essai-tous:' + priv).digest(), recu = Buffer.from(String(req.headers['x-essai'] || ''), 'hex');
    if (recu.length !== attendu.length || !crypto.timingSafeEqual(recu, attendu)) return json(403, { error: 'refusé' });
    await preparer(pool);
    if (!webpush) webpush = require('web-push');
    webpush.setVapidDetails('mailto:' + (envVar('VAPID_CONTACT') || 'contact@emounateha.fr'), pub, priv);
    const rows = (await pool.query('select distinct on (endpoint) endpoint, abonnement from public.allumages_rappels order by endpoint, maj desc')).rows, envois = [];
    for (const x of rows) {
      const ab = typeof x.abonnement === 'string' ? JSON.parse(x.abonnement) : x.abonnement;
      try {
        await webpush.sendNotification(ab, JSON.stringify({ titre: 'Essai Émounatéha 🕎', corps: 'Notification de test envoyée par le serveur : tout fonctionne.', tag: 'essai-serveur', url: '/tournee-de-hanouka/' }), { TTL: 600, urgency: 'high' });
        envois.push({ ok: true, service: new URL(x.endpoint).hostname });
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) await pool.query('delete from public.allumages_rappels where endpoint = $1', [x.endpoint]);
        envois.push({ ok: false, code: e.statusCode || null, service: (() => { try { return new URL(x.endpoint).hostname; } catch (z) { return '?'; } })() });
      }
    }
    return json(200, { abonnes: rows.length, envois });
  }
  if (p === '/api/allumages/rappels/essai' && req.method === 'POST') {   // notification d'essai, tout de suite, sur ce téléphone seulement
    if (tropDeDemandes(ip, 6)) return json(429, { error: 'Trop d\'essais, réessayez dans une minute' });
    let b; try { b = await lireJson(req, 4096); } catch (e) { return json(400, { error: 'demande invalide' }); }
    const ab = b.abonnement || {}, ep = String(ab.endpoint || '');
    if (!pushOk(ep) || ep.length > 1000 || !ab.keys || !ab.keys.p256dh || !ab.keys.auth) return json(400, { error: 'abonnement invalide' });
    const pub = envVar('VAPID_PUBLIC'), priv = envVar('VAPID_PRIVATE'); if (!pub || !priv) return json(503, { error: 'Notifications pas encore configurées sur le serveur' });
    if (!webpush) webpush = require('web-push');
    webpush.setVapidDetails('mailto:' + (envVar('VAPID_CONTACT') || 'contact@emounateha.fr'), pub, priv);
    try {
      await webpush.sendNotification({ endpoint: ep, keys: { p256dh: texte(ab.keys.p256dh, 200), auth: texte(ab.keys.auth, 100) } },
        JSON.stringify({ titre: 'Notifications activées ✓', corps: 'Vous recevrez les rappels de la tournée : départ, chaque allumage, retour.', tag: 'essai', url: '/tournee-de-hanouka/' }), { TTL: 600, urgency: 'high' });
      return json(200, { ok: true });
    } catch (e) { return json(502, { error: 'Envoi refusé par le service de notifications (' + (e.statusCode || e.message) + ')' }); }
  }
  if (p === '/api/allumages/rappels' && (req.method === 'POST' || req.method === 'DELETE')) {   // abonnement aux notifications de la tournée
    if (tropDeDemandes(ip, 30)) return json(429, { error: 'Trop de demandes' });
    let b; try { b = await lireJson(req); } catch (e) { return json(400, { error: 'demande invalide' }); }
    const ab = b.abonnement || {}, ep = String(ab.endpoint || '');
    if (!pushOk(ep) || ep.length > 1000 || !ab.keys || !ab.keys.p256dh || !ab.keys.auth) return json(400, { error: 'abonnement invalide' });
    await preparer(pool);
    if (req.method === 'DELETE') { if (SOIR.test(String(b.soir || ''))) await pool.query('delete from public.allumages_rappels where endpoint = $1 and soir = $2', [ep, b.soir]); else await pool.query('delete from public.allumages_rappels where endpoint = $1', [ep]); return json(200, { ok: true }); }
    const soir = String(b.soir || ''); if (!SOIR.test(soir)) return json(400, { error: 'soir invalide' });
    const rap = (Array.isArray(b.rappels) ? b.rappels : []).slice(0, 60).map(x => ({ id: texte(x.id, 60), at: new Date(x.at).toISOString(), titre: texte(x.titre, 120), corps: texte(x.corps, 300), type: x.type === 'partir' ? 'partir' : '', arrivee: x.arrivee ? new Date(x.arrivee).toISOString() : null, dest: /^(jaures|crimee|jaures180)$/.test(x.dest) ? x.dest : null, avance: Math.max(0, Math.min(60, +x.avance || 0)), auPlusTot: x.auPlusTot && !isNaN(Date.parse(x.auPlusTot)) ? new Date(x.auPlusTot).toISOString() : null }))
      .filter(x => !isNaN(Date.parse(x.at)));
    const pos = b.position && isFinite(b.position.lat) && isFinite(b.position.lon) ? { lat: +b.position.lat, lon: +b.position.lon, t: new Date().toISOString() } : null;
    const abonnement = { endpoint: ep, keys: { p256dh: texte(ab.keys.p256dh, 200), auth: texte(ab.keys.auth, 100) } };
    await pool.query(`insert into public.allumages_rappels (endpoint, abonnement, soir, rappels, position) values ($1, $2, $3, $4, $5)
      on conflict (endpoint, soir) do update set abonnement = excluded.abonnement, rappels = excluded.rappels, position = coalesce(excluded.position, allumages_rappels.position), maj = now()`, [ep, abonnement, soir, JSON.stringify(rap), pos]);
    await pool.query('update public.allumages_rappels set abonnement = $2 where endpoint = $1', [ep, abonnement]);   // mêmes clés du téléphone pour tous ses soirs
    return json(200, { ok: true, rappels: rap.length });
  }
  if (p === '/api/allumages/recalcul' && req.method === 'POST') {   // tâche planifiée (CRON_SECRET) ; un admin connecté peut aussi le lancer
    const key = envVar('CRON_SECRET'), got = (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!((key && got === key) || (await authorized(req)))) return json(401, { error: 'non autorisé' });
    const soir = String(url.searchParams.get('soir') || ''); if (!SOIR.test(soir)) return json(400, { error: 'soir invalide' });
    try { return json(200, await recalculer(pool, soir)); } catch (e) { return json(502, { error: e.message }); }
  }
  if (p.startsWith('/api/allumages/') && req.method === 'PATCH') return false;   // modification : traitée après la vérification de connexion
  return json(404, { error: 'introuvable' });
}
// PATCH /api/allumages/<id> { heure: "19:30" | null, horaire_confirme, lat, lon, a_verifier } — admin du CRM seulement (vérifié par le serveur avant)
async function admin(req, res, url, { pool, send, readBody }) {
  const m = url.pathname.match(/^\/api\/allumages\/([a-z0-9-]+)$/);
  if (!m || req.method !== 'PATCH') return false;
  if (!ID.test(m[1])) { send(res, 400, { error: 'identifiant invalide' }); return true; }
  await preparer(pool);
  const b = await readBody(req).catch(() => ({})), set = [], v = [m[1]];
  if ('heure' in b) { if (b.heure !== null && !HEURE.test(String(b.heure))) { send(res, 400, { error: 'Heure au format HH:MM' }); return true; } v.push(b.heure); set.push('heure = $' + v.length); if (!('horaire_confirme' in b)) { v.push(b.heure !== null); set.push('horaire_confirme = $' + v.length); } }
  if ('horaire_confirme' in b) { v.push(!!b.horaire_confirme); set.push('horaire_confirme = $' + v.length); }
  if ('a_verifier' in b) { v.push(!!b.a_verifier); set.push('a_verifier = $' + v.length); }
  let coords = false;
  if ('lat' in b || 'lon' in b) {
    const la = +b.lat, lo = +b.lon; if (!(la > 48 && la < 50 && lo > 1 && lo < 4)) { send(res, 400, { error: 'Coordonnées hors Île-de-France' }); return true; }
    v.push(la); set.push('lat = $' + v.length); v.push(lo); set.push('lon = $' + v.length); coords = true;
  }
  if (!set.length) { send(res, 400, { error: 'rien à modifier' }); return true; }
  const r = await pool.query('update public.allumages set ' + set.join(', ') + ', maj = now() where id = $1 returning *', v);
  if (!r.rows.length) { send(res, 404, { error: 'allumage introuvable' }); return true; }
  let recalcul = null;
  if (coords) {   // nouvelle position : tracés de ce point effacés, puis matrice du soir et tracés recalculés tout de suite (le reste, la veille au soir)
    await pool.query('update public.allumages_trajets set trace = null, trafic = false where de = $1 or a = $1', [m[1]]);
    try { recalcul = await recalculer(pool, pointPublic(r.rows[0]).date, 25000); } catch (e) { recalcul = { error: e.message }; }
  }
  send(res, 200, { ok: true, point: pointPublic(r.rows[0]), recalcul });
  return true;
}

module.exports = { lieuxSource, ruesSource, envoyerRappels, versDepart, pointsSource, trajetsSource, traficSource, pointPublic, preparer, points, trajets, recalculer, veille, publiques, admin, estAuber, minutes };

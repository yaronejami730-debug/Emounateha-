// fabrique un « monde » du moteur à partir des vraies données de la page (même calcul que la page)
const T=require('./moteur.js'),B='/Users/yarone/Emounateha/public/tournee-de-hanouka/donnees/';
const pts=require(B+'points.json').points, dep=require(B+'departs.json'), CTR={lat:48.8566,lon:2.3522};
const SOIRS=['2026-12-05','2026-12-06','2026-12-07','2026-12-08','2026-12-09','2026-12-10'];
function monde(soir,o={}){
  const TR=require(B+'trajets-'+soir+'.json').trajets, d=dep.departs.find(x=>x.id===(o.depart||'jaures')), f=dep.departs.find(x=>x.id===(o.fin||o.depart||'jaures'));
  const P=pts.filter(p=>p.date===soir&&p.heure&&p.lat!=null&&(o.zone===0||T.volKm(p,CTR)<=(o.zone||10)));
  const W=T.creer({points:P.map(p=>({id:p.id,debut:T.versMin(p.heure),grand:!!p.grand,lat:p.lat,lon:p.lon,auber:!!p.auber})),
    duree:(a,b)=>T.minutes(TR[a+'>'+b]),dureeDepart:id=>T.minutes(dep.trajets[d.id+'>'+id]),dureeRetour:id=>T.minutes(dep.trajets[id+'>'+f.id]),
    depart:d,fin:f,departMin:soir==='2026-12-05'?17*60+48+30:null,regles:o.regles});
  return {W,P,ID:Object.fromEntries(P.map(p=>[p.id,p])),TR,d,f};
}
module.exports={T,monde,SOIRS,pts,dep};

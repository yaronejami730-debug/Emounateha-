const {T,monde,SOIRS}=require('./monde.js');
const variantes=JSON.parse(process.argv[2]||'[{}]'), detail=process.argv[3]==='1';
const cp=p=>{const m=(p.adresse.match(/\b(75|9[1-5]|7[78])(\d{3})\b/)||[]);return m[1]==='75'?(+m[2].slice(-2))+'e':(m[0]||'Auber')};
for(const v of variantes){
  console.log('\n######## règles '+JSON.stringify(v));
  for(const soir of SOIRS){
    const t0=Date.now(),{W,P,ID}=monde(soir,{regles:v}),c=W.catalogue(),b=W.meilleure({proche:true})||c.tours[0];
    const avecG=c.tours.find(t=>t.grand&&!t.loin)||c.tours.find(t=>t.grand), ponct=c.tours.slice().sort((a,b)=>b.allumages-a.allumages||b.n-a.n||a.vol-b.vol)[0];
    const lig=t=>{const s=W.simuler(t.ids);return t.n+' arrêts ('+t.allumages+' à l\'heure'+(t.passages?' + '+t.passages+' passages':'')+(t.grand?' ★':'')+') '+t.vol.toFixed(0)+' km vol · '+T.heure(s.priseEnCharge)+'→'+T.heure(s.retour)+'\n      '+s.arrets.map(a=>T.heure(a.arrivee)+' '+(a.type==='allumage'?'':'~')+ID[a.id].lieu.slice(0,16)+'['+cp(ID[a.id])+' '+T.heure(a.debut)+(a.grand?'★':'')+']').join(' → ')};
    console.log(soir.slice(8)+' | '+P.length+' pts, '+c.suites+' suites, '+c.tours.length+' ensembles, '+(Date.now()-t0)+' ms'+(c.complet?'':' INCOMPLET'));
    if(!b){console.log('   aucune');continue}
    console.log('   MAX   : '+lig(b));
    if(avecG&&avecG!==b)console.log('   AVEC★ : '+lig(avecG));
    if(ponct!==b&&ponct!==avecG)console.log('   PONCT : '+lig(ponct));
    if(detail){const vus=[];for(const t of c.tours){if(vus.length>=5)break;if(vus.some(u=>t.ids.filter(i=>u.ids.includes(i)).length*2>Math.min(t.n,u.n)))continue;vus.push(t);if(vus.length>1)console.log('   autre : '+lig(t))}}
  }
}

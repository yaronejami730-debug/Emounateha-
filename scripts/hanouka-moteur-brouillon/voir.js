const {T,monde,SOIRS}=require('./monde.js'),{panneau,png}=require('./dessin.js');
(async()=>{const regles=JSON.parse(process.argv[2]||'{}'),out=process.argv[3],soirs=process.argv[4]?process.argv[4].split(','):SOIRS,nb=+process.argv[5]||3;let h='';
for(const soir of soirs){const {W,P,ID,d}=monde(soir,{regles}),c=W.catalogue(),vus=[];
  const L=W.chercher({proche:true}).concat(W.chercher({}).filter(t=>t.loin));for(const t of L){if(vus.length>=nb)break;if(vus.some(u=>t.ids.filter(i=>u.ids.includes(i)).length*2>Math.min(t.n,u.n)))continue;vus.push(t)}
  vus.forEach((t,k)=>{h+=panneau(soir.slice(8)+' déc · n°'+(k+1)+' · '+t.n+' arrêts ('+t.allumages+' à l\'heure'+(t.grand?' ★':'')+')'+(t.loin?' LOIN':''),ID,P,d,t.ids,W.simuler(t.ids))})}
await png(h,out)})();

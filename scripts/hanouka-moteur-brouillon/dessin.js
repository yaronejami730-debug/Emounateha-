// dessine des tournées sur un plan schématique de Paris (périphérique = ovale) → PNG, pour les juger à l'œil
const pp=require('/Users/yarone/Emounateha/local-stripe-test/node_modules/puppeteer-core'),fs=require('fs');
const {T}=require('./monde.js');
const X=lon=>(lon-2.20)*73.3*38, Y=lat=>(48.935-lat)*111.2*38;   // 38 px par km
function panneau(titre,ID,P,d,ids,sim){
  let s='<svg width="'+Math.round(X(2.49))+'" height="'+Math.round(Y(48.795))+'" style="background:#0d1520;margin:6px;border:1px solid #33415c">';
  s+='<ellipse cx="'+X(2.3469)+'" cy="'+Y(48.8589)+'" rx="'+5.85*38+'" ry="'+4.75*38+'" fill="#162235" stroke="#3b4d6b" stroke-dasharray="4 4"/>';
  s+='<text x="8" y="16" fill="#e8cc7f" font-size="13" font-family="Helvetica" font-weight="bold">'+titre+'</text>';
  for(const p of P){const dans=ids.includes(p.id);if(!dans)s+='<circle cx="'+X(p.lon)+'" cy="'+Y(p.lat)+'" r="4" fill="'+(p.grand?'#c9a24a':'#5f7393')+'"/><text x="'+(X(p.lon)+6)+'" y="'+(Y(p.lat)+4)+'" fill="#8194b3" font-size="9" font-family="Helvetica">'+p.heure+(p.grand?'★':'')+' '+p.lieu.slice(0,14)+'</text>'}
  const pts=[d].concat(ids.map(i=>ID[i]));
  s+='<polyline points="'+pts.map(p=>X(p.lon)+','+Y(p.lat)).join(' ')+'" fill="none" stroke="#e8cc7f" stroke-width="3"/>';
  s+='<rect x="'+(X(d.lon)-6)+'" y="'+(Y(d.lat)-6)+'" width="12" height="12" fill="#fff"/>';
  ids.forEach((id,n)=>{const p=ID[id],a=sim.arrets[n];s+='<circle cx="'+X(p.lon)+'" cy="'+Y(p.lat)+'" r="11" fill="'+(a.type==='allumage'?'#e8cc7f':'#0d1520')+'" stroke="#e8cc7f" stroke-width="2"/><text x="'+X(p.lon)+'" y="'+(Y(p.lat)+4)+'" text-anchor="middle" fill="'+(a.type==='allumage'?'#111':'#e8cc7f')+'" font-size="12" font-weight="bold" font-family="Helvetica">'+(n+1)+'</text><text x="'+(X(p.lon)+14)+'" y="'+(Y(p.lat)-6)+'" fill="#fff" font-size="10" font-family="Helvetica">'+T.heure(a.arrivee)+' '+p.lieu.slice(0,16)+(p.grand?'★':'')+(a.type==='passage'?' (déb. '+p.heure+')':'')+'</text>'});
  return s+'</svg>';
}
async function png(html,out,w){const b=await pp.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new'});const p=await b.newPage();await p.setViewport({width:w||1700,height:900});await p.setContent('<body style="margin:0;background:#060b12;display:flex;flex-wrap:wrap">'+html+'</body>');await p.screenshot({path:out,fullPage:true});await b.close()}
module.exports={panneau,png};

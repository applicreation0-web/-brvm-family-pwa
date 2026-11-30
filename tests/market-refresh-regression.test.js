const test=require('node:test');
const assert=require('node:assert/strict');
const Q=require('../quotes');
const F=require('../finance');
const E=require('../engine');
const official='https://www.brvm.org/fr/cours-actions/0';
function html(date, status='Séance fermée', count=35){
  const stamp=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
  const syms=['SNTS','ORAC','CIEC','TTLC','SMBC','NTLC','PALC',...Array.from({length:28},(_,i)=>'TEST'+i)];
  return '<p>'+status+'</p><p>Dernière mise à jour : '+stamp+' - 16:15</p><table><tr><th>Symbole</th><th>Volume</th><th>Cours veille (FCFA)</th><th>Cours Clôture (FCFA)</th></tr>'+syms.slice(0,count).map(s=>'<tr><td>'+s+'</td><td>1&nbsp;234</td><td>999</td><td>3&nbsp;600</td></tr>').join('')+'</table>';
}
test('official closing table: correct column, alias, date, provisional provenance',()=>{
 const q=Q.parseOfficialPage(html('2026-11-30'),'2026-11-30');
 assert.equal(q.SNTS.price,3600); assert.equal(q.TOCI.price,3600);
 assert.equal(q.TTLC,undefined); assert.equal(q.SNTS.basis,'provisional');
 assert.equal(q.SNTS.fundamentals.volume,1234);
 assert.equal(Object.keys(q).length,35);
});
test('reject open, future, incomplete and old official sessions',()=>{
 assert.throws(()=>Q.parseOfficialPage(html('2026-11-30','Séance ouverte'),'2026-11-30'));
 assert.throws(()=>Q.parseOfficialPage(html('2026-12-01'),'2026-11-30'));
 assert.throws(()=>Q.parseOfficialPage(html('2026-11-30','Séance fermée',34),'2026-11-30'));
 assert.throws(()=>Q.parseOfficialPage(html('2026-11-25'),'2026-11-30'));
});
test('complete but previous-day primary no longer prevents official fallback',async()=>{
 const today=F.today(), prev=new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
 const csv='symbol,session_date,close_xof\n'+E.symbols.map(s=>s+','+prev+',1000').join('\n');
 const calls=[];
 const q=await Q.online(async url=>{
   calls.push(url);
   if(url==='./market/feed.json')return new Response('{"enabled":false}');
   if(url===Q.URL)return new Response(csv);
   if(url===official)return new Response(html(today));
   throw Error('secondary unavailable');
 });
 assert.ok(calls.includes(official));
 assert.equal(q.SNTS.date,today);assert.equal(q.SNTS.price,3600);
});
test('network failures preserve valid primary quotes without inventing a new date',async()=>{
 const prev=new Date(Date.parse(F.today())-86400000).toISOString().slice(0,10);
 const csv='symbol,session_date,close_xof\n'+E.symbols.map(s=>s+','+prev+',1000').join('\n');
 const q=await Q.online(async url=>{
   if(url==='./market/feed.json')return new Response('{"enabled":false}');
   if(url===Q.URL)return new Response(csv);
   throw Error('fallback unavailable');
 });
 assert.equal(q.SNTS.date,prev);assert.equal(q.SNTS.price,1000);
});

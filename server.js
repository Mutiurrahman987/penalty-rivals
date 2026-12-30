const http=require('http'),fs=require('fs'),crypto=require('crypto'),{WebSocketServer}=require('ws');
const page=()=>fs.readFileSync(__dirname+'/index.html');
const srv=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8'});r.end(page())});
const rooms=new Map(),DUR={normal:900,power:650,curve:1000,chip:1400},RUN=600;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,+v||0));
const send=(p,m)=>p.ws&&p.ws.readyState===1&&p.ws.send(JSON.stringify(m));
const all=(r,m)=>r.players.forEach(p=>send(p,m));
function sync(r){r.players.forEach((p,i)=>send(p,{t:'state',code:r.code,you:i,phase:r.phase,shooter:r.shooter,winner:r.winner,
 players:r.players.map(x=>({name:x.name,kicks:x.kicks,saves:x.saves,online:!!x.ws}))}))}
function reset(r){r.players.forEach(p=>{p.kicks=[];p.saves=0});r.shooter=0;r.winner=null;r.phase=r.players.length<2?'wait':'aim'}
function decide(r){const [a,b]=r.players,g=p=>p.kicks.filter(Boolean).length,na=a.kicks.length,nb=b.kicks.length;
 if(na<=5&&nb<=5){if(g(a)>g(b)+5-nb)return 0;if(g(b)>g(a)+5-na)return 1}
 if(na===nb&&na>=5&&g(a)!==g(b))return g(a)>g(b)?0:1;return null}
function outcome(s,k){
 const over=Math.max(0,s.power-.85),x=s.x*3.5*(1+over),y=.15+s.y*2.05+over*5;
 const ax=Math.abs(x);
 if(ax>3.78||y>2.56)return{x,y,res:'miss'};
 if(ax>3.54||y>2.32)return{x,y,res:'post'};
 const T={L:[-2.3,.8],R:[2.3,.8],C:[0,.9],J:[0,1.8]}[k.dir],p=clamp((s.dur-k.at)/350,0,1);
 const kx=T[0]*p,ky=1+(T[1]-1)*p;
 return{x,y,res:Math.hypot((x-kx)/1.5,(y-ky)/1.05)<1?'save':'goal'}}
function resolve(r){const s=r.shot,o=outcome(s,r.dive||{dir:'C',at:s.dur}),sh=r.players[r.shooter],gk=r.players[1-r.shooter];
 sh.kicks.push(o.res==='goal');if(o.res==='save')gk.saves++;
 all(r,{t:'result',...o});r.phase='result';
 r.timer=setTimeout(()=>{r.winner=decide(r);if(r.winner===null){r.shooter=sh===r.players[0]?1:0;r.phase='aim'}else r.phase='over';sync(r)},2500)}
new WebSocketServer({server:srv,maxPayload:2000}).on('connection',ws=>{
 let room,me;
 ws.alive=true;ws.on('pong',()=>ws.alive=true);
 ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}if(!m)return;
  if(['create','join','quick'].includes(m.t)){
   if(room)return;
   const id=String(m.id||'').slice(0,64);if(!id)return;
   let r;
   if(m.t==='join')r=rooms.get(String(m.code||'').toUpperCase().trim());
   if(m.t==='quick')r=[...rooms.values()].find(x=>x.open&&x.players.length===1&&x.players[0].ws&&x.players[0].id!==id);
   if(!r&&m.t!=='join'){let code;do code=crypto.randomBytes(3).toString('hex').toUpperCase();while(rooms.has(code));
    r={code,players:[],phase:'wait',shooter:0,winner:null,open:m.t==='quick'};rooms.set(code,r)}
   if(!r)return send({ws},{t:'error',msg:'Room not found. Check the code or create a new room.'});
   let p=r.players.find(x=>x.id===id);
   if(!p){if(r.players.length>1)return send({ws},{t:'error',msg:'That room already has two players.'});
    p={id,name:String(m.name||'Player').slice(0,14),kicks:[],saves:0};r.players.push(p);if(r.players.length===2)reset(r)}
   if(p.ws&&p.ws!==ws)p.ws.close(4000);
   p.ws=ws;room=r;me=p;clearTimeout(r.gone);return sync(r)}
  if(!room||me.ws!==ws)return;
  const i=room.players.indexOf(me),both=room.players.length===2&&room.players.every(p=>p.ws);
  if(m.t==='shot'&&both&&room.phase==='aim'&&i===room.shooter){
   const type=DUR[m.type]?m.type:'normal';let power=clamp(m.power,0,1),y=clamp(m.y,0,1);
   if(type==='power')power=Math.min(1,power+.1);
   const dur=Math.round(DUR[type]*(1.4-power*.6));
   room.shot={x:clamp(m.x,-1,1),y,power,type,dur};room.dive=null;room.phase='flight';room.start=Date.now();
   all(room,{t:'kick',...room.shot,run:RUN});sync(room);
   room.timer=setTimeout(()=>resolve(room),RUN+dur+600)}
  if(m.t==='dive'&&room.phase==='flight'&&i!==room.shooter&&!room.dive&&['L','C','R','J'].includes(m.dir)){
   // client time is fair to slow networks, but bounded by the server clock
   const server=Date.now()-room.start-RUN;
   room.dive={dir:m.dir,at:clamp(m.at,Math.max(0,server-600),Math.max(0,server))};
   all(room,{t:'dive',dir:m.dir})}
  if(m.t==='again'&&room.phase==='over'){reset(room);sync(room)}
  if(m.t==='leave'){clearTimeout(room.timer);rooms.delete(room.code);all(room,{t:'closed'});room.players.forEach(p=>p.ws=null);room=null}
 });
 ws.on('close',()=>{if(!room||me.ws!==ws)return;me.ws=null;sync(room);
  if(room.players.every(p=>!p.ws)){const r=room;r.gone=setTimeout(()=>rooms.delete(r.code),18e5)}});
});
const hb=setInterval(()=>{for(const r of rooms.values())r.players.forEach(p=>{if(!p.ws)return;if(!p.ws.alive)return p.ws.terminate();p.ws.alive=false;p.ws.ping()})},10000);
srv.listen(process.env.PORT||3000);

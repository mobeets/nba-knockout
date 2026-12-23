'use strict';
const http=require('node:http'),os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto'),{performance}=require('node:perf_hooks');
const Game=require('./game'),Leaderboard=require('./leaderboard');
const {profile}=require('./progress');
const imported=new Map();
try{
  for(const row of JSON.parse(fs.readFileSync(path.join(__dirname,'imported-progress.json'),'utf8')))imported.set(row.name.toLowerCase(),row);
}catch(error){if(error.code!=='ENOENT')throw error;}
const leaderboard=new Leaderboard(path.join(process.env.KNOCKOUT_DATA_DIR||__dirname,'leaderboard.json'));
const game=new Game(leaderboard),tokens=new Map(),streams=new Map();
function sendStandings(stream){
  if(streams.get(stream)===leaderboard.version)return;
  stream.write('event: leaderboard\ndata: '+JSON.stringify(leaderboard.standings())+'\n\n');
  streams.set(stream,leaderboard.version);
}
const assets=new Map(['index.html','style.css','knockout-pixel.woff','court.js','art.js','sound.js','client.js','crowd.png','player-body.png','player-hair.png','basketball.png','hoop.png','court.png','lobby.png','jumbotron.png','clock.png','audio/bounce.wav','audio/bounce-medium.wav','audio/bounce-soft.wav','audio/swish.wav','audio/whistle.wav','audio/crowd.wav',...Array.from({length:6},(_,i)=>'audio/squeak-'+(i+1)+'.wav')].map(f=>[f,fs.readFileSync(path.join(__dirname,'public',f))]));
function broadcast(){
  if(!streams.size)return;
  const msg='data: '+JSON.stringify(game.state())+'\n\n';
  for(const s of streams.keys())if(!s.writableNeedDrain){sendStandings(s);s.write(msg);}
}
game.expireProgress();leaderboard.save();
let last=performance.now(),accum=0;
setInterval(()=>{
  const now=performance.now();accum+=Math.min(.2,(now-last)/1000);last=now;
  while(accum>=1/60){game.step(1/60);accum-=1/60;}
},1000/60).unref();
setInterval(broadcast,50).unref();
setInterval(()=>{
  for(const [token,id] of tokens){const p=game.players.get(id);if(!p||Date.now()-p.seen>45000){game.remove(id);tokens.delete(token);}}
  game.expireProgress();game.startIfReady();leaderboard.save();
},1000).unref();
const server=http.createServer(async(req,res)=>{
  function json(code,obj){res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));}
  try{
    const route=(req.url||'/').split('?')[0];
    if(req.method==='GET'){
      if(route==='/events'){
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});
        res.write('retry: 900\ndata: '+JSON.stringify(game.state())+'\n\n');sendStandings(res);res.on('close',()=>streams.delete(res));return;
      }
      const file=route==='/'?'index.html':route.slice(1);
      if(!assets.has(file))return json(404,{error:'Page missing.'});
      res.writeHead(200,{'Content-Type':file.endsWith('.woff')?'font/woff':file.endsWith('.png')?'image/png':file.endsWith('.wav')?'audio/wav':file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(assets.get(file));
    }
    if(req.method!=='POST'||!['/join','/act'].includes(route))return json(404,{error:'Unknown route.'});
    if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return json(403,{error:'Wrong court.'});
    if(!String(req.headers['content-type']).startsWith('application/json'))return json(415,{error:'Expected JSON.'});
    let raw='';for await(const part of req){raw+=part;if(raw.length>2048)throw Error('Message too long.');}
    const b=JSON.parse(raw);
    if(route==='/join'){
      const saved=b.progress??imported.get(String(b.name||'').trim().toLowerCase());
      const p=game.join(b.name,b.difficulty,b.athlete,saved,b.showBars,b.preferredAthlete),token=randomUUID();tokens.set(token,p.id);json(200,{token,id:p.id,profile:profile(p)});broadcast();return;
    }
    const token=req.headers.authorization?.replace(/^Bearer /,'');
    const p=game.players.get(tokens.get(token));if(!p)return json(401,{error:'Your seat expired. Join again.'});
    p.seen=Date.now();game.action(p,b);if(b.action==='leave')tokens.delete(token);
    json(200,['upgrade','preferences','leave'].includes(b.action)?{ok:true,profile:profile(p)}:{ok:true});if(b.action!=='ping'&&b.action!=='move')broadcast();
  }catch(e){json(400,{error:e.message});}
});
const port=Number(process.env.PORT||3220);
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port '+port+' is in use. Stop the other game or change PORT.':e.message);process.exit(1);});
server.listen(port,'0.0.0.0',()=>{
  console.log('\n KNOCKOUT  |  LAN basketball\n\n Players: open a LAN address below on the same Wi-Fi.');
  let addrs=[];try{addrs=Object.values(os.networkInterfaces()).flat().filter(n=>n&&(n.family==='IPv4'||n.family===4)&&!n.internal);}catch{}
  for(const a of addrs)console.log('   http://'+a.address+':'+port);
  if(!addrs.length)console.log('   http://<host Wi-Fi or Ethernet IPv4 address>:'+port);
  console.log('\n Optional host browser: http://localhost:'+port+'\n Leave this terminal open. Ctrl+C stops the server.\n');
});

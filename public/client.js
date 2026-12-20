'use strict';
const $=s=>document.querySelector(s),C=Court;
let session;try{session=JSON.parse(sessionStorage.getItem('ko-seat')||'null');}catch{session=null;}
let state={phase:'lobby',round:0,elapsed:0,active:[],waiting:[],players:[],balls:[],news:[]};
let connected=false,shotBusy=false,busy=false,stageStamp='',stageAt=0,lastMeter=0,lastEntry='',lastRoster='',lastNews=null;
function readLocal(key){try{return localStorage.getItem(key);}catch{return null;}}
const profileKey=name=>'ko-profile-v1:'+name.trim().toLowerCase();
function readProfile(name){
 if(!name)return null;
 try{const saved=JSON.parse(readLocal(profileKey(name)));return saved?.version===1?saved:null;}catch{return null;}
}
let lastSavedSeat,lastSavedRevision,retrySaveAt=0;
function saveProfile(p){
 if(!p||p.id!==session?.id||!Number.isSafeInteger(p.revision))return;
 if(Date.now()<retrySaveAt||(lastSavedSeat===p.id&&lastSavedRevision>=p.revision))return;
 try{
   const previous=readProfile(p.name);
   if(previous?.id===p.id&&previous.revision>p.revision)return;
   const data={version:1,id:p.id,revision:p.revision,name:p.name,points:p.points,upgrades:p.upgrades,
     difficulty:p.difficulty,athlete:p.athlete,showBars:p.showBars!==false};
   localStorage.setItem(profileKey(p.name),JSON.stringify(data));
   localStorage.setItem('ko-last-name',p.name);
   lastSavedSeat=p.id;lastSavedRevision=p.revision;retrySaveAt=0;
 }catch{
   if(!retrySaveAt)toast('Browser storage is unavailable. Progress is saved only for this session.');
   retrySaveAt=Date.now()+5000;
 }
}
let toastTimer,flashTimer,audioContext,audioOutput,lastSound=null,muted=readLocal('ko-muted')==='1';
const keys=new Set();let pointer=null,stickX=0,stickY=0,inputBusy=false,previousInput='',lastSent=0;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const me=()=>state.players.find(p=>p.id===session?.id);
const player=id=>state.players.find(p=>p.id===id);
const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(Math.floor(n%60)).padStart(2,'0');
function toast(msg){$('#toast').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').textContent='',3000);}
function flash(msg){$('#flash').textContent=msg;clearTimeout(flashTimer);flashTimer=setTimeout(()=>$('#flash').textContent='',1350);}
function wakeSound(){
  if(muted)return;
  try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
    if(!audioContext){audioContext=new Audio();audioOutput=audioContext.createGain();audioOutput.connect(audioContext.destination);preloadCourtSounds(audioContext);}
    audioOutput.gain.value=1;
    if(audioContext.state!=='running')audioContext.resume().catch(()=>{});
  }catch{}
}
function tone(freq,stop,duration,delay=0,wave='triangle'){
  if(muted||!audioContext||audioContext.state!=='running')return;
  const t=audioContext.currentTime+delay,osc=audioContext.createOscillator(),amp=audioContext.createGain();
  osc.type=wave;osc.frequency.setValueAtTime(freq,t);osc.frequency.exponentialRampToValueAtTime(stop,t+duration);amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(.06,t+.008);amp.gain.exponentialRampToValueAtTime(.0001,t+duration);
  osc.connect(amp);amp.connect(audioOutput);osc.start(t);osc.stop(t+duration+.01);
}
function playCourtEvents(s){
  const previous=lastSound;lastSound=s.soundSeq;
  if(previous==null||document.hidden||muted||audioContext?.state!=='running')return;
  const fresh=s.sounds.filter(e=>e.id>previous);
  if(!fresh.length)return;
  const now=audioContext.currentTime;
  for(const e of fresh)if(s.elapsed-e.at<.3) courtSound(audioContext,audioOutput,e.kind,e.level,now+Math.min(.05,e.at-fresh[0].at));
}
function remember(seat){
 session=seat;
 try{if(seat)sessionStorage.setItem('ko-seat',JSON.stringify(seat));else sessionStorage.removeItem('ko-seat');}catch{}
}
async function post(route,body){
  const seat=session;
 const res=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.token}:{})},body:JSON.stringify(body)});
  const data=await res.json();if(res.status===401&&session===seat){remember(null);render();}if(!res.ok)throw Error(data.error||'Request failed.');if(route==='/act')saveProfile(data.profile);return data;
}
async function act(action,extra={}){
  if(busy)return;busy=true;render();
  try{await post('/act',{action,...extra});if(menu.open&&['practice','lobby','leave'].includes(action))menu.close();if(action==='leave'){remember(null);render();}}
  catch(e){toast(e.message);}finally{busy=false;render();}
}
const mayWalk=p=>p&&state.active.includes(p.id)&&C.canMove(p);
let destination=null,courtPress=null;
function clearInput(){destination=null;courtPress=null;keys.clear();pointer=null;stickX=stickY=0;$('#stick i').style.transform='';}
function direction(){
 let x=stickX+Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'));
 let y=stickY+Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));
 if(destination){
   const p=me(),dx=destination.x-p.x,dy=destination.y-p.y,d=Math.hypot(dx,dy);
   if(!x&&!y&&d>2){
     // Slow down over the last few steps so delayed snapshots cannot cause oscillation.
     const divisor=Math.max(24*C.gain(p,'speed'),d);return {x:dx/divisor,y:dy/divisor};
   }
   destination=null;
 }
 const n=Math.max(1,Math.hypot(x,y));return {x:x/n,y:y/n};
}
async function sendInput(){
 const p=me();if(!connected||!p||!mayWalk(p)||inputBusy)return;
 const {x,y}=direction(),signature=p.turn+'/'+x.toFixed(2)+'/'+y.toFixed(2),now=performance.now();
 if(signature===previousInput&&(!(x||y)||now-lastSent<175))return;
 inputBusy=true;lastSent=now;previousInput=signature;
 try{await post('/act',{action:'move',turn:p.turn,x,y});}catch{previousInput='';}finally{inputBusy=false;}
}
function stop(){clearInput();sendInput();}
window.addEventListener('blur',stop);document.addEventListener('visibilitychange',()=>{lastSound=null;if(document.hidden)stop();else heartbeat();});
const stick=$('#stick');
function steer(e){
 if(e.pointerId!==pointer)return;const r=stick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
 const n=Math.max(r.width*.34,Math.hypot(x,y));stickX=x/n;stickY=y/n;$('#stick i').style.transform='translate('+Math.round(stickX*15)+'px,'+Math.round(stickY*15)+'px)';sendInput();
}
stick.addEventListener('pointerdown',e=>{if(pointer!==null||!mayWalk(me()))return;e.preventDefault();destination=null;pointer=e.pointerId;stick.setPointerCapture(pointer);steer(e);});
stick.addEventListener('pointermove',steer);
for(const event of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(event,e=>{if(pointer===e.pointerId)stop();});
const menu=$('#gameMenu'),settingsDialog=$('#settingsDialog');
const victory=$('#victory'),podium=$('#podium'),upgradePrompt=$('#upgradePrompt'),training=$('#training');
function openUpgrades(){
 clearInput();
 $('#promptTraining').append(training);
 if(!upgradePrompt.open)upgradePrompt.showModal();
}

$('#deferUpgrade').onclick=()=>upgradePrompt.close();
let victoryStart=0,victoryTimer;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
function celebrate(winner,offer){
 const stats=winner.buckets+' '+(winner.buckets===1?'basket':'baskets')+' · '+winner.outs+' '+(winner.outs===1?'knockout':'knockouts');
 $('#champName').textContent=winner.name;$('#champStats').textContent=stats+(winner.threes?' · '+winner.threes+' made '+(winner.threes===1?'three':'threes'):'');
 victory.style.setProperty('--jersey',C.teams[winner.team].color);victoryStart=performance.now();
 if(upgradePrompt.open)upgradePrompt.close();
 if(offer)$('#finalTraining').append(training);
 ArcadeArt.podium(podium,winner,0);victory.showModal();
 for(const [i,hz] of [330,415,494,660,588,784].entries())tone(hz,hz,i===5?.4:.14,i*.15);
 clearTimeout(victoryTimer);if(!offer)victoryTimer=setTimeout(()=>{if(victory.open)victory.close();},5500);
}
victory.addEventListener('close',()=>{clearTimeout(victoryTimer);if($('#finalTraining').contains(training))$('#promptTraining').append(training);render();});
$('#viewResults').onclick=()=>victory.close();
const modalOpen=()=>settingsDialog.open||menu.open||$('#rules').open||victory.open||upgradePrompt.open;
const moveKeys=['w','a','s','d','arrowleft','arrowright','arrowup','arrowdown'];
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,dialog,textarea')||modalOpen())return;
 if(e.code==='Space'&&state.active.includes(session?.id)){e.preventDefault();if(!e.repeat)shoot();return;}
 const k=e.key.toLowerCase();if(moveKeys.includes(k)&&mayWalk(me())){e.preventDefault();destination=null;keys.add(k);sendInput();}
});
window.addEventListener('keyup',e=>{if(keys.delete(e.key.toLowerCase()))sendInput();});
async function shoot(){
 const p=me();if(!connected||!p||!state.active.includes(p.id)||!['aim','power'].includes(p.stage)||shotBusy||modalOpen())return;
 wakeSound();const stage=p.stage,stamp=stageStamp,value=lastMeter;shotBusy=true;
 try{await post('/act',{action:stage==='aim'?'aim':'shoot',turn:p.turn,value});
   tone(stage==='aim'?440:300,stage==='aim'?610:155,.09);
   if(stage==='aim')clearInput();
 }catch(e){toast(e.message);shotBusy=false;}
 // A successful tap stays consumed until its new stage is received.
 setTimeout(()=>{if(stageStamp===stamp)shotBusy=false;},850);
}
$('#shoot').addEventListener('click',shoot);
const court=$('#court');
function courtPoint(e){
 const rect=court.getBoundingClientRect(),scale=Math.min(rect.width/C.W,rect.height/C.H);
 if(!scale)return null;
 const x=(e.clientX-rect.left-(rect.width-C.W*scale)/2)/scale;
 const y=(e.clientY-rect.top-(rect.height-C.H*scale)/2)/scale;
 if(x<0||x>C.W||y<0||y>C.H)return null;
 return {x:C.clamp(x,C.bounds.left,C.bounds.right),y:C.clamp(y,C.bounds.top,C.bounds.bottom)};
}
court.addEventListener('pointerdown',e=>{
 if(e.button!==0||courtPress||!connected||!state.active.includes(session?.id))return;
 courtPress={id:e.pointerId,stage:stageStamp,x:e.clientX,y:e.clientY};
});
court.addEventListener('pointercancel',e=>{if(courtPress?.id===e.pointerId)courtPress=null;});
window.addEventListener('pointerup',e=>{
 const press=courtPress;if(press?.id!==e.pointerId)return;
 courtPress=null;
 if(e.target!==court||press.stage!==stageStamp||Math.hypot(e.clientX-press.x,e.clientY-press.y)>12||modalOpen())return;
 const point=courtPoint(e);if(!point)return;
 if(mayWalk(me())){
   destination=point;sendInput();return;
 }
 shoot();
});
document.addEventListener('pointerdown',wakeSound,{once:true});document.addEventListener('keydown',wakeSound,{once:true});
$('#menuSound').textContent=$('#sound').textContent=muted?'Sound off':'Sound on';
$('#sound').onclick=()=>{muted=!muted;if(audioOutput)audioOutput.gain.value=muted?0:1;try{localStorage.setItem('ko-muted',muted?'1':'0');}catch{}$('#menuSound').textContent=$('#sound').textContent=muted?'Sound off':'Sound on';if(!muted){wakeSound();tone(330,495,.10);}};
$('#openMenu').onclick=()=>{stop();menu.showModal();};
$('#resume').onclick=()=>menu.close();
$('#menuSound').onclick=()=>$('#sound').click();
$('#help').onclick=()=>{stop();$('#rules').showModal();};$('#close').onclick=()=>$('#rules').close();
$('#entry').addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;busy=true;wakeSound();
 try{
   const name=$('#name').value,saved=readProfile(name);
   const showBars=chosenBars??saved?.showBars??true;
   const result=await post('/join',{name,difficulty:draftDifficulty,athlete:draftAthlete,showBars,
     progress:saved?{points:saved.points,upgrades:saved.upgrades}:undefined});
   chosenBars=undefined;draftName=result.profile?.name??name;remember({id:result.id,token:result.token});saveProfile(result.profile);render();
 }catch(err){toast(err.message);}finally{busy=false;}
});
let draftName=readLocal('ko-last-name')||'',draftDifficulty=C.defaultDifficulty,draftAthlete=null,draftShowBars=true,chosenBars,shownProfile;
function loadPreferences(name){
 const saved=readProfile(name);
 draftShowBars=chosenBars??saved?.showBars??true;
 if(!saved)return;
 draftDifficulty=Object.hasOwn(C.powerWidths,saved.difficulty)?saved.difficulty:C.defaultDifficulty;
 draftAthlete=C.athleteIds.includes(saved.athlete)?saved.athlete:null;
}
loadPreferences(draftName);
$('#entry').addEventListener('input',e=>{
 if(e.target.id!=='name')return;
 draftName=e.target.value;loadPreferences(draftName);showPreferences(null);
});
const difficultyMenu=$('#difficulty'),athleteMenu=$('#athletes');
for(const level of Object.keys(C.powerWidths))difficultyMenu.add(new Option(level,level));
for(const [id,athlete] of Object.entries(C.athletes)){
 const button=document.createElement('button');button.type='button';button.dataset.athlete=id;
 button.style.setProperty('--kit',C.teams[athlete.team].color);
 const sprite=document.createElement('canvas');sprite.width=36;sprite.height=60;sprite.setAttribute('aria-hidden','true');
 ArcadeArt.rosterSprite(sprite,id);
 const label=document.createElement('span');
 label.innerHTML='<b>'+athlete.name+'</b><small>'+athlete.team+' #'+athlete.number+' · '+Math.floor(athlete.heightInches/12)+'′'+(athlete.heightInches%12)+'″</small><small class="pickStatus"></small>';
 button.append(sprite,label);athleteMenu.append(button);
}
const statNames={aimWindow:'Aim range',powerWindow:'Shot power range',dunkPower:'Dunk power',speed:'Movement speed'};
function profileStat(label,multiplier){
 const percent=Math.round(multiplier*100);
 const rating=1+[90,100,105,120].filter(cutoff=>percent>=cutoff).length;
 const bars=Array.from({length:5},(_,i)=>'<i'+(i<rating?' class="lit"':'')+'></i>').join('');
 return '<div><dt>'+label+'</dt><dd role="meter" aria-label="'+label+'" aria-valuemin="1" aria-valuemax="5" aria-valuenow="'+rating+'">'+
   '<span class="ratingBars" aria-hidden="true">'+bars+'</span><span aria-hidden="true">'+rating+'/5</span></dd></div>';
}
const upgradeChoices=$('#upgradeChoices');
function upgradeButton(stat,label){
 const button=document.createElement('button');button.dataset.stat=stat;
 const name=document.createElement('span');name.textContent=label;
 button.append(name,document.createElement('small'));return button;
}
const speedDisplays={};
for(const meter of ['aim','power']){
 const group=document.createElement('fieldset');group.className='timingUpgrade';
 const stat=meter+'Speed',label=C.upgradeLabels[stat];
 const legend=document.createElement('legend');legend.textContent=label;
 const display=document.createElement('output');speedDisplays[meter]=display;
 group.append(legend);
 for(const step of [-1,1]){
   const button=document.createElement('button');
   button.dataset.stat=stat;button.dataset.step=step;button.textContent=step<0?'−':'+';
   button.setAttribute('aria-label',(step<0?'Decrease ':'Increase ')+label.toLowerCase());
   if(step===1)group.append(display);
   group.append(button);
 }
 upgradeChoices.append(group);
}
for(const [stat,label] of Object.entries(C.upgradeLabels)){
 if(!upgradeChoices.querySelector('[data-stat="'+stat+'"]'))upgradeChoices.append(upgradeButton(stat,label));
}
const upgradeButtons=upgradeChoices.querySelectorAll('[data-stat]');
upgradeChoices.addEventListener('click',e=>{
 const button=e.target.closest('[data-stat]'),p=me();
 if(p&&button&&!button.disabled)act('upgrade',{stat:button.dataset.stat,level:p.upgrades[button.dataset.stat]??0,step:Number(button.dataset.step??1),revision:p.revision});
});
function showTraining(p){
 training.hidden=!p;
 if(!p)return;
 const canBuy=state.phase==='over'||state.phase==='lobby'||(state.phase==='live'&&p.stage==='out');
 $('#deferUpgrade').textContent=canBuy&&p.points?'Save for later':'Done';
 $('#bank').textContent=p.points+(p.points===1?' POINT':' POINTS');
 const threes=p.threes?'Made threes: '+p.threes+' (+'+p.threes+' upgrade '+(p.threes===1?'point':'points')+'). ':'';
 const summary=p.place?'Place #'+p.place+' · +'+p.earned+' '+(p.earned===1?'point':'points')+'. ':'';
 $('#award').textContent=summary+threes+(canBuy?'Each adjustment costs 1 point.':'Spend points after elimination or between games.');
 for(const [meter,display] of Object.entries(speedDisplays)){
   const adjustment=p.upgrades[meter+'Speed'];
   display.textContent=(adjustment>0?'+':'')+adjustment+' · '+C.sweepSpeed(p,meter).toFixed(2)+'×';
 }
 for(const button of upgradeButtons){
   const level=p.upgrades[button.dataset.stat]??0;button.disabled=!canBuy||p.points===0;
   if(!button.dataset.step)button.lastChild.textContent='Lv. '+level+(button.disabled?'':'  +');
 }
}
$('#roster').addEventListener('click',e=>{
 if(e.target.closest('#openUpgrades')&&me())openUpgrades();
 if(e.target.closest('[data-edit-seat]')&&me()&&state.phase!=='live')settingsDialog.showModal();
});
$('#closeSettings').onclick=()=>settingsDialog.close();
settingsDialog.addEventListener('close',()=>{
 const trigger=$('[data-edit-seat]');
 if(trigger?.offsetWidth&&!modalOpen())trigger.focus({preventScroll:true});
});
function showPreferences(p){
 const available=state.phase!=='live';
 const target=p?$('#seatSettings'):$('#joinSettings');
 const panel=$('#preferences');
 if((!available||!p)&&settingsDialog.open)settingsDialog.close();
 if(panel.parentElement!==target)target.append(panel);
 $('#joinSettings').hidden=!!p||!available;
 if(!available)return;
 const taken=new Set(state.players.filter(q=>q.id!==p?.id).map(q=>q.athlete));
 if(!p&&(!draftAthlete||taken.has(draftAthlete)))draftAthlete=C.athleteIds.find(id=>!taken.has(id))??null;
 const selected=p?.athlete??draftAthlete;
 $('#showBars').checked=p?.showBars??draftShowBars;
 difficultyMenu.value=p?.difficulty??draftDifficulty;
 for(const button of athleteMenu.children){
   const id=button.dataset.athlete,used=taken.has(id);
   if(used!==button.disabled){button.disabled=used;button.querySelector('.pickStatus').textContent=used?'Taken':'';}
   button.setAttribute('aria-pressed',String(id===selected));
 }
 if(shownProfile!==selected){
   shownProfile=selected;const athlete=C.athletes[selected];
   $('#baseProfile').innerHTML=athlete?'<b>'+athlete.name+' · starting profile</b><dl>'+
     Object.entries(statNames).map(([key,label])=>profileStat(label,athlete.base[key])).join('')+'</dl>':'All six players have been picked.';
 }
}
$('#showBars').onchange=e=>{
 if(me())act('preferences',{showBars:e.target.checked});
 else chosenBars=draftShowBars=e.target.checked;
};
$('#practiceReady').onclick=()=>{const p=me();if(p)act('ready',{ready:!p.ready,round:state.round});};
difficultyMenu.addEventListener('change',()=>{
 if(me())act('preferences',{difficulty:difficultyMenu.value});
 else draftDifficulty=difficultyMenu.value;
});
athleteMenu.addEventListener('click',e=>{
 const button=e.target.closest('button');if(!button||button.disabled)return;
 const athlete=button.dataset.athlete;
 if(me())act('preferences',{athlete});
 else{draftAthlete=athlete;showPreferences(null);}
});
$('#sidebar').addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)act(b.dataset.act,b.dataset.act==='ready'?{ready:!me().ready,round:state.round}:{});});
const btn=(action,label,main=true,disabled=false)=>'<button class="'+(main?'action':'minor')+'" data-act="'+action+'"'+(disabled||busy?' disabled':'')+'>'+esc(label)+'</button>';
function stageName(p){
 if(state.phase!=='live'){
   if(!p.online)return 'AWAY';
   return p.ready?'READY':'NOT READY';
 }
 const rank=state.active.indexOf(p.id);
 if(p.stage==='out')return 'KNOCKED OUT';if(p.stage==='winner')return 'WINNER';
 if(rank>=0)return (rank?'CHASER':'SHOOTER');
 if(!p.online)return 'AWAY';
 return 'IN LINE';
}
function entryHTML(p){
 const cap=session?.id===state.lead,live=state.phase==='live',practice=state.phase==='practice',over=state.phase==='over',n=state.players.filter(q=>q.online).length;
 if(!p)return '<h2>'+ (live?'Courtside':'Join the court')+'</h2>'+(live?'<p>Watch the round here. Join when the last player wins.</p>':'<form><label class="label" for="name">Your leaderboard name</label><input id="name" maxlength="16" autocomplete="off" placeholder="Enter your name" required><button class="action"'+(draftAthlete?'':' disabled')+'>Join lineup →</button></form>');
 if(!live){
   const ready=state.players.filter(q=>q.online&&q.ready).length;
   const winner=over?player(state.champ):null;
   const heading=over?esc(winner?.name||'Champion')+' wins!':practice?'Practice':'';
   const stats=winner?'<p>'+winner.buckets+' baskets · '+winner.outs+' knockouts</p>':'';
   const startPractice=cap&&!practice?btn('practice','Practice',false):'';
   const back=cap&&(practice||over)?btn('lobby',practice?'End Practice':'Back to lobby',false):'';
   return (heading?'<h2>'+heading+'</h2>':'')+stats+'<p>'+ready+' of '+n+' ready'+(n<2?' · Waiting for another player':' · Starts when everyone is ready')+'</p>'+startPractice+back+btn('leave','Leave court',false);
 }
 const rank=state.active.indexOf(p.id);
 if(p.stage==='out')return '<h2>You’re out</h2><p>You finished in place #'+p.place+'.</p>';
 if(rank<0){const ahead=state.waiting.indexOf(p.id);return '<h2>'+(ahead===0?'You’re up next':'In line')+'</h2><p>'+(ahead===0?'Your first shot starts from the stripe when a ball opens up.':ahead+' waiting ahead of you.')+'</p>';}
 const other=player(state.active[1-rank]);
 return '<h2>'+(rank?'Chasing':'At the front')+'</h2><p>'+(rank?'Score before '+esc(other?.name)+' to knock them out.':other?'Score before '+esc(other.name)+' catches you.':'Release your first shot to bring the next player in.')+'</p><div class="label">'+p.buckets+' BASKETS · '+p.outs+' KNOCKOUTS</div>';
}
let sidelineTeam;
let winsByName=new Map(),lastSidelineSeat=null;
function drawLineup(order){
 const team=state.courtTeam??null;
 if(sidelineTeam!==team){ArcadeArt.sideline($('#arena'),team);sidelineTeam=team;}
 const seats=order.map(player).filter(Boolean);
 const winsFor=q=>winsByName.get(q.name.toLowerCase())??0;
 const highest=seats.reduce((best,q)=>Math.max(best,winsFor(q)),0);
 const html=seats.map(q=>{
   const athlete=C.athletes[q.athlete],kit=C.teams[q.team],wins=winsFor(q),status=stageName(q);
   const settings=session?.id===q.id&&state.phase!=='live'?'<button type="button" data-edit-seat aria-haspopup="dialog" aria-controls="settingsDialog">Settings</button>':'';
   const ready=settings&&state.phase!=='practice'?btn('ready',q.ready?'Cancel ready':'Ready',true,!connected):'';
   const balance=q.points?' · '+q.points+(q.points===1?' point':' points'):'';
   const upgrades=session?.id===q.id?'<button id="openUpgrades" type="button" aria-haspopup="dialog" aria-controls="upgradePrompt">Upgrades<small>'+balance+'</small></button>':'';
   const portraitAttrs=highest>0&&wins===highest?'data-crowned role="img" aria-label="'+esc(q.name)+' wears the wins leader’s crown"':'aria-hidden="true"';
   return '<figure class="teammate" style="--kit:'+kit.color+';--edge:'+kit.border+'">'+
     '<div class="portrait"><canvas width="36" height="72" data-face="'+q.athlete+'" '+portraitAttrs+'></canvas></div>'+
     '<figcaption><strong>'+esc(q.name)+(session?.id===q.id?' <small>you</small>':'')+'</strong>'+
     '<span class="athleteName">'+athlete.name+'</span>'+
     '<span class="seatStatus'+(status==='READY'?' isReady':'')+'">'+esc(status.toLowerCase())+'</span>'+
     '<span class="winCount">'+wins+(wins===1?' win':' wins')+'</span>'+ready+settings+upgrades+'</figcaption></figure>';
 }).join('')||'<p class="empty">No players have joined yet.</p>';
 if(lastRoster===html)return;
 lastRoster=html;
 const focusTarget=document.activeElement?.closest('#roster button');
 const roster=$('#roster');roster.innerHTML=html;
 const trigger=roster.querySelector('[data-edit-seat]');
 if(focusTarget){
   const selector=focusTarget.dataset.act==='ready'?'[data-act="ready"]':focusTarget.id?'#openUpgrades':'[data-edit-seat]';
   roster.querySelector(selector)?.focus({preventScroll:true});
 }
 if(session?.id!==lastSidelineSeat&&trigger){
   const scroller=$('#sidelineScroll'),card=trigger.closest('figure');
   scroller.scrollLeft+=card.getBoundingClientRect().left-scroller.getBoundingClientRect().left-(scroller.clientWidth-card.offsetWidth)/2;
 }
 lastSidelineSeat=trigger?session.id:null;
 for(const canvas of roster.querySelectorAll('[data-face]'))ArcadeArt.rosterSprite(canvas,canvas.dataset.face,canvas.hasAttribute('data-crowned'));
}
function render(){
 const p=me(),s=state,playing=['live','practice'].includes(s.phase),active=p&&s.active.includes(p.id)&&playing;
 const immersive=playing&&(s.phase==='live'||!!p)||s.phase==='over'&&victory.open;
 if(document.body.classList.contains('playing')!==immersive){
   document.body.classList.toggle('playing',immersive);
   if(!immersive&&menu.open)menu.close();
   (immersive?$('#menuContent'):$('.layout')).append($('#sidebar'));
   camera=null;
   if(!immersive)court.style.transform='';
 }
 $('#help').hidden=playing;
 if(playing&&$('#rules').open)$('#rules').close();
 showPreferences(p);showTraining(p);
 $('#currentDifficulty').textContent=p?'Your power difficulty · '+p.difficulty:'';
 $('#openMenu').textContent='Menu · '+s.players.length;
 const practiceReady=$('#practiceReady');
 practiceReady.hidden=!(active&&s.phase==='practice'&&s.players.filter(q=>q.online).length>=2);
 practiceReady.disabled=busy||!connected;
 practiceReady.textContent=p?.ready?'Cancel ready':'Ready';
 $('#shotBars').hidden=p?.showBars===false;
 $('#courtStatus').textContent=({lobby:'OPEN COURT',live:'LIVE GAME',practice:'PRACTICE',over:'FINAL'})[s.phase];
 $('#hudClock').textContent=clock(s.elapsed);$('#count').textContent=playing?(s.active.length+s.waiting.length)+' IN LINEUP':s.players.length+' PLAYERS';
 const e=entryHTML(p);if(e!==lastEntry){$('#entry').innerHTML=e;lastEntry=e;if($('#name'))$('#name').value=draftName;}
 const order=s.phase==='live'?[...new Set([...s.active,...s.waiting,...s.players.map(q=>q.id)])]:s.players.map(q=>q.id);
 drawLineup(order);
 $('#deck').hidden=!active;
 let caption=s.phase==='live'?'Watch both balls. A trailing basket knocks the front shooter out.':'First shot from the stripe. Last player standing wins.';
 if(active){
   if(p.first)caption='Opening shot from the free-throw line.';
   else if(mayWalk(p))caption=p.stage==='aim'?'Tap court to dribble · Lock aim to shoot.':'Tap a spot to run there, or use the thumbstick.';
   else if(p.stage==='power')caption='Tap when the white marker reaches green.';
   else caption='Watch your shot.';
 }
 $('#caption').textContent=p?.stage==='out'&&p.points&&s.phase==='live'?'Menu · Spend your upgrade points':caption;
 if(active){
   const a=p.stage==='aim',power=p.stage==='power',canShoot=a||power;$('#shoot').disabled=!canShoot||!connected;
   $('#shoot').textContent=a?'Lock aim':power?(p.dunk?'Set power · Dunk':'Set power · Shoot'):p.stage==='rebound'?'Fetch your ball':'Shot in the air';
   $('#meterLabel').textContent=a?'AIM':power?(p.dunk?'DUNK POWER':'POWER'):p.stage==='rebound'?'REBOUND':'IN FLIGHT';
   $('#meterHint').textContent=a?(p.first?'Tap when centered':'Pick a spot or lock aim'):power?'Tap in the bright band':'Tap court or use arrows to run';
   $('#track').style.visibility=canShoot?'visible':'hidden';stick.classList.toggle('idle',!mayWalk(p));
   if(canShoot){
     const info=C.shotInfo(p),half=Math.asin(C.rim/info.effective)/info.aimSpread/2;
     const band=a?[C.clamp(.5-half,0,1),C.clamp(.5+half,0,1)]:C.powerBand(p,p.aim);
     $('#window').style.left=(band?100*band[0]:0)+'%';$('#window').style.width=(band?100*(band[1]-band[0]):0)+'%';
     if(!band)$('#meterHint').textContent='Aim wide · release and rebound';
   }
 }

}
function update(s){
 const old=me(),oldStage=stageStamp,oldRound=state.round,oldPhase=state.phase;
 state=s;playCourtEvents(s);if(oldPhase!=='live'&&s.phase==='live'&&menu.open)menu.close();
 const p=me();saveProfile(p);stageStamp=[s.round,p?.turn,p?.stage].join('/');
 if(oldStage!==stageStamp){
   const chasing=old?.stage==='flight'&&p?.stage==='rebound'&&old.turn===p.turn&&oldRound===s.round;
   if(chasing){if(courtPress)courtPress.stage=stageStamp;}
   else{destination=null;courtPress=null;}
   stageAt=performance.now();lastMeter=p?.stage==='aim'?C.aimValue(520,p):0;shotBusy=false;
   if(!mayWalk(p))clearInput();
   if(chasing)flash('Rebound!');
   if(old?.stage==='rebound'&&p?.stage==='aim'){tone(240,330,.08);flash('Your ball');}
 }
 const n=s.news.at(-1);if(n&&lastNews!==n.id){if(lastNews!==null||oldRound!==s.round){flash(n.text);}lastNews=n.id;}
 if(s.phase!=='over'&&victory.open)victory.close();
 const justLost=p?.place>=2&&(!old?.place||oldRound!==s.round);
 if(upgradePrompt.open&&(!p||oldRound!==s.round||(oldPhase!==s.phase&&['live','practice','lobby'].includes(s.phase))))upgradePrompt.close();
 if(oldPhase==='live'&&s.phase==='over'&&player(s.champ)){
   celebrate(player(s.champ),p?.points>0&&(justLost||upgradePrompt.open));
 }else if(justLost&&s.phase==='live'){
   openUpgrades();
 }
 render();
}
let camera=null;
const display=$('.display');
function frameCourt(s,now){
 if(!document.body.classList.contains('playing')||victory.open)return;
 const w=display.clientWidth,h=display.clientHeight;
 if(!w||!h)return;
 // Keep the rim, live shooters and both balls in frame, including high arcs.
 const points=[{x:C.hoop.x,y:C.hoop.y-38}];
 for(const q of s.players)if(s.active.includes(q.id))points.push(q,{x:q.x,y:q.y-ArcadeArt.standingHeight(q.athlete)-5});
 for(const ball of s.balls)points.push(ball,{x:ball.x,y:ball.y-ball.z});
 const xs=points.map(pt=>pt.x),ys=points.map(pt=>pt.y);
 const left=Math.min(...xs)-24,right=Math.max(...xs)+24,top=Math.min(...ys)-7,bottom=Math.max(...ys)+22;
 const upper=Math.max(44,$('.rail').getBoundingClientRect().bottom+4);
 const lower=$('#deck').hidden?34:h-$('#deck').getBoundingClientRect().top+4;
 const height=Math.max(50,h-upper-lower),width=Math.max(50,w-16);
 const scale=Math.min(Math.max(w/C.W,h/C.H),width/(right-left),height/(bottom-top));
 // Use the whole floor when it fits. Pan only when play approaches the safe edges.
 function offset(size,world,lo,hi,safeLo,safeHi){
   const centered=(size-world*scale)/2;
   return C.clamp(centered,safeLo-lo*scale,Math.max(safeLo-lo*scale,safeHi-hi*scale));
 }
 const x=offset(w,C.W,left,right,8,w-8),y=offset(h,C.H,top,bottom,upper,h-lower);
 if(!camera||camera.w!==w||camera.h!==h)camera={x,y,scale,t:now,w,h};
 const k=1-Math.exp(-Math.max(0,now-camera.t)*.012);
 camera.x+=(x-camera.x)*k;camera.y+=(y-camera.y)*k;camera.scale+=(scale-camera.scale)*k;camera.t=now;
 court.style.transform='translate('+camera.x.toFixed(2)+'px,'+camera.y.toFixed(2)+'px) scale('+camera.scale.toFixed(5)+')';
}
const stream=new EventSource('/events');
stream.addEventListener('leaderboard',event=>{
 winsByName=new Map(JSON.parse(event.data).map(row=>[row.name.toLowerCase(),row.wins]));
 render();
});
stream.onmessage=e=>{connected=true;$('#linkState').textContent='LAN online';update(JSON.parse(e.data));};
stream.onerror=()=>{lastSound=null;connected=false;stop();$('#linkState').textContent='Reconnecting';render();};
async function heartbeat(){if(session){try{await post('/act',{action:'ping'});}catch{}}}
heartbeat();setInterval(heartbeat,3500);setInterval(sendInput,70);
function frame(time){
 requestAnimationFrame(frame);if(document.hidden)return;
 const p=me();if(p&&['aim','power'].includes(p.stage)){
   const ms=Math.max(0,time-stageAt);
   lastMeter=p.stage==='aim'?C.aimValue(ms+520,p):C.powerValue(ms,p);
   $('#needle').style.left=(100*(p.stage==='aim'?(lastMeter+1)/2:lastMeter))+'%';
 }
 if(!document.body.classList.contains('playing'))return;
 if(victory.open&&!reducedMotion.matches&&player(state.champ))ArcadeArt.podium(podium,player(state.champ),time-victoryStart);
 frameCourt(state,time);
 ArcadeArt.draw(state,session?.id,lastMeter,time,destination);
}
requestAnimationFrame(frame);render();

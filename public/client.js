'use strict';
const $=s=>document.querySelector(s),C=Court;
let session;try{session=JSON.parse(sessionStorage.getItem('ko-seat')||'null');}catch{session=null;}
let state={phase:'lobby',round:0,elapsed:0,active:[],waiting:[],players:[],balls:[],news:[]};
let spectatingRound=null;
let connected=false,shotBusy=false,busy=false,stageStamp='',stageAt=0,lastMeter=0,lastEntry='',lastRoster='',lastNews=null;
function readLocal(key){try{return localStorage.getItem(key);}catch{return null;}}
const profileKey=name=>'ko-profile-v1:'+name.trim().toLowerCase();
let progressEpochs=null;
function readProfile(name){
 if(!name)return null;
 try{
   const saved=JSON.parse(readLocal(profileKey(name)));
   if(saved?.version!==1)return null;
   if(progressEpochs&&progressEpochs.get(name.trim().toLowerCase())!==(saved.epoch??null))
     return {...saved,points:0,upgrades:{}};
   return saved;
 }catch{return null;}
}
let lastSavedSeat,lastSavedRevision,retrySaveAt=0;
function saveProfile(p){
 if(!p||p.id!==session?.id||!Number.isSafeInteger(p.revision))return;
 if(Date.now()<retrySaveAt||(lastSavedSeat===p.id&&lastSavedRevision>=p.revision))return;
 try{
   const previous=readProfile(p.name);
   if(previous?.id===p.id&&previous.revision>p.revision)return;
   const data={version:1,id:p.id,epoch:p.epoch,revision:p.revision,name:p.name,points:p.points,upgrades:p.upgrades,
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
const keys=new Set();let inputBusy=false,previousInput='',lastSent=0;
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
  try{await post('/act',{action,...extra});if(menu.open&&['practice','lobby','leave','leaveCourt'].includes(action))menu.close();if(action==='leave'){remember(null);loadPreferences(draftName);render();}}
  catch(e){toast(e.message);}finally{busy=false;render();}
}
const mayWalk=p=>p&&state.active.includes(p.id)&&C.canMove(p);
let destination=null,courtPress=null;
function clearInput(){destination=null;courtPress=null;keys.clear();}
function direction(){
 let x=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'));
 let y=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));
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
 try{await post('/act',{action:'move',round:state.round,turn:p.turn,x,y});}catch{previousInput='';}finally{inputBusy=false;}
}
function stop(){clearInput();sendInput();}
window.addEventListener('blur',stop);document.addEventListener('visibilitychange',()=>{lastSound=null;if(document.hidden)stop();else heartbeat();});
const menu=$('#gameMenu'),settingsDialog=$('#settingsDialog');
const victory=$('#victory'),podium=$('#podium'),upgradePrompt=$('#upgradePrompt'),training=$('#training');
function openUpgrades(){
 clearInput();
 if(!upgradePrompt.open){
   upgradeDraft=null;
   showTraining(me());
   upgradePrompt.showModal();
 }
}

// A shot key can still be held when elimination moves focus onto a dialog button.
for(const event of ['keydown','keyup']){
 window.addEventListener(event,e=>{
   if(upgradePrompt.open&&(e.code==='Space'||e.key===' ')){
     e.preventDefault();e.stopPropagation();
   }
 },true);
}
$('#deferUpgrade').onclick=()=>upgradePrompt.close();
let victoryStart=0,victoryTimer;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
function celebrate(winner){
 const stats=winner.buckets+' '+(winner.buckets===1?'basket':'baskets')+' · '+winner.outs+' '+(winner.outs===1?'knockout':'knockouts');
 $('#champName').textContent=winner.name;$('#champStats').textContent=stats+(winner.threes?' · '+winner.threes+' made '+(winner.threes===1?'three':'threes'):'');
 victory.style.setProperty('--jersey',C.teams[winner.team].color);victoryStart=performance.now();
 if(upgradePrompt.open)upgradePrompt.close();
 ArcadeArt.podium(podium,winner,0);victory.showModal();
 for(const [i,hz] of [330,415,494,660,588,784].entries())tone(hz,hz,i===5?.4:.14,i*.15);
 clearTimeout(victoryTimer);victoryTimer=setTimeout(()=>{if(victory.open)victory.close();},5500);
}
victory.addEventListener('close',()=>{clearTimeout(victoryTimer);render();});
$('#viewResults').onclick=()=>victory.close();
const modalOpen=()=>settingsDialog.open||menu.open||$('#rules').open||victory.open||upgradePrompt.open;
const moveKeys=['w','a','s','d','arrowleft','arrowright','arrowup','arrowdown'];
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,dialog,textarea')||modalOpen())return;
 if(e.code==='Space'&&state.active.includes(session?.id)){e.preventDefault();if(!e.repeat)shoot();return;}
 const k=e.key.toLowerCase();if(moveKeys.includes(k)&&mayWalk(me())){e.preventDefault();destination=null;keys.add(k);sendInput();}
});
window.addEventListener('keyup',e=>{if(keys.delete(e.key.toLowerCase()))sendInput();});
let meterStamp='',heldShot=null,holdTimer,openingShotAt=0;
const shotTracks={aim:$('#aimTrack'),power:$('#powerTrack')};
function clearShotHold(){
 clearTimeout(holdTimer);heldShot=null;
}
function holdShot(p,value){
 clearShotHold();
 heldShot={player:p,value,until:performance.now()+100};
 holdTimer=setTimeout(()=>{heldShot=null;render();},100);
}
function positionNeedle(stage,value){
 const fraction=stage==='aim'?(value+1)/2:value;
 shotTracks[stage].querySelector('b').style.left=(100*fraction)+'%';
}
const paintedHeat={};
function showShotHeat(stage,info,aim){
 const heat=ArcadeArt.shotHeat(info,aim);
 if(paintedHeat[stage]===heat)return;
 shotTracks[stage].querySelector('i').style.backgroundImage=heat.css;
 paintedHeat[stage]=heat;
}
function renderShotControls(p,active){
 const view=heldShot?.player??p,aim=view?.stage==='aim',power=view?.stage==='power';
 const canShoot=active&&(aim||power),button=$('#shoot');
 $('#deck').hidden=!canShoot&&$('#practiceReady').hidden;
 button.hidden=!canShoot;
 button.disabled=!connected||shotBusy||!!heldShot||performance.now()<openingShotAt;
 $('#shotBars').hidden=!canShoot||p?.showBars===false;
 if(!canShoot)return;
 button.textContent=aim?'Set aim':view.dunk?'Set dunk power':'Set power';
 shotTracks.power.hidden=!power;
 shotTracks.aim.hidden=power&&view.dunk;
 const info=C.shotInfo(view);
 if(!shotTracks.aim.hidden){
   showShotHeat('aim',info,null);
   if(power)positionNeedle('aim',view.aim);
 }
 if(power)showShotHeat('power',info,view.aim);
 if(heldShot)positionNeedle(view.stage,heldShot.value);
}
async function shoot(){
 const p=me();
 if(!connected||!p||!state.active.includes(p.id)||!['aim','power'].includes(p.stage)||shotBusy||heldShot||meterStamp!==stageStamp||modalOpen())return;
 const stage=p.stage,stamp=stageStamp,value=lastMeter;
 shotBusy=true;holdShot(p,value);renderShotControls(p,true);wakeSound();
 if(stage==='aim')clearInput();
 try{await post('/act',{action:stage==='aim'?'aim':'shoot',round:state.round,turn:p.turn,value});}
 catch(e){if(stageStamp===stamp){toast(e.message);shotBusy=false;clearShotHold();render();}}
}
$('#shoot').addEventListener('pointerdown',e=>{if(e.button===0)shoot();});
// Native keyboard and assistive activation can dispatch a click without a pointer.
$('#shoot').addEventListener('click',e=>{if(e.detail===0)shoot();});
const court=$('#court');
function courtPoint(e){
 const rect=court.getBoundingClientRect(),scale=Math.min(rect.width/C.W,rect.height/C.H);
 if(!scale)return null;
 const x=(e.clientX-rect.left-(rect.width-C.W*scale)/2)/scale;
 const y=(e.clientY-rect.top-(rect.height-C.H*scale)/2)/scale;
 if(x<0||x>C.W||y<0||y>C.H)return null;
 return {x:C.clamp(x,C.bounds.left,C.bounds.right),y:C.clamp(y,C.playerTop,C.bounds.bottom)};
}
court.addEventListener('pointerdown',e=>{
 if(e.button!==0||courtPress||!connected||!state.active.includes(session?.id)||modalOpen())return;
 if(!mayWalk(me())){if(courtPoint(e))shoot();return;}
 courtPress={id:e.pointerId,stage:stageStamp,x:e.clientX,y:e.clientY};
});
court.addEventListener('pointercancel',e=>{if(courtPress?.id===e.pointerId)courtPress=null;});
window.addEventListener('pointerup',e=>{
 const press=courtPress;if(press?.id!==e.pointerId)return;
 courtPress=null;
 if(e.target!==court||press.stage!==stageStamp||Math.hypot(e.clientX-press.x,e.clientY-press.y)>12||modalOpen())return;
 const point=courtPoint(e);if(!point)return;
 if(mayWalk(me())){
   destination=point;sendInput();
 }
});
document.addEventListener('pointerdown',wakeSound,{once:true});document.addEventListener('keydown',wakeSound,{once:true});
$('#menuSound').textContent=$('#sound').textContent=muted?'Sound off':'Sound on';
$('#sound').onclick=()=>{muted=!muted;if(audioOutput)audioOutput.gain.value=muted?0:1;try{localStorage.setItem('ko-muted',muted?'1':'0');}catch{}$('#menuSound').textContent=$('#sound').textContent=muted?'Sound off':'Sound on';if(!muted){wakeSound();tone(330,495,.10);}};
$('#openMenu').onclick=()=>{stop();$('#menuPlayers').open=false;renderGameMenu(me());menu.showModal();};
$('#menuUpgrades').onclick=openUpgrades;
$('#menuSettings').onclick=()=>settingsDialog.showModal();
$('#menuLeave').onclick=()=>act('leaveCourt',{round:state.round});
$('#endPractice').onclick=()=>act('lobby');
$('#resume').onclick=()=>menu.close();
$('#spectate').onclick=()=>{spectatingRound=state.round;render();$('#openMenu').focus();};
$('#spectatorLobby').onclick=()=>{spectatingRound=null;menu.close();render();$('#spectate').focus();};
$('#menuSound').onclick=()=>$('#sound').click();
$('#help').onclick=()=>{stop();$('#rules').showModal();};$('#close').onclick=()=>$('#rules').close();
$('#entry').addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;busy=true;wakeSound();
 try{
   const name=$('#name').value,saved=readProfile(name);
   const showBars=chosenBars??saved?.showBars??true;
   const result=await post('/join',{name,difficulty:draftDifficulty,athlete:draftAthlete,showBars,
     progress:saved?{epoch:saved.epoch,points:saved.points,upgrades:saved.upgrades}:undefined});
   chosenBars=undefined;draftName=result.profile?.name??name;remember({id:result.id,token:result.token});saveProfile(result.profile);render();
 }catch(err){toast(err.message);}finally{busy=false;}
});
let draftName=readLocal('ko-last-name')||'',draftDifficulty=C.defaultDifficulty,draftAthlete=null,draftShowBars=true,chosenBars,draftUpgrades,shownProfile;
function loadPreferences(name){
 const saved=readProfile(name);
 draftUpgrades=saved?.upgrades??{};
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
 label.innerHTML='<b>'+athlete.name+'</b><small>'+athlete.team+' #'+athlete.number+' · '+Math.floor(athlete.heightInches/12)+'′'+(athlete.heightInches%12)+'″ · '+athlete.size+'</small><small class="pickStatus"></small>';
 button.append(sprite,label);athleteMenu.append(button);
}
const statNames={aimWindow:'Aim range',powerWindow:'Shot power range',dunkPower:'Dunk power',speed:'Movement speed'};
const timingStat=stat=>stat==='aimSpeed'||stat==='powerSpeed';
const statValue=(p,stat)=>timingStat(stat)?C.sweepSpeed(p,stat==='aimSpeed'?'aim':'power'):C.gain(p,stat);
function withPoint(p,stat,step){
 return {...p,upgrades:{...p.upgrades,[stat]:(p.upgrades[stat]??0)+step}};
}
// Upgrades have no gameplay ceiling. Map the full range onto a fixed ruler
// with room for future points, independent of the selected athlete or their bank.
const baseRanges=Object.fromEntries(Object.keys(statNames).map(stat=>{
 const bases=Object.values(C.athletes).map(athlete=>athlete.base[stat]);
 return [stat,{min:Math.min(...bases),max:Math.max(...bases)}];
}));
function statPosition(stat,value){
 if(timingStat(stat))return value/(1+value); // Normal sweep speed is centered.
 const {min,max}=baseRanges[stat],gain=Math.max(0,value-min);
 return gain/(gain+max-min);
}
function statTrack(p,stat,delta=0,showNext=false){
 const base=statPosition(stat,statValue({...p,upgrades:{}},stat));
 const current=statPosition(stat,statValue(p,stat));
 const atDelta=steps=>statPosition(stat,statValue(withPoint(p,stat,steps),stat));
 const draft=delta?atDelta(delta):current;
 const segment=(type,a,b)=>'<i class="'+type+'" style="left:'+100*Math.min(a,b)+'%;width:'+100*Math.abs(a-b)+'%"></i>';
 // On timing stats, reversing a pending step refunds it. Only show directions that cost a point.
 const nextLower=showNext&&timingStat(stat)&&delta<=0;
 const nextHigher=showNext&&delta>=0;
 const description=C.upgradeLabels[stat]+': '+(current===base?'at base':current>base?'above base':'below base')+
   (delta?(delta>0?', pending increase':', pending decrease'):'')+
   (showNext?', next point can '+(nextLower&&nextHigher?'decrease or increase':nextLower?'decrease':'increase')+' it':'');
 return '<span class="statTrack" role="img" aria-label="'+description+'">'+segment('base',0,base)+
   segment(current<base?'reduction':'earned',base,current)+
   (delta?segment('pending',current,draft):'')+
   (nextLower?segment('preview',draft,atDelta(delta-1)):'')+
   (nextHigher?segment('preview',draft,atDelta(delta+1)):'')+
   '<i class="tip" style="left:clamp(0px,calc('+100*draft+'% - 1px),calc(100% - 2px))"></i></span>';
}
function profileStat(p,stat,label){
 return '<div><dt>'+label+'</dt><dd>'+statTrack(p,stat)+'</dd></div>';
}
const upgradeChoices=$('#upgradeChoices');
const upgradeRows=[];
for(const [stat,label] of Object.entries(C.upgradeLabels)){
 const row=document.createElement('fieldset');row.className='upgradeRow';
 const legend=document.createElement('legend');legend.textContent=label;row.append(legend);
 function control(step){
   const button=document.createElement('button');
   button.type='button';button.dataset.stat=stat;button.dataset.step=step;
   button.textContent=step<0?'−':'+';
   const action=timingStat(stat)?(step<0?'Slower':'Faster'):(step<0?'Remove pending point':'Add point');
   button.setAttribute('aria-label',action+' · '+label);button.title=action;
   return button;
 }
 const minus=control(-1),plus=control(1),bar=document.createElement('div');
 row.append(minus,bar,plus);upgradeChoices.append(row);upgradeRows.push({stat,minus,plus,bar});
}
let upgradeDraft=null,shownTraining='',confirming=false;
const draftCost=changes=>Object.values(changes).reduce((sum,delta)=>sum+Math.abs(delta),0);
function canAdjust(p){
 return state.phase==='over'||state.phase==='lobby'||p.stage==='sideline'||(state.phase==='live'&&p.stage==='out');
}
upgradeChoices.addEventListener('click',e=>{
 const button=e.target.closest('[data-stat]'),p=me();
 if(!button||button.disabled||!p||!upgradeDraft||confirming)return;
 const {stat,step}=button.dataset,changes={...upgradeDraft.changes},delta=(changes[stat]??0)+Number(step);
 if(delta<0&&!timingStat(stat))return;
 if(delta)changes[stat]=delta;else delete changes[stat];
 if(draftCost(changes)>p.points)return;
 upgradeDraft.changes=changes;showTraining(p);
});
$('#confirmUpgrade').onclick=async()=>{
 const draft=upgradeDraft,p=me();
 if(confirming||!draft||!p||!canAdjust(p)||!connected||!draftCost(draft.changes))return;
 confirming=true;showTraining(p);
 try{
   const {profile}=await post('/act',{action:'upgrade',round:draft.round,revision:draft.revision,changes:draft.changes});
   const current=me();
   if(current?.id===profile.id&&current.revision<profile.revision)Object.assign(current,profile);
   if(upgradePrompt.open)upgradePrompt.close();
 }catch(e){toast(e.message);}
 finally{confirming=false;render();}
};
upgradePrompt.addEventListener('cancel',e=>{if(confirming)e.preventDefault();});
function showTraining(p){
 training.hidden=!p;
 if(!p){upgradeDraft=null;return;}
 if(!upgradeDraft||upgradeDraft.id!==p.id||upgradeDraft.round!==state.round||upgradeDraft.revision!==p.revision){
   upgradeDraft={id:p.id,round:state.round,revision:p.revision,changes:{}};
 }
 const changes=upgradeDraft.changes,spent=draftCost(changes),remaining=p.points-spent,canBuy=canAdjust(p);
 const locked=!connected||busy||confirming||!canBuy;
 $('#lossMessage').hidden=!(state.phase==='live'&&p.stage==='out');
 $('#deferUpgrade').textContent=spent?'Cancel':canBuy&&p.points?'Save for later':'Done';
 $('#deferUpgrade').disabled=confirming;
 const confirm=$('#confirmUpgrade');confirm.hidden=!canBuy||!p.points;confirm.disabled=locked||!spent;
 confirm.textContent=spent?'Confirm · '+spent+(spent===1?' point':' points'):'Confirm';
 $('#bank').textContent=remaining+(remaining===1?' POINT':' POINTS')+' AVAILABLE';
 const threes=p.threes&&['live','over'].includes(state.phase)?'Made threes: '+p.threes+' (+'+p.threes+' upgrade '+(p.threes===1?'point':'points')+'). ':'';
 const summary=p.place?'Place #'+p.place+' · +'+p.earned+' '+(p.earned===1?'point':'points')+'. ':'';
 $('#award').textContent=summary+threes+(canBuy?'Adjust your choices, then confirm to spend points.':'Spend points after elimination or between games.');
 const key=JSON.stringify([p.athlete,p.upgrades,p.points,locked,changes]);
 if(key===shownTraining)return;
 shownTraining=key;
 $('#pendingLegend').hidden=!spent;
 $('#nextPointLegend').hidden=remaining<=0;
 for(const {stat,minus,plus,bar} of upgradeRows){
   const delta=changes[stat]??0;
   minus.disabled=locked||(!timingStat(stat)&&delta<=0)||(!remaining&&delta<=0);
   plus.disabled=locked||(!remaining&&delta>=0);
   bar.innerHTML=statTrack(p,stat,delta,remaining>0);
 }
}
$('#roster').addEventListener('click',e=>{
 if(e.target.closest('#openUpgrades')&&me())openUpgrades();
 if(e.target.closest('[data-edit-seat]')&&me()&&canPick(me()))settingsDialog.showModal();
});
$('#closeSettings').onclick=()=>settingsDialog.close();
settingsDialog.addEventListener('close',()=>{
 const trigger=$('[data-edit-seat]');
 if(trigger?.offsetWidth&&!modalOpen())trigger.focus({preventScroll:true});
});
const canPick=p=>!p||state.phase!=='live'||p.stage==='sideline';
function showPreferences(p){
 const available=canPick(p);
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
 const upgrades=p?.upgrades??draftUpgrades??{},profileStamp=JSON.stringify([selected,upgrades]);
 if(shownProfile!==profileStamp){
   shownProfile=profileStamp;const athlete=C.athletes[selected],profile={athlete:selected,upgrades};
   $('#baseProfile').innerHTML=athlete?'<b>'+athlete.name+'</b><div class="statLegend"><i></i> Base <i class="yellow"></i> Your upgrades</div><dl>'+
     Object.entries({...statNames,aimSpeed:'Aim speed',powerSpeed:'Power speed'}).map(([stat,label])=>profileStat(profile,stat,label)).join('')+'</dl>':'All six players have been picked.';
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
$('#sidebar').addEventListener('click',e=>{
 const action=e.target.closest('[data-act]')?.dataset.act;
 if(action==='ready')act(action,{ready:!me().ready,round:state.round});
 else if(action==='returnPractice')act(action,{round:state.round});
 else if(action)act(action);
});
const btn=(action,label,main=true,disabled=false)=>'<button class="'+(main?'action':'minor')+'" data-act="'+action+'"'+(disabled||busy?' disabled':'')+'>'+esc(label)+'</button>';
function stageName(p){
 if(state.phase!=='live'){
   if(!p.online)return 'AWAY';
   return p.ready?'READY':'NOT READY';
 }
 if(p.stage==='sideline')return 'NEXT GAME';
 const rank=state.active.indexOf(p.id);
 if(p.stage==='out')return 'KNOCKED OUT';if(p.stage==='winner')return 'WINNER';
 if(rank>=0)return (rank?'CHASER':'SHOOTER');
 if(!p.online)return 'AWAY';
 return 'IN LINE';
}
function entryHTML(p){
 if(!p&&!draftAthlete)return '<h2>Lineup full</h2><p>All six players are taken.</p>';
 if(!p)return '<h2>Join the court</h2><form><label class="label" for="name">Your leaderboard name</label><input id="name" maxlength="16" autocomplete="off" placeholder="Enter your name" required><button class="action"'+(draftAthlete?'':' disabled')+'>Join lineup →</button></form>';
 if(state.phase==='live')return '<p>You’re in the lineup for the next game. Ready opens when this round ends.</p>'+btn('leave','Leave lineup',false);
 const online=state.players.filter(q=>q.online),ready=online.filter(q=>q.ready).length;
 const cap=p.id===state.lead,winner=state.phase==='over'?player(state.champ):null;
 const result=winner?'<h2>'+esc(winner.name)+' wins!</h2><p>'+winner.buckets+' baskets · '+winner.outs+' knockouts</p>':'';
 return result+'<p>'+ready+' of '+online.length+' ready'+(online.length<2?' · Waiting for another player':' · Starts when everyone is ready')+'</p>'+
   (state.phase==='practice'?btn('returnPractice','Return to Practice',false):cap?btn('practice','Practice',false):'')+
   (cap&&state.phase==='practice'?btn('lobby','End practice for everyone',false):'')+
   (cap&&winner?btn('lobby','Back to lobby',false):'')+btn('leave','Leave lineup',false);
}
function renderGameMenu(p){
 const practice=state.phase==='practice';
 $('#spectatorLobby').hidden=!(state.phase==='live'&&canPick(p));
 $('#menuTitle').textContent=practice?'Practice':'Knockout';
 let status='Watching the game';
 if(practice){
   const online=state.players.filter(q=>q.online);
   status=online.length<2?'Waiting for another player':online.filter(q=>q.ready).length+' of '+online.length+' ready for Knockout';
 }else if(p?.stage==='sideline'){
   status='Watching · Joined for next game';
 }else if(p){
   const rank=state.active.indexOf(p.id),other=player(state.active[1-rank]);
   if(p.stage==='out')status='Knocked out · Place #'+p.place;
   else if(rank===1)status=other?'Chasing '+other.name:'Your shot';
   else if(rank===0)status=other?other.name+' is chasing you':'You shoot first';
   else status=state.waiting[0]===p.id?'You’re up next':'Waiting in line';
 }
 $('#menuStatus').textContent=status;
 $('#menuSettings').hidden=!practice||!p;
 $('#menuUpgrades').hidden=!p;
 $('#menuPoints').textContent=p?p.points+(p.points===1?' point':' points'):'';
 $('#menuLeave').hidden=!p||(!practice&&(state.phase!=='live'||p.stage==='sideline'));
 $('#endPractice').hidden=!practice||!p||state.lead!==p.id;
 $('#endPractice').disabled=$('#menuLeave').disabled=busy||!connected;
 $('#menuCount').textContent=state.players.length;
 const ids=[...new Set([...state.active,...state.waiting,...state.players.map(q=>q.id)])];
 const rows=ids.map(player).filter(Boolean).map(q=>{
   const wins=winsByName.get(q.name.toLowerCase())??0;
   return '<li><b>'+esc(q.name)+(p?.id===q.id?' (you)':'')+'</b><span>'+stageName(q).toLowerCase()+' · '+wins+(wins===1?' win':' wins')+'</span></li>';
 }).join('');
 if(rows!==lastMenuRoster){$('#menuRoster').innerHTML=rows;lastMenuRoster=rows;}
}
let lastMenuRoster='';
let sidelineSupport=[],sidelineKey='';
function drawSideline(time){
 const team=state.courtTeam??null,beat=reducedMotion.matches?-1:Math.floor(time/350);
 const key=[team,sidelineSupport.join(','),beat,$('#crowdSheet').naturalWidth,$('#lobbyImage').naturalWidth,$('#boardImage').naturalWidth].join('/');
 if(key===sidelineKey)return;
 ArcadeArt.sideline($('#arena'),team,sidelineSupport,beat);sidelineKey=key;
}
let winsByName=new Map(),lastSidelineSeat=null;
function drawLineup(order){
 const seats=order.map(player).filter(Boolean);
 const winsFor=q=>winsByName.get(q.name.toLowerCase())??0;
 drawSideline(performance.now());
 const highest=seats.reduce((best,q)=>Math.max(best,winsFor(q)),0);
 const html=seats.map(q=>{
   const athlete=C.athletes[q.athlete],kit=C.teams[q.team],wins=winsFor(q),status=state.phase==='live'&&q.stage!=='sideline'&&q.stage!=='out'?'In Game':stageName(q);
   const settings=session?.id===q.id&&canPick(q)?'<button type="button" data-edit-seat aria-haspopup="dialog" aria-controls="settingsDialog">Settings</button>':'';
   const ready=settings&&state.phase!=='live'&&(state.phase!=='practice'||q.stage==='sideline')?btn('ready',q.ready?'Cancel ready':'Ready',true,!connected):'';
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
 sidelineSupport=state.players.filter(q=>q.online).map(q=>[q.team,winsByName.get(q.name.toLowerCase())??0]).sort(([a],[b])=>a.localeCompare(b));
 const p=me(),s=state,playing=['live','practice'].includes(s.phase),active=p&&s.active.includes(p.id)&&playing;
 const canSpectate=s.phase==='live'&&canPick(p);
 const immersive=s.phase==='live'&&(!canSpectate||spectatingRound===s.round)||!!active||s.phase==='over'&&victory.open;
 $('#spectate').hidden=!canSpectate||immersive;
 if(document.body.classList.contains('playing')!==immersive){
   document.body.classList.toggle('playing',immersive);
   if(!immersive&&menu.open)menu.close();
   camera=null;
   if(!immersive)court.style.transform='';
 }
 $('#help').hidden=playing;
 if(playing&&$('#rules').open)$('#rules').close();
 showPreferences(p);showTraining(p);
 if(menu.open)renderGameMenu(p);
 const practiceReady=$('#practiceReady');
 practiceReady.hidden=!(active&&s.phase==='practice'&&s.players.filter(q=>q.online).length>=2);
 practiceReady.disabled=busy||!connected;
 practiceReady.textContent=p?.ready?'Cancel ready':'Ready';
 $('#courtStatus').textContent=({lobby:'OPEN COURT',live:'LIVE GAME',practice:'PRACTICE',over:'FINAL'})[s.phase];
 $('#hudClock').textContent=clock(s.elapsed);$('#count').textContent=playing?(s.active.length+s.waiting.length)+' IN LINEUP':s.players.length+' PLAYERS';
 if(!immersive){
   const e=entryHTML(p);if(e!==lastEntry){$('#entry').innerHTML=e;lastEntry=e;if($('#name'))$('#name').value=draftName;}
   drawLineup(s.players.map(q=>q.id));
 }
 renderShotControls(p,active);
}
function update(s){
 const old=me(),oldStage=stageStamp,oldRound=state.round,oldPhase=state.phase;
 const leavingPractice=oldPhase==='practice'&&s.phase==='live'&&state.active.includes(old?.id);
 state=s;playCourtEvents(s);if(oldPhase!=='live'&&s.phase==='live'&&menu.open)menu.close();
 const p=me();saveProfile(p);stageStamp=[s.round,p?.turn,p?.stage].join('/');
 if(oldRound!==s.round){
   clearInput();camera=null;meterStamp='';
   openingShotAt=leavingPractice&&p?.stage==='aim'?performance.now()+350:0;
 }
 if(oldStage!==stageStamp){
   if(oldRound!==s.round||old?.id!==p?.id||old?.turn!==p?.turn||p?.dunk!==old?.dunk)clearShotHold();
   const chasing=old?.stage==='flight'&&p?.stage==='rebound'&&old.turn===p.turn&&oldRound===s.round;
   if(chasing){if(courtPress)courtPress.stage=stageStamp;}
   else{destination=null;courtPress=null;}
   stageAt=Math.max(performance.now(),heldShot?.until??0,openingShotAt);lastMeter=p?.stage==='aim'?C.aimValue(520,p):0;shotBusy=false;
   if(!mayWalk(p))clearInput();
   if(chasing)flash('Rebound!');
   if(oldRound===s.round&&old?.stage==='rebound'&&p?.stage==='aim'){tone(240,330,.08);flash('Your ball');}
 }
 const n=s.news.at(-1);if(n&&lastNews!==n.id){if(lastNews!==null||oldRound!==s.round){flash(n.text);}lastNews=n.id;}
 if(s.phase!=='over'&&victory.open)victory.close();
 const justLost=p?.place>=2&&(!old?.place||oldRound!==s.round);
 if(upgradePrompt.open&&(!p||oldRound!==s.round||(oldPhase!==s.phase&&['live','practice','lobby'].includes(s.phase))))upgradePrompt.close();
 if(oldPhase==='live'&&s.phase==='over'&&(spectatingRound===oldRound||(old&&old.stage!=='sideline'))&&player(s.champ)){
   celebrate(player(s.champ));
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
 const points=[{x:C.hoop.x,y:ArcadeArt.hoopTop}];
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
 const rows=JSON.parse(event.data);
 winsByName=new Map(rows.map(row=>[row.name.toLowerCase(),row.wins]));
 progressEpochs=new Map(rows.map(row=>[row.name.toLowerCase(),row.epoch??null]));
 draftUpgrades=readProfile(draftName)?.upgrades??{};
 render();
});
stream.onmessage=e=>{connected=true;$('#linkState').textContent='LAN online';update(JSON.parse(e.data));};
stream.onerror=()=>{lastSound=null;connected=false;stop();$('#linkState').textContent='Reconnecting';render();};
async function heartbeat(){if(session){try{await post('/act',{action:'ping'});}catch{}}}
heartbeat();setInterval(heartbeat,3500);setInterval(sendInput,70);
function frame(time){
 requestAnimationFrame(frame);if(document.hidden)return;
 const p=me();if(p&&!heldShot&&['aim','power'].includes(p.stage)){
   const ms=Math.max(0,time-stageAt);
   if(!shotBusy)lastMeter=p.stage==='aim'?C.aimValue(ms+520,p):C.powerValue(ms,p);
   if(time>=openingShotAt){
     meterStamp=stageStamp;
     if(openingShotAt){openingShotAt=0;renderShotControls(p,state.active.includes(p.id));}
   }
   positionNeedle(p.stage,lastMeter);
 }
 if(!document.body.classList.contains('playing')){drawSideline(time);return;}
 if(victory.open&&!reducedMotion.matches&&player(state.champ))ArcadeArt.podium(podium,player(state.champ),time-victoryStart);
 frameCourt(state,time);
 ArcadeArt.draw(state,session?.id,lastMeter,time,destination,sidelineSupport,reducedMotion.matches?-1:Math.floor(time/350));
}
requestAnimationFrame(frame);render();

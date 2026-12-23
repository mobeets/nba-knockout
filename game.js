'use strict';
const C=require('./public/court'),Leaderboard=require('./leaderboard');
const {progress}=require('./progress');
const {randomUUID,randomInt}=require('node:crypto');
function requireGame(test,message){if(!test)throw Error(message);}
const freeThrowSeconds=10;
class Game{
  constructor(leaderboard=new Leaderboard()){this.leaderboard=leaderboard;this.players=new Map();this.round=0;this.courtTeam=null;this.turnSeq=0;this.newsSeq=0;this.soundSeq=0;this.sounds=[];this.phase='lobby';this.active=[];this.waiting=[];this.news=[];this.balls=new Map();this.champ=null;this.elapsed=0;this.order=0;}
  online(p){return Date.now()-p.seen<14000;}
  lead(){return [...this.players.values()].filter(p=>this.online(p)).sort((a,b)=>a.joined-b.joined)[0]?.id;}
  checkPreferences(difficulty,athlete,owner){
    requireGame(typeof difficulty==='string'&&Object.hasOwn(C.powerWidths,difficulty),'Choose a listed power difficulty.');
    requireGame(typeof athlete==='string'&&Object.hasOwn(C.athletes,athlete),'Choose a listed NBA player.');
    requireGame(![...this.players.values()].some(q=>q!==owner&&q.athlete===athlete),'That player has been picked. Choose another.');
  }
  join(name,difficulty=C.defaultDifficulty,athlete,saved,showBars=true,preferredAthlete){
    name=String(name||'').trim().slice(0,16);
    requireGame(name,'Enter your name.');
    requireGame(![...this.players.values()].some(p=>p.name.toLowerCase()===name.toLowerCase()),'That name is taken.');
    requireGame(this.players.size<C.athleteIds.length,'All six players have been picked.');
    if(athlete===undefined){
      const available=C.athleteIds.filter(id=>![...this.players.values()].some(p=>p.athlete===id));
      athlete=available.includes(preferredAthlete)?preferredAthlete:available[0];
    }
    this.checkPreferences(difficulty,athlete);
    const {team,number}=C.athletes[athlete];
    this.expireProgress();
    const row=this.leaderboard.record(name);
    const p={id:randomUUID(),name,epoch:row.epoch,slot:this.order,athlete,team,number,difficulty,ready:false,shotDifficulty:null,joined:++this.order,seen:Date.now(),buckets:0,threes:0,outs:0,turn:0,
      ...progress((saved?.epoch??null)===row.epoch?saved:null),showBars:showBars!==false,revision:0,place:null,earned:0,
      stage:'queue',released:false,first:true,dx:0,dy:0,moveUntil:0,face:1,...C.queuePos(this.waiting.length)};
    this.players.set(p.id,p);
    if(this.phase==='live')p.stage='sideline';
    else if(this.phase==='practice')this.addPracticePlayer(p);
    else{this.waiting.push(p.id);this.placeQueue();}
    return p;
  }
  expireProgress(){
    this.leaderboard.expire(row=>{
      for(const p of this.players.values()){
        if(p.name.toLowerCase()===row.name.toLowerCase())this.clearProgress(p,row.epoch);
      }
    });
  }
  clearProgress(p,epoch){
    Object.assign(p,progress(null),{epoch,buckets:0,threes:0,outs:0,earned:0});
    p.revision++;
  }
  dropSeat(p){
    this.clearProgress(p,null);
    this.leaderboard.forget(p.name);
    this.players.delete(p.id);
  }
  announce(kind,text){this.news.push({id:++this.newsSeq,kind,text,at:this.elapsed});this.news=this.news.slice(-6);}
  sound(kind,level=1,owner){
    this.sounds.push({id:++this.soundSeq,at:this.elapsed,kind,level,owner});
    this.sounds=this.sounds.slice(-16);
  }
  placeQueue(){this.waiting.forEach((id,i)=>Object.assign(this.players.get(id),C.queuePos(i),{stage:'queue',dx:0,dy:0}));}
  startIfReady(){
    if(this.phase==='live')return;
    const lineup=[...this.players.values()].filter(q=>this.online(q));
    if(lineup.length<2||!lineup.every(q=>q.ready))return;
    for(let i=lineup.length-1;i>0;i--){
      const j=randomInt(i+1);
      [lineup[i],lineup[j]]=[lineup[j],lineup[i]];
    }
    this.startRound(lineup,false);
  }
  practice(p){
    requireGame(['lobby','over'].includes(this.phase)&&this.lead()===p.id,'Only the captain can start Practice between games.');
    this.startRound([...this.players.values()].filter(q=>this.online(q)),true);
  }
  practiceBall(p){
    Object.assign(p,{stage:'aim',first:false,released:false,dunk:false,aim:null,shotDifficulty:null,turn:++this.turnSeq,dx:0,dy:0,moveUntil:0,dribble:0});
  }
  addPracticePlayer(p){
    const spots=[[-40,0],[40,0],[-112,-28],[112,-28],[-80,72],[80,72]];
    const occupied=this.active.map(id=>this.players.get(id).practiceSpot);
    const slot=spots.findIndex((_,i)=>!occupied.includes(i)),[dx,dy]=spots[slot];
    Object.assign(p,{practiceSpot:slot,running:false,x:C.hoop.x+dx,y:C.stripe+dy,face:dx<0?1:-1});
    this.leaderboard.played(p.name);this.practiceBall(p);this.active.push(p.id);
  }
  startRound(lineup,practice){
    for(const q of this.players.values())if(!this.online(q))this.dropSeat(q);
    this.phase=practice?'practice':'live';this.round++;this.sounds=[];this.elapsed=0;this.champ=null;this.balls.clear();this.news=[];this.active=[];
    if(!practice)this.sound('whistle');
    this.waiting=practice?[]:lineup.map(q=>q.id);
    for(const q of lineup){
      if(!practice)this.leaderboard.played(q.name);
      Object.assign(q,{ready:false,buckets:0,outs:0,threes:0,place:null,earned:0,stage:'queue',
        turn:0,freeThrowUntil:null,timedOutAt:null,aim:null,shotDifficulty:null,dunk:false,first:true,released:false,dx:0,dy:0,moveUntil:0,dribble:0});
    }
    if(practice)lineup.forEach(q=>this.addPracticePlayer(q));else this.promote();
    this.announce('start',practice?'Practice':lineup[0].name+' opens from the stripe.');
  }
  promote(){
    if(this.phase!=='live')return;
    if(this.active.length+this.waiting.length<=1){
      this.champ=this.active[0]||this.waiting[0]||null;this.phase=this.champ?'over':'lobby';this.balls.clear();
      if(this.champ){
        const winner=this.players.get(this.champ);
        Object.assign(winner,{stage:'winner',place:1});this.courtTeam=winner.team;this.leaderboard.record(winner.name,true);
        this.announce('win',winner.name+' wins!');
      }
      return;
    }
    // The second ball becomes live only after the front player releases.
    while(this.waiting.length&&this.active.length<2){
      if(this.active.length&&!this.players.get(this.active[0]).released)break;
      const p=this.players.get(this.waiting.shift());
      const other=this.players.get(this.active[0]);
      const side=other?-other.lane:(this.turnSeq%2?1:-1);
      Object.assign(p,{stage:'aim',running:false,first:true,freeThrowUntil:this.elapsed+freeThrowSeconds,dunk:false,released:false,aim:null,shotDifficulty:null,turn:++this.turnSeq,lane:side,x:C.hoop.x+side*15,y:C.stripe,dx:0,dy:0,face:side===1?-1:1});
      this.active.push(p.id);
    }
    this.placeQueue();
  }
  lobby(){
    this.phase='lobby';this.active=[];this.champ=null;this.news=[];this.sounds=[];this.balls.clear();this.waiting=[...this.players.keys()];this.placeQueue();
  }
  remove(id){
    const p=this.players.get(id);if(!p)return;
    const playing=this.active.includes(id)||this.waiting.includes(id);
    this.dropSeat(p);this.active=this.active.filter(v=>v!==id);this.waiting=this.waiting.filter(v=>v!==id);this.balls.delete(id);
    if(!this.players.size){this.lobby();return;}
    if(this.phase==='live'&&playing)this.announce('out',p.name+' left the court.');
    if(this.phase==='over'&&this.champ===id){this.lobby();return;}
    this.promote();this.placeQueue();
  }
  action(p,b){
    if(b.action!=='ping')this.expireProgress();
    switch(b.action){
      case 'ping':return;
      case 'ready':
        requireGame(this.phase!=='live'&&b.round===this.round,'The round changed.');
        requireGame(typeof b.ready==='boolean','Choose a ready status.');
        p.ready=b.ready;this.startIfReady();return;
      case 'upgrade':{
        requireGame(this.phase==='over'||this.phase==='lobby'||p.stage==='sideline'||(this.phase==='live'&&p.stage==='out'),'Spend points after elimination or between games.');
        requireGame(b.round===this.round&&b.revision===p.revision,'Your choices changed. Review your upgrades and confirm again.');
        requireGame(b.changes&&typeof b.changes==='object'&&!Array.isArray(b.changes),'Choose upgrades first.');
        const upgrades={...p.upgrades};
        let cost=0;
        for(const [stat,delta] of Object.entries(b.changes)){
          requireGame(Object.hasOwn(C.upgradeLabels,stat)&&Number.isSafeInteger(delta)&&delta!==0,'Invalid upgrade choice.');
          requireGame(delta>0||stat==='aimSpeed'||stat==='powerSpeed','Only timing can be adjusted down.');
          const level=(upgrades[stat]??0)+delta;
          requireGame(Number.isSafeInteger(level),'Adjustment limit reached.');
          upgrades[stat]=level;cost+=Math.abs(delta);
        }
        requireGame(cost>0&&cost<=p.points,'Choose upgrades within your available points.');
        p.upgrades=upgrades;p.points-=cost;p.revision++;return;
      }
      case 'preferences':{
        requireGame(this.phase!=='live'||p.stage==='sideline','Change your settings between games.');
        const {difficulty=p.difficulty,athlete=p.athlete,showBars=p.showBars}=b;
        requireGame(typeof showBars==='boolean','Choose whether to show shot bars.');
        this.checkPreferences(difficulty,athlete,p);
        const {team,number}=C.athletes[athlete];
        Object.assign(p,{difficulty,athlete,team,number,showBars});p.revision++;return;
      }
      case 'leave':this.remove(p.id);this.startIfReady();return;
      case 'leaveCourt':
        requireGame(b.round===this.round&&['live','practice'].includes(this.phase),'The round changed.');
        if(this.phase==='live'){
          if(p.stage==='sideline')return;
          this.active=this.active.filter(id=>id!==p.id);
          this.waiting=this.waiting.filter(id=>id!==p.id);
          this.balls.delete(p.id);
          Object.assign(p,{stage:'sideline',dx:0,dy:0,moveUntil:0,dunk:false,dribble:0});
          this.announce('out',p.name+' left the court.');
          this.promote();return;
        }
        // In Practice both the old and new menu action return the player to the sideline.
      case 'leavePractice':
      case 'returnPractice':{
        requireGame(this.phase==='practice'&&b.round===this.round,'Practice has ended.');
        if(b.action==='returnPractice'){
          if(p.stage==='sideline')this.addPracticePlayer(p);
        }else if(this.active.includes(p.id)){
          this.balls.delete(p.id);
          this.active=this.active.filter(id=>id!==p.id);
          Object.assign(p,{stage:'sideline',dx:0,dy:0,moveUntil:0,dunk:false,dribble:0});
        }
        return;
      }
      case 'practice':return this.practice(p);
      case 'lobby':
        requireGame(this.lead()===p.id&&['over','practice'].includes(this.phase),'Return to the lobby after the round.');return this.lobby();
    }
    // A Practice input may arrive after the final Ready request.
    if(b.round!==undefined&&b.round!==this.round)return;
    requireGame(['practice','live'].includes(this.phase)&&this.active.includes(p.id)&&b.turn===p.turn,'That turn is over.');
    if(b.action==='move'){
      requireGame(Number.isFinite(b.x)&&Number.isFinite(b.y),'Invalid direction.');
      if(!C.canMove(p))return;
      if(b.x||b.y)this.leaderboard.played(p.name);
      const length=Math.max(1,Math.hypot(b.x,b.y));p.dx=b.x/length;p.dy=b.y/length;p.moveUntil=Date.now()+450;return;
    }
    requireGame(Number.isFinite(b.value),'Invalid meter value.');
    if(b.action==='aim'){
      requireGame(p.stage==='aim','Aim already locked.');
      this.leaderboard.played(p.name);
      p.shotDifficulty=p.difficulty;p.aim=C.clamp(b.value,-1,1);p.stage='power';p.dx=0;p.dy=0;return;
    }
    requireGame(b.action==='shoot'&&p.stage==='power','Lock your aim first.');
    this.leaderboard.played(p.name);
    const flight=C.trajectory(p,p.aim,C.clamp(b.value,0,1));
    const bball={owner:p.id,kind:'flight',bounced:false,three:!p.dunk&&C.beyondThree(p),sx:p.x,sy:p.y,tx:C.clamp(flight.x,C.bounds.left,C.bounds.right),ty:C.clamp(flight.y,C.bounds.top,C.bounds.bottom),
      missX:flight.x-C.hoop.x,missY:flight.y-C.hoop.y,age:0,duration:flight.duration,arc:flight.arc,made:flight.made,
      x:p.x,y:p.y,z:13,vx:0,vy:0,vz:0,looseTime:0};
    if(p.dunk){
      bball.dunk=true;bball.duration=.46;bball.arc=17;
      bball.lungeX=C.hoop.x-p.face*9-p.x;bball.lungeY=C.hoop.y+10-p.y;
      bball.sx+=p.face*11;bball.x=bball.sx;bball.z=24;
      const missLength=Math.hypot(bball.missX,bball.missY);
      const scale=bball.made?0:Math.min(1,16/missLength);
      bball.tx=C.hoop.x+bball.missX*scale;bball.ty=C.hoop.y+bball.missY*scale;
    }
    bball.boardTime=bball.made||bball.dunk?null:C.backboardTime(bball);
    this.balls.set(p.id,bball);p.stage='flight';p.freeThrowUntil=null;p.first=false;p.released=true;this.promote();
  }
  knockOut(victim){
    this.balls.delete(victim.id);
    victim.stage='out';
    victim.freeThrowUntil=null;
    victim.place=this.active.length+this.waiting.length;
    this.leaderboard.played(victim.name);
    victim.earned=Math.min(3,victim.place-1);
    victim.points+=victim.earned;
    victim.revision++;
  }
  score(id,dunk=false){
    const idx=this.active.indexOf(id);if(idx<0)return;
    this.sound('swish',1,id);
    const p=this.players.get(id),three=this.balls.get(id)?.three;
    this.leaderboard.played(p.name);p.buckets++;
    if(three)p.threes++;
    const earnsPoint=three&&this.phase==='live';
    if(earnsPoint){p.points++;p.revision++;}
    this.balls.delete(id);
    const bonus=earnsPoint?' · Three! +1 upgrade point':three?' · Three!':'';
    if(this.phase==='practice'){
      this.practiceBall(p);this.announce('make',p.name+(dunk?' dunks!':' scores!')+bonus);return;
    }
    if(idx===1){
      const victim=this.players.get(this.active[0]);
      this.knockOut(victim);
      p.outs++;
      this.active=[];this.announce('knockout',p.name+' knocked out '+victim.name+'!'+bonus);
    }else{this.active.shift();this.announce('make',p.name+(dunk?' dunks!':' scores!')+bonus);}
    p.stage='queue';this.waiting.push(id);this.promote();
  }
  rebound(b){
    const error=Math.hypot(b.missX,b.missY);
    const rimContact=b.dunk||error<=C.rim+5.5;
    b.kind='loose';b.looseTime=0;
    if(rimContact){
      b.bounced=true;
      const pace=70+Math.min(error,120)*.72;
      this.sound('clang',C.clamp(pace/125,.4,1));
      b.vx=b.missX/error*pace;b.vy=b.missY/error*pace;b.vz=68;
    }else{
      // An airball passes through rim height without an impact.
      b.vx=(b.tx-b.sx)/b.duration;b.vy=(b.ty-b.sy)/b.duration;
      b.vz=(9-4*b.arc)/b.duration;
    }
    const p=this.players.get(b.owner);p.stage='rebound';
    p.dunk=false;
  }
  hitBoard(b){
    Object.assign(b,C.flightPos(b,b.boardTime));
    b.bounced=true;
    b.kind='loose';b.looseTime=0;
    b.vx=(b.tx-b.sx)/b.duration*.45;b.vy=-(b.ty-b.sy)/b.duration*.52;
    b.vz=Math.min(0,(9+4*b.arc*(1-2*b.boardTime/b.duration))/b.duration*.48);
    this.players.get(b.owner).stage='rebound';
    this.sound('clang',C.clamp(Math.abs(b.vy)/125,.4,1));
  }
  prepareDunk(p){
    if(p.stage!=='aim'||p.first||C.dist(p,C.hoop)>C.dunkRadius)return;
    p.stage='power';p.aim=0;p.dunk=true;p.shotDifficulty=p.difficulty;
    p.dx=0;p.dy=0;p.moveUntil=0;p.dribble=0;p.face=p.x<=C.hoop.x?1:-1;
  }
  step(dt,now=Date.now()){
    if(this.phase!=='live'&&this.phase!=='practice')return;
    this.elapsed+=dt;
    // Only the last active shooter can still be waiting to release at the stripe.
    const shooter=this.players.get(this.active.at(-1));
    if(this.phase==='live'&&shooter?.freeThrowUntil!=null&&this.elapsed+1e-9>=shooter.freeThrowUntil){
      shooter.timedOutAt=this.elapsed;
      this.knockOut(shooter);
      this.active.pop();
      this.announce('knockout',shooter.name+' ran out of time!');
      this.promote();
      if(this.phase!=='live')return;
    }
    for(const id of this.active){
      const p=this.players.get(id);
      const oldX=p.x,oldY=p.y;
      const movingAllowed=C.canMove(p)&&now<=p.moveUntil;
      if(movingAllowed){
        const speed=(p.stage==='aim'?90:144)*C.gain(p,'speed');
        p.x=C.clamp(p.x+p.dx*speed*dt,C.bounds.left,C.bounds.right);
        p.y=C.clamp(p.y+p.dy*speed*dt,C.playerTop,C.bounds.bottom);
        if(Math.abs(p.dx)>.1)p.face=Math.sign(p.dx);
      }
      const moved=p.x!==oldX||p.y!==oldY;
      if(moved!==p.running){
        this.sound('squeak',1,p.id);
        p.running=moved;
      }
      if(p.stage==='aim'&&moved){
        const before=p.dribble||0,after=before+Math.hypot(p.x-oldX,p.y-oldY)/44;
        if(Math.floor(before+.5)<Math.floor(after+.5))this.sound('bounce',.48);
        p.dribble=after%1;
      }else p.dribble=0;
      if(movingAllowed)this.prepareDunk(p);
    }
    const arrivals=[];
    for(const b of this.balls.values()){
      if(b.kind==='flight'){
        const end=b.boardTime??b.duration,left=end-b.age;
        if(b.dunk){
          const shooter=this.players.get(b.owner),fraction=Math.min(dt,left)/b.duration;
          shooter.x=C.clamp(shooter.x+b.lungeX*fraction,C.bounds.left,C.bounds.right);
          shooter.y=C.clamp(shooter.y+b.lungeY*fraction,C.playerTop,C.bounds.bottom);
        }
        b.age=Math.min(end,b.age+dt);Object.assign(b,C.flightPos(b));
        if(b.age>=end)arrivals.push({b,left});
        continue;
      }
      b.looseTime+=dt;
      const oldScreenY=b.y-b.z;
      b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;b.vz-=300*dt;
      const newScreenY=b.y-b.z;
      if(!b.bounced&&b.vy<0&&oldScreenY>=C.boardContactY&&newScreenY<C.boardContactY){
        const remaining=dt*(C.boardContactY-newScreenY)/(oldScreenY-newScreenY);
        const contactX=b.x-b.vx*remaining,contactZ=b.z-(b.vz+300*dt)*remaining;
        if(contactZ>=C.ballRadius&&C.onBoard(contactX)){
          b.bounced=true;
          b.x=contactX;b.y=C.boardContactY+contactZ;b.z=contactZ;
          b.vy*=-.52;b.vx*=.45;b.vz=Math.min(b.vz*.48,0);
          this.sound('clang',C.clamp(b.vy/125,.4,1));
        }
      }
      if(b.z<0){
        b.bounced=true;
        if(b.vz<-20)this.sound('bounce',C.clamp(-b.vz/145,.12,1));
        b.z=0;b.vz=Math.abs(b.vz)*.46;if(b.vz<11)b.vz=0;}
      const drag=Math.exp(-(b.z<.5?2.5:.55)*dt);b.vx*=drag;b.vy*=drag;
      for(const [axis,vel,lo,hi] of [['x','vx',C.bounds.left,C.bounds.right],['y','vy',C.bounds.top,C.bounds.bottom]]){
        if(b[axis]<lo||b[axis]>hi){b.bounced=true;b[axis]=C.clamp(b[axis],lo,hi);b[vel]*=-.68;}
      }
      const p=this.players.get(b.owner);
      if(b.z<=15&&b.looseTime>.18&&C.dist(p,b)<=19){
        this.balls.delete(b.owner);p.stage='aim';p.turn=++this.turnSeq;p.aim=null;p.shotDifficulty=null;p.dunk=false;
        this.prepareDunk(p);
      }
    }
    arrivals.sort((a,b)=>a.left-b.left);
    for(const {b} of arrivals){
      if(!this.balls.has(b.owner))continue;
      if(b.made)this.score(b.owner,b.dunk);else if(b.boardTime!=null)this.hitBoard(b);else this.rebound(b);
    }
  }
  state(){
    return {phase:this.phase,round:this.round,elapsed:this.elapsed,lead:this.lead(),champ:this.champ,courtTeam:this.courtTeam??this.players.values().next().value?.team??null,active:this.active,waiting:this.waiting,news:this.news,soundSeq:this.soundSeq,sounds:this.sounds.filter(e=>this.elapsed-e.at<.65),
      players:[...this.players.values()].map(p=>({id:p.id,name:p.name,slot:p.slot,epoch:p.epoch,athlete:p.athlete,team:p.team,number:p.number,ready:p.ready,place:p.place,earned:p.earned,revision:p.revision,points:p.points,upgrades:p.upgrades,difficulty:p.difficulty,showBars:p.showBars,shotDifficulty:p.shotDifficulty,x:p.x,y:p.y,face:p.face,dribble:p.dribble||0,stage:p.stage,dunk:!!p.dunk,first:p.first,freeThrowUntil:p.freeThrowUntil,timedOutAt:p.timedOutAt,turn:p.turn,aim:p.aim,buckets:p.buckets,threes:p.threes,outs:p.outs,online:this.online(p)})),
      balls:[...this.balls.values()].map(b=>({owner:b.owner,kind:b.kind,dunkProgress:b.dunk&&b.kind==='flight'?b.age/b.duration:null,x:b.x,y:b.y,z:b.z}))};
  }
}
module.exports=Game;

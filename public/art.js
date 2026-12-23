'use strict';
const ArcadeArt=(()=>{
  const C=Court,canvas=document.querySelector('#court'),ctx=canvas.getContext('2d'),floor=document.createElement('canvas');
  floor.width=C.W;floor.height=C.H;const art=floor.getContext('2d');
  const jerseyFont='8px "Knockout Pixel", monospace';
  function box(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),w,h);}
  function line(c,x,y,u,v,col,width=1){c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();}
  function oval(c,x,y,rx,ry,col){c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);c.fillStyle=col;c.fill();}
  function poly(c,pts,col){c.fillStyle=col;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();}
  function text(c,str,x,y,style,fill,align='center'){c.font=style;c.fillStyle=fill;c.textAlign=align;c.fillText(str,x,y);}
  const courtImage=document.querySelector('#courtSheet');
  function floorArt(team){
    art.clearRect(0,0,C.W,C.H);
    art.drawImage(courtImage,0,0);
    const kit=C.teams[team];
    if(kit){
      const rgb=hex=>parseInt(hex.slice(1),16);
      const primary=rgb(kit.color),trim=rgb(kit.trim),border=rgb(kit.border);
      const mix=(a,b,amount)=>[16,8,0].reduce((color,shift)=>{
        const from=(a>>shift)&255,to=(b>>shift)&255;
        return color|(Math.round(from+(to-from)*amount)<<shift);
      },0);
      const stripe=mix(primary,trim,56/255);
      const palette=new Map([[0x276079,border],[0x21576d,border],[0x24566d,border],
        [0x358b92,primary],[0xc08356,primary],[0xc87d50,primary],[0xf6dfae,trim],
        [0x60a29c,stripe],[0xb7cbb6,mix(primary,trim,170/255)],[0xc5d3b9,mix(stripe,trim,170/255)]]);
      const pixels=art.getImageData(0,0,C.W,C.H),d=pixels.data;
      for(let i=0;i<d.length;i+=4){
        const color=palette.get((d[i]<<16)|(d[i+1]<<8)|d[i+2]);
        if(color===undefined)continue;
        d[i]=color>>16;d[i+1]=(color>>8)&255;d[i+2]=color&255;
      }
      art.putImageData(pixels,0,0);
    }

  }
  let paintedTeam;
  const hoopImage=document.querySelector('#hoopSheet');
  const hoopTop=C.hoopTop; // The rim center sits at (32, 31) in either frame.
  function hoop(front=false){
    if(!hoopImage.naturalWidth)return;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(hoopImage,front?64:0,0,64,45,C.hoop.x-32,hoopTop,64,45);
  }
  const ballSprite=document.querySelector('#ballSprite'),courtBallRadius=C.ballRadius;
  const ballFlipped=travel=>Math.floor(travel/36)%2===1;
  function ball(c,x,y,r,flipped=false){
    x=Math.round(x);y=Math.round(y);
    c.save();c.translate(x,y);
    if(flipped)c.scale(1,-1);
    if(ballSprite.complete&&ballSprite.naturalWidth){
      c.imageSmoothingEnabled=false;
      c.drawImage(ballSprite,Math.round(-r),Math.round(-r),Math.round(2*r),Math.round(2*r));
    }else{
      oval(c,0,0,r,r,'#4b2c30');oval(c,0,-1,r-1,r-1,'#f78a36');
      line(c,-r+1,-1,r-1,1,'#7b432c',1.1);
      c.beginPath();c.moveTo(-1,-r+1);c.quadraticCurveTo(3,0,-1,r-1);c.strokeStyle='#6e3b2e';c.lineWidth=1;c.stroke();
      box(c,-r*.5,-r*.6,2,1,'#ffd995');
    }
    c.restore();
  }
  const bodyImage=document.querySelector('#bodySheet'),hairImage=document.querySelector('#hairSheet');
  const portraits=new Map(),hairFrames={short:0,swept:1,tall:2,fringe:3};
  function playerStrip(id){
    if(portraits.has(id))return portraits.get(id);
    if(!bodyImage.naturalWidth||!hairImage.naturalWidth)return null;
    const a=C.athletes[id],team=C.teams[a.team];
    const strip=document.createElement('canvas');strip.width=200;strip.height=64;
    const paint=strip.getContext('2d');
    paint.drawImage(bodyImage,0,0);
    for(let pose=0;pose<5;pose++){
      function layer(frame){paint.drawImage(hairImage,40*frame,0,40,64,40*pose,0,40,64);}
      if(a.hairStyle!=='bald')layer(hairFrames[a.hairStyle]);
      if(a.beard)layer(4);
    }
    const rgb=hex=>parseInt(hex.slice(1),16);
    const primary=rgb(team.color);
    const highlight=channel=>Math.round(channel+(255-channel)*72/255);
    const palette=new Map([[0xa8694b,rgb(a.skin)],[0x744533,rgb(a.shade)],[0xd83343,primary],
      [0x171923,rgb(team.trim)],[0x704d37,rgb(a.hair)],
      [0xe36d78,(highlight(primary>>16)<<16)|(highlight((primary>>8)&255)<<8)|highlight(primary&255)]]);
    const pixels=paint.getImageData(0,0,strip.width,strip.height),data=pixels.data;
    for(let i=0;i<data.length;i+=4){
      const replacement=palette.get((data[i]<<16)|(data[i+1]<<8)|data[i+2]);
      if(replacement===undefined)continue;
      data[i]=replacement>>16;data[i+1]=(replacement>>8)&255;data[i+2]=replacement&255;
    }
    paint.putImageData(pixels,0,0);portraits.set(id,strip);return strip;
  }
  const sizeHeights={small:42,medium:47,large:52};
  function standingHeight(athlete){return sizeHeights[C.athletes[athlete].size];}
  function bodyScale(athlete){return standingHeight(athlete)/46;}
  function player(c,p,self,active,time){
    const x=Math.round(p.x),y=Math.round(p.y),jersey=C.teams[p.team].color;
    const ready=active&&['aim','power'].includes(p.stage),follow=active&&p.stage==='flight';
    const stride=p.moving?1+(Math.floor(time/150+p.slot)%2):0;
    const pose=follow?4:ready?3:stride;
    oval(c,x+2,y+2,14,5,'#593e4d58');
    if(self||(active&&!ready)){c.beginPath();c.ellipse(x,y+2,16,6,0,0,Math.PI*2);c.strokeStyle=self?'#fff6d6':jersey;c.lineWidth=self?2.5:1.5;c.stroke();}
    const strip=playerStrip(p.athlete);
    if(strip){
      c.save();c.translate(x,y);c.scale(p.face<0?-1:1,bodyScale(p.athlete));
      c.imageSmoothingEnabled=false;
      if(stride&&(follow||ready)){
        // Keep the shooting arm while using the moving legs below the shorts.
        c.drawImage(strip,pose*40,0,40,45,-20,-55,40,45);
        c.drawImage(strip,stride*40,45,40,19,-20,-10,40,19);
      }else{
        c.drawImage(strip,pose*40,0,40,64,-20,-55,40,64);
      }
      if(p.face<0)c.scale(-1,1);
      text(c,p.number,0,-17,jerseyFont,C.teams[p.team].trim);c.restore();
    }
  }
  function heldBall(p){
    const dribbling=!p.first&&p.stage==='aim',phase=p.dribble||0;
    const height=dribbling?5+15*bodyScale(p.athlete)*Math.abs(Math.cos(Math.PI*phase)):24*bodyScale(p.athlete);
    ball(ctx,p.x+p.face*13,p.y-height,courtBallRadius,dribbling&&phase>=.5);
  }
  // Keep text at native screen resolution while the court pans and zooms.
  const labels=new Map();
  function nameplates(figures,id,active,camera){
    const visible=figures.filter(p=>camera&&(p.id===id||active.includes(p.id)));
    for(const [key,label] of labels){
      if(visible.some(p=>p.id===key))continue;
      label.remove();
      labels.delete(key);
    }
    for(const p of visible){
      let label=labels.get(p.id);
      if(!label){
        label=document.createElement('span');
        label.className='courtName';
        canvas.parentElement.append(label);
        labels.set(p.id,label);
      }
      const self=p.id===id,name=p.name+(self?' • YOU':'');
      if(label.textContent!==name)label.textContent=name;
      label.classList.toggle('self',self);
      label.style.setProperty('--kit',C.teams[p.team].color);
    }
    const occupied=[];
    for(const p of visible){
      const label=labels.get(p.id),w=label.offsetWidth,h=label.offsetHeight;
      const head=p.y-standingHeight(p.athlete);
      const x=C.clamp(camera.x+p.x*camera.scale,w/2+1,camera.w-w/2-1);
      const base=Math.max(1,Math.round(camera.y+(head-3)*camera.scale)-h);
      let y=base;
      for(const other of occupied){
        if(Math.abs(x-other.x)<(w+other.w)/2+2&&Math.abs(y-other.y)<h+2)
          y=other.y>=h+3?other.y-h-2:other.y+h+2;
      }
      occupied.push({label,x,y,w});
      if(y!==base)line(ctx,(x-camera.x)/camera.scale,(y+h-camera.y)/camera.scale,p.x,head,'#252436',1);
    }
    for(const {label,x,y,w} of occupied){
      label.style.left=Math.round(x-w/2)+'px';
      label.style.top=y+'px';
    }
  }
  // Sample around the peak so even narrow, long-range Expert shots retain their shape.
  // Both the HUD and the on-court guide use these same opacity stops.
  const heatCache=new Map();
  function shotHeat(info,aim){
    const mode=aim==null?'aim':'power';
    const key=[info.dunk,info.effective,info.ideal,info.sensitivity,info.aimSpread,aim].join('/');
    const cached=heatCache.get(mode);
    if(cached?.key===key)return cached;
    const center=mode==='aim'?.5:C.powerSlice(info,aim).center;
    const span=mode==='aim'?Math.asin(Math.min(1,2.2*C.rim/info.effective))/(2*info.aimSpread):2.2*C.rim/info.sensitivity;
    const lo=C.clamp(center-span,0,1),hi=C.clamp(center+span,0,1),stops=[];
    function add(t){
      const chance=mode==='aim'?C.shotChance(info,2*t-1):C.shotChance(info,aim,t);
      stops.push([t,'rgba(255,171,91,'+chance.toFixed(4)+')']);
    }
    if(lo>0)add(0);
    for(let i=0;i<=48;i++)add(C.clamp(lo+(hi-lo)*i/48,0,1));
    if(hi<1)add(1);
    const css='linear-gradient(to right,'+stops.map(([t,c])=>c+' '+(100*t).toFixed(4)+'%').join(',')+')';
    const heat={key,css,stops};heatCache.set(mode,heat);return heat;
  }
  function shotArrow(p,meter){
    const info=C.shotInfo(p),power=p.stage==='power';
    const angle=info.angle+(power?p.aim:meter)*info.aimSpread;
    const ux=Math.cos(angle),uy=Math.sin(angle),x=p.x,y=p.y-18*bodyScale(p.athlete);
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    const chance=power?C.shotChance(info,p.aim,meter):C.shotChance(info,meter);
    const color='rgb('+Math.round(248+7*chance)+','+Math.round(216-45*chance)+','+Math.round(150-59*chance)+')';
    let tip=Math.min(info.distance*.76,92);
    if(power){
      const limitX=(ux>0?C.W-6-x:x-6)/Math.max(.001,Math.abs(ux));
      const limitY=(uy>0?C.H-6-y:y-6)/Math.max(.001,Math.abs(uy));
      const maxLength=Math.min(100,limitX,limitY),base=Math.min(12,maxLength*.2);
      const length=value=>base+value*(maxLength-base);
      tip=length(meter);
      const gradient=ctx.createLinearGradient(base,0,maxLength,0);
      for(const [t,c] of shotHeat(info,p.aim).stops)gradient.addColorStop(t,c);
      line(ctx,base,0,maxLength,0,'#20223766',8);
      line(ctx,base,0,maxLength,0,gradient,7);
    }else ctx.setLineDash([5,5*(1-chance)]);
    line(ctx,0,0,Math.max(0,tip-3),0,'#302f43',4);
    line(ctx,0,0,Math.max(0,tip-3),0,color,2);
    poly(ctx,[[tip,0],[tip-8,-5],[tip-8,5]],'#302f43');
    poly(ctx,[[tip,0],[tip-6,-3],[tip-6,3]],color);ctx.restore();
  }
  let poses=new Map(),ballPos=new Map(),lastTime=0,roundKey='';
  // The server scores at the rim. Finish the last distance from the most recent
  // painted position, then show the ball dropping through the net between snapshots.
  let netDrops=[],lastNetEvent=0,netRound=null;
  function captureMakes(s,now){
    if(netRound!==s.round){netDrops=[];lastNetEvent=0;netRound=s.round;}
    for(const event of s.sounds??[]){
      if(event.id<=lastNetEvent)continue;
      lastNetEvent=event.id;
      if(event.kind!=='swish'||s.elapsed-event.at>.25)continue;
      const previous=ballPos.get(event.owner);
      netDrops.push({start:now,x:previous?.x??C.hoop.x,y:previous?previous.y-previous.z:C.hoop.y-22,
        travel:previous?.travel??0});
    }
  }
  function drawMakes(now){
    netDrops=netDrops.filter(drop=>now-drop.start<210);
    const y=C.hoop.y-22;
    for(const drop of netDrops){
      const age=now-drop.start,t=C.clamp(age/70,0,1),fall=C.clamp((age-70)/140,0,1);
      const x=drop.x+(C.hoop.x-drop.x)*t;
      const travel=drop.travel+Math.hypot(C.hoop.x-drop.x,y-drop.y)*t+12*fall;
      ball(ctx,x,drop.y+(y-drop.y)*t+12*fall,courtBallRadius-fall,ballFlipped(travel));
      if(fall>0)hoop(true);
    }
  }
  function draw(s,id,meter,now,destination,support=[],beat=-1,clockText,clockX=4,camera){
    const dt=Math.min(.08,(now-lastTime)/1000||0);lastTime=now;const k=1-Math.exp(-32*dt);
    if(roundKey!==s.phase+s.round){poses.clear();ballPos.clear();roundKey=s.phase+s.round;}
    captureMakes(s,now);
    const team=s.courtTeam??null;
    if(team!==paintedTeam&&courtImage.naturalWidth){floorArt(team);paintedTeam=team;}
    ctx.drawImage(floor,0,0);
    updateFanSeats(C.W,support,2);
    ctx.imageSmoothingEnabled=false;
    for(let row=0;row<2;row++)drawFanRow(ctx,row,2+row*9,beat);
    const status=courtStatus(s,id);
    const flashing=status==='KNOCKOUT!'||status==='WINNER!';
    const dim=flashing&&beat>=0&&Math.floor(now/450)%2===1;
    drawSign(ctx,C.W,.5,status,dim);
    const me=s.players.find(p=>p.id===id);
    const counting=s.phase==='live'&&s.active.includes(id)&&me?.freeThrowUntil!=null;
    const expired=me?.timedOutAt!=null&&s.elapsed-me.timedOutAt<1;
    const seconds=counting?Math.ceil(me.freeThrowUntil-s.elapsed-1e-9):0;
    drawPanel(ctx,clockImage,clockX,0.5,counting||expired?String(seconds):clockText,false,
      counting||expired?'#ff4545':signColor);
    if(destination){
      const {x,y}=destination;
      oval(ctx,x,y,8,4,'#29263d');oval(ctx,x,y,6,2,'#f6df9b');oval(ctx,x,y,4,1,'#29263d');
    }
    const inPlay=['practice','live'].includes(s.phase);
    const players=s.players.filter(p=>p.stage!=='sideline'&&p.stage!=='out'&&(s.phase!=='over'||p.id===s.champ));
    let figures=players.map(p=>{
      let a=poses.get(p.id);
      if(!a||a.turn!==p.turn||a.stage==='queue'&&p.stage!=='queue'||a.stage!=='queue'&&p.stage==='queue')a={x:p.x,y:p.y};
      const d=Math.hypot(p.x-a.x,p.y-a.y);a.x+=(p.x-a.x)*k;a.y+=(p.y-a.y)*k;
      a.turn=p.turn;a.stage=p.stage;poses.set(p.id,a);return {...p,x:a.x,y:a.y,moving:d>.7};
    });
    if(!players.length){figures=[{id:'demo',slot:0,athlete:'durant',team:'Rockets',number:'7',name:'',x:300,y:C.stripe,face:1,stage:'aim',first:true}];}
    const balls=s.balls.map(b=>{
      let a=ballPos.get(b.owner);
      if(!a)a={...b,travel:0};
      else{
        a.travel+=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)*k;
        for(const axis of ['x','y','z'])a[axis]+=(b[axis]-a[axis])*k;
      }
      a.kind=b.kind;a.dunkProgress=b.dunkProgress;ballPos.set(b.owner,a);return a;
    });
    for(const key of ballPos.keys())if(!balls.some(b=>b.owner===key))ballPos.delete(key);
    for(const b of balls)oval(ctx,b.x+1,b.y+1,Math.max(3,7-b.z*.045),2.5,'#4e354955');
    hoop();
    for(const p of figures){
      const b=balls.find(ball=>ball.owner===p.id&&ball.dunkProgress!=null);
      if(!b)continue;
      p.y-=17*Math.sin(Math.PI*b.dunkProgress);
      if(Math.hypot(b.x-(p.x+p.face*8),b.y-b.z+2-(p.y-23*bodyScale(p.athlete)))<=24)p.dunkBall=b;
    }
    // When players share a spot, draw the local jersey last.
    figures.sort((a,b)=>Math.round(a.y)-Math.round(b.y)||Number(a.id===id)-Number(b.id===id)).forEach(p=>{
      player(ctx,p,p.id===id,s.active.includes(p.id),now);
      if(p.dunkBall){
        const b=p.dunkBall,handY=b.y-b.z+2;
        line(ctx,p.x+p.face*8,p.y-23*bodyScale(p.athlete),b.x,handY,'#302737',5);
        line(ctx,p.x+p.face*8,p.y-23*bodyScale(p.athlete),b.x,handY,C.athletes[p.athlete].skin,3);
      }
    });
    nameplates(figures,id,s.active,camera);
    if(!inPlay&&figures.length)ball(ctx,figures[0].x+13,figures[0].y-15,courtBallRadius);
    // Finish every ring before painting any controlled or loose ball.
    for(const b of balls){
      const owner=s.players.find(p=>p.id===b.owner);
      ctx.beginPath();ctx.arc(b.x,b.y-b.z,courtBallRadius+2,0,Math.PI*2);
      ctx.strokeStyle=C.teams[owner.team].color;ctx.lineWidth=2;ctx.stroke();
      if(b.kind==='loose'&&b.owner===id){
        ctx.beginPath();ctx.ellipse(b.x,b.y+2,13,5,0,0,Math.PI*2);ctx.strokeStyle='#fff5cc';ctx.stroke();
      }
    }
    for(const p of figures)if(s.active.includes(p.id)&&['aim','power'].includes(p.stage))heldBall(p);
    for(const b of balls){
      const owner=s.players.find(p=>p.id===b.owner);
      ball(ctx,b.x,b.y-b.z,courtBallRadius,ballFlipped(b.travel));
      if(balls.length>1){
        const x=b.x+10,y=b.y-b.z-3;
        box(ctx,x-7,y-8,14,10,'#202337');text(ctx,owner.number,x,y,jerseyFont,'#ffffff');
      }

    }
    drawMakes(now);
    if(me&&['aim','power'].includes(me.stage)&&s.active.includes(id))shotArrow(me,meter);
  }
  function podium(canvas,winner,elapsed){
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    c.clearRect(0,0,w,h);
    const accent=C.teams[winner.team].color,t=elapsed/1000,mid=w/2;
    // Stage lights, falling paper, and a gold basketball trophy.
    poly(c,[[35,0],[50,0],[mid+29,96],[mid-27,96]],'#ffe7a318');
    poly(c,[[w-45,0],[w-33,0],[mid+35,96],[mid-22,96]],'#ffe7a318');
    const palette=['#f9ca68',accent,'#f6eee0','#fc9258'];
    for(let i=0;i<55;i++){
      const x=(i*73+Math.sin(t*2+i)*9+w)%w,y=(i*47+t*(24+i%12))%h;
      box(c,x,y,2+Math.abs(Math.cos(t*3+i))*3,2,palette[i%4]);
    }
    box(c,mid-36,93,72,10,'#61403a');box(c,mid-36,92,72,3,'#f2ba62');
    box(c,mid-42,103,84,4,'#d3934d');
    const bounce=elapsed?Math.abs(Math.sin(t*3.7))*5:0;
    c.save();c.translate(mid-10,91-bounce);c.scale(1.35,1.35);
    player(c,{...winner,x:0,y:0,face:1,stage:'flight'},false,true,elapsed);
    c.translate(0,-30*(bodyScale(winner.athlete)-1));
    box(c,13,-33,5,6,'#bf843e');box(c,10,-30,11,2,'#ffda80');
    poly(c,[[8,-44],[23,-44],[21,-36],[17,-32],[13,-32],[9,-37]],'#edaa47');
    box(c,9,-43,3,5,'#ffe7a0');box(c,7,-46,17,3,'#ffe09a');
    ball(c,15,-51,9);c.restore();
  }
  const fanSkins=[0xf1c5a1,0xc88c60,0x865338],fanHair=[0xe7c362,0x87553b,0x332d34];
  const fanTeams=Object.values(C.teams);
  const fanLooks=new Map();
  function appearanceForSeat(seat){
    if(!fanLooks.has(seat)){
      const skin=fanSkins[Math.floor(Math.random()*fanSkins.length)];
      const hair=fanHair[Math.floor(Math.random()*fanHair.length)];
      fanLooks.set(seat,{skin,hair});
    }
    return fanLooks.get(seat);
  }
  function assignFanShirts(count,support){
    const shirts=[];
    const randomCount=support.length?Math.round(count*.05):count;
    const supporters=count-randomCount,totalWins=support.reduce((sum,[,wins])=>sum+wins,0);
    let cumulative=0;
    for(const [team,wins] of support){
      cumulative+=totalWins?wins:1;
      const end=Math.round(supporters*cumulative/(totalWins||support.length));
      const fans=end-shirts.length,primary=Math.round(fans*.8);
      for(let j=0;j<fans;j++)shirts.push(j<primary?C.teams[team].color:C.teams[team].trim);
    }
    // A local seed keeps shirts stable when the crowd redraws or waves.
    let seed=310917;
    function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    for(let i=0;i<randomCount;i++){
      const team=fanTeams[Math.floor(random()*fanTeams.length)];
      shirts.push(i<Math.round(randomCount*.8)?team.color:team.trim);
    }
    for(let i=shirts.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [shirts[i],shirts[j]]=[shirts[j],shirts[i]];
    }
    return shirts;
  }
  let fanLayoutKey='',fanRows=[];
  function updateFanSeats(width,support,rowCount){
    const key=width+'|'+rowCount+'|'+support.map(([team,wins])=>team+':'+wins).join(',');
    if(key===fanLayoutKey)return;
    fanLayoutKey=key;
    fanRows=Array.from({length:rowCount},(_,row)=>{
      const seats=[];
      for(let i=-1;i<width/12;i++){
        const x=i*12+(row%2)*6;
        if(x+12<=0||(x+row*2+24)%155<13)continue;
        seats.push({x,seat:(Math.imul(i+11,73856093)^Math.imul(row+3,19349663))>>>0});
      }
      return seats;
    });
    const all=fanRows.flat(),shirts=assignFanShirts(all.length,support);
    all.forEach((fan,i)=>{fan.shirt=shirts[i];});
  }
  const tintedFans=new Map(),fanImage=document.querySelector('#crowdSheet');
  let sourceFans;
  function fanSheet(shirt,skin,hair){
    if(!fanImage.complete||!fanImage.naturalWidth)return null;
    const key=[shirt,skin,hair].join('/');
    if(tintedFans.has(key))return tintedFans.get(key);
    const sheet=document.createElement('canvas');
    sheet.width=fanImage.naturalWidth;sheet.height=fanImage.naturalHeight;
    const paint=sheet.getContext('2d');
    if(!sourceFans){
      paint.drawImage(fanImage,0,0);
      sourceFans=paint.getImageData(0,0,sheet.width,sheet.height);
    }
    const tinted=paint.createImageData(sheet.width,sheet.height);
    tinted.data.set(sourceFans.data);
    const shirtColor=parseInt(shirt.slice(1),16);
    // Explicit keys keep similarly colored skin and hair on separate palettes.
    const palette=new Map([[0xf6d59c,skin],[0xebe282,hair],[0x000000,shirtColor],
      [0xe8caaf,skin],[0xf6dc78,hair]]); // Earlier crowd sheets.
    for(let i=0;i<tinted.data.length;i+=4){
      if(!tinted.data[i+3])continue;
      const rgb=(sourceFans.data[i]<<16)|(sourceFans.data[i+1]<<8)|sourceFans.data[i+2];
      const color=palette.get(rgb);
      if(color===undefined)continue;
      tinted.data[i]=(color>>>16)&255;tinted.data[i+1]=(color>>>8)&255;tinted.data[i+2]=color&255;
    }
    paint.putImageData(tinted,0,0);tintedFans.set(key,sheet);return sheet;
  }
  function drawFanRow(c,row,y,beat){
    for(const {x,seat,shirt} of fanRows[row]){
      const type=(seat>>>4)%3,{skin,hair}=appearanceForSeat(seat);
      const sheet=fanSheet(shirt,skin,hair);
      if(!sheet)continue;
      // The supplied sheet has the raised arms on the left, resting pose on the right.
      const waving=beat>=0&&(beat+(seat>>>14))%(8+(seat%13))<2;
      c.drawImage(sheet,waving?0:12,type*12,12,12,x,y-3-(seat%2),12,12);
    }
  }
  const lobbyImage=document.querySelector('#lobbyImage'),boardImage=document.querySelector('#boardImage');
  const lobbyLayers=new Map();
  function lobbyLayer(image,team){
    if(!image.naturalWidth)return null;
    const kit=C.teams[team];
    if(!kit)return image;
    const cached=lobbyLayers.get(image);
    if(cached?.team===team)return cached.canvas;
    const canvas=document.createElement('canvas');
    canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
    const paint=canvas.getContext('2d');
    paint.drawImage(image,0,0);
    const pixels=paint.getImageData(0,0,canvas.width,canvas.height),d=pixels.data;
    const primary=parseInt(kit.color.slice(1),16),secondary=parseInt(kit.trim.slice(1),16);
    const palette=new Map([[0x2e37b2,primary],[0xaf2b3b,secondary]]);
    for(let i=0;i<d.length;i+=4){
      const color=palette.get((d[i]<<16)|(d[i+1]<<8)|d[i+2]);
      if(color===undefined)continue;
      d[i]=color>>16;d[i+1]=(color>>8)&255;d[i+2]=color&255;
    }
    paint.putImageData(pixels,0,0);lobbyLayers.set(image,{team,canvas});return canvas;
  }
  const signColor=getComputedStyle(document.documentElement).getPropertyValue('--button-fill').trim();
  const clockImage=document.querySelector('#clockImage');
  function courtStatus(s,id){
    if(s.phase==='over'&&s.champ)return 'WINNER!';
    if(s.news.some(event=>event.kind==='knockout'&&s.elapsed-event.at<2))return 'KNOCKOUT!';
    if(id&&s.sounds.some(event=>event.kind==='swish'&&event.owner===id&&s.elapsed-event.at<.65))return 'BUCKET!';
    if(s.active.includes(id)){
      const p=s.players.find(q=>q.id===id);
      if(p?.stage==='power'&&p.dunk)return 'DUNK';
      if(p?.stage==='aim'||p?.stage==='power')return 'SHOOT';
      if(p?.stage==='rebound')return 'REBOUND';
    }
    return s.phase==='live'&&!s.active.includes(id)?'WAITING':'';
  }
  function drawPanel(c,image,x,scale,label,dim,color=signColor){
    if(!image.naturalWidth)return;
    c.save();
    c.translate(Math.round(x),0);
    c.scale(scale,scale);
    c.drawImage(image,0,0);
    if(dim)c.globalAlpha=.35;
    text(c,label,image.naturalWidth/2,38,'30px "Knockout Pixel", monospace',color);
    c.restore();
  }
  function drawSign(c,width,scale,label='KNOCKOUT!',dim=false){
    drawPanel(c,boardImage,(width-boardImage.naturalWidth*scale)/2,scale,label,dim);
  }
  function sideline(canvas,team,support=[],beat=-1){
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    const background=lobbyLayer(lobbyImage,team);
    c.clearRect(0,0,w,h);c.imageSmoothingEnabled=false;
    if(background)c.drawImage(background,0,0,w,h);
    updateFanSeats(w,support,7);
    for(let row=0;row<7;row++)drawFanRow(c,row,-1+row*12,beat);
    drawSign(c,w,1);
  }
  function rosterSprite(canvas,athlete,crowned=false){
    const loading=[bodyImage,hairImage].find(image=>!image.complete);
    if(loading){
      loading.addEventListener('load',()=>rosterSprite(canvas,athlete,crowned),{once:true});
      return;
    }
    const {team,number}=C.athletes[athlete];
    const c=canvas.getContext('2d'),feet=canvas.height-6;
    player(c,{athlete,team,number,x:18,y:feet,face:1,slot:0},false,false,0);
    if(crowned){
      const base=feet-standingHeight(athlete)+2;
      c.save();c.translate(18,base);
      poly(c,[[-10,-9],[-5,-6],[0,-12],[5,-6],[10,-9],[8,1],[-8,1]],'#472b28');
      poly(c,[[-8,-7],[-4,-4],[0,-10],[4,-4],[8,-7],[6,-1],[-6,-1]],'#ffc04f');
      box(c,-7,-2,14,2,'#ffe991');box(c,-1,-3,2,2,'#cb3e46');
      c.restore();
    }
  }
  return {hoopTop,draw,podium,rosterSprite,sideline,standingHeight,shotHeat};
})();

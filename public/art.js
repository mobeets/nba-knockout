'use strict';
const ArcadeArt=(()=>{
  const C=Court,canvas=document.querySelector('#court'),ctx=canvas.getContext('2d'),floor=document.createElement('canvas');
  floor.width=C.W;floor.height=C.H;const art=floor.getContext('2d');
  let seed=8027;function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  function box(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),w,h);}
  function line(c,x,y,u,v,col,width=1){c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();}
  function arc(c,x,y,r,start,end,col,width=1){c.beginPath();c.arc(x,y,r,start,end);c.strokeStyle=col;c.lineWidth=width;c.stroke();}
  function oval(c,x,y,rx,ry,col){c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);c.fillStyle=col;c.fill();}
  function poly(c,pts,col){c.fillStyle=col;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();}
  function rect(c,x,y,w,h,col,weight){c.strokeStyle=col;c.lineWidth=weight;c.strokeRect(x,y,w,h);}
  function text(c,str,x,y,style,fill,align='center'){c.font=style;c.fillStyle=fill;c.textAlign=align;c.fillText(str,x,y);}
  function crowd(){
    box(art,0,0,600,440,'#24243b');
    const jackets=['#665578','#da785f','#46a1a3','#d6aa63','#675db2','#98537f','#454c80'],faces=['#d9975f','#a36a50','#edb788','#915946'];
    for(let row=0;row<2;row++){
      box(art,0,6+row*9,600,2,'#524659');
      for(let x=row?5:-2;x<603;x+=9){
        const y=2+row*9+Math.floor(rnd()*2),j=jackets[Math.floor(rnd()*jackets.length)];
        box(art,x,y+3,7,4,j);box(art,x+1,y,4,4,faces[Math.floor(rnd()*faces.length)]);box(art,x+1,y,4,1,'#362b3b');
        if(rnd()<.2)box(art,x+6,y+1,2,3,j);
      }
    }
    box(art,0,20,600,4,'#10172d');box(art,0,24,600,2,'#8386a5');
  }
  function floorArt(team){
    seed=8027;
    const kit=C.teams[team],border=kit?.border,paint=kit?.color,trim=kit?.trim;
    crowd();
    const wood=['#d49a63','#d99e65','#dca770','#dca46a','#d49b69','#dfaa74','#d9a26b'];
    for(let row=0;row<39;row++){
      const y=26+row*10;let x=12-Math.floor(rnd()*77);
      while(x<587){const w=45+Math.floor(rnd()*52);const left=Math.max(12,x),right=Math.min(588,x+w);
        if(right>left){box(art,left,y,right-left,10,wood[Math.floor(rnd()*wood.length)]);box(art,left,y,right-left,1,'#c88d5c');box(art,left,y,1,10,'#bb8458');
          for(let n=0;n<2;n++)box(art,left+2+rnd()*Math.max(0,right-left-15),y+2+rnd()*6,Math.min(13,right-left),1,'#ffe4ac29');}
        x+=w;
      }
    }
    box(art,12,26,576,11,border??'#276079');box(art,12,37,12,368,border??'#21576d');box(art,576,37,12,368,border??'#21576d');box(art,12,405,576,18,border??'#24566d');
    box(art,0,423,600,17,'#23283c');
    rect(art,24,37,552,368,'#fff1cd',2);
    box(art,242,38,116,C.stripe-38,paint??'#358b92');for(let x=243;x<358;x+=13)box(art,x,39,1,184,kit?trim+'38':'#60a29c');
    rect(art,242,37,116,C.stripe-37,'#fff0c9',2);
    arc(art,300,C.stripe,58,0,Math.PI,'#fff0c9',2);art.setLineDash([5,6]);arc(art,300,C.stripe,58,Math.PI,Math.PI*2,trim??'#f8ebc7aa',2);art.setLineDash([]);
    for(const side of [-1,1])for(const y of [106,133,155,177])line(art,300+side*58,y,300+side*65,y,'#fff0c9',2);
    const three=C.threeLine;
    for(const x of [three.x-three.r,three.x+three.r])line(art,x,38,x,three.y,'#fff0c9',2);
    arc(art,three.x,three.y,three.r,0,Math.PI,'#fff0c9',2);
    arc(art,300,78,31,0,Math.PI,'#e3ebcb',2);
    // Original center-court basketball bolt, printed into the parquet.
    art.save();art.translate(300,405);art.beginPath();art.rect(-73,-73,146,73);art.clip();oval(art,0,0,52,52,paint??'#c08356');arc(art,0,0,52,0,Math.PI*2,'#fff0c9',2);
    poly(art,[[-11,-39],[10,-39],[1,-19],[18,-19],[-12,10],[-6,-9],[-22,-9]],trim??'#f6dfae');art.restore();
    text(art,team?team.toUpperCase()+'   •   HOME COURT':'R E C   A R C A D E',300,417,'bold 9px monospace','#efdfbf');
    for(const x of [15,539]){for(let i=0;i<5;i++)poly(art,[[x+i*9,429],[x+i*9+5,429],[x+i*9+1,435],[x+i*9-4,435]],paint??'#c87d50');}
    box(art,267,25,66,5,'#22374b');box(art,275,26,50,2,'#eb985e');
    // Basket support and its shadow on the floor.
    poly(art,[[291,30],[302,30],[312,79],[302,80]],'#183e544a');
    box(art,296,31,8,24,'#343947');box(art,298,31,3,21,'#74818c');
  }
  let paintedTeam;
  function hoop(){
    const x=C.hoop.x,y=C.hoop.y-22;
    box(ctx,x-28,y-12,56,5,'#293448');box(ctx,x-27,y-14,54,3,'#e4ebd4');box(ctx,x-14,y-12,28,3,'#d7aa8f');
    poly(ctx,[[x-10,y],[x-6,y+12],[x+6,y+12],[x+10,y]],'#ece9cf81');
    for(let i=-8;i<=8;i+=4){line(ctx,x+i,y+1,x+i*.45+2,y+11,'#f8efd6',1);line(ctx,x+i,y+1,x+i*.45-3,y+10,'#b7d4d0',1);}
    oval(ctx,x,y,12,6,'#873c32');oval(ctx,x,y-1,9,3.8,'#355866');ctx.beginPath();ctx.ellipse(x,y-1,11,5,0,0,Math.PI*2);ctx.strokeStyle='#ff843e';ctx.lineWidth=2.5;ctx.stroke();
  }
  function ball(c,x,y,r,ring){
    x=Math.round(x);y=Math.round(y);if(ring){c.beginPath();c.arc(x,y,r+2,0,Math.PI*2);c.strokeStyle=ring;c.lineWidth=2;c.stroke();}
    oval(c,x,y,r,r,'#4b2c30');oval(c,x,y-1,r-1,r-1,'#f78a36');
    line(c,x-r+1,y-1,x+r-1,y+1,'#7b432c',1.1);
    c.beginPath();c.moveTo(x-1,y-r+1);c.quadraticCurveTo(x+3,y,x-1,y+r-1);c.strokeStyle='#6e3b2e';c.lineWidth=1;c.stroke();
    box(c,x-r*.5,y-r*.6,2,1,'#ffd995');
  }
  // One sprite pixel per inch makes small differences visible on a phone.
  // Each haircut has a different top edge in the original pixel drawing.
  const hairTop={durant:43,doncic:44,wembanyama:47,tatum:47,jordan:43,flagg:44};
  function standingHeight(athlete){return 45+C.athletes[athlete].heightInches-80;}
  function bodyScale(athlete){return standingHeight(athlete)/hairTop[athlete];}
  function player(c,p,self,active,time){
    const x=Math.round(p.x),y=Math.round(p.y),jersey=C.teams[p.team].color,ink='#282335',{skin,shade,hair}=C.athletes[p.athlete];
    const phase=time*.013+p.slot,walk=p.moving?Math.sin(phase)*3:0;
    const ready=active&&['aim','power'].includes(p.stage),follow=active&&p.stage==='flight';
    oval(c,x+2,y+2,14,5,'#593e4d58');
    if(active||self){c.beginPath();c.ellipse(x,y+2,16,6,0,0,Math.PI*2);c.strokeStyle=self?'#fff6d6':jersey;c.lineWidth=self?2.5:1.5;c.stroke();}
    c.save();c.translate(x,y);c.scale(p.face<0?-1:1,bodyScale(p.athlete));
    function r(a,b,w,h,col){box(c,a,b,w,h,col);}
    // High-tops, split shorts and a wide-shouldered jersey.
    for(const s of [-1,1]){const leg=s<0?-7:1,dy=Math.round(s*walk);r(leg,-8+dy,6,8,ink);r(leg+1,-7+dy,4,5,skin);r(leg,-3+dy,6,3,'#eee4cb');r(leg-1,dy,9,3,ink);r(leg,dy,7,1,jersey);}
    r(-9,-14,18,7,ink);r(-8,-14,6,5,jersey);r(2,-14,6,5,jersey);
    r(-10,-25,20,13,ink);r(-8,-25,16,12,jersey);r(-8,-14,16,2,C.teams[p.team].trim);r(-6,-24,2,10,'#ffffff48');
    r(-12,-24,4,9,shade);r(-13,-19,5,5,skin);
    if(follow||ready){r(8,-25,5,5,shade);r(11,-27,5,6,skin);if(follow)r(12,-32,4,7,skin);}
    else{r(8,-24,5,8,shade);r(10,-19,5,5,skin);}
    r(-4,-28,8,5,shade);r(-3,-26,6,2,skin);
    // Oversized original heads, with different cuts and headbands.
    r(-8,-43,16,2,ink);r(-10,-41,20,12,ink);r(-7,-30,16,4,ink);
    r(-8,-40,16,11,skin);r(-6,-29,13,2,shade);r(8,-36,3,5,skin);r(-10,-35,3,5,shade);
    if(p.athlete==='jordan'){
      r(-8,-41,16,4,skin);r(-6,-42,10,1,shade);
    }else{
      r(-9,-43,17,5,hair);r(-10,-40,3,6,hair);
      if(p.athlete==='wembanyama'||p.athlete==='tatum'){
        r(-8,-46,13,4,hair);r(-5,-47,5,2,hair);r(4,-44,5,4,hair);
      }else if(p.athlete==='flagg'){
        r(-7,-44,12,4,hair);r(-9,-39,6,2,hair);r(3,-39,3,3,hair);
      }else if(p.athlete==='doncic'){
        r(-6,-44,14,3,hair);r(5,-42,4,5,hair);
      }
      if(['durant','tatum','doncic'].includes(p.athlete)){
        r(-6,-30,14,3,hair);r(-8,-33,3,4,hair);r(6,-32,2,3,hair);
      }
    }
    r(-3,-36,4,1,ink);r(5,-36,3,1,ink);r(-1,-35,2,2,ink);r(6,-35,2,2,ink);r(3,-33,3,2,shade);r(1,-29,5,1,ink);
    c.save();if(p.face<0)c.scale(-1,1);text(c,p.number,0,-16,'bold 8px monospace',C.teams[p.team].trim);c.restore();c.restore();
    if(ready)ball(c,x+(p.face<0?-1:1)*13,y-(p.first||p.stage==='power'?24*bodyScale(p.athlete):5+15*bodyScale(p.athlete)*Math.abs(Math.cos(Math.PI*(p.dribble||0)))),5,jersey);
  }
  function nameplates(figures,id,active){
    const occupied=[];
    for(const p of figures.filter(p=>p.id===id||active.includes(p.id))){
      const self=p.id===id,name=p.name+(self?' • YOU':'');
      ctx.font='bold 9px monospace';const w=ctx.measureText(name).width+8;
      const x=C.clamp(p.x,w/2+1,C.W-w/2-1),base=Math.max(12,p.y-standingHeight(p.athlete)-5);
      let y=base;
      for(const other of occupied){
        if(Math.abs(x-other.x)<(w+other.w)/2+2&&Math.abs(y-other.y)<14)
          y=other.y>=26?other.y-14:other.y+14;
      }
      occupied.push({x,y,w});
      if(y!==base)line(ctx,x,y+3,p.x,p.y-standingHeight(p.athlete),'#252436',1);
      box(ctx,x-w/2,y-9,w,12,self?'#202337':'#252436ed');box(ctx,x-w/2,y-9,2,12,C.teams[p.team].color);
      text(ctx,name,x,y,'bold 9px monospace',self?'#fff5cf':C.teams[p.team].color);
    }
  }
  function shotArrow(p,meter){
    const info=C.shotInfo(p),power=p.stage==='power';
    const angle=info.angle+(power?p.aim:meter)*info.aimSpread;
    const ux=Math.cos(angle),uy=Math.sin(angle),x=p.x,y=p.y-18*bodyScale(p.athlete);
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    let tip=Math.min(info.distance*.76,92),color='#fff1a2';
    if(power){
      const limitX=(ux>0?C.W-6-x:x-6)/Math.max(.001,Math.abs(ux));
      const limitY=(uy>0?C.H-6-y:y-6)/Math.max(.001,Math.abs(uy));
      const maxLength=Math.min(100,limitX,limitY),base=Math.min(12,maxLength*.2);
      const length=value=>base+value*(maxLength-base);
      tip=length(meter);
      const band=C.powerBand(p,p.aim);
      if(band){
        const lo=length(band[0]),hi=length(band[1]);
        line(ctx,lo,0,hi,0,'#202237',10);line(ctx,lo,0,hi,0,'#60edaa',7);
        if(meter>=band[0]&&meter<=band[1])color='#60edaa';
      }
    }else if(!C.powerBand(p,meter))ctx.setLineDash([4,4]);
    line(ctx,0,0,Math.max(0,tip-3),0,'#302f43',4);
    line(ctx,0,0,Math.max(0,tip-3),0,color,2);
    poly(ctx,[[tip,0],[tip-8,-5],[tip-8,5]],'#302f43');
    poly(ctx,[[tip,0],[tip-6,-3],[tip-6,3]],color);ctx.restore();
  }
  let poses=new Map(),ballPos=new Map(),lastTime=0,roundKey='';
  function draw(s,id,meter,now,destination){
    const dt=Math.min(.08,(now-lastTime)/1000||0);lastTime=now;const k=1-Math.exp(-32*dt);
    if(roundKey!==s.phase+s.round){poses.clear();ballPos.clear();roundKey=s.phase+s.round;}
    const team=s.courtTeam??null;
    if(team!==paintedTeam){floorArt(team);paintedTeam=team;}
    ctx.drawImage(floor,0,0);
    if(destination){
      const {x,y}=destination;
      oval(ctx,x,y,8,4,'#29263d');oval(ctx,x,y,6,2,'#f6df9b');oval(ctx,x,y,4,1,'#29263d');
    }
    const inPlay=['practice','live'].includes(s.phase);
    const players=s.players.filter(p=>p.stage!=='out'&&(s.phase!=='over'||p.id===s.champ));
    const me=s.players.find(p=>p.id===id);
    let figures=players.map(p=>{
      let a=poses.get(p.id);
      if(!a||a.turn!==p.turn||a.stage==='queue'&&p.stage!=='queue'||a.stage!=='queue'&&p.stage==='queue')a={x:p.x,y:p.y};
      const d=Math.hypot(p.x-a.x,p.y-a.y);a.x+=(p.x-a.x)*k;a.y+=(p.y-a.y)*k;
      a.turn=p.turn;a.stage=p.stage;poses.set(p.id,a);return {...p,x:a.x,y:a.y,moving:d>.7};
    });
    if(!players.length){figures=[{id:'demo',slot:0,athlete:'durant',team:'Rockets',number:'7',name:'',x:300,y:C.stripe,face:1,stage:'aim',first:true}];}
    const balls=s.balls.map(b=>{
      let a=ballPos.get(b.owner);if(!a)a={...b};else{for(const axis of ['x','y','z'])a[axis]+=(b[axis]-a[axis])*k;}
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
    nameplates(figures,id,s.active);
    if(!inPlay&&figures.length)ball(ctx,figures[0].x+13,figures[0].y-15,5);
    for(const b of balls){
      const owner=s.players.find(p=>p.id===b.owner),color=C.teams[owner.team].color;
      ball(ctx,b.x,b.y-b.z,5.5,color);
      if(balls.length>1){
        const x=b.x+10,y=b.y-b.z-3;
        box(ctx,x-7,y-8,14,10,'#202337');text(ctx,owner.number,x,y,'bold 8px monospace','#ffffff');
      }
      if(b.kind==='loose'&&b.owner===id){
        ctx.beginPath();ctx.ellipse(b.x,b.y+2,13,5,0,0,Math.PI*2);ctx.strokeStyle='#fff5cc';ctx.stroke();
      }
    }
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
    ball(c,15,-51,7);c.restore();
  }
  function sideline(canvas,team){
    const kit=C.teams[team];
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,mid=w/2;
    box(c,0,0,w,h,'#151b30');
    // The rafters and banks of lamps repeat out to the edges of the wide desktop view.
    for(let x=0;x<w;x+=40){
      line(c,x,0,x+20,15,'#3a4054',2);line(c,x+20,15,x+40,0,'#34394f',2);
      if(x%80===0){
        poly(c,[[x+8,9],[x+22,9],[x+60,75],[x-25,75]],'#ffebba0a');
        for(let i=0;i<4;i++)box(c,x+5+i*5,7,4,3,'#fff0bd');
      }
    }
    const jackets=['#714b69','#465479','#477879','#9b6559','#918057','#4b5273'];
    const skins=['#b88365','#9b6d58','#d3a17c','#835b50'];
    for(let row=0;row<5;row++){
      const y=23+row*12;
      box(c,0,y+7,w,5,row%2?'#424056':'#383d55');
      for(let i=-1;i<w/12;i++){
        const x=i*12+(row%2)*6,hash=Math.abs(Math.imul(i+11,73856093)^Math.imul(row+3,19349663))>>>0;
        // Leave gaps at the stairs so the crowd reads as banks of seats.
        if((x+row*2+24)%155<13)continue;
        const top=y-(hash%3),coat=jackets[(hash>>>6)%jackets.length];
        box(c,x,top+4,9,5,coat);box(c,x+2,top-1,5,6,skins[(hash>>>12)%skins.length]);
        box(c,x+2,top-2,5,2,'#302d3a');box(c,x+7,top+6,2,3,'#282b4055');
        if(hash%9===0)box(c,x-1,top+1,2,5,coat);
      }
    }
    // The hanging board has its own chunky, hand-lettered pixel alphabet.
    const boardX=mid-86;
    for(const x of [boardX+14,mid+71])box(c,x,0,2,11,'#788196');
    box(c,boardX-2,9,176,39,'#151a2a');box(c,boardX,8,172,36,'#52546b');
    box(c,boardX+2,10,168,32,'#101c32');box(c,boardX+4,12,164,1,kit?.color??'#6acdc4');
    box(c,boardX+4,39,164,1,kit?.color??'#ed8e4c');
    for(let x=boardX+5;x<boardX+166;x+=4)for(let y=15;y<38;y+=4)box(c,x,y,1,1,'#29384a');
    const glyphs={K:[17,18,20,24,20,18,17],N:[17,25,25,21,19,19,17],O:[14,17,17,17,17,17,14],
      C:[15,16,16,16,16,16,15],U:[17,17,17,17,17,17,14],T:[31,4,4,4,4,4,4],'!':[4,4,4,4,4,0,4]};
    Array.from('KNOCKOUT!').forEach((letter,i)=>{
      glyphs[letter].forEach((bits,row)=>{
        for(let col=0;col<5;col++)if(bits&(16>>col))
          box(c,mid-80+i*18+col*3+Math.floor((6-row)/3),16+row*3,3,3,row<4?'#ffe9a5':'#ffab58');
      });
    });
    // Low scorer’s table, folding seats and polished hardwood in front of the stands.
    box(c,0,81,w,12,kit?.border??'#273449');box(c,0,81,w,2,'#a0a1a1');
    for(let x=0;x<w;x+=64){box(c,x,84,2,8,'#151d31');box(c,x+7,85,40,1,'#52616f');}
    box(c,0,93,w,9,kit?.color??'#53797c');box(c,0,100,w,2,'#eddfba');
    const wood=['#c48857','#cd9360','#d49b68','#dca675','#e5af7a'];
    let y=102;
    for(let row=0;y<h;row++){
      const depth=4+row;box(c,0,y,w,depth,wood[Math.min(row,4)]);
      for(let x=(row*49)%88;x<w;x+=88){box(c,x,y,1,depth,'#92654770');box(c,x+8,y+2,21,1,'#f2c18c70');}
      y+=depth;
    }
    line(c,0,115,w,115,'#fae4b9',2);line(c,mid,115,mid,156,'#fae4b9',2);
    c.beginPath();c.ellipse(mid,115,62,20,0,0,Math.PI);c.strokeStyle='#fae4b9';c.lineWidth=2;c.stroke();
    for(const x of [50,122,452,524]){
      box(c,x+1,89,65,5,'#182738');box(c,x,88,66,3,'#9f684e');
      for(const leg of [x+5,x+59])box(c,leg,91,3,7,'#394456');
    }
  }
  function rosterSprite(canvas,athlete,crowned=false){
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
  return {draw,podium,rosterSprite,sideline,standingHeight};
})();

'use strict';
const Court=(()=>{
  const W=600,H=440,hoop={x:300,y:78},stripe=224;
  const bounds={left:26,right:574,top:45,bottom:397};
  // Feet and the bottom of a dribble stay inside the painted baselines (37 and 405).
  const playerTop=50;
  const hoopTop=hoop.y-22-31,ballRadius=7;
  const boardEdge=hoopTop+18;
  const boardContactY=boardEdge+ballRadius;
  // Opaque span of row 18 in the left 64 px frame.
  function onBoard(x){return x>=hoop.x-32+6-ballRadius&&x<=hoop.x-32+56+ballRadius;}
  const teams=Object.freeze({
    Rockets:{border:'#842c3b',color:'#e44254',trim:'#ffffff'},Spurs:{border:'#272b32',color:'#c4cdd4',trim:'#171923'},
    Lakers:{border:'#552583',color:'#ffca48',trim:'#562583'},Celtics:{border:'#18523d',color:'#259961',trim:'#ffffff'},
    Mavericks:{border:'#112e50',color:'#398bd0',trim:'#112743'},Bulls:{border:'#221f29',color:'#d83343',trim:'#171923'}
  });
  const athletes=Object.freeze({
    durant:{hairStyle:'short',beard:true,size:'medium',heightInches:83,name:'Kevin Durant',team:'Rockets',number:'7',skin:'#a36543',shade:'#76452e',hair:'#352923',
      base:{aimWindow:1.20,powerWindow:1.05,dunkPower:.90,speed:.85}},
    doncic:{hairStyle:'swept',beard:true,size:'small',heightInches:80,name:'Luka Dončić',team:'Lakers',number:'77',skin:'#edb496',shade:'#bd856c',hair:'#704d37',
      base:{aimWindow:1.05,powerWindow:1.25,dunkPower:.80,speed:.90}},
    wembanyama:{hairStyle:'tall',beard:false,size:'large',heightInches:88,name:'Victor Wembanyama',team:'Spurs',number:'1',skin:'#ba805d',shade:'#8a583e',hair:'#322b27',
      base:{aimWindow:.90,powerWindow:.95,dunkPower:1.25,speed:.90}},
    tatum:{hairStyle:'tall',beard:true,size:'small',heightInches:80,name:'Jayson Tatum',team:'Celtics',number:'0',skin:'#cf946f',shade:'#a16b50',hair:'#312823',
      base:{aimWindow:1.05,powerWindow:1.05,dunkPower:.90,speed:1.00}},
    jordan:{hairStyle:'bald',beard:false,size:'small',heightInches:78,name:'Michael Jordan',team:'Bulls',number:'23',skin:'#a8694b',shade:'#744533',hair:'#312823',
      base:{aimWindow:.95,powerWindow:.80,dunkPower:1.10,speed:1.15}},
    flagg:{hairStyle:'fringe',beard:false,size:'medium',heightInches:82,name:'Cooper Flagg',team:'Mavericks',number:'32',skin:'#edb59b',shade:'#bd8670',hair:'#503c34',
      base:{aimWindow:.90,powerWindow:.95,dunkPower:.95,speed:1.20}}
  });
  const athleteIds=Object.keys(athletes);
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const radians=.49, rim=10.5, dunkRadius=31;
  const threeLine={x:299.5,y:56.5,r:275,cornerWidth:246};
  // The painted corners run straight until they intersect the arc.
  function beyondThree(p){
    const dx=Math.abs(p.x-threeLine.x);
    return dx>threeLine.cornerWidth+1||Math.hypot(dx,Math.max(0,p.y-threeLine.y))>threeLine.r+1;
  }
  const defaultDifficulty='Standard';
  const powerWidths=Object.freeze({Rookie:4.5,Easy:3,Standard:2,Hard:1,Expert:.5});
  const upgradeLabels=Object.freeze({
    aimSpeed:'Aim speed',powerSpeed:'Power speed',aimWindow:'Wider aim window',
    powerWindow:'Wider shot power window',dunkPower:'Dunk power',speed:'Faster movement'
  });
  function canMove(p){return p.stage==='flight'||p.stage==='rebound'||(p.stage==='aim'&&!p.first);}
  function gain(p,stat){
    const base=athletes[p?.athlete]?.base[stat]??1;
    return base*(1+(p?.upgrades?.[stat]??0)*(stat==='speed'?.10:.15));
  }
  function shotInfo(p,difficulty=p.shotDifficulty??p.difficulty??defaultDifficulty){
    const distance=dist(p,hoop),effective=Math.max(29,distance);
    // Beyond the stripe, leave more of the power sweep available for long throws.
    const deep=Math.max(0,effective-150);
    // Dunks target mid-meter. Their band is independent of jump-shot distance and upgrades.
    const ideal=p.dunk ? .5 : .22+distance/900;
    const sensitivity=p.dunk
      ?rim/(.08*powerWidths[difficulty]*gain(p,'dunkPower'))
      :(86+1.43*(effective-.45*deep))/(powerWidths[difficulty]*gain(p,'powerWindow'));
    return {dunk:!!p.dunk,distance,effective,ideal,sensitivity,
      aimSpread:radians/gain(p,'aimWindow'),
      angle:Math.atan2(hoop.y-p.y,hoop.x-p.x)};
  }
  // For fixed aim, split the error at the hoop into lateral and radial components.
  // Omitting power previews the best chance reachable on the power meter.
  function powerSlice(info,aim){
    const angle=info.dunk?0:aim*info.aimSpread;
    return {
      center:info.ideal+info.effective*(Math.cos(angle)-1)/info.sensitivity,
      lateral:info.effective*Math.sin(angle)/rim
    };
  }
  function shotChance(info,aim,power){
    const {center,lateral}=powerSlice(info,aim);
    const radial=((power??clamp(center,0,1))-center)*info.sensitivity/rim;
    const error2=lateral*lateral+radial*radial;
    // Quartic super-Gaussian. These constants match the area of the old
    // unit disk for jump shots and the width of the old interval for dunks.
    return Math.exp(-(info.dunk ? .6749697893 : Math.PI/4)*error2*error2);
  }
  function trajectory(p,aim,power,difficulty,random=Math.random){
    const info=shotInfo(p,difficulty),{distance,effective,ideal,sensitivity,angle,aimSpread}=info;
    const made=random()<shotChance(info,aim,power);
    let x=hoop.x,y=hoop.y;
    if(!made){
      const offset=info.dunk?0:aim*aimSpread,radial=clamp((power-ideal)*sensitivity,-effective*.87,200);
      const along=(effective+radial)*Math.cos(offset)-effective,across=(effective+radial)*Math.sin(offset);
      const dx=along*Math.cos(angle)-across*Math.sin(angle),dy=along*Math.sin(angle)+across*Math.cos(angle);
      // A marginal miss catches the outside of the rim on the chosen side.
      const length=Math.hypot(dx,dy),scale=Math.max(1,(rim+2)/Math.max(length,1e-12));
      x+=dx*scale;y+=dy*scale;
    }
    return {x,y,made,duration:.50+Math.min(.54,distance/610),arc:28+Math.min(70,distance*.22)};
  }
  function flightPos(b,age=b.age){
    const t=clamp(age/b.duration,0,1);
    const startZ=b.dunk?24:13;
    return {x:b.sx+(b.tx-b.sx)*t,y:b.sy+(b.ty-b.sy)*t,z:startZ+(22-startZ)*t+4*b.arc*t*(1-t)};
  }
  function backboardTime(b){
    // Only long misses directed behind the rim can strike the board.
    if(b.made||b.dunk||b.ty>=b.sy||b.ty-22>boardContactY)return null;
    // Project the flight onto the artwork: screen y = ground y - height.
    // Solve for the first time the leading edge reaches sprite row 18.
    const startHeight=13,offset=b.sy-startHeight-boardContactY;
    if(offset<0)return null;
    const curvature=4*b.arc,slope=b.ty-b.sy-(22-startHeight)-curvature;
    const discriminant=slope*slope-4*curvature*offset;
    if(slope>=0||discriminant<0)return null;
    const t=2*offset/(-slope+Math.sqrt(discriminant));
    return t<=1&&onBoard(b.sx+(b.tx-b.sx)*t)?t*b.duration:null;
  }
  function queuePos(index){return {x:300+(index%2?19:-19),y:264+Math.floor(index/2)*33+(index%2)*9};}
  function sweepSpeed(p,meter){
    const steps=p?.upgrades?.[meter+'Speed']??0;
    return steps>=0?1+.15*steps:1/(1-.15*steps);
  }
  function aimValue(ms,p){return Math.sin(ms*.00285*sweepSpeed(p,'aim'));}
  function powerValue(ms,p){const t=(ms*.00068*sweepSpeed(p,'power'))%2;return t<1?t:2-t;}
  return {upgradeLabels,sweepSpeed,gain,canMove,defaultDifficulty,powerWidths,teams,athletes,athleteIds,W,H,hoop,stripe,bounds,playerTop,hoopTop,ballRadius,boardContactY,onBoard,clamp,dist,radians,rim,dunkRadius,threeLine,beyondThree,shotInfo,powerSlice,shotChance,trajectory,flightPos,backboardTime,queuePos,aimValue,powerValue};
})();
if(typeof module!=='undefined')module.exports=Court;

'use strict';
const C=require('./public/court');
function count(value){return Number.isSafeInteger(value)&&value>=0?value:0;}
function progress(saved){
  const upgrades={};
  for(const stat of Object.keys(C.upgradeLabels))upgrades[stat]=count(saved?.upgrades?.[stat]);
  for(const meter of ['aim','power']){
    const key=meter+'Speed',old=saved?.upgrades;
    upgrades[key]=Number.isSafeInteger(old?.[key])?old[key]:count(old?.[meter+'Fast'])-count(old?.[meter+'Time']);
  }
  return {points:count(saved?.points),upgrades};
}
function profile(p){
  return {id:p.id,epoch:p.epoch,revision:p.revision,name:p.name,difficulty:p.difficulty,athlete:p.athlete,showBars:p.showBars!==false,...progress(p)};
}
module.exports={progress,profile};

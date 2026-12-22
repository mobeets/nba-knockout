'use strict';
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const hour=60*60*1000;

class Leaderboard{
  constructor(file){
    this.file=file;
    this.scores=new Map();
    this.version=0;
    this.dirty=false;
    if(file){
      let rows;
      try{rows=JSON.parse(fs.readFileSync(file,'utf8'));}
      catch(error){if(error.code==='ENOENT')return;throw error;}
      if(!Array.isArray(rows))throw Error('Invalid leaderboard file.');
      for(const row of rows){
        if(typeof row?.name!=='string'||!row.name||!Number.isSafeInteger(row.wins)||row.wins<0)
          throw Error('Invalid leaderboard entry.');
        const legacy=row.lastPlayed===undefined;
        this.scores.set(row.name.toLowerCase(),{name:row.name,wins:row.wins,epoch:row.epoch??null,
          lastPlayed:legacy?Date.now():row.lastPlayed});
        if(legacy)this.dirty=true;
      }
      this.save();
    }
  }
  record(name,win=false){
    const key=name.toLowerCase();
    let row=this.scores.get(key);
    if(row&&!win)return row;
    if(!row){
      row={name,wins:0,epoch:randomUUID(),lastPlayed:Date.now()};
      this.scores.set(key,row);
    }
    if(win){row.wins++;row.lastPlayed=Date.now();}
    this.version++;this.dirty=true;this.save();return row;
  }
  forget(name){
    if(!this.scores.delete(name.toLowerCase()))return;
    this.version++;this.dirty=true;this.save();
  }
  played(name){
    this.record(name).lastPlayed=Date.now();this.dirty=true;
  }
  expire(onReset){
    const now=Date.now();
    for(const row of this.scores.values()){
      if(row.lastPlayed===null||now-row.lastPlayed<=hour)continue;
      row.lastPlayed=null;row.wins=0;row.epoch=randomUUID();
      onReset(row);
      this.version++;this.dirty=true;
    }
  }
  standings(){
    return [...this.scores.values()].map(({name,wins,epoch})=>({name,wins,epoch}))
      .sort((a,b)=>b.wins-a.wins||a.name.localeCompare(b.name));
  }
  save(){
    if(!this.file||!this.dirty)return;
    try{
      fs.writeFileSync(this.file+'.tmp',JSON.stringify([...this.scores.values()],null,2)+'\n');
      fs.renameSync(this.file+'.tmp',this.file);
      this.dirty=false;this.saveError=null;
    }catch(error){
      if(this.saveError!==error.message)console.error('Could not save wins. Will retry.',error.message);
      this.saveError=error.message;
    }
  }
}
module.exports=Leaderboard;

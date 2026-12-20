'use strict';
const fs=require('node:fs');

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
        this.scores.set(row.name.toLowerCase(),{name:row.name,wins:row.wins});
      }
    }
  }
  record(name,win=false){
    const key=name.toLowerCase(),previous=this.scores.get(key);
    if(previous&&!win)return;
    this.scores.set(key,{name:previous?.name??name,wins:(previous?.wins??0)+(win?1:0)});
    this.version++;
    this.dirty=true;
    this.save();
  }
  standings(){
    return [...this.scores.values()].sort((a,b)=>b.wins-a.wins||a.name.localeCompare(b.name));
  }
  save(){
    if(!this.file||!this.dirty)return;
    try{
      fs.writeFileSync(this.file+'.tmp',JSON.stringify(this.standings(),null,2)+'\n');
      fs.renameSync(this.file+'.tmp',this.file);
      this.dirty=false;this.saveError=null;
    }catch(error){
      if(this.saveError!==error.message)console.error('Could not save wins. Will retry.',error.message);
      this.saveError=error.message;
    }
  }
}
module.exports=Leaderboard;

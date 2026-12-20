'use strict';
// One-time handoff from a running host that predates browser saves.
const fs=require('node:fs'),path=require('node:path');
const {profile}=require('./progress');
const file=path.join(__dirname,'imported-progress.json');
async function capture(){
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),6000);
  try{
    const response=await fetch('http://127.0.0.1:'+(process.env.PORT||3220)+'/events',{signal:controller.signal});
    if(!response.ok)throw Error('Host returned '+response.status);
    const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
    let text='';
    while(true){
      const {value,done}=await reader.read();
      if(done)throw Error('No court state received.');
      text+=value;
      let end;
      while((end=text.indexOf('\n\n'))!==-1){
        const event=text.slice(0,end);text=text.slice(end+2);
        const data=event.split('\n').find(line=>line.startsWith('data:'));
        if(!data)continue;
        const state=JSON.parse(data.slice(5));
        if(!Array.isArray(state.players))continue;
        if(!state.players.length){console.log('No players are seated on the running host.');return;}
        let rows=[];
        try{rows=JSON.parse(fs.readFileSync(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
        const saved=new Map(rows.map(row=>[row.name.toLowerCase(),row]));
        for(const p of state.players)saved.set(p.name.toLowerCase(),profile(p));
        fs.writeFileSync(file+'.tmp',JSON.stringify([...saved.values()]),'utf8');
        fs.renameSync(file+'.tmp',file);
        console.log('Captured '+state.players.length+' seated player(s). Start this version and rejoin with the same names.');
        return;
      }
    }
  }finally{clearTimeout(timeout);controller.abort();}
}
capture().catch(e=>{console.error('Could not capture progress from the running host:',e.message);process.exitCode=1;});

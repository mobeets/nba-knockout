'use strict';
const courtSamples=new Map();
function loadCourtSample(ctx,kind){
  if(!courtSamples.has(kind)){
    const pending=fetch('/audio/'+kind+'.wav')
      .then(response=>{
        if(!response.ok)throw Error('Court sound unavailable');
        return response.arrayBuffer();
      })
      .then(bytes=>ctx.decodeAudioData(bytes))
      .catch(()=>{courtSamples.delete(kind);return null;});
    courtSamples.set(kind,pending);
  }
  return courtSamples.get(kind);
}
function preloadCourtSounds(ctx){
  for(const kind of ['bounce','bounce-medium','bounce-soft','swish'])loadCourtSample(ctx,kind);
}
function courtSound(ctx,output,kind,level,time=ctx.currentTime){
  if(kind==='bounce'||kind==='swish'){
    let clip=kind;
    if(kind==='bounce'&&level<.65)clip=level<.32?'bounce-soft':'bounce-medium';
    loadCourtSample(ctx,clip).then(buffer=>{
      if(!buffer||document.hidden||ctx.currentTime-time>.15)return;
      const sample=ctx.createBufferSource(),gain=ctx.createGain();
      sample.buffer=buffer;
      gain.gain.value=level*(kind==='bounce'?.58:.48);
      sample.connect(gain);gain.connect(output);
      sample.start(Math.max(time,ctx.currentTime));
    });
  }else if(kind==='clang')backboardClang(ctx,output,level,time);
}
function backboardClang(ctx,output,level,time){
  function envelope(source, peak, attack, duration, offset=0){
    const start=time+offset, gain=ctx.createGain();
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(peak*level,start+attack);
    gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    source.connect(gain);gain.connect(output);
  }
  function partial(from,to,peak,duration){
    const osc=ctx.createOscillator();
    osc.frequency.setValueAtTime(from,time);
    osc.frequency.exponentialRampToValueAtTime(to,time+duration);
    envelope(osc,peak,.003,duration);
    osc.start(time);osc.stop(time+duration);
  }
  function brush(from,to,q,peak,attack,duration,offset=0){
    const start=time+offset, buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate);
    const data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    const noise=ctx.createBufferSource(),band=ctx.createBiquadFilter();
    noise.buffer=buffer;band.type='bandpass';band.Q.value=q;
    band.frequency.setValueAtTime(from,start);
    band.frequency.exponentialRampToValueAtTime(to,start+duration);
    noise.connect(band);envelope(band,peak,attack,duration,offset);noise.start(start);
  }
  partial(318,313,.15,.33);partial(853,848,.10,.22);partial(1476,1460,.07,.16);
  brush(2300,920,.7,.22,.002,.05);
}

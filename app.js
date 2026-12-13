const $=s=>document.querySelector(s);
const KITS=["","","","A","B","C","D"];
let ac,master,bus,monoBus=[],mono=false,speed=1,noiseBuf,kit=3,bpm=100,rec=false,playing=false,smpMode=false,tr=0,step=0,cur=0,nextT=0,timer=null,pulse=0,stepStart=0,tk=[3,4,5,6],vols=[.9,.9,.9,.9],swing=0,keyOff=0,pickPad=0,tg=[],meloNow=false,melo=[false,false,false,false],rr={},baseSpeed=1,fxHeld=[0,1,2,3].map(()=>Array(16).fill(false)),curAuto=[[],[],[],[]],lastKey=['','','',''],vsel=null,curQ=0,chains=[],fxLatch=false;
const TC=['#d9a521','#c2185b','#2a63c4','#e0531f'];
const muted=[false,false,false,false];
let sScope='chop',snapOn=false,chipOp=null,cTime=null,compNode=null,xPm=1,exporting=false,pstep=null,pmode=false;
const PB=Array.from({length:16},()=>({t:[0,1,2,3].map(()=>Array.from({length:16},()=>[])),f:[0,1,2,3].map(()=>Array.from({length:16},()=>[])),v:Array(16).fill(null),x:[0,1,2,3].map(()=>Array(16).fill(null))}));
let pats=PB[0].t,pi=0,chain=[],ci=0,copyMode=false,linkMode=false;
const samples={};
const msg=t=>{$('#msg').textContent=t};

/* ---------- Audio ---------- */
function init(){
  if(ac){if(ac.state!=='running')ac.resume();return}
  ac=new(window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
  const comp=ac.createDynamicsCompressor();master=ac.createGain();master.gain.value=.85;
  chains=[0,1,2,3].map(()=>makeChain());
  tg=[0,1,2,3].map(q=>{const g=ac.createGain();g.gain.value=muted[q]?0:vols[q];g.connect(chains[q].inN);return g});bus=tg[0];
  master.connect(comp);compNode=comp;comp.connect(ac.destination);
  noiseBuf=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);
  const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
}
function env(g,t,a,dur,v=1){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(.001,t+dur)}
function osc(type,f1,f2,t,dur,v=1,cut){
  const pf=(fx.up?2:fx.dn?.5:1)*speed*xPm;f1*=pf;if(f2)f2*=pf;
  const o=ac.createOscillator(),g=ac.createGain();o.type=type;
  o.frequency.setValueAtTime(f1,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);
  env(g,t,.003,dur,v);let n=o;
  if(cut){const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=cut;o.connect(f);n=f}
  n.connect(g);g.connect(bus);o.start(t);o.stop(t+dur+.05)}
function noise(t,dur,ftype,freq,v=1,q=1){
  const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();
  s.buffer=noiseBuf;f.type=ftype;f.frequency.value=freq;f.Q.value=q;env(g,t,.002,dur,v);
  s.connect(f);f.connect(g);g.connect(bus);s.start(t,Math.random()*.5);s.stop(t+dur+.05)}
const hz=m=>440*Math.pow(2,(m-69)/12);
const PENTA=[0,3,5,7,10];
const MAJ=[0,2,4,5,7,9,11];
const note=(i,root)=>meloNow?root+MAJ[i%7]+12*Math.floor(i/7):root+12*Math.floor(i/5)+PENTA[i%5];
const DRUMS=[
 t=>osc('sine',160,45,t,.35,1.2),
 t=>osc('sine',110,35,t,.5,1.3),
 t=>{noise(t,.18,'bandpass',1800,.9);osc('triangle',220,140,t,.12,.6)},
 t=>{for(let k=0;k<3;k++)noise(t+k*.012,.05,'bandpass',1500,.8,2);noise(t+.036,.2,'bandpass',1500,.6,2)},
 t=>noise(t,.05,'highpass',7000,.7),
 t=>noise(t,.35,'highpass',6500,.6),
 t=>osc('sine',120,70,t,.3,1),
 t=>osc('sine',170,100,t,.25,1),
 t=>osc('sine',240,150,t,.2,1),
 t=>{osc('square',800,780,t,.04,.4);noise(t,.04,'bandpass',3000,.5)},
 t=>{osc('square',540,540,t,.25,.35,3000);osc('square',800,800,t,.25,.3,3000)},
 t=>noise(t,.09,'bandpass',5500,.8,3),
 t=>osc('sawtooth',1800,120,t,.25,.5,4000),
 t=>noise(t,.9,'highpass',4000,.6),
 t=>osc('sawtooth',55,50,t,.4,.9,400),
 t=>{const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=noiseBuf;f.type='bandpass';f.Q.value=6;f.frequency.setValueAtTime(300,t);f.frequency.exponentialRampToValueAtTime(6000,t+.4);env(g,t,.01,.45,.9);s.connect(f);f.connect(g);g.connect(bus);s.start(t);s.stop(t+.5)}
];
function synth(i,t){
  if(kit>=3)return playSlice(i,t);
  if(kit===0)return DRUMS[i](t);
  if(kit===1){const f=hz(note(i,24+keyOff));osc('sawtooth',f,f*.98,t,.5,.8,700);osc('sine',f,f,t,.5,.8)}
  else{const f=hz(note(i,60+keyOff));osc('triangle',f,f,t,.9,.5);osc('sine',f*2,f*2,t,.6,.25)}
}
function bindBank(){const bk=kit>=3?banks[kit-3]:{};clipVid=bk.vid||null;clipBuf=bk.buf||null;slices=bk.slices||[]}
function play(i,t,q,xp){
  init();t=t||ac.currentTime;if(q===undefined)q=tr;
  const sk=kit;kit=tk[q];bindBank();meloNow=melo[q];curQ=q;
  fx.rev=!!isOn(q,1);fx.loop=!!isOn(q,3);speed=baseSpeed*(isOn(q,2)?.5:1)*(isOn(q,0)?.3:1);
  const s=samples[kit+':'+i];
  if(mono){if(monoBus[q])monoBus[q].gain.setTargetAtTime(0,t,.008);const nb=ac.createGain();nb.connect(tg[q]);monoBus[q]=nb;bus=nb}
  else bus=tg[q];
  xPm=xp?Math.pow(2,Math.round(xp[0]*12)/12):1;
  if(xp&&xp[1]<.99){const ff=ac.createBiquadFilter();ff.type='lowpass';ff.frequency.value=80*Math.pow(100,xp[1]);ff.connect(bus);bus=ff}
  if(s)bufPlay(s,0,s.duration,t);
  else if(kit<3){const n=fx.stut?4:fx.loop?3:1,gap=fx.stut?stepDur()/2:stepDur();for(let k=0;k<n;k++)synth(i,t+k*gap)}
  else synth(i,t);
  kit=sk;bindBank();meloNow=false;xPm=1;fx.rev=false;fx.loop=false;speed=baseSpeed;
  if(q===tr){const delay=Math.max(0,(t-ac.currentTime)*1000);setTimeout(()=>{flash(i);pulse=1},delay)}
}

/* ---------- Pads ---------- */
const COLS=['#d9a521','#c2185b','#2a63c4','#e0531f'];
const SHAPES=[
 '<circle cx="20" cy="20" r="16" fill="currentColor"/>',
 '<circle cx="20" cy="20" r="13" fill="none" stroke="currentColor" stroke-width="7"/>',
 '<path d="M20 4 37 35H3z" fill="currentColor"/>',
 '<path d="M20 3 37 20 20 37 3 20z" fill="currentColor"/>',
 '<circle cx="9" cy="20" r="6" fill="currentColor"/><circle cx="21" cy="20" r="6" fill="currentColor"/><circle cx="33" cy="20" r="6" fill="currentColor"/>',
 '<path d="M5 34V20h6v14zM15 34V8h6v26zM25 34V14h6v20z" fill="currentColor"/>',
 '<path d="M3 28a17 17 0 0 1 34 0z" fill="currentColor"/>',
 '<path d="M16 4h8v12h12v8H24v12h-8V24H4v-8h12z" fill="currentColor"/>',
 '<path d="M3 20c6-10 11-10 17-6 6-4 11-4 17 6-6 11-11 11-17 11S9 31 3 20z" fill="currentColor"/>',
 '<rect x="5" y="13" width="30" height="22" rx="3" fill="currentColor"/><path d="M20 13V6M16 6h8" stroke="currentColor" stroke-width="3"/>',
 '<circle cx="13" cy="30" r="6" fill="currentColor"/><path d="M17 30V6l16 5" fill="none" stroke="currentColor" stroke-width="4"/>',
 '<path d="M2 20q6-16 12 0t12 0 12 0" fill="none" stroke="currentColor" stroke-width="5"/>',
 '<path d="M20 3l4.5 11 11.5.5-9 7.5 3 11.5L20 27l-10 6.5 3-11.5-9-7.5L15.5 14z" fill="currentColor"/>',
 '<path d="M2 20C9 8 31 8 38 20 31 32 9 32 2 20z" fill="currentColor"/><circle cx="20" cy="20" r="6" fill="#f6f1e6"/>',
 '<path d="M23 2 7 23h10l-3 15 19-24H22z" fill="currentColor"/>',
 '<circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="4 4"/><circle cx="20" cy="20" r="5" fill="currentColor"/>'
];
const grid=$('#grid');
for(let i=0;i<16;i++){
  const p=document.createElement('div');p.className='pad';p.id='p'+i;
  p.style.setProperty('--c',COLS[(i*3+(i>>2))%4]);
  p.innerHTML='<svg viewBox="0 0 40 40">'+SHAPES[i]+'</svg><small>'+(i+1)+'</small>';
  grid.appendChild(p);
  p.addEventListener('pointerdown',e=>{e.preventDefault();padDown(i)});
  p.addEventListener('pointerup',()=>padUp(i));
  p.addEventListener('pointerleave',()=>padUp(i));
  p.addEventListener('pointercancel',()=>padUp(i));
}
function flash(i){const p=$('#p'+i);p.classList.add('hit');setTimeout(()=>p.classList.remove('hit'),110)}
function refreshHas(){for(let i=0;i<16;i++)$('#p'+i).classList.toggle('has',!!samples[kit+':'+i]||(kit>=3&&!!clipVid))}

function padDown(i){
  init();pickPad=i;
  if(trimOn&&kit>=3&&clipVid){if(chipOp){doOp(i);return}sel=i;syncTrim()}
  if(smpMode){startSample(i);return}
  play(i);
  if(rec&&playing){
    let s=cur;if(ac.currentTime-stepStart>stepDur()/2)s=(cur+1)%16;
    const a=pats[tr][s];if(!a.includes(i))a.push(i);drawSteps()
  }
}
function padUp(i){if(smpMode)stopSample(i)}

/* ---------- Secuenciador ---------- */
const stepDur=()=>60/bpm/4;
const stepsEl=$('#steps');for(let i=0;i<16;i++)stepsEl.appendChild(document.createElement('i'));
function drawSteps(){
  [...stepsEl.children].forEach((e,i)=>{e.classList.toggle('f',pats[tr][i].length>0);e.classList.toggle('c',playing&&i===cur)});
  document.querySelectorAll('#stepgrid .sc').forEach((c,n)=>{
    const a=pats[tr][n],x=PB[pi].x[tr][n];
    c.textContent=a.length?a[0]+1:'';
    c.className='sc'+(a.length?' f':'')+(playing&&n===cur?' c':'')+(x?' p':'')+(pstep&&pstep[0]===tr&&pstep[1]===n?' sx':'');
  });
}
function sched(){
  while(nextT<ac.currentTime+.12){
    const s=step,t=nextT+((s%2)?swing*stepDur()*.5:0);
    for(let q=0;q<4;q++)pats[q][s].forEach(i=>play(i,t,q,PB[pi].x[q][s]));
    for(let q=0;q<4;q++)if(chains[q]&&isOn(q,5)){const f=chains[q].flt.frequency;f.cancelScheduledValues(t);f.setValueAtTime(5000,t);f.exponentialRampToValueAtTime(250,t+stepDur()*.9)}
    setTimeout(()=>{
      cur=s;stepStart=t;const P=PB[pi];
      for(let q=0;q<4;q++){
        if(rec)fxHeld[q].forEach((hh,k)=>{if(hh&&!P.f[q][s].includes(k))P.f[q][s].push(k)});
        curAuto[q]=P.f[q][s];fxApply(q);
      }
      if(rec&&vsel!==null)P.v[s]=vsel;
      else if(P.v[s]!==null&&P.v[s]!==vsel){vsel=P.v[s];showSel();paintVsel();paintVisual()}
      fxPaint();drawSteps();
    },Math.max(0,(t-ac.currentTime)*1000));
    nextT+=stepDur();step=(step+1)%16;if(step===0&&chain.length>1){ci=(ci+1)%chain.length;setPattern(chain[ci])}
  }
}
function start(){init();playing=true;step=0;if(chain.length>1){ci=0;setPattern(chain[0])}nextT=ac.currentTime+.05;timer=setInterval(sched,25);$('#play').classList.add('on');$('#play').textContent='STOP'}
function stop(){playing=false;clearInterval(timer);$('#play').classList.remove('on');$('#play').textContent='PLAY';curAuto=[[],[],[],[]];for(let q=0;q<4;q++)fxApply(q);fxPaint();drawSteps()}
$('#play').onclick=()=>playing?stop():start();
$('#rec').onclick=()=>{rec=!rec;$('#rec').classList.toggle('on',rec);if(rec&&!playing)start();msg(rec?'Grabando: tocá los pads al ritmo.':'Grabación apagada.')};
$('#clr').onclick=()=>{pats[tr]=Array.from({length:16},()=>[]);drawSteps();msg('Patrón '+(tr+1)+' borrado.')};
document.querySelectorAll('.tr button').forEach(b=>b.onclick=()=>selectTrack(+b.dataset.t));
$('#bpm').oninput=e=>{bpm=+e.target.value;$('#bpmv').textContent=bpm;metro()};
$('#kit').onclick=()=>{setKit(kit>=6?3:kit+1);if(!banks[kit-3].vid)msg('Banco '+KITS[kit]+' vacío: importá un video con ∿ (VIDEO '+KITS[kit]+').')};

/* ---------- Muestras con el micrófono ---------- */
let stream,mr,chunks=[];
$('#smp').onclick=async()=>{
  init();smpMode=!smpMode;$('#smp').classList.toggle('on',smpMode);
  if(smpMode){
    msg('Mantené apretado un pad y hablá o hacé un sonido.');
    if(!stream){try{stream=await navigator.mediaDevices.getUserMedia({audio:true})}
      catch(e){smpMode=false;$('#smp').classList.remove('on');msg('Sin permiso de micrófono. Activalo en los ajustes del sitio.')}}
  }else msg('Modo muestra apagado.');
};
function startSample(i){
  if(!stream||(mr&&mr.state==='recording'))return;
  chunks=[];mr=new MediaRecorder(stream);mr.ondataavailable=e=>chunks.push(e.data);
  mr.onstop=async()=>{
    try{const buf=await ac.decodeAudioData(await new Blob(chunks).arrayBuffer());
      samples[kit+':'+i]=buf;refreshHas();msg('Muestra guardada en el pad '+(i+1)+'.')}
    catch(e){msg('No se pudo grabar. Probá de nuevo.')}
  };
  mr.start();$('#p'+i).classList.add('recing');
}
function stopSample(i){$('#p'+i).classList.remove('recing');if(mr&&mr.state==='recording')mr.stop()}

/* ---------- Video con efecto de puntos ---------- */
const cv=$('#vid'),cx=cv.getContext('2d');
const W=36,H=48,src=document.createElement('canvas');src.width=W;src.height=H;
const sx=src.getContext('2d',{willReadFrequently:true});
let video=null,camOn=false;
$('#cam').onclick=async()=>{
  init();
  if(camOn){video.srcObject.getTracks().forEach(t=>t.stop());video=null;camOn=false;$('#cam').classList.remove('on');return}
  try{
    const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
    video=document.createElement('video');video.srcObject=s;video.muted=true;video.playsInline=true;await video.play();
    camOn=true;$('#cam').classList.add('on');
  }catch(e){msg('Sin permiso de cámara. Activalo en los ajustes del sitio.')}
};
function fit(){const r=cv.getBoundingClientRect(),d=devicePixelRatio||1;cv.width=r.width*d;cv.height=r.height*d}
addEventListener('resize',fit);
function frame(ms){
  if(!cv.width)fit();
  if(banks.some(b=>b.vid&&b.vid.style.visibility==='visible')){pulse*=.9;requestAnimationFrame(frame);return}
  const sv=video;
  if(sv&&sv.videoWidth){
    const vw=sv.videoWidth,vh=sv.videoHeight,k=Math.max(W/vw,H/vh);
    sx.drawImage(sv,(W-vw*k)/2,(H-vh*k)/2,vw*k,vh*k);
  }else{
    const t=ms/1000;sx.fillStyle='#000';sx.fillRect(0,0,W,H);
    for(let n=0;n<4;n++){
      const x=W/2+Math.sin(t*.7+n*1.7)*W*.35,y=H/2+Math.cos(t*.5+n*2.3)*H*.35;
      const g=sx.createRadialGradient(x,y,0,x,y,W*.45);g.addColorStop(0,'#fff');g.addColorStop(1,'#000');
      sx.globalCompositeOperation='lighter';sx.fillStyle=g;sx.fillRect(0,0,W,H);sx.globalCompositeOperation='source-over';
    }
  }
  const d=sx.getImageData(0,0,W,H).data,cw=cv.width/W,ch=cv.height/H,m=Math.min(cw,ch);
  cx.fillStyle='#1f2a6b';cx.fillRect(0,0,cv.width,cv.height);cx.fillStyle='#e8b72a';
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const o=(y*W+x)*4,l=(d[o]*.3+d[o+1]*.59+d[o+2]*.11)/255;
    const r=m*.62*Math.min(1,l*(1+pulse*.6));
    if(r>.6){cx.beginPath();cx.arc((x+.5)*cw,(y+.5)*ch,r,0,6.283);cx.fill()}
  }
  pulse*=.9;requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
/* ---------- Video importado ---------- */
let clipVid=null,clipBuf=null,sliceLen=1,clipTimer=null,slices=[],sel=0,trimOn=false;
const banks=[{},{},{},{}],bankLabels=['VIDEO A','VIDEO B','VIDEO C','VIDEO D'];let loadTo=0;
function showVid(){hideFlip();if(vsel!==null){showSel();return}banks.forEach(b=>{if(b.vid)b.vid.style.visibility='hidden'});if(kit>=3&&clipVid)clipVid.style.visibility='visible'}
function setKit(k){
  kit=k;tk[tr]=k;$('#kit').textContent='BANCO: '+KITS[k];
  const bk=k>=3?banks[k-3]:{};
  clipVid=bk.vid||null;clipBuf=bk.buf||null;slices=bk.slices||[];sliceLen=bk.sliceLen||1;
  if(k<3&&trimOn){trimOn=false;$('#trm').classList.remove('on')}
  if(clipVid){vS=0;vL=clipVid.duration;gS=0;gL=clipVid.duration}
  ['A','B','C','D'].forEach((L,n)=>$('#b'+L).classList.toggle('on',k===3+n));
  showVid();refreshHas();refreshIcons();syncTrim();
}
function bankTap(n){
  init();const bk=banks[n];
  if(bk.vid&&kit!==3+n){setKit(3+n);msg(bankLabels[n]+' activo. Tocalo otra vez para cambiar su video.');return}
  loadTo=n;msg(bk.vid?'Elegí otro video para reemplazar '+bankLabels[n]+'.':'Elegí un video para '+bankLabels[n]+'.');
  $('#file').click();
}
$('#bA').onclick=()=>bankTap(0);$('#bB').onclick=()=>bankTap(1);$('#bC').onclick=()=>bankTap(2);$('#bD').onclick=()=>bankTap(3);
$('#file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)loadBankFile(loadTo,f)};
async function loadBankFile(n,f,meta,quiet){
  const bk=banks[n];if(!quiet)msg('Cargando…');
  const v=document.createElement('video');v.className='cv';v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');
  v.preload='auto';v.src=URL.createObjectURL(f);$('#stage').appendChild(v);
  try{await new Promise((ok,no)=>{v.onloadeddata=ok;v.onerror=()=>no('err');setTimeout(()=>no('tiempo'),20000)})}
  catch(err){
    const c=v.error&&v.error.code;v.remove();
    msg(c===3||c===4?'Chrome no puede leer este archivo (suele ser H.265/HEVC, AV1 o video de 10 bits). Convertilo a MP4 con H.264 y audio AAC.':err==='tiempo'?'El archivo tardó demasiado en abrir. Probá con uno más corto o convertido a MP4 (H.264 + AAC).':'No se pudo abrir ese archivo.');
    return;
  }
  if(!isFinite(v.duration)){try{v.currentTime=1e7;await new Promise(r=>{v.ontimeupdate=r;setTimeout(r,2000)});v.currentTime=0}catch(_){}}
  try{await v.play();v.pause();v.currentTime=0}catch(err){}
  if(bk.vid)bk.vid.remove();
  const len=v.duration/16;
  Object.assign(bk,{vid:v,buf:null,sliceLen:len,slices:Array.from({length:16},(_,i)=>({st:i*len,len}))});
  let why='';
  if(f.size>250*1048576)why='el archivo es muy pesado para leer su audio (más de 250 MB)';
  else try{bk.buf=await ac.decodeAudioData(await f.arrayBuffer())}catch(err){why='su audio está en un formato que Chrome no puede decodificar'}
  v.muted=!!bk.buf;bk.file=f;bk.blobDirty=true;
  if(meta){bk.slices=meta.slices.map(z=>z&&{...z});bk.grid=meta.grid||undefined;bk.key=meta.key||undefined;bk.str=meta.str||1;bk.mode=meta.mode;bk.semi=meta.semi||0}
  else applySlices(bk,bk.buf?'tiempo':'igual');
  $('#b'+'ABCD'[n]).textContent=bankLabels[n]+' ✓';
  if(!quiet)setKit(3+n);
  if(!quiet)msg(bk.buf?bankLabels[n]+' listo: cortes automáticos en los golpes del audio. En la página CORTES podés editarlos.'
    :bankLabels[n]+' cargado, pero '+(why||'no tiene audio')+'. Suena el audio del propio video, sin efectos ni cortes automáticos.');
};
const fx={};
const revCache=new WeakMap();
function reversed(buf){
  let r=revCache.get(buf);
  if(!r){r=ac.createBuffer(buf.numberOfChannels,buf.length,buf.sampleRate);
    for(let c=0;c<buf.numberOfChannels;c++)r.getChannelData(c).set(buf.getChannelData(c).slice().reverse());
    revCache.set(buf,r)}
  return r;
}
function bufPlay(buf,st,len,t,pm=1){
  const rate=(fx.up?2:fx.dn?.5:1)*speed*pm*xPm,looping=fx.loop||fx.stut;
  let off=st;const b=ac.createBufferSource(),g=ac.createGain();
  if(fx.rev){buf=reversed(buf);off=Math.max(0,buf.duration-st-len)}
  b.buffer=buf;
  if(looping){const l=Math.max(.03,len*(fx.stut?.0625:.25));b.loop=true;b.loopStart=off;b.loopEnd=Math.min(buf.duration,off+l)}
  if(fx.scr)b.playbackRate.setValueCurveAtTime(new Float32Array([1.8,.3,1.6,.2,1.4,.5].map(x=>x*speed*pm)),t,len/(speed*pm));
  else b.playbackRate.setValueAtTime(rate,t);
  const dur=fx.scr?len/(speed*pm):len/rate;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+.005);
  g.gain.setValueAtTime(1,t+Math.max(.01,dur-.03));g.gain.linearRampToValueAtTime(0,t+dur);
  b.connect(g);g.connect(bus);
  if(looping)b.start(t,off);else b.start(t,off,len);
  b.stop(t+dur+.02);
}
const flipC=$('#flip'),fctx=flipC.getContext('2d'),FPS=15;let flip={on:false};
function hideFlip(){flipC.style.visibility='hidden';flip.on=false}
function startFlip(c,r){flip={on:true,c,t0:performance.now(),r};flipC.style.visibility='visible'}
function flipLoop(){
  if(flip.on){
    const c=flip.c,k=Math.floor((performance.now()-flip.t0)/1000*flip.r*FPS);
    if(k>=c.n)flip.on=false;
    else{let f=c.fr[k];for(let j=k;j>=0&&!f;j--)f=c.fr[j];
      if(f){if(flipC.width!==f.width||flipC.height!==f.height){flipC.width=f.width;flipC.height=f.height}fctx.drawImage(f,0,0)}}
  }
  requestAnimationFrame(flipLoop);
}
requestAnimationFrame(flipLoop);
/* los cortes cortos se guardan como cuadros la primera vez que suenan; después se muestran sin buscar en el video */
function cached(sl,key){const c=sl._fc;return !!c&&c.key===key&&(c.ok||(c.ok=c.fr.filter(Boolean).length>=c.n*.7))}
function capture(vid,sl,st,len){
  if(len>1.2||!vid.requestVideoFrameCallback||!vid.videoWidth)return;
  const key=st+':'+len,n=Math.max(1,Math.ceil(len*FPS));
  if(!sl._fc||sl._fc.key!==key)sl._fc={key,n,fr:new Array(n),ok:false};
  const c=sl._fc;if(c.ok)return;
  const sg=$('#stage'),W=240,H=Math.max(40,Math.round(W*sg.clientHeight/sg.clientWidth));
  const step=(now,meta)=>{
    const k=Math.floor((meta.mediaTime-st)*FPS);
    if(vid._cap===c&&k>=0&&k<n&&!c.fr[k]){
      const cc=document.createElement('canvas');cc.width=W;cc.height=H;
      const vw=vid.videoWidth,vh=vid.videoHeight,sc=Math.max(W/vw,H/vh);
      cc.getContext('2d').drawImage(vid,(W-vw*sc)/2,(H-vh*sc)/2,vw*sc,vh*sc);c.fr[k]=cc;
    }
    if(vid._cap===c&&meta.mediaTime<st+len&&!vid.paused)vid.requestVideoFrameCallback(step);
    else if(c.fr.filter(Boolean).length>=n*.7)c.ok=true;
  };
  vid._cap=c;vid.requestVideoFrameCallback(step);
}
function playSlice(i,t){
  if(!clipVid||!slices[i])return;
  let sl=slices[i],pm=1;
  if(meloNow){const r=meloPick(i);sl=r.sl;pm=r.pm}
  if(!sl)return;
  const vid=clipVid,{st,len}=sl,rate=Math.min(16,Math.max(.0625,(fx.up?2:fx.dn?.5:1)*speed*pm*xPm));
  const bkc=curBank(),fct=Math.max(.25,Math.min(4,(bkc&&bkc.str||1)*(sl.str||1))),bp=Math.pow(2,((bkc&&bkc.semi)||0)/12),F=Math.max(.25,Math.min(4,fct/bp));
  if(clipBuf){
    if(Math.abs(F-1)>.01){const key=st+':'+len+':'+F;if(sl._k!==key){sl._sb=stretchBuf(clipBuf,st,len,F);sl._k=key}bufPlay(sl._sb,0,sl._sb.duration,t,pm*bp)}
    else bufPlay(clipBuf,st,len,t,pm*bp);
  }
  const qq=curQ;
  setTimeout(()=>{
    const show=vsel===null||vsel===qq,rt=Math.min(16,Math.max(.0625,rate*fct));
    if(cached(sl,st+':'+len)){
      if(show){banks.forEach(b=>{if(b.vid)b.vid.style.visibility='hidden'});startFlip(sl._fc,rt)}
      return;
    }
    if(show){banks.forEach(b=>{if(b.vid)b.vid.style.visibility='hidden'});hideFlip();vid.style.visibility='visible'}
    clearTimeout(vid._t);vid.currentTime=st;vid.playbackRate=rt;vid.play().catch(()=>{});
    capture(vid,sl,st,len);
    vid._t=setTimeout(()=>vid.pause(),len*1000/rt);
  },Math.max(0,(t-ac.currentTime)*1000));
}

/* ---------- Efectos en vivo (mantener apretado) ---------- */
const FXMSG={loop:'BUCLE: repite el comienzo de cada sonido.',stut:'TARTA: repite un pedacito muy corto (tartamudeo).',rev:'REVERSA: toca al revés (muestras y video importado).',up:'OCT+: una octava más agudo.',dn:'OCT-: una octava más grave.',scr:'SCRATCH: acelera y frena como un disco (muestras y video importado).'};
document.querySelectorAll('#fx [data-f]').forEach(b=>{
  const k=b.dataset.f;
  b.addEventListener('pointerdown',e=>{
    e.preventDefault();init();fx[k]=!fx[k];
    if(fx[k]&&k==='up')fx.dn=false;if(fx[k]&&k==='dn')fx.up=false;
    document.querySelectorAll('#fx [data-f]').forEach(x=>x.classList.toggle('on',!!fx[x.dataset.f]));
    msg(fx[k]?FXMSG[k]+' Tocá otra vez para apagarlo.':'Efecto apagado.');
  });
});
$('#mono').onclick=()=>{mono=!mono;$('#mono').classList.toggle('on',mono);msg(mono?'MONO: cada pad corta el sonido anterior.':'MONO apagado: los sonidos se superponen.')};
$('#rate').oninput=e=>{baseSpeed=e.target.value/100;recalcSpeed();$('#ratev').textContent=baseSpeed.toFixed(2)+'x'};

/* ---------- Recorte de cada pad ---------- */
$('#trm').onclick=()=>{
  if(kit<3){const n=banks.findIndex(b=>b.vid);if(n<0){msg('Primero cargá un video (VIDEO A o VIDEO B).');return}setKit(3+n)}
  trimOn=!trimOn;$('#trm').classList.toggle('on',trimOn);$('#trimbox').hidden=!trimOn;
  syncTrim();
  msg(trimOn?'Tocá un pad, deslizá sobre la onda para mover su inicio y usá Largo para la duración.':'');
};
let vS=0,vL=1,gS=0,gL=1,tBank=0;
function syncTrim(){
  document.querySelectorAll('.pad').forEach((p,i)=>p.classList.toggle('sel',trimOn&&i===sel));
  if(!clipVid||!slices[sel]){$('#cutinfo').textContent=clipVid?'Pad '+(sel+1)+' vacío: tocá la onda para crear un corte aquí.':'Importá un video (∿) para editar sus cortes.';if(trimOn)drawWave();return}
  const q=slices[sel];
  $('#cutinfo').textContent='Corte '+(sel+1)+' · inicio '+q.st.toFixed(2)+' s · fin '+(q.st+q.len).toFixed(2)+' s · dura '+q.len.toFixed(2)+' s'+(q.lbl?' · '+LBL[q.lbl][0]:'');
  if(trimOn)drawWave();
}
function drawWave(){
  const c=$('#wave'),x=c.getContext('2d'),dp=devicePixelRatio||1;
  const w=c.width=Math.max(10,c.clientWidth*dp),h=c.height=Math.max(10,c.clientHeight*dp);
  x.fillStyle='#f6f1e6';x.fillRect(0,0,w,h);
  if(!clipVid||!slices.length)return;
  const X=t=>(t-vS)/vL*w;
  slices.forEach((z,n)=>{
    if(!z)return;const a=X(z.st),b=X(z.st+z.len);if(b<0||a>w)return;
    x.fillStyle=n===sel?'rgba(42,79,214,.28)':(n%2?'rgba(31,42,107,.05)':'rgba(31,42,107,.12)');x.fillRect(a,0,Math.max(1,b-a),h);
  });
  x.fillStyle='#1f2a6b';
  if(clipBuf){
    const d=clipBuf.getChannelData(0),sr=clipBuf.sampleRate;
    for(let i=0;i<w;i++){
      const s0=Math.floor((vS+i/w*vL)*sr),s1=Math.min(d.length,Math.floor((vS+(i+1)/w*vL)*sr)),sk=Math.max(1,Math.ceil((s1-s0)/24));
      let m=0;for(let k=s0;k<s1;k+=sk){const v=Math.abs(d[k]);if(v>m)m=v}
      const hh=Math.max(1,m*(h-24*dp)*.95);x.fillRect(i,24*dp+(h-24*dp-hh)/2,1,hh);
    }
  }else{x.font=(12*dp)+'px sans-serif';x.fillText('Sin audio legible: los cortes se ven solo como zonas.',8*dp,h/2)}
  const gb=curBank();
  if(gb&&gb.grid){const beat=60/gb.grid.bpm;let k=Math.ceil((vS-gb.grid.off)/beat);for(let t=gb.grid.off+k*beat;t<vS+vL;t+=beat,k++){x.fillStyle=k%4===0?'rgba(31,42,107,.55)':'rgba(31,42,107,.22)';x.fillRect(X(t),0,Math.max(1,dp),h)}}
  x.fillStyle='rgba(194,24,91,.55)';slices.forEach(z=>{if(z)x.fillRect(X(z.st),0,Math.max(1,dp),h)});
  if(cTime!==null){x.fillStyle='#1f2a6b';x.fillRect(X(cTime)-dp,0,2*dp,h)}
  const q=slices[sel];if(!q)return;
  [['I',X(q.st),'#d9a521'],['F',X(q.st+q.len),'#e0531f']].forEach(([l,px,col])=>drawHandle(x,px,col,l,dp,h));

}
/* editor de cortes: arrastrar inicio (I) y fin (F), pellizcar para zoom, arrastrar la onda para moverla */
const wv=$('#wave'),ptr=new Map();let pin=null;
const tAt=cx=>vS+(cx-wv.getBoundingClientRect().left)/wv.clientWidth*vL;
function clampView(){const D=clipVid.duration;vL=Math.max(.05,Math.min(D,vL));vS=Math.max(0,Math.min(D-vL,vS))}
function hitMarker(cx){
  const q=slices[sel];if(!q)return null;
  const r=wv.getBoundingClientRect(),k=r.width/vL,ds=Math.abs(cx-(r.left+(q.st-vS)*k)),de=Math.abs(cx-(r.left+(q.st+q.len-vS)*k));
  return Math.min(ds,de)>28?null:(ds<=de?'s':'e');
}
wv.addEventListener('pointerdown',e=>{
  if(!clipVid)return;
  try{wv.setPointerCapture(e.pointerId)}catch(_){}
  ptr.set(e.pointerId,{x:e.clientX,x0:e.clientX,m:hitMarker(e.clientX)||'p'});
  if(ptr.size===2){const ps=[...ptr.values()];ps.forEach(p=>{p.m='p'});pin={d:Math.abs(ps[0].x-ps[1].x)||1,vL:vL,t:tAt((ps[0].x+ps[1].x)/2)}}
});
wv.addEventListener('pointermove',e=>{
  const p=ptr.get(e.pointerId);if(!p||!clipVid)return;
  const D=clipVid.duration,q=slices[sel],dx=e.clientX-p.x;p.x=e.clientX;
  if(p.m==='s'){const en=q.st+q.len,ns=Math.max(0,Math.min(en-.03,snapT(tAt(e.clientX))));q.st=ns;q.len=en-ns;q.f0=undefined}
  else if(p.m==='e'){q.len=Math.max(.03,Math.min(D-q.st,snapT(tAt(e.clientX))-q.st));q.f0=undefined}
  else{
    const pans=[...ptr.values()].filter(z=>z.m==='p');
    if(pans.length>=2&&pin){
      const d=Math.abs(pans[0].x-pans[1].x)||1,mid=(pans[0].x+pans[1].x)/2,r=wv.getBoundingClientRect();
      vL=pin.vL*pin.d/d;vS=pin.t-(mid-r.left)/r.width*vL;
    }else vS-=dx/wv.clientWidth*vL;
    clampView();
  }
  syncTrim();
});
['pointerup','pointercancel'].forEach(ev=>wv.addEventListener(ev,e=>{
  const p=ptr.get(e.pointerId);ptr.delete(e.pointerId);pin=null;
  if(p&&(p.m==='s'||p.m==='e')&&clipBuf){const q=slices[sel];q.lbl=classify(clipBuf,q);refreshIcons();syncTrim()}
  if(ev==='pointerup'&&p&&p.m==='p'&&Math.abs(e.clientX-p.x0)<6&&ptr.size===0&&clipVid){
    const t=snapT(tAt(e.clientX)),D=clipVid.duration;
    if(!slices[sel]){
      const q=slices[sel]={st:Math.min(t,D-.1),len:Math.max(.05,Math.min(.5,D-t))};
      q.lbl=clipBuf?classify(clipBuf,q):undefined;refreshIcons();syncTrim();init();play(sel);return;
    }
    cTime=t;const n=slices.findIndex(z=>z&&t>=z.st&&t<z.st+z.len);
    if(n>=0){sel=n;syncTrim();init();play(sel)}else syncTrim();
  }
}));
$('#cFit').onclick=()=>{if(!clipVid||!slices[sel])return;const q=slices[sel];vL=q.len*1.6;vS=q.st-q.len*.3;clampView();syncTrim()};
$('#cAll').onclick=()=>{if(!clipVid)return;vS=0;vL=clipVid.duration;syncTrim()};

/* ---------- Pistas, pantallas, pasos y mezclador ---------- */
function selectTrack(q){
  tr=q;document.querySelectorAll('.tr button').forEach((x,n)=>x.classList.toggle('on',n===q));
  $('#app').style.setProperty('--tc',TC[q]);$('#stTr').textContent=q+1;fxPaint();paintVisual();paintVsel();$('#mel').classList.toggle('on',melo[q]);labelPads();
  setKit(tk[q]);drawSteps();
}
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('on',x===b));
  document.querySelectorAll('.view').forEach(v=>{v.hidden=v.id!==b.dataset.v});
  if(b.dataset.v==='vSteps')syncPick();
  if(b.dataset.v==='vPads'&&trimOn)syncTrim();
});
function syncPick(){drawSteps()}
const stg=$('#stepgrid');
for(let n=0;n<16;n++){const d=document.createElement('div');d.className='sc';d.dataset.s=n;stg.appendChild(d)}
let sd=null;
stg.addEventListener('pointerdown',e=>{
  const c=e.target.closest('.sc');if(!c)return;init();e.preventDefault();
  const n=+c.dataset.s,a=pats[tr][n];
  if(pmode){pstep=[tr,n];drawXY();drawSteps();return}
  sd={n,y:e.clientY,v0:a.length?a[0]:null,base:a.length?a[0]:pickPad,drag:false,id:e.pointerId};
  try{stg.setPointerCapture(e.pointerId)}catch(_){}
});
stg.addEventListener('pointermove',e=>{
  if(!sd||e.pointerId!==sd.id)return;const dy=sd.y-e.clientY;
  if(!sd.drag&&Math.abs(dy)>12)sd.drag=true;
  if(sd.drag){const v=((sd.base+Math.round(dy/22))%16+16)%16;pats[tr][sd.n]=[v];pickPad=v;drawSteps()}
});
['pointerup','pointercancel'].forEach(ev=>stg.addEventListener(ev,e=>{
  if(!sd||e.pointerId!==sd.id)return;const {n,drag,v0}=sd;sd=null;
  if(drag){init();play(pats[tr][n][0],undefined,tr,PB[pi].x[tr][n])}
  else if(v0===null){pats[tr][n]=[pickPad];init();play(pickPad,undefined,tr,PB[pi].x[tr][n])}
  else pats[tr][n]=[];
  drawSteps();
}));
$('#clrAll').onclick=()=>{for(let q=0;q<4;q++)pats[q]=Array.from({length:16},()=>[]);PB[pi].f=[0,1,2,3].map(()=>Array.from({length:16},()=>[]));PB[pi].v.fill(null);curAuto=[[],[],[],[]];lastKey=['','','',''];for(let q=0;q<4;q++)fxApply(q);fxPaint();PB[pi].x=[0,1,2,3].map(()=>Array(16).fill(null));pstep=null;drawSteps();msg('Todo borrado: notas, parámetros y efectos.')};
const pen=$('#pencils');
function paintPen(q){pen.children[q].firstChild.style.height=(vols[q]*100)+'%';pen.children[q].style.opacity=muted[q]?.4:1;if(tg[q])tg[q].gain.value=muted[q]?0:vols[q]}
for(let q=0;q<4;q++){
  const d=document.createElement('div');d.className='pen';d.style.setProperty('--tc',TC[q]);d.innerHTML='<i></i>';pen.appendChild(d);
  const set=e=>{const r=d.getBoundingClientRect();vols[q]=Math.max(0,Math.min(1,1-(e.clientY-r.top)/r.height));paintPen(q)};
  d.addEventListener('pointerdown',e=>{d.setPointerCapture(e.pointerId);d._d=1;set(e)});
  d.addEventListener('pointermove',e=>{if(d._d)set(e)});
  ['pointerup','pointercancel'].forEach(ev=>d.addEventListener(ev,()=>{d._d=0}));
  paintPen(q);
}
$('#swing').oninput=e=>{swing=e.target.value/100;$('#swingv').textContent=e.target.value};
$('#key').onchange=e=>{keyOff=+e.target.value;labelPads();msg('Tono: '+e.target.selectedOptions[0].textContent+' (afecta bajo, teclas y NOTAS).')};
/* ---------- Cortes automáticos y modo notas ---------- */
function detectSlices(buf,mode){
  const d=buf.getChannelData(0),sr=buf.sampleRate,hop=512,win=1024,nF=Math.floor((d.length-win)/hop),D=buf.duration;
  if(nF<8)return null;
  const e=new Float32Array(nF),flux=new Float32Array(nF);
  for(let f=0;f<nF;f++){let sum=0;const o=f*hop;for(let k=0;k<win;k+=2){const v=d[o+k];sum+=v*v}e[f]=Math.log(1e-5+Math.sqrt(sum/(win/2)))}
  let mean=0;for(let f=1;f<nF;f++){flux[f]=Math.max(0,e[f]-e[f-1]);mean+=flux[f]}
  mean/=nF;let v=0;for(let f=1;f<nF;f++)v+=(flux[f]-mean)**2;
  const thr=mean+Math.sqrt(v/nF),minGap=Math.round(.08*sr/hop),pk=[];
  for(let f=2;f<nF-2;f++)if(flux[f]>thr&&flux[f]>=flux[f-1]&&flux[f]>=flux[f+1]){
    const l=pk[pk.length-1];
    if(l&&f-l.f<minGap){if(flux[f]>l.s)pk[pk.length-1]={f,s:flux[f]}}else pk.push({f,s:flux[f]});
  }
  let pts=pk.sort((a,b)=>b.s-a.s).slice(0,16).map(x=>x.f*hop/sr).sort((a,b)=>a-b);
  if(!pts.length||pts[0]>.3)pts.unshift(0);
  pts.length=Math.min(pts.length,16);
  while(pts.length<16){let bi=0,bg=0;for(let k=0;k<pts.length;k++){const g=(pts[k+1]??D)-pts[k];if(g>bg){bg=g;bi=k}}pts.splice(bi+1,0,pts[bi]+bg/2)}
  const out=pts.map((st,k)=>{
    const len=Math.max(.05,Math.min((pts[k+1]??D)-st,4)),n=Math.min(Math.floor(.15*sr),Math.floor(len*sr));
    let z=0;const o=Math.floor(st*sr);for(let j=1;j<n;j++)if((d[o+j]>=0)!==(d[o+j-1]>=0))z++;
    return {st,len,z:z/Math.max(1,n)};
  });
  if(mode==='tipo')out.sort((a,b)=>a.z-b.z);
  return out.map(({st,len})=>({st,len}));
}
function applySlices(bk,mode){
  const D=bk.vid.duration;let sl=null;bk.mode=mode;
  if(mode!=='igual'&&bk.buf)sl=detectSlices(bk.buf,mode);
  if(!sl){bk.mode='igual';const len=D/16;sl=Array.from({length:16},(_,i)=>({st:i*len,len}))}
  if(bk.buf)sl.forEach(z=>{z.lbl=classify(bk.buf,z)});
  bk.slices=sl;
}
$('#auto').onclick=()=>{
  if(kit<3||!clipVid){msg('Elegí un banco de video primero (VIDEO A o VIDEO B).');return}
  const bk=banks[kit-3],M=['igual','tiempo','tipo'];
  applySlices(bk,M[(M.indexOf(bk.mode)+1)%3]);setKit(kit);
  msg('Cortes: '+{igual:'16 partes iguales.',tiempo:'según los golpes del audio, en orden.',tipo:'según los golpes, de grave a agudo.'}[bk.mode]);
};
function pitchOf(buf,st,len){
  const d=buf.getChannelData(0),sr=buf.sampleRate,s0=Math.floor((st+.02)*sr),N=2048;
  if(len<.06||s0+N+sr/70>d.length)return 0;
  let e0=0;for(let k=0;k<N;k++)e0+=d[s0+k]*d[s0+k];
  if(e0<1e-4*N)return 0;
  const minL=Math.floor(sr/1000),maxL=Math.floor(sr/70);let p1=0,p2=0,drop=false;
  for(let L=minL;L<=maxL;L++){
    let c=0;for(let k=0;k<N;k++)c+=d[s0+k]*d[s0+k+L];
    if(c<.3*e0)drop=true;
    if(drop&&p1>.5*e0&&p1>=p2&&p1>=c)return sr/(L-1);
    p2=p1;p1=c;
  }
  return 0;
}
function meloPick(i){
  const semi=MAJ[i%7]+12*Math.floor(i/7),target=60+keyOff+semi,c=[];
  slices.forEach((sl,n)=>{
    if(!sl)return;
    if(sl.f0===undefined)sl.f0=clipBuf?pitchOf(clipBuf,sl.st,sl.len):0;
    if(sl.f0>0){const m=69+12*Math.log2(sl.f0/440);c.push({n,m,d:Math.abs(target-m)})}
  });
  if(!c.length)return {sl:slices.find(Boolean),pm:Math.pow(2,semi/12)};
  const best=Math.min(...c.map(x=>x.d)),g=c.filter(x=>x.d<=best+.5);
  rr[i]=((rr[i]||0)+1)%g.length;const w=g[rr[i]];
  return {sl:slices[w.n],pm:Math.min(4,Math.max(.25,Math.pow(2,(target-w.m)/12)))};
}
const NOM=['DO','DO#','RE','RE#','MI','FA','FA#','SOL','SOL#','LA','LA#','SI'];
function labelPads(){
  const m=melo[tr];$('#grid').classList.toggle('melo',m);
  for(let i=0;i<16;i++)$('#p'+i).querySelector('small').textContent=m?NOM[(keyOff+MAJ[i%7])%12]+(i>=14?'″':i>=7?'′':''):i+1;
}
$('#mel').onclick=()=>{
  melo[tr]=!melo[tr];$('#mel').classList.toggle('on',melo[tr]);labelPads();
  msg(melo[tr]?'NOTAS: cada pad es una nota de la escala (el tono se elige en MEZCLA). Con video, usa los cortes que tienen altura.':'NOTAS apagado.');
};
/* ---------- 16 efectos POR PISTA (sonido + video) ---------- */
const DIST=0;
const CRUSH=Float32Array.from({length:256},(_,i)=>Math.round((i/127.5-1)*3)/3);
function makeChain(){
  const G=v=>{const g=ac.createGain();g.gain.value=v;return g},C={};
  C.inN=G(1);C.flt=ac.createBiquadFilter();C.flt.type='allpass';C.ws=ac.createWaveShaper();C.trg=G(1);const out=G(1);
  C.inN.connect(C.flt);C.flt.connect(C.ws);C.ws.connect(C.trg);C.trg.connect(out);out.connect(master);
  C.dl=ac.createDelay(1);C.fb=G(.5);C.dw=G(0);C.trg.connect(C.dl);C.dl.connect(C.fb);C.fb.connect(C.dl);C.dl.connect(C.dw);C.dw.connect(out);
  const L=Math.floor(ac.sampleRate*1.2),ir=ac.createBuffer(2,L,ac.sampleRate);
  for(let k=0;k<2;k++){const d=ir.getChannelData(k);for(let i=0;i<L;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/L,2.5)}
  C.cvl=ac.createConvolver();C.cvl.buffer=ir;C.rw=G(0);C.cvl.connect(C.rw);C.rw.connect(out);
  C.cd=ac.createDelay(.05);C.cd.delayTime.value=.02;C.cw=G(0);C.trg.connect(C.cd);C.cd.connect(C.cw);C.cw.connect(out);
  const lc=ac.createOscillator(),lcg=G(.006);lc.frequency.value=.6;lc.connect(lcg);lcg.connect(C.cd.delayTime);lc.start();
  C.lfo=ac.createOscillator();C.lfoG=G(0);C.lfo.connect(C.lfoG);C.lfoG.connect(C.trg.gain);C.lfo.start();
  C.lfo2=ac.createOscillator();C.lfo2.frequency.value=2;C.lfo2G=G(0);C.lfo2.connect(C.lfo2G);C.lfo2G.connect(C.flt.frequency);C.lfo2.start();
  return C;
}
const FXN=['STOP','REVERSA','MEDIA VEL.','REPETIR','PASA-BAJOS','ENVOLVENTE','PASA-ALTOS','CHOP','ANALÓGICO','DIGITAL','ESPECTRAL','TONOS','DELAY','SLAP','CONGELAR','PHASER'];
const FXV=['brightness(.5) saturate(.3)','hue-rotate(180deg)','sepia(.6) brightness(.8)','contrast(1.5) saturate(2)','blur(3px) saturate(.4)','brightness(1.4) contrast(1.6)','contrast(1.8) brightness(1.3)','','sepia(1) contrast(1.2)','contrast(2) grayscale(1)','hue-rotate(200deg) saturate(2.5)','blur(6px) brightness(1.2)','saturate(1.8) hue-rotate(60deg)','hue-rotate(160deg)','grayscale(1) contrast(1.4)',''];
const FXK={1:'v11',7:'v10',10:'v12',15:'v12'};
const SOFT=Float32Array.from({length:512},(_,i)=>Math.tanh((i/255.5-1)*2.2));
const isOn=(q,i)=>fxHeld[q][i]||curAuto[q].includes(i);
function recalcSpeed(){speed=baseSpeed}
const visQ=()=>vsel===null?tr:vsel;
function fxPaint(){document.querySelectorAll('.fxb').forEach((d,i)=>d.classList.toggle('on',!!isOn(tr,i)))}
function paintVisual(){
  const q=visQ(),st=$('#stage'),on=FXN.map((_,i)=>!!isOn(q,i));
  st.style.filter=on.map((o,i)=>o?FXV[i]:'').join(' ').trim();
  Object.entries(FXK).forEach(([i,k])=>st.classList.toggle(k,on[i]));
}
function fxApply(q){
  const on=fxHeld[q].map((_,i)=>!!isOn(q,i)),key=on.join();
  if(key===lastKey[q])return;lastKey[q]=key;
  if(q===visQ())paintVisual();
  const C=chains[q];if(!C||!ac)return;
  const t=ac.currentTime,f=C.flt.frequency;f.cancelScheduledValues(t);C.lfo2G.gain.setTargetAtTime(0,t,.02);C.lfo2.frequency.value=on[15]?.6:2;C.flt.Q.value=1;
  if(on[4]){C.flt.type='lowpass';f.setTargetAtTime(350,t,.02)}
  else if(on[6]){C.flt.type='highpass';f.setTargetAtTime(2000,t,.02)}
  else if(on[5]){C.flt.type='lowpass';f.setValueAtTime(5000,t)}
  else if(on[15]){C.flt.type='notch';C.flt.Q.value=2;f.setTargetAtTime(900,t,.02);C.lfo2G.gain.setTargetAtTime(700,t,.02)}
  else if(on[0]){C.flt.type='lowpass';f.setValueAtTime(6000,t);f.exponentialRampToValueAtTime(120,t+.7)}
  else if(on[8]){C.flt.type='lowpass';f.setTargetAtTime(5000,t,.02)}
  else{C.flt.type='allpass';f.setValueAtTime(1000,t)}
  const sh=on[13]||on[14];C.dl.delayTime.value=sh?.09:60/bpm*.75;C.fb.gain.value=on[14]?.985:on[13]?.15:.5;
  C.dw.gain.setTargetAtTime(on[12]||sh?(on[14]?1.2:.8):0,t,.02);
  C.rw.gain.setTargetAtTime(on[11]?1.6:0,t,.03);C.cw.gain.setTargetAtTime(on[11]?.5:0,t,.02);
  if(on[11]){if(!C.rv){C.trg.connect(C.cvl);C.rv=1}clearTimeout(C.rt)}
  else if(C.rv){clearTimeout(C.rt);C.rt=setTimeout(()=>{try{C.trg.disconnect(C.cvl)}catch(_){}C.rv=0},2500)}
  C.ws.curve=on[9]?CRUSH:on[8]?SOFT:null;
  C.lfo.type=on[7]?'square':'sine';C.lfo.frequency.value=on[7]?bpm/60*2:220;
  C.lfoG.gain.setTargetAtTime(on[7]?.5:on[10]?1:0,t,.01);C.trg.gain.setTargetAtTime(on[7]?.5:on[10]?0:1,t,.01);
  C.inN.gain.cancelScheduledValues(t);C.inN.gain.setTargetAtTime(on[0]?0:1,t,on[0]?.3:.02);
  if(on[14]&&!on[0])C.inN.gain.setTargetAtTime(0,t+.25,.05);
}
const fg=$('#fxgrid');
FXN.forEach((nm,i)=>{
  const d=document.createElement('div');d.className='fxb';d.style.setProperty('--c',COLS[(i*3+(i>>2))%4]);
  d.innerHTML='<svg viewBox="0 0 40 40">'+SHAPES[i]+'</svg><small>'+nm+'</small>';fg.appendChild(d);
  const set=v=>{const q=tr;fxHeld[q][i]=v;fxApply(q);fxPaint();if(v&&rec&&playing&&!PB[pi].f[q][cur].includes(i))PB[pi].f[q][cur].push(i)};
  d.addEventListener('pointerdown',e=>{e.preventDefault();init();set(fxLatch?!fxHeld[tr][i]:true)});
  ['pointerup','pointerleave','pointercancel'].forEach(ev=>d.addEventListener(ev,()=>{if(!fxLatch&&fxHeld[tr][i])set(false)}));
});
$('#fxl').onclick=()=>{
  fxLatch=!fxLatch;$('#fxl').classList.toggle('on',fxLatch);
  if(!fxLatch){fxHeld.forEach(a=>a.fill(false));for(let q=0;q<4;q++)fxApply(q);fxPaint()}
  msg(fxLatch?'FIJAR: tocá un efecto para prenderlo y otra vez para apagarlo (afecta a la pista elegida).':'Efectos de nuevo con el dedo apretado.');
};
$('#fxclr').onclick=()=>{PB[pi].f[tr]=Array.from({length:16},()=>[]);curAuto[tr]=[];lastKey[tr]='';fxApply(tr);fxPaint();msg('Efectos grabados de la pista '+(tr+1)+' borrados.')};
/* ---------- selector de video (qué pista se ve) ---------- */
function showSel(){
  if(vsel===null)return;hideFlip();const b=banks[tk[vsel]-3];
  banks.forEach(x=>{if(x.vid)x.vid.style.visibility='hidden'});if(b&&b.vid)b.vid.style.visibility='visible';
}
function paintVsel(){document.querySelectorAll('.vb').forEach(b=>{const q=+b.dataset.q;b.classList.toggle('on',vsel===q);b.innerHTML=(q+1)+'<small>banco '+KITS[tk[q]]+'</small>'})}
const vm=$('#vmix');let vdown=false;
function vPick(e){
  const el=document.elementFromPoint(e.clientX,e.clientY),b=el&&el.closest('.vb');if(!b)return;
  const q=+b.dataset.q;if(vsel===q)return;
  vsel=q;showSel();paintVsel();paintVisual();if(rec&&playing)PB[pi].v[cur]=q;
}
vm.addEventListener('pointerdown',e=>{init();vdown=true;try{vm.setPointerCapture(e.pointerId)}catch(_){}vPick(e)});
vm.addEventListener('pointermove',e=>{if(vdown)vPick(e)});
['pointerup','pointercancel'].forEach(ev=>vm.addEventListener(ev,()=>{vdown=false}));
$('#fxv').onclick=()=>{
  const v=$('#vmix').hidden;$('#vmix').hidden=!v;$('#fxgrid').hidden=v;$('#fxv').textContent=v?'EFECTOS':'VIDEO';
  if(v){paintVsel();msg('VIDEO: tocá o arrastrá sobre los bloques para elegir qué pista se ve. Con REC activo y reproduciendo, la elección queda grabada.')}else msg('');
};
$('#vclr').onclick=()=>{PB[pi].v.fill(null);vsel=null;paintVsel();showVid();paintVisual();msg('Selección de video borrada: se ve el video de la pista que suena.')};
/* ---------- Disposición como la original: páginas, patrones y menús ---------- */
const VIEWS={pads:'vPads',edit:'vSteps',fx:'vFx'};let lowerMode='pads';
function setLower(m){
  lowerMode=lowerMode===m?'pads':m;
  Object.entries(VIEWS).forEach(([k,id])=>{$('#'+id).hidden=k!==lowerMode});
  $('#bEdit').classList.toggle('on',lowerMode==='edit');$('#bFx').classList.toggle('on',lowerMode==='fx');
  if(lowerMode==='edit')syncPick();
}
$('#bEdit').onclick=()=>setLower('edit');$('#bFx').onclick=()=>setLower('fx');
const PG=['pgVideo','pgPat','pgMix','pgTempo','pgCuts','pgSample'];let page=0;
function goPage(n){
  page=Math.max(0,Math.min(PG.length-1,n));
  $('#strip').style.transform='translateX(-'+page*100+'%)';
  document.querySelectorAll('.dt').forEach((d,i)=>d.classList.toggle('on',i===page));
  trimOn=page===4;
  if((trimOn||page===5)&&kit<3){const b=banks.findIndex(x=>x.vid);if(b>=0)setKit(3+b);else msg('Para editar cortes, importá un video (botón ∿).')}
  syncTrim();if(page===5)sampleUI();
  if(page===3){tBank=Math.max(0,kit-3);toneUI()}
}
document.querySelectorAll('.dt').forEach((d,i)=>{d.onclick=()=>goPage(i)});
const wrap=$('#top'),strip=$('#strip');let sw=null;
function swDown(e){if(e.target.closest('[data-nosw]'))return;sw={x:e.clientX,y:e.clientY,drag:false,id:e.pointerId}}
function swMove(e){
  if(!sw||e.pointerId!==sw.id)return;const dx=e.clientX-sw.x,dy=e.clientY-sw.y;
  if(!sw.drag&&Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)*1.3){sw.drag=true;try{wrap.setPointerCapture(e.pointerId)}catch(_){}strip.style.transition='none'}
  if(sw.drag){const w=wrap.clientWidth;let o=dx;if((page===0&&dx>0)||(page===PG.length-1&&dx<0))o=dx*.3;strip.style.transform='translateX('+(-page*w+o)+'px)'}
}
function swUp(e){
  if(!sw||e.pointerId!==sw.id)return;const dx=e.clientX-sw.x,d=sw.drag;sw=null;strip.style.transition='';
  if(d){const w=wrap.clientWidth;goPage(page+(dx<-w*.18?1:dx>w*.18?-1:0))}
}
[wrap,$('#dots')].forEach(el=>{el.addEventListener('pointerdown',swDown);el.addEventListener('pointermove',swMove);el.addEventListener('pointerup',swUp);el.addEventListener('pointercancel',swUp)});
document.addEventListener('contextmenu',e=>e.preventDefault());
const SH={imp:'sImp',guide:'sGuide',set:'sSet',proj:'sProj'};
function openSheet(k){$('#sheet').hidden=false;Object.entries(SH).forEach(([n,id])=>{$('#'+id).hidden=n!==k})}
function closeSheet(){$('#sheet').hidden=true}
$('#bImp').onclick=()=>openSheet('imp');$('#bGuide').onclick=()=>openSheet('guide');$('#bSet').onclick=()=>openSheet('set');
$('#sx').onclick=closeSheet;$('#sheet').addEventListener('pointerdown',e=>{if(e.target.id==='sheet')closeSheet()});
['#bA','#bB','#bC','#bD','#cam','#smp'].forEach(id=>$(id).addEventListener('click',()=>setTimeout(closeSheet,0)));
/* patrones: 16 espacios, copiar y enlazar */
const pgr=$('#pgrid');
for(let i=0;i<16;i++){const c=document.createElement('div');c.className='pc';c.dataset.i=i;c.textContent=i+1;pgr.appendChild(c)}
function paintPatterns(){
  document.querySelectorAll('.pc').forEach((c,i)=>{
    c.classList.toggle('sel',i===pi);c.classList.toggle('has',PB[i].t.some(t=>t.some(a=>a.length)));
    c.dataset.o=chain.map((x,k)=>x===i?k+1:'').filter(Boolean).join(',');
  });
}
function setPattern(p){pi=p;pats=PB[p].t;curAuto=[[],[],[],[]];lastKey=['','','',''];for(let q=0;q<4;q++)fxApply(q);fxPaint();drawSteps();paintPatterns()}
pgr.addEventListener('pointerdown',e=>{
  const c=e.target.closest('.pc');if(!c)return;init();const i=+c.dataset.i;
  if(copyMode){
    if(i!==pi){PB[i]=JSON.parse(JSON.stringify(PB[pi]));msg('Patrón '+(pi+1)+' copiado al '+(i+1)+'.')}
    copyMode=false;$('#pCopy').classList.remove('on');paintPatterns();return;
  }
  if(linkMode){chain.push(i);paintPatterns();msg('Enlace: '+chain.map(x=>x+1).join(' - '));return}
  setPattern(i);msg('Patrón '+(i+1)+'.');
});
$('#pCopy').onclick=()=>{
  copyMode=!copyMode;linkMode=false;$('#pLink').classList.remove('on');$('#pCopy').classList.toggle('on',copyMode);
  msg(copyMode?'COPIAR: tocá el patrón de destino.':'');
};
$('#pLink').onclick=()=>{
  linkMode=!linkMode;copyMode=false;$('#pCopy').classList.remove('on');$('#pLink').classList.toggle('on',linkMode);
  if(linkMode){chain=[];paintPatterns();msg('ENLAZAR: tocá los patrones en el orden en que querés que suenen.')}
  else{if(chain.length<2)chain=[];ci=0;paintPatterns();
    msg(chain.length?'Cadena '+chain.map(x=>x+1).join('-')+': suena en ese orden al dar PLAY.':'Sin cadena: suena solo el patrón elegido.')}
};
$('#pClr').onclick=()=>{chain=[];linkMode=false;$('#pLink').classList.remove('on');paintPatterns();msg('Enlace quitado.')};
document.querySelectorAll('#mutes button').forEach(b=>{b.onclick=()=>{const q=+b.dataset.q;muted[q]=!muted[q];b.classList.toggle('on',muted[q]);paintPen(q)}});
/* ---------- Etiquetas de sonido (cada pad toma el ícono de su corte) ---------- */
const LBL={KICK:['BOMBO',0],SNARE:['CAJA',1],HIHAT:['HI-HAT',2],CYMBAL:['PLATILLO',3],CLAP:['PALMAS',4],TOM:['TOM',6],EXPLOSION:['EXPLOSIÓN',9],VOICE:['VOZ',8],INSTR:['INSTRUMENTO',10],BELL:['CAMPANA',12],ELEC:['ELECTRÓNICO',14],UNK:['SIN CLASE',7]};
function classify(buf,z){
  const d=buf.getChannelData(0),sr=buf.sampleRate,o=Math.floor(z.st*sr),n=Math.min(Math.floor(Math.min(z.len,.25)*sr),d.length-o);
  if(n<200)return 'UNK';
  let e=0,e2=0,zc=0;
  for(let k=0;k<n;k++){const v=d[o+k];e+=v*v;if(k>n/2)e2+=v*v;if(k&&(v>=0)!==(d[o+k-1]>=0))zc++}
  const rms=Math.sqrt(e/n),zcr=zc/n,decay=Math.sqrt(e2/(n/2))/(rms+1e-9),f0=pitchOf(buf,z.st,z.len);
  if(rms<.004)return 'UNK';
  if(f0>0){
    if(f0<110)return z.len<.5?'KICK':'EXPLOSION';
    if(f0<320)return z.len>.35?'VOICE':'TOM';
    return decay<.5?'BELL':(zcr<.05?'ELEC':'INSTR');
  }
  if(zcr<.05)return z.len<.5?'KICK':'EXPLOSION';
  if(zcr<.17)return z.len<.4?'SNARE':'EXPLOSION';
  if(zcr<.3)return z.len<.3?'CLAP':'SNARE';
  return z.len<.2?'HIHAT':'CYMBAL';
}
function refreshIcons(){
  for(let i=0;i<16;i++){
    const bank=kit>=3,z=bank&&clipVid&&slices[i],p=$('#p'+i);
    p.classList.toggle('empty',!!bank&&!z&&!samples[kit+':'+i]);
    p.querySelector('svg').innerHTML=z&&z.lbl?SHAPES[LBL[z.lbl][1]]:SHAPES[i];
  }
}
/* ---------- Tono y filtro por paso (cuadro XY) y borrado por tipo ---------- */
const xyc=$('#xy');
function drawXY(){
  const x=xyc.getContext('2d'),dp=devicePixelRatio||1,w=xyc.width=Math.max(10,xyc.clientWidth*dp),h=xyc.height=Math.max(10,xyc.clientHeight*dp);
  x.fillStyle='#f6f1e6';x.fillRect(0,0,w,h);x.fillStyle='rgba(31,42,107,.18)';x.fillRect(w/2-1,0,2,h);x.fillRect(0,h/2-1,w,2);
  x.fillStyle='#1f2a6b';x.font=(10*dp)+'px sans-serif';x.fillText('TONO −12',6*dp,12*dp);x.textAlign='right';x.fillText('+12',w-6*dp,12*dp);
  x.textAlign='left';x.fillText(pstep?'Paso '+(pstep[1]+1)+' · pista '+(pstep[0]+1):'Tocá un paso',6*dp,h-6*dp);
  const v=pstep&&PB[pi].x[pstep[0]][pstep[1]];
  if(v){x.fillStyle=TC[pstep[0]];x.beginPath();x.arc((v[0]+1)/2*w,(1-v[1])*h,11*dp,0,6.283);x.fill()}
}
function setXY(e){
  if(!pstep){msg('Tocá primero un paso de la grilla.');return}
  const r=xyc.getBoundingClientRect(),px=Math.max(-1,Math.min(1,(e.clientX-r.left)/r.width*2-1)),py=Math.max(0,Math.min(1,1-(e.clientY-r.top)/r.height));
  PB[pi].x[pstep[0]][pstep[1]]=[px,py];drawXY();drawSteps();
  const st=Math.round(px*12);msg('Paso '+(pstep[1]+1)+': tono '+(st>0?'+':'')+st+' · filtro '+Math.round(py*100)+'%');
}
xyc.addEventListener('pointerdown',e=>{xyc._d=1;try{xyc.setPointerCapture(e.pointerId)}catch(_){}setXY(e)});
xyc.addEventListener('pointermove',e=>{if(xyc._d)setXY(e)});
['pointerup','pointercancel'].forEach(ev=>xyc.addEventListener(ev,()=>{
  if(xyc._d&&pstep&&PB[pi].x[pstep[0]][pstep[1]]){init();play(pickPad,undefined,pstep[0],PB[pi].x[pstep[0]][pstep[1]])}xyc._d=0;
}));
$('#pm').onclick=()=>{
  pmode=!pmode;$('#pm').textContent=pmode?'PARÁM.':'NOTAS';xyc.hidden=!pmode;
  if(pmode)drawXY();msg(pmode?'PARÁM.: tocá un paso y movés el punto (izq/der = tono, arriba/abajo = filtro).':'NOTAS: tocá los pasos para poner o sacar el sonido elegido.');
};
$('#clrP').onclick=()=>{PB[pi].x[tr]=Array(16).fill(null);pstep=null;drawXY();drawSteps();msg('Parámetros de la pista '+(tr+1)+' borrados.')};
$('#clrF').onclick=()=>{PB[pi].f[tr]=Array.from({length:16},()=>[]);curAuto[tr]=[];lastKey[tr]='';fxApply(tr);fxPaint();msg('Efectos grabados de la pista '+(tr+1)+' borrados.')};
/* ---------- Exportar video ---------- */
function expFrame(x,W,H){
  x.filter='none';x.fillStyle='#1f2a6b';x.fillRect(0,0,W,H);
  const fl=flipC.style.visibility==='visible',v=fl?null:banks.map(b=>b.vid).find(v=>v&&v.style.visibility==='visible'),src=fl?flipC:v||cv,sw=fl?flipC.width:v?v.videoWidth:cv.width,sh=fl?flipC.height:v?v.videoHeight:cv.height;
  if(!sw)return;const k=Math.max(W/sw,H/sh);
  x.filter=$('#stage').style.filter||'none';x.drawImage(src,(W-sw*k)/2,(H-sh*k)/2,sw*k,sh*k);x.filter='none';
}
$('#bExp').onclick=()=>{
  init();if(!window.MediaRecorder){msg('Este navegador no puede exportar video.');return}
  closeSheet();if(exporting)return;
  const W=360,H=480,ec=document.createElement('canvas');ec.width=W;ec.height=H;const x=ec.getContext('2d');
  const dest=ac.createMediaStreamDestination();compNode.connect(dest);
  const stm=ec.captureStream(30);dest.stream.getAudioTracks().forEach(t=>stm.addTrack(t));
  const mt=['video/mp4;codecs=avc1','video/webm;codecs=vp9,opus','video/webm'].find(m=>MediaRecorder.isTypeSupported(m))||'';
  const rc=new MediaRecorder(stm,mt?{mimeType:mt,videoBitsPerSecond:2500000}:undefined),parts=[];
  rc.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
  const ms=(chain.length>1?chain.length:4)*16*stepDur()*1000+500;
  rc.onstop=()=>{
    compNode.disconnect(dest);exporting=false;const ext=mt.includes('mp4')?'mp4':'webm',a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(parts,{type:'video/'+ext}));a.download='pad-sampler.'+ext;document.body.appendChild(a);a.click();a.remove();
    msg('Listo: se descargó pad-sampler.'+ext+'.');
  };
  exporting=true;if(playing)stop();start();rc.start();
  (function loop(){if(!exporting)return;expFrame(x,W,H);requestAnimationFrame(loop)})();
  msg('Exportando… no cierres la app ('+Math.round(ms/1000)+' s).');
  setTimeout(()=>{stop();rc.stop()},ms);
};
/* ---------- Editar cortes: dividir, borrar, mover, copiar y cambiar entre pads ---------- */
const OPN={move:'MOVER',copy:'COPIAR',swap:'CAMBIAR'};
function setOp(o){
  chipOp=chipOp===o?null:o;
  document.querySelectorAll('.opb').forEach(b=>b.classList.toggle('on',b.dataset.op===chipOp));
  msg(chipOp?OPN[chipOp]+': tocá el pad de destino (el corte de origen es el elegido).':'');
}
document.querySelectorAll('.opb').forEach(b=>{b.onclick=()=>{if(clipVid)setOp(b.dataset.op);else msg('Primero importá un video.')}});
function doOp(i){
  const a=slices[sel],o=chipOp;setOp(o);
  if(!a||i===sel){msg('Elegí primero un pad que tenga un corte y tocá otro como destino.');return}
  const b=slices[i];
  if(o==='move'){slices[i]=a;slices[sel]=null}else if(o==='copy')slices[i]={...a};else{slices[i]=a;slices[sel]=b}
  sel=i;refreshIcons();syncTrim();msg(OPN[o]+': hecho.');
}
$('#cDel').onclick=()=>{
  if(!clipVid||!slices[sel])return;
  slices[sel]=null;refreshIcons();syncTrim();msg('Pad '+(sel+1)+' vacío. Tocá la onda para crear un corte nuevo en él.');
};
/* ---------- Análisis del sample: tempo, tono, grilla y stretch ---------- */
const curBank=()=>kit>=3?banks[kit-3]:null;
function snapT(t){
  const b=curBank();if(!snapOn||!b||!b.grid)return t;
  const beat=60/b.grid.bpm;return Math.max(0,Math.round((t-b.grid.off)/beat)*beat+b.grid.off);
}
function onsetEnv(buf){
  const d=buf.getChannelData(0),hop=512,win=1024,nF=Math.max(0,Math.floor((d.length-win)/hop)),fl=new Float32Array(nF);let pe=0;
  for(let f=0;f<nF;f++){let s=0;const o=f*hop;for(let k=0;k<win;k+=2){const v=d[o+k];s+=v*v}const e=Math.log(1e-5+Math.sqrt(s/(win/2)));fl[f]=f?Math.max(0,e-pe):0;pe=e}
  return {fl,fps:buf.sampleRate/hop};
}
function detectTempo(buf){
  const {fl,fps}=onsetEnv(buf),nF=fl.length;if(nF<200)return null;
  const lmin=Math.floor(fps*60/180),lmax=Math.ceil(fps*60/60),sc=new Float32Array(lmax+2);
  for(let L=lmin-1;L<=lmax+1;L++){let c=0;for(let f=L;f<nF;f++)c+=fl[f]*fl[f-L];sc[L]=c/(nF-L)}
  let bl=lmin,bv=-1;
  for(let L=lmin;L<=lmax;L++){const bp=60*fps/L,v=sc[L]*Math.exp(-.5*Math.pow(Math.log2(bp/110)/.9,2));if(v>bv){bv=v;bl=L}}
  const a=sc[bl-1],b=sc[bl],c2=sc[bl+1],den=a-2*b+c2,lag=bl+(den?.5*(a-c2)/den:0),bpm=60*fps/lag,per=60*fps/bpm;
  let bo=0,bs=-1;
  for(let o=0;o<per;o+=.5){let s=0;for(let t=o;t<nF;t+=per)s+=fl[Math.round(t)];if(s>bs){bs=s;bo=o}}
  return {bpm,off:bo/fps+768/buf.sampleRate};
}
const KP=[[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17]];
function detectKey(buf){
  const d=buf.getChannelData(0),sr=buf.sampleRate,N=8192;if(d.length<N*2)return null;
  const hn=Float32Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N)),ch=new Float64Array(12);
  const span=Math.min(d.length-N,sr*60),from=Math.floor((d.length-N-span)/2),hop=Math.floor(sr*.75);
  for(let p=from;p<from+span;p+=hop)for(let m=36;m<84;m++){
    const k=2*Math.cos(2*Math.PI*440*Math.pow(2,(m-69)/12)/sr);let s1=0,s2=0;
    for(let i=0;i<N;i++){const s0=d[p+i]*hn[i]+k*s1-s2;s2=s1;s1=s0}
    ch[m%12]+=Math.sqrt(Math.max(0,s1*s1+s2*s2-k*s1*s2));
  }
  let best=null;
  for(let mode=0;mode<2;mode++)for(let r=0;r<12;r++){
    let mx=0,my=0;for(let i=0;i<12;i++){mx+=ch[(r+i)%12];my+=KP[mode][i]}mx/=12;my/=12;
    let nu=0,dx=0,dy=0;for(let i=0;i<12;i++){const a=ch[(r+i)%12]-mx,b=KP[mode][i]-my;nu+=a*b;dx+=a*a;dy+=b*b}
    const score=nu/Math.sqrt(dx*dy+1e-12);if(!best||score>best.score)best={root:r,mode,score};
  }
  return best;
}
/* stretch: cambia la duración sin cambiar el tono (WSOLA); f>1 = más rápido */
function stretchBuf(buf,st,len,f){
  const sr=buf.sampleRate,d=buf.getChannelData(0),s0=Math.floor(st*sr),n=Math.min(Math.floor(len*sr),d.length-s0),outN=Math.max(1,Math.floor(n/f));
  const G=Math.floor(.05*sr)&~1,H=G/2,out=new Float32Array(outN+G),w=Float32Array.from({length:G},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/G)),sh=H*f,rg=Math.floor(.008*sr);
  let prev=0;
  for(let k=0,o=0;o<outN;k++,o+=H){
    let a=Math.floor(k*sh);
    if(k>0){let best=0,bv=-1e9;for(let dl=-rg;dl<=rg;dl+=4){const p=a+dl,r=prev+H;if(p<0||p+G>n||r+H>n)continue;let cc=0;for(let i=0;i<H;i+=4)cc+=d[s0+p+i]*d[s0+r+i];if(cc>bv){bv=cc;best=dl}}a+=best}
    a=Math.max(0,Math.min(n-G,a));prev=a;
    for(let i=0;i<G;i++)out[o+i]+=w[i]*d[s0+a+i];
  }
  const ab=ac.createBuffer(1,outN,sr);ab.copyToChannel(out.subarray(0,outN),0);return ab;
}
function drawHandle(x,px,col,l,dp,h){
  x.globalAlpha=.5;x.fillStyle=col;x.fillRect(px-1.5*dp,0,3*dp,h);x.globalAlpha=1;
  x.beginPath();x.arc(px,11*dp,10*dp,0,6.283);x.fill();
  x.fillStyle='#fff';x.font='bold '+(11*dp)+'px sans-serif';x.textAlign='center';x.fillText(l,px,15*dp);
}
function drawWave2(){
  const c=$('#wave2'),x=c.getContext('2d'),dp=devicePixelRatio||1,w=c.width=Math.max(10,c.clientWidth*dp),h=c.height=Math.max(10,c.clientHeight*dp),b=curBank();
  x.fillStyle='#f6f1e6';x.fillRect(0,0,w,h);
  if(!b||!b.buf){x.fillStyle='#1f2a6b';x.font=(12*dp)+'px sans-serif';x.fillText('Importá un video con audio y apretá ANALIZAR.',8*dp,h/2);return}
  const d=b.buf.getChannelData(0),sr=b.buf.sampleRate,X=t=>(t-gS)/gL*w;x.fillStyle='#1f2a6b';
  for(let i=0;i<w;i++){
    const s0=Math.floor((gS+i/w*gL)*sr),s1=Math.min(d.length,Math.floor((gS+(i+1)/w*gL)*sr)),sk=Math.max(1,Math.ceil((s1-s0)/20));
    let m=0;for(let k=s0;k<s1;k+=sk){const v=Math.abs(d[k]);if(v>m)m=v}
    const hh=Math.max(1,m*(h-24*dp)*.95);x.fillRect(i,24*dp+(h-24*dp-hh)/2,1,hh);
  }
  if(!b.grid)return;
  const beat=60/b.grid.bpm,off=b.grid.off;let k=Math.ceil((gS-off)/beat);
  for(let t=off+k*beat;t<gS+gL;t+=beat,k++){x.fillStyle=((k%4)+4)%4===0?'rgba(194,24,91,.9)':'rgba(194,24,91,.4)';x.fillRect(X(t),0,Math.max(1,dp),h)}
  [['A',X(off),'#d9a521'],['B',X(off+beat),'#e0531f']].forEach(([l,px,col])=>drawHandle(x,px,col,l,dp,h));

}
function sampleUI(){
  const b=curBank();drawWave2();
  const v=!b?1:sScope==='todo'?(b.str||1):((slices[sel]&&slices[sel].str)||1);
  $('#sStr').value=Math.round(v*100);$('#sStrV').textContent='×'+v.toFixed(2);fancyOne($('#sStr'));
  $('#anaInfo').textContent=b&&b.vid?(b.grid?'Tempo '+b.grid.bpm.toFixed(1)+' BPM · inicio '+b.grid.off.toFixed(2)+' s'+(b.key?' · Tono '+NOM[b.key.root]+(b.key.mode?' menor':' mayor'):''):'Apretá ANALIZAR, o tocá la onda para poner el punto A.'):'Importá un video y elegí su banco.';
}
/* grilla a mano: A = primer tiempo, B = segundo tiempo (pellizcá para zoom, arrastrá la onda para moverla) */
const w2=$('#wave2'),p2=new Map();let pin2=null;
const t2=cx=>gS+(cx-w2.getBoundingClientRect().left)/w2.clientWidth*gL;
function clamp2(){const D=curBank().vid.duration;gL=Math.max(.2,Math.min(D,gL));gS=Math.max(0,Math.min(D-gL,gS))}
function hit2(cx){
  const b=curBank();if(!b||!b.grid)return null;
  const r=w2.getBoundingClientRect(),k=r.width/gL,beat=60/b.grid.bpm,da=Math.abs(cx-(r.left+(b.grid.off-gS)*k)),db=Math.abs(cx-(r.left+(b.grid.off+beat-gS)*k));
  return Math.min(da,db)>28?null:(da<=db?'A':'B');
}
w2.addEventListener('pointerdown',e=>{
  const b=curBank();if(!b||!b.buf)return;
  try{w2.setPointerCapture(e.pointerId)}catch(_){}
  if(!b.grid){b.grid={bpm:100,off:Math.max(0,snapOns(b,t2(e.clientX)))};sampleUI();msg('Punto A puesto. Arrastrá B hasta el segundo tiempo.');return}
  p2.set(e.pointerId,{x:e.clientX,m:hit2(e.clientX)||'p'});
  if(p2.size===2){const ps=[...p2.values()];ps.forEach(p=>{p.m='p'});pin2={d:Math.abs(ps[0].x-ps[1].x)||1,gL:gL,t:t2((ps[0].x+ps[1].x)/2)}}
});
w2.addEventListener('pointermove',e=>{
  const p=p2.get(e.pointerId),b=curBank();if(!p||!b)return;const dx=e.clientX-p.x;p.x=e.clientX;
  if(p.m==='A')b.grid.off=Math.max(0,Math.min(b.vid.duration-.3,snapOns(b,t2(e.clientX))));
  else if(p.m==='B'){const t=snapOns(b,t2(e.clientX));b.grid.bpm=60/Math.max(.2,Math.min(2,t-b.grid.off))}
  else{
    const pans=[...p2.values()].filter(z=>z.m==='p');
    if(pans.length>=2&&pin2){const d=Math.abs(pans[0].x-pans[1].x)||1,mid=(pans[0].x+pans[1].x)/2,r=w2.getBoundingClientRect();gL=pin2.gL*pin2.d/d;gS=pin2.t-(mid-r.left)/r.width*gL}
    else gS-=dx/w2.clientWidth*gL;
    clamp2();
  }
  sampleUI();if(trimOn)drawWave();
});
['pointerup','pointercancel'].forEach(ev=>w2.addEventListener(ev,e=>{p2.delete(e.pointerId);pin2=null}));
$('#gFit').onclick=()=>{fitGrid();sampleUI()};
const zoom2=f=>{const b=curBank();if(!b||!b.vid)return;const mid=gS+gL/2;gL*=f;gS=mid-gL/2;clamp2();sampleUI()};
$('#gZm').onclick=()=>zoom2(2);$('#gZp').onclick=()=>zoom2(.5);
$('#gAll').onclick=()=>{const b=curBank();if(!b||!b.vid)return;gS=0;gL=b.vid.duration;sampleUI()};
function getOns(b){
  if(b._ons)return b._ons;
  const {fl,fps}=onsetEnv(b.buf),n=fl.length;let m=0,v=0;for(let i=0;i<n;i++)m+=fl[i];m/=n||1;for(let i=0;i<n;i++)v+=(fl[i]-m)**2;
  const thr=m+Math.sqrt(v/(n||1)),out=[];
  for(let i=2;i<n-2;i++)if(fl[i]>thr&&fl[i]>=fl[i-1]&&fl[i]>=fl[i+1])out.push((i*512+768)/b.buf.sampleRate);
  return b._ons=out;
}
function snapOns(b,t){let best=t,bd=.03;for(const x of getOns(b)){const d=Math.abs(x-t);if(d<bd){bd=d;best=x}}return best}
function fitGrid(){const b=curBank();if(!b||!b.grid)return;const beat=60/b.grid.bpm,D=b.vid.duration;gL=Math.min(D,beat*8);gS=Math.max(0,Math.min(D-gL,b.grid.off-beat*.5))}
$('#aGo').onclick=()=>{
  const b=curBank();if(!b||!b.buf){msg('Necesito un banco de video con audio legible (VIDEO A o B).');return}
  msg('Analizando…');
  setTimeout(()=>{
    const t=detectTempo(b.buf),k=detectKey(b.buf);if(t)b.grid={bpm:t.bpm,off:t.off};if(k)b.key=k;
    fitGrid();sampleUI();if(trimOn)drawWave();
    msg(t?'Tempo '+t.bpm.toFixed(1)+' BPM'+(k?', tono '+NOM[k.root]+(k.mode?' menor':' mayor'):'')+'. Si no coincide, ajustá la grilla.':'No pude detectar el tempo: el audio es muy corto o poco rítmico.');
  },40);
};
$('#gSnap').onclick=()=>{snapOn=!snapOn;$('#gSnap').classList.toggle('on',snapOn);msg(snapOn?'IMÁN: los extremos de los cortes se pegan a la grilla.':'IMÁN apagado.')};
$('#gChop').onclick=()=>{
  const b=curBank();if(!b||!b.grid||!b.vid){msg('Primero apretá ANALIZAR.');return}
  const beat=60/b.grid.bpm,D=b.vid.duration,sl=[];
  for(let k=0;k<16;k++){const st=b.grid.off+k*beat;sl.push(st<D-.05?{st,len:Math.min(beat,D-st)}:null)}
  if(b.buf)sl.forEach(z=>{if(z)z.lbl=classify(b.buf,z)});
  b.slices=sl;b.mode='grilla';setKit(kit);sampleUI();msg('Cortes en la grilla: un tiempo por pad.');
};
$('#gUse').onclick=()=>{
  const b=curBank();if(!b||!b.grid){msg('Primero apretá ANALIZAR.');return}
  bpm=Math.max(60,Math.min(180,Math.round(b.grid.bpm)));$('#bpm').value=bpm;$('#bpmv').textContent=bpm;metro();fancyOne($('#bpm'));msg('Tempo del proyecto: '+bpm+' BPM.');
};
$('#gKey').onclick=()=>{
  const b=curBank();if(!b||!b.key){msg('Primero apretá ANALIZAR.');return}
  keyOff=(b.key.mode?b.key.root+3:b.key.root)%12;$('#key').value=keyOff;labelPads();
  msg('Tono del proyecto: '+NOM[keyOff]+(b.key.mode?' (relativo mayor de '+NOM[b.key.root]+' menor)':' mayor')+'.');
};
$('#sStr').oninput=e=>{
  const v=e.target.value/100,b=curBank();if(!b)return;
  if(sScope==='todo')b.str=v;else if(slices[sel])slices[sel].str=v;
  $('#sStrV').textContent='×'+v.toFixed(2);
};
$('#sCh').onclick=()=>{sScope='chop';$('#sCh').classList.add('on');$('#sAll').classList.remove('on');sampleUI()};
$('#sAll').onclick=()=>{sScope='todo';$('#sAll').classList.add('on');$('#sCh').classList.remove('on');sampleUI()};
$('#sFit').onclick=()=>{
  const b=curBank();if(!b||!b.grid){msg('Primero apretá ANALIZAR.');return}
  b.str=Math.max(.5,Math.min(2,bpm/b.grid.bpm));sScope='todo';$('#sAll').classList.add('on');$('#sCh').classList.remove('on');sampleUI();
  msg('Stretch del sample ×'+b.str.toFixed(2)+' para que vaya a '+bpm+' BPM (el tono no cambia).');
};
/* ---------- Guardado de proyectos (se recupera solo al abrir la app) ---------- */
const mkPat=()=>({t:[0,1,2,3].map(()=>Array.from({length:16},()=>[])),f:[0,1,2,3].map(()=>Array.from({length:16},()=>[])),v:Array(16).fill(null),x:[0,1,2,3].map(()=>Array(16).fill(null))});
const DB=new Promise((ok,no)=>{
  if(!window.indexedDB)return no('sin IndexedDB');
  const r=indexedDB.open('padsampler',1);r.onupgradeneeded=()=>{r.result.createObjectStore('proj');r.result.createObjectStore('blob')};
  r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);
});
DB.catch(()=>{});
const tx=(st,mode,fn)=>DB.then(d=>new Promise((ok,no)=>{const t=d.transaction(st,mode),r=fn(t.objectStore(st));t.oncomplete=()=>ok(r&&r.result);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error)}));
const idbPut=(st,k,v)=>tx(st,'readwrite',o=>o.put(v,k)),idbGet=(st,k)=>tx(st,'readonly',o=>o.get(k)),idbDel=(st,k)=>tx(st,'readwrite',o=>o.delete(k)),idbKeys=st=>tx(st,'readonly',o=>o.getAllKeys());
let restoring=false,dirty=false,saving=false;
function snapshot(){
  return JSON.parse(JSON.stringify({v:1,bpm,swing,keyOff,baseSpeed,tk,vols,muted,melo,pi,chain,PB,
    banks:banks.map(b=>b.vid?{slices:b.slices,grid:b.grid||null,key:b.key||null,str:b.str||1,mode:b.mode||'igual',semi:b.semi||0}:null)},(k,v)=>k[0]==='_'?undefined:v));
}
async function saveProject(id,name){
  await idbPut('proj',id,{name,date:Date.now(),data:snapshot()});
  for(let n=0;n<4;n++){
    const b=banks[n],key=id+':'+n;
    if(!b.vid||!b.file)await idbDel('blob',key);
    else if(id!=='auto'||b.blobDirty){await idbPut('blob',key,b.file);if(id==='auto')b.blobDirty=false}
  }
}
async function restore(d,files,fromAuto){
  restoring=true;
  try{
    init();if(playing)stop();
    bpm=d.bpm||100;swing=d.swing||0;keyOff=d.keyOff||0;baseSpeed=d.baseSpeed||1;speed=baseSpeed;
    d.tk.forEach((v,q)=>{tk[q]=v});d.vols.forEach((v,q)=>{vols[q]=v});d.muted.forEach((v,q)=>{muted[q]=v});d.melo.forEach((v,q)=>{melo[q]=v});
    for(let i=0;i<16;i++)PB[i]=Object.assign(mkPat(),d.PB[i]||{});
    chain=d.chain||[];ci=0;vsel=null;pstep=null;
    banks.forEach((bk,n)=>{if(bk.vid)bk.vid.remove();Object.keys(bk).forEach(k=>{delete bk[k]});$('#b'+'ABCD'[n]).textContent=bankLabels[n]});
    for(let n=0;n<4;n++)if(files[n]&&d.banks[n])await loadBankFile(n,files[n],d.banks[n],true);
    if(fromAuto)banks.forEach(b=>{b.blobDirty=false});
    $('#bpm').value=bpm;$('#bpmv').textContent=bpm;$('#swing').value=Math.round(swing*100);$('#swingv').textContent=Math.round(swing*100);
    $('#key').value=keyOff;$('#rate').value=Math.round(baseSpeed*100);$('#ratev').textContent=baseSpeed.toFixed(2)+'x';fancyAll();metro();toneUI();
    for(let q=0;q<4;q++){paintPen(q);document.querySelectorAll('#mutes button')[q].classList.toggle('on',muted[q])}
    setPattern(d.pi||0);selectTrack(0);labelPads();paintPatterns();goPage(page);
  }finally{restoring=false}
}
async function loadProject(id){
  const r=await idbGet('proj',id);if(!r)return false;
  const files=[];for(let n=0;n<4;n++)files.push(await idbGet('blob',id+':'+n)||null);
  await restore(r.data,files,id==='auto');return true;
}
async function autosave(){
  if(saving||restoring||!dirty)return;dirty=false;saving=true;
  try{await saveProject('auto','Autoguardado')}catch(e){dirty=true}
  saving=false;
}
document.addEventListener('pointerup',()=>{dirty=true},true);
setInterval(autosave,4000);
document.addEventListener('visibilitychange',()=>{if(document.hidden){dirty=true;autosave()}});
$('#bProj').onclick=()=>{openSheet('proj');refreshProj()};
async function refreshProj(){
  const box=$('#pList');box.innerHTML='';
  try{
    const keys=(await idbKeys('proj')).filter(k=>k!=='auto');
    if(!keys.length){box.innerHTML='<span class="mini">Todavía no guardaste proyectos con nombre.</span>';return}
    for(const k of keys){
      const r=await idbGet('proj',k),row=document.createElement('div');row.className='row';
      row.innerHTML='<span class="mini" style="flex:1"></span><button data-a="o">ABRIR</button><button data-a="d">✕</button>';
      row.firstChild.textContent=r.name+' · '+new Date(r.date).toLocaleDateString('es');
      row.querySelector('[data-a=o]').onclick=async()=>{closeSheet();msg('Abriendo…');try{await loadProject(k);msg('Proyecto «'+r.name+'» abierto.')}catch(e){msg('No se pudo abrir el proyecto.')}};
      row.querySelector('[data-a=d]').onclick=async()=>{await idbDel('proj',k);for(let n=0;n<4;n++)await idbDel('blob',k+':'+n);refreshProj()};
      box.appendChild(row);
    }
  }catch(e){box.textContent='El guardado no está disponible en este navegador.'}
}
$('#pSave').onclick=async()=>{
  const name=($('#pName').value||'').trim()||'Proyecto';msg('Guardando…');
  try{await saveProject('n_'+name.toLowerCase(),name);msg('Guardado «'+name+'».');refreshProj()}catch(e){msg('No se pudo guardar (¿falta espacio?).')}
};
$('#pNew').onclick=async()=>{
  closeSheet();
  await restore({bpm:100,swing:0,keyOff:0,baseSpeed:1,tk:[3,4,5,6],vols:[.9,.9,.9,.9],muted:[false,false,false,false],melo:[false,false,false,false],pi:0,chain:[],PB:Array.from({length:16},mkPat),banks:[null,null,null,null]},[null,null,null,null]);
  msg('Proyecto nuevo.');
};
function fancyOne(el){const mn=+el.min,mx=+el.max;el.style.setProperty('--p',((el.value-mn)/(mx-mn)*100)+'%')}
function fancyAll(){document.querySelectorAll('input.fancy').forEach(fancyOne)}
document.addEventListener('input',e=>{if(e.target.classList&&e.target.classList.contains('fancy'))fancyOne(e.target)});
function metro(){$('#pend').style.animationDuration=(60/bpm)+'s'}
function toneUI(){
  const b=banks[tBank],v=(b&&b.semi)||0;
  document.querySelectorAll('.ch').forEach(x=>x.classList.toggle('on',+x.dataset.b===tBank));
  $('#semi').value=v;$('#semiv').textContent=(v>0?'+':'')+v+' st';fancyOne($('#semi'));
}
document.querySelectorAll('.ch').forEach(x=>{x.onclick=()=>{tBank=+x.dataset.b;toneUI()}});
$('#semi').oninput=e=>{const v=+e.target.value;banks[tBank].semi=v;$('#semiv').textContent=(v>0?'+':'')+v+' st';msg('Banco '+KITS[3+tBank]+': '+(v>0?'+':'')+v+' semitonos (la duración no cambia).')};
selectTrack(0);syncPick();goPage(0);paintPatterns();fancyAll();metro();toneUI();
(async()=>{
  try{if(await idbGet('proj','auto')){msg('Recuperando tu último proyecto…');await loadProject('auto');msg('Proyecto recuperado. Ajustes → PROYECTOS tiene "proyecto nuevo".')}}catch(e){restoring=false}
})();
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});

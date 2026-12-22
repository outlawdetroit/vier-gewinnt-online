"use strict";
const $=id=>document.getElementById(id);
const show=(id,on=true)=>$(id).hidden=!on;
const say=t=>$("notice").textContent=t;
const make=(tag,t="")=>{const el=document.createElement(tag);el.textContent=t;return el};
const icons=["🦊","🐯","🐼","🐙","🐸","🐧"];
const levels=[...$("level").options].map(o=>o.text);
const data={name:"Spieler 1",avatar:0,theme:"auto",paint:0,colors:0,sound:true,buzz:false,
  wins:0,loss:0,draw:0,streak:0,best:0,points:{},daily:"",expert:false,fast:false};
const defaults=JSON.stringify(data);
let accountData=null,profileKey="vg2",playingTag=null;
function readProfile(){
  try{Object.assign(data,JSON.parse(localStorage.getItem(profileKey)||"{}"))}catch{}
}
readProfile();
window.addEventListener("storage",e=>{
  if(e.key===profileKey){readProfile();style()}
});
function save(){
  try{localStorage.setItem(profileKey,JSON.stringify(data))}catch{say("Speichern auf diesem Gerät nicht möglich.")}
}
const profile=()=>accountData?icons[accountData.avatar]+" "+accountData.name:icons[data.avatar]+" "+data.name;
const day=()=>new Date().toISOString().slice(0,10);
const todayLevel=()=>1+Math.floor(Date.now()/86400000)%3;
const light=matchMedia("(prefers-color-scheme: light)");
function style(){
  const root=document.documentElement;
  root.dataset.theme=data.theme==="auto"?(light.matches?"light":"dark"):data.theme;
  root.style.setProperty("--board",["#295dde","#774dd4","#0b998d"][data.paint]);
  root.style.setProperty("--one",["#ff535f","#ff6bb2","#ff9234"][data.colors]);
  root.style.setProperty("--two",["#ffd14b","#55f3bf","#8de5ff"][data.colors]);
  $("welcome").textContent=profile();
  $("record").textContent=data.wins+" Siege · "+data.streak+" in Folge";
  window.paintAccount?.();
  $("goal").textContent=(data.daily===day()?"✓ Geschafft · ":"")+"Besiege den Bot auf "+levels[todayLevel()]+" · 20 s";
}
light.onchange=style;
style();
for(const n of "0000000200011200212101221"){
  const i=make("i");i.className="p"+n;$("mini").append(i);
}
let avatar;
function dialog(prefs){
  show("prefs",prefs);show("records",!prefs);
  $("panel").showModal();
}
$("settings").onclick=()=>{
  $("name").parentElement.hidden=!!accountData;
  show("avatars",!accountData);
  $("name").value=data.name;
  $("theme").value=data.theme;
  for(const key of ["sound","buzz"]) $(key).checked=data[key];
  for(const key of ["paint","colors"]){
    $(key).selectedIndex=data[key];
    [1,3].forEach((n,i)=>{
      const opt=$(key).options[i+1];
      opt.label=opt.text+(data.wins<n?" 🔒 "+n+" Siege":"");
      opt.disabled=data.wins<n;
    });
  }
  avatar=data.avatar;
  $("avatars").replaceChildren(...icons.map((icon,i)=>{
    const btn=make("button",icon);
    btn.setAttribute("aria-pressed",i===avatar);
    btn.onclick=()=>{
      avatar=i;
      [...$("avatars").children].forEach((b,j)=>b.setAttribute("aria-pressed",j===avatar));
    };
    return btn;
  }));
  dialog(true);
};
$("save").onclick=()=>{
  readProfile();
  data.name=$("name").value.trim()||"Spieler 1";
  data.avatar=avatar;data.theme=$("theme").value;
  for(const k of ["sound","buzz"]) data[k]=$(k).checked;
  for(const k of ["paint","colors"]) data[k]=$(k).selectedIndex;
  save();style();$("panel").close();
};
$("close").onclick=()=>$("panel").close();
$("stats").onclick=()=>{
  $("numbers").textContent="Auf diesem Gerät · "+data.wins+" Siege · "+data.draw+" Remis · "+data.loss+" Niederlagen\nBeste Siegesserie: "+data.best;
  $("badges").textContent=[[data.wins,"Erster Sieg · Violett und Pink & Mint"],[data.wins>=3,"Drei Siege · Türkis und Orange & Eis"],[data.best>=3,"Dreier-Serie"],[data.expert,"Extrem-Bot besiegt"],[data.fast,"Blitzsieg"],[data.daily,"Tagesaufgabe geschafft"]].map(([ok,t])=>(ok?"🏅 ":"🔒 ")+t).join("\n");
  const list=Object.entries(data.points).sort((a,b)=>b[1]-a[1]);
  $("ranking").replaceChildren(...list.map(([name,pts])=>make("li",(name==="@"?profile():name.slice(1))+" · "+pts+" P.")));
  if(!list.length) $("ranking").textContent="Spiele deine erste Runde!";
  dialog(false);
};
$("full").onclick=async()=>{
  try{
    if(document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{say("Vollbild hier nicht verfügbar. Auf dem iPhone über „Zum Home-Bildschirm“ öffnen.")}
};
let audio;
document.addEventListener("click",()=>{
  if(!data.sound||!window.AudioContext) return;
  audio??=new AudioContext();
  if(audio.state==="suspended") audio.resume().catch(()=>{});
},{capture:true});
function effects(won){
  if(data.buzz) navigator.vibrate?.(won?[40,50,80]:18);
  if(!audio||!data.sound) return;
  (won?[440,554,659]:[250]).forEach((freq,i)=>{
    const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime+i*.1;
    o.frequency.value=freq;v.gain.setValueAtTime(.09,t);v.gain.exponentialRampToValueAtTime(.001,t+.15);
    o.connect(v).connect(audio.destination);o.start(t);o.stop(t+.16);
  });
}
let mode="",game=null,side=1,active=false,botTimer,deadline=0,recorded="",dailyDate="";
function screen(id){
  for(const part of ["home","setup","play"]) show(part,id===part);
  show("back",id!=="home");
  $("back").textContent=id==="play"?"Spiel verlassen":"Zurück";
  say("");window.scrollTo(0,0);
}
function setup(kind){
  mode=kind;screen("setup");
  $("modeTitle").textContent={bot:"Gegen Bot",local:"Zu zweit",private:"Privater Raum"}[kind];
  show("second",kind==="local");show("difficulty",kind==="bot");show("joinBox",kind==="private");
  $("start").textContent=kind==="private"?"Raum erstellen":"Spiel starten";
}
for(const id of ["bot","local","private"]) $(id).onclick=()=>setup(id);
$("start").onclick=()=>{
  if(mode==="private") return online("host");
  begin(mode==="bot"?"🤖 "+$("level").value:$("other").value.trim()||"Spieler 2");
};
$("daily").onclick=()=>{mode="daily";dailyDate=day();begin("🤖 "+levels[todayLevel()])};
$("back").onclick=()=>{
  if(game&&active&&game.result===null&&game.last>=0&&side!==0&&!confirm("Laufende Runde verlassen?")) return;
  stopOnline();clearTimeout(botTimer);game=null;active=false;side=1;mode="";
  history.replaceState(null,"",location.pathname);style();screen("home");
};
const isBot=()=>mode==="bot"||mode==="daily";
const net=()=>mode==="private"||mode==="random";
function begin(other){
  const daily=mode==="daily",quick=mode==="random";
  playingTag=net()?session.myTag:accountData?.tag;
  side=1;active=true;
  game={names:[profile(),other],target:daily||quick?1:+$("series").value,
    time:daily||quick?20:+$("limit").value,level:daily?todayLevel():$("level").selectedIndex,
    score:[0,0],draw:0,starter:2,round:0,id:crypto.randomUUID()};
  screen("play");round();
}
function round(){
  if(!active||side!==1) return;
  if(game.score.includes(game.target)){game.score=[0,0];game.draw=0}
  game.starter=3-game.starter;
  Object.assign(game,{b:Array(42).fill(0),last:-1,result:null,turn:game.starter,round:game.round+1,timeout:false});
  advance();
}
function record(){
  const g=game,key=g.id+"/"+g.round;
  if(!side||mode==="local"||recorded===key) return;
  recorded=key;
  if(playingTag!==accountData?.tag) return;
  if(playingTag) window.reportGame?.(g,mode,side,session?.otherTag);
  readProfile();
  if(data.lastRound===key) return;
  data.lastRound=key;
  const won=g.result===side;
  if(won){
    data.wins++;data.streak++;data.best=Math.max(data.best,data.streak);
    if(isBot()&&g.level===3) data.expert=true;
    if(g.time) data.fast=true;
    if(mode==="daily") data.daily=dailyDate;
  }else{
    data.streak=0;
    if(g.result) data.loss++;else data.draw++;
  }
  const opponent="#"+g.names[2-side];
  for(const [key,points] of [["@",won?3:g.result?0:1],[opponent,won?0:g.result?3:1]])
    data.points[key]=(data.points[key]||0)+points;
  save();style();
}
function finish(result,timeout=false){
  game.result=result;game.timeout=timeout;
  if(result) game.score[result-1]++;else game.draw++;
}
function move(c){
  if(!active||side!==1||game.result!==null) return;
  if(game.time&&Date.now()>=deadline) return expire();
  const i=slot(game.b,c);
  if(i<0) return;
  game.b[i]=game.turn;game.last=i;
  if(win(game.b,i)) finish(game.turn);
  else if(game.b.every(Boolean)) finish(0);
  else game.turn=3-game.turn;
  advance(true);
}
function expire(){
  if(!active||side!==1||game.result!==null) return;
  finish(3-game.turn,true);advance();
}
function advance(drop=false){
  clearTimeout(botTimer);
  deadline=Date.now()+game.time*1000;
  render(drop);
  if(net()) broadcast();
  if(isBot()&&game.turn===2&&game.result===null)
    botTimer=setTimeout(()=>move(choose(game.b,game.level)),400);
}
function play(c){
  if(!active||!game||game.result!==null||!side) return;
  if(mode!=="local"&&game.turn!==side) return;
  if(side===2) sendAction("move",c);else move(c);
}
const cells=[];
for(let c=0;c<7;c++){
  const button=make("button");
  button.onclick=()=>play(c);
  for(let r=0;r<6;r++){
    const i=make("i");cells[7*r+c]=i;button.append(i);
  }
  $("board").append(button);
}
function render(drop=false){
  const g=game,done=g.result!==null,series=g.score.includes(g.target);
  const line=g.last>=0&&win(g.b,g.last);
  const name=p=>mode!=="local"&&side===p?"Du":g.names[p-1];
  $("caption").textContent=(side===0?"Zuschauer · ":"")+"Runde "+g.round+" · "+(g.target===1?"Einzelspiel":"Best of "+(2*g.target-1))+" · "+g.draw+" Remis"+(g.time?" · "+g.time+" s":"");
  $("scores").replaceChildren(...g.names.map((n,i)=>{
    const box=make("div"),disc=make("i");disc.className="p"+(i+1);
    box.append(disc,make("span",n),make("strong",g.score[i]));return box;
  }));
  $("status").textContent=!active?"Verbindung unterbrochen":!done?
    name(g.turn)+(mode!=="local"&&g.turn===side?" bist":" ist")+" am Zug":g.result===0?"Unentschieden":
    (g.timeout?"Zeit abgelaufen · ":"")+name(g.result)+(mode!=="local"&&g.result===side?" gewinnst":" gewinnt")+(series&&g.target>1?" das Duell!":"!");
  show("next",done&&active&&side!==0);
  $("next").textContent=series?"Revanche":"Nächste Runde";
  show("clock",active&&!done&&g.time>0);
  if(active&&!done&&g.time){const time=make("span");time.id="seconds";$("status").append(time);tickClock()}
  show("reactions",net()&&side!==0);
  for(let i=0;i<42;i++){
    cells[i].className="p"+g.b[i]+(i===g.last?" last":"")+(line&&line.includes(i)?" win":"");
  }
  [...$("board").children].forEach((button,c)=>{
    button.setAttribute("aria-label","Spalte "+(c+1)+", unten nach oben: "+[5,4,3,2,1,0].map(r=>g.names[g.b[7*r+c]-1]||"leer").join(", "));
    button.disabled=done||!active||!side||!!g.b[c]||(mode!=="local"&&side!==g.turn);
  });
  for(const cell of cells) for(const animation of cell.getAnimations()) animation.cancel();
  if(drop&&g.last>=0){
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches)
      cells[g.last].animate([{transform:"translateY(-"+(110*(1+Math.floor(g.last/7)))+"%)",easing:"ease-in"},{transform:"translateY(0)",offset:.8},{transform:"translateY(-9%)"},{transform:"none"}],320);
    effects(!!line);
  }
  if(done) record();
}
$("next").onclick=()=>{
  if(!active||!game||game.result===null) return;
  if(side===2) sendAction("next");else round();
};
function tickClock(){
  if(!active||!game?.time||game.result!==null) return;
  const left=Math.max(0,deadline-Date.now());
  $("clock").firstElementChild.style.width=Math.min(100,left/(10*game.time))+"%";
  if($("seconds")) $("seconds").textContent=" · "+Math.ceil(left/1000)+" s";
}
setInterval(()=>{
  tickClock();
  if(active&&game?.time&&side===1&&game.result===null&&deadline<=Date.now()) expire();
},100);
if("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(()=>{});

"use strict";
const prefix="vg4-v2-",queue=prefix+"quick-20";
const scripts=new Map();
function library(url){
  if(!scripts.has(url)) scripts.set(url,new Promise((resolve,reject)=>{
    const s=make("script");s.src=url;
    s.onload=resolve;
    s.onerror=()=>{scripts.delete(url);reject(Error("Bibliothek nicht verfügbar"))};
    document.head.append(s);
  }));
  return scripts.get(url);
}
const TURN_URLS=[
  "https://outlawdetroit.metered.live/api/v1/turn/credentials?apiKey="+TURN_KEY,
  "https://openrelayproject.metered.ca/api/v1/turn/credentials?apiKey="+TURN_KEY
];
let ICE=[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}];
// Probiert die URLs der Reihe nach, nimmt die erste, die TURN-Server liefert
async function iceReady(){
  for(const u of TURN_URLS){
    try{
      const ctl=new AbortController(); const t=setTimeout(()=>ctl.abort(),6000);
      const r=await fetch(u,{signal:ctl.signal}); clearTimeout(t);
      if(!r.ok) continue;
      const l=await r.json();
      if(Array.isArray(l)&&l.length){ ICE=[...ICE,...l]; return; }
    }catch(e){}
  }
}

let session=null;
function code5(){
  const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(5)),n=>chars[n%32]).join("");
}
function stopOnline(){
  const s=session;
  if(s?.challenge) window.cancelChallenge?.(s.code);
  session=null;
  if(s){
    clearInterval(s.tick);
    if(s.conn?.open) s.conn.send({type:"leave"});
    for(const c of s.views) if(c.open) c.send({type:"leave"});
    for(const p of [s.hub,s.peer]) p?.destroy();
  }
  show("invite",false);$("image").replaceChildren();
}
function fail(t){
  stopOnline();active=false;
  if(game) render();
  say(t+" Bitte zurückgehen und erneut versuchen.");
}
function invite(code){
  show("invite");$("invite").open=!game;
  $("room").textContent="Einladung · "+code;
  const url=location.origin+location.pathname+"?room="+code;
  $("copy").onclick=async()=>{
    try{await navigator.clipboard.writeText(url);say("Link kopiert.")}
    catch{prompt("Einladungslink kopieren",url)}
  };
  $("share").onclick=()=>window.open("https://wa.me/?text="+encodeURIComponent("Spiel mit mir Vier Gewinnt! "+url),"_blank","noopener");
  $("qr").onclick=async()=>{
    try{
      await library("https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js");
      const qr=qrcode(0,"M");qr.addData(url);qr.make();
      $("image").innerHTML=qr.createSvgTag(5,20);
    }catch{say("QR-Code nicht verfügbar. Bitte den Link kopieren.")}
  };
}
function packet(){
  return {type:"state",hostTag:session.myTag,game,active,left:Math.max(0,deadline-Date.now())};
}
function broadcast(){
  if(!session||!game||side!==1) return;
  for(const c of [session.conn,...session.views]) if(c?.open) c.send(packet());
}
function sendAction(type,col){
  if(session?.conn?.open) session.conn.send({type,col,round:game.round,last:game.last});
}
const faces=["👏","😄","😮","🔥","🤝"];
let lastReaction=0;
function reaction(face){
  if(!faces.includes(face)||Date.now()-lastReaction<800) return false;
  lastReaction=Date.now();
  const el=make("div",face);
  el.style.cssText="position:fixed;left:45%;top:43%;font-size:58px;pointer-events:none";
  document.body.append(el);
  el.animate([{opacity:1},{opacity:0,transform:"translateY(-100px)"}],1300);
  setTimeout(()=>el.remove(),1400);return true;
}
for(const face of faces){
  const btn=make("button",face);
  btn.onclick=()=>{
    if(active&&session?.conn?.open&&reaction(face)) session.conn.send({type:"emoji",face});
  };
  $("reactions").append(btn);
}
function pause(s){
  if(session!==s) return;
  if(active&&game) s.remaining=Math.max(0,deadline-Date.now());
  active=false;s.conn=null;s.retry=Date.now()+1500;
  if(game){render();broadcast()}
  say("Verbindung unterbrochen. Automatischer Neuaufbau …");
}
function bindPlayer(s,c){
  s.conn=c;s.seen=Date.now();
  const current=()=>session===s&&s.conn===c;
  c.on("close",()=>{if(current()) pause(s)});
  c.on("error",()=>{if(current()) pause(s)});
  c.on("data",d=>{
    if(!current()||!d) return;
    s.seen=Date.now();
    if(d.type==="leave") return fail("Dein Gegenüber hat den Raum verlassen.");
    if(d.type==="emoji"&&active) return reaction(d.face);
    if(s.host){
      if(!active||!game||d.round!==game.round||d.last!==game.last) return;
      if(d.type==="move"&&game.turn===2) move(d.col);
      if(d.type==="next"&&game.result!==null) round();
    }else if(d.type==="reject") fail("Raum belegt oder nicht verfügbar.");
    else if(d.type==="state"&&validState(d.game)){
      const drop=game&&game.round===d.game.round&&game.last!==d.game.last;
      if(!game){
        s.otherTag=d.hostTag;playingTag=s.myTag;
        screen("play");
      }
      game=d.game;active=!!d.active;deadline=Date.now()+Math.max(0,Math.min(30000,Number(d.left)||0));
      say(active?"":"Warte auf Wiederverbindung …");render(drop);
    }
  });
}
function validState(g){
  return g&&typeof g.id==="string"&&Array.isArray(g.b)&&g.b.length===42&&g.b.every(x=>[0,1,2].includes(x))&&
    Array.isArray(g.names)&&g.names.length===2&&g.names.every(n=>typeof n==="string"&&n.length<=40)&&
    Array.isArray(g.score)&&g.score.length===2&&g.score.every(Number.isInteger)&&
    Number.isInteger(g.last)&&g.last>=-1&&g.last<42&&[1,2].includes(g.turn)&&[null,0,1,2].includes(g.result);
}
function accept(s,c){
  c.on("error",()=>{});
  c.on("open",()=>{
    if(session!==s) return c.close();
    const m=c.metadata||{};
    if(m.watch&&mode==="private"&&s.views.size<10){
      s.views.add(c);c.on("close",()=>s.views.delete(c));
      if(game) c.send(packet());
      return;
    }
    if((s.challenge&&m.tag!==s.challenge)||typeof m.key!=="string"||!m.key||typeof m.name!=="string"||(s.key&&s.key!==m.key)||s.conn?.open){
      c.send({type:"reject"});setTimeout(()=>c.close(),500);return;
    }
    if(!game) s.otherTag=m.tag;
    s.key=m.key;bindPlayer(s,c);
    if(!game){
      $("invite").open=false;
      begin(m.name.slice(0,32)||"Gast");
    }else{
      active=true;deadline=Date.now()+(s.remaining??game.time*1000);
      say("");render();broadcast();
    }
  });
}
function dial(s){
  if(session!==s||s.host||s.conn||s.pending||!s.peer.open) return;
  const c=s.peer.connect(prefix+s.code,{reliable:true,metadata:{tag:s.myTag,key:s.key,name:profile(),watch:side===0}});
  if(!c) return;
  s.pending=c;s.attempt=Date.now();
  c.on("error",()=>{if(s.pending===c) s.pending=null});
  c.on("open",()=>{
    if(session!==s||s.pending!==c) return c.close();
    s.pending=null;bindPlayer(s,c);
    say(side===0?"Warte auf beide Spieler …":"Warte auf den Spielstand …");
  });
}
// A temporary rendezvous ID pairs two players, then releases the queue.
function match(s){
  if(session!==s||game||!s.host||s.key) return;
  const hub=s.hub=new Peer(queue,{config:{iceServers:ICE}});
  let claimed=false;
  hub.on("connection",c=>{
    c.on("error",()=>{});
    c.on("open",()=>{
      if(session!==s||claimed||game) return c.close();
      claimed=true;
      c.send({room:s.code});
      setTimeout(()=>hub.destroy(),900);
      setTimeout(()=>{if(session===s&&!game&&!s.key) match(s)},15000);
    });
  });
  hub.on("error",e=>{
    if(session!==s||s.hub!==hub||claimed) return;
    if(e.type!=="unavailable-id") return fail("Suche nicht verfügbar.");
    const c=s.peer.connect(queue,{reliable:true});
    c?.on("error",()=>{});
    c?.on("data",d=>{
      if(session!==s||s.hub!==hub||game||!s.host||!d||!/^[A-Z0-9]{5}$/.test(d.room)) return;
      s.host=false;s.paired=Date.now();s.code=d.room;side=2;s.key=crypto.randomUUID();c.close();dial(s);
    });
    setTimeout(()=>{if(s.hub===hub) match(s)},4000+Math.random()*2000);
  });
}
function onlineAgain(s){
  if(session!==s) return;
  stopOnline();online("random");
}
async function online(role,challenge=null){
  const host=role==="host"||role==="random";
  const code=host?code5():$("code").value.trim().toUpperCase();
  if(!/^[A-Z0-9]{5}$/.test(code)) return say("Bitte fünf Buchstaben oder Ziffern eingeben.");
  mode=role==="random"?"random":"private";side=host?1:role==="watch"?0:2;
  screen("waiting");say("Verbindung wird aufgebaut …");
  const s=session={host,code,challenge,myTag:accountData?.tag,key:host?null:crypto.randomUUID(),views:new Set(),retry:0};
  try{
    await Promise.all([library("https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js"),iceReady()]);
    if(session!==s) return;
    const p=s.peer=new Peer(host?prefix+code:undefined,{config:{iceServers:ICE}});
    p.on("connection",c=>{if(s.host) accept(s,c);else c.close()});
    p.on("open",()=>{
      if(session!==s||s.started) return;
      s.started=true;
      if(role==="random"){say("Suche Gegner für ein 20-Sekunden-Blitzspiel …");match(s)}
      else if(host){say("Warte auf Mitspieler …");invite(code);if(challenge) window.challengeFriend?.(challenge,code)}
      else dial(s);
    });
    p.on("error",e=>{
      if(session!==s) return;
      if(e.type==="peer-unavailable"&&(game||mode==="random")) return;
      if(e.type==="network"&&!p.destroyed) return;
      fail(e.type==="peer-unavailable"?"Raum nicht gefunden.":"Verbindungsfehler.");
    });
    s.created=Date.now();
    s.tick=setInterval(()=>{
      if(!s.started&&Date.now()-s.created>20000&&session===s) return fail("Verbindungsaufbau zu langsam.");
      if(session!==s) return;
      if(p.disconnected&&!p.destroyed){try{p.reconnect()}catch{}}
      if(s.pending&&Date.now()-s.attempt>12000){s.pending.close();s.pending=null}
      if(!s.host&&!s.conn&&Date.now()>s.retry){
        if(!game&&mode==="random"&&Date.now()-s.paired>22000) return onlineAgain(s);
        dial(s);
      }
      if(s.conn&&!s.conn.open) pause(s);
      if(s.conn?.open){
        if(Date.now()-s.seen>20000){const c=s.conn;pause(s);c.close()}
        else s.conn.send({type:"ping"});
      }
      for(const v of s.views) if(v.open) v.send({type:"ping"});
    },2000);
  }catch{if(session===s) fail("Online-Spiel derzeit nicht verfügbar.")}
}
$("random").onclick=()=>online("random");
$("join").onclick=()=>online("join");
$("watch").onclick=()=>online("watch");
const invitation=new URLSearchParams(location.search).get("room");
if(invitation&&/^[A-Z0-9]{5}$/.test(invitation)){
  setup("private");$("code").value=invitation;say("Code übernommen. Wähle Mitspielen oder Zuschauen.");
}

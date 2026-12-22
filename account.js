"use strict";
(()=>{
const cfg=window.VG_ACCOUNT;
const enabled=!!(cfg?.url&&cfg?.key);
const redirect=location.origin+location.pathname;
const storage="vg-account-v1";
const tell=t=>$("feedback").textContent=t;
const value=id=>$(id).value.trim();
let client,userId="",busy=false,pane="Me",recovering=false,flushing=false;
const validUuid=s=>typeof s==="string"&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
function friendly(e){
  if(e.code==="23505") return "Dieser Spielername ist schon vergeben.";
  if(e.message==="unknown_player") return "Spielername nicht gefunden.";
  if(e.code==="email_address_not_authorized") return "In der Testphase können sich nur Mitglieder des Projektteams registrieren.";
  if(e.code==="invalid_credentials") return "E-Mail oder Passwort stimmt nicht.";
  if(e.code==="email_not_confirmed") return "Bitte bestätige zuerst deine E-Mail.";
  if(e.code==="over_email_send_rate_limit") return "Zu viele Versuche. Bitte warte kurz.";
  if(e.code==="weak_password") return "Bitte wähle ein stärkeres Passwort.";
  return "Aktion fehlgeschlagen. Prüfe Verbindung und Eingaben und versuche es erneut.";
}
async function run(fn){
  if(busy) return;
  busy=true;tell("");
  const controls=$("cloud").querySelectorAll("input,select,button:not(#dismiss)");
  controls.forEach(el=>el.disabled=true);
  try{await fn()}catch(e){tell(friendly(e))}finally{busy=false;controls.forEach(el=>el.disabled=false)}
}
function bind(id,fn){
  const el=$(id);
  el[el.tagName==="FORM"?"onsubmit":"onclick"]=e=>{e.preventDefault();run(fn)};
}
function button(title,fn){
  const b=make("button",title);b.onclick=()=>run(fn);return b;
}
function identity(id){
  if(id===userId) return;
  userId=id;accountData=null;
  profileKey=id?"vg2:"+id:"vg2";
  delete data.lastRound;
  Object.assign(data,JSON.parse(defaults));readProfile();style();
}
window.paintAccount=()=>{
  const a=accountData;
  $("identity").textContent=a?"LEVEL "+(1+Math.floor(a.xp/100))+" · "+a.xp+" XP":"GAST";
  if(a){
    $("record").textContent=a.wins+" Siege · "+a.streak+" in Folge";
    const count=a.friends.filter(f=>f.room||f.state==="in").length;
    $("account").textContent="Konto · Freunde · Weltrang"+(count?" ("+count+" neu)":"");
  }else $("account").textContent=userId?"Profil einrichten":"Konto erstellen oder anmelden →";
};
function tabs(name){
  pane=name;
  for(const key of ["Me","Friends","Top"]){
    show(key.toLowerCase()+"Pane",key===name);
    $("tab"+key).setAttribute("aria-pressed",key===name);
  }
}
function views(){
  show("authView",!userId&&!recovering);show("signed",!!userId&&!recovering);
  show("recovery",recovering);show("cloudTabs",!!accountData);
  show("google",!!cfg.google);
  if(!accountData){tabs("Me");for(const id of ["past","summary","contacts","leaders"]) $(id).replaceChildren();$("handle").value="";$("listed").checked=false}
}
function contacts(){
  const list=$("contacts");list.replaceChildren();
  for(const f of accountData.friends){
    const row=make("article"),label=f.state==="friend"?(f.online?"online":"offline"):f.state==="in"?"neue Anfrage":"angefragt";
    row.append(make("strong",icons[f.avatar]+" "+f.name+" · "+label),make("br"));
    const action=async type=>{await rpc(type,{tag:f.tag});draw()};
    if(f.state==="in") row.append(button("Annehmen",()=>action("accept")));
    if(f.state==="friend"){
      if(f.room) row.append(button("Duell beitreten",async()=>{
        $("cloud").close();$("code").value=f.room;
        await online("join");await action("decline");
      }));
      row.append(button("Herausfordern",()=>{
        $("cloud").close();$("series").value="1";$("limit").value="0";return online("host",f.tag);
      }));
    }
    row.append(button(f.state==="in"?"Ablehnen":f.state==="out"?"Zurückziehen":"Entfernen",()=>{
      if(f.state!=="friend"||confirm("Freundschaft mit "+f.name+" beenden?")) return action("remove");
    }));
    list.append(row);
  }
  if(!list.childElementCount) list.append(make("p","Füge Freunde mit ihrem genauen Spielernamen hinzu."));
}
function draw(){
  views();
  const a=accountData;
  $("handle").value=a?.name||"";
  $("portrait").selectedIndex=a?.avatar||0;$("listed").checked=!!a?.listed;
  if(!a) return;
  const total=a.wins+a.loss+a.draw;
  $("summary").textContent=profile()+" · Level "+(1+Math.floor(a.xp/100))+" · "+a.xp+" XP\n"+
    a.wins+" Siege · "+a.draw+" Remis · "+a.loss+" Niederlagen\n"+
    total+" Runden · "+(total?Math.round(100*a.wins/total):0)+" % gewonnen\nBeste Serie: "+a.best+" · Aktuell: "+a.streak;
  const past=make("ol");
  for(const r of a.history){
    const opponent=r.name||({bot:"Bot",daily:"Tagesaufgabe",random:"Schnelles Spiel",private:"Privater Raum"})[r.kind];
    past.append(make("li",new Date(r.created).toLocaleDateString("de-DE")+" · "+opponent+" · "+["Verloren","Remis","Gewonnen"][r.score+1]+(r.ranked?" · bestätigt":"")));
  }
  $("past").replaceChildren(make("h2","Letzte 25 Runden"),past);
  if(!a.history.length) $("past").append(make("p","Noch keine Partien auf diesem Konto."));
  $("leaders").replaceChildren(...a.leaders.map(r=>make("li",icons[r.avatar]+" "+r.name+" · "+r.wins+" Siege · "+r.points+" P.")));
  if(!a.leaders.length) $("leaders").textContent="Noch keine bestätigten öffentlichen Ergebnisse.";
  contacts();tabs(pane);
}
async function rpc(action,payload={}){
  const id=userId;
  if(!id) return;
  const res=await client.rpc("vg_account",{action,payload});
  if(res.error) throw res.error;
  if(id!==userId||action==="away") return;
  if(res.data.setup) accountData=null;
  else if(action==="ping"){
    if(accountData) accountData.friends=res.data.friends;
  }else accountData=res.data;
  style();
}
async function enter(session){
  identity(session?.user.id||"");
  views();
  if(!userId) return;
  await rpc("load");draw();flush();
}
async function init(){
  if(client) return;
  await library("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js");
  client=window.supabase.createClient(cfg.url,cfg.key,{auth:{storageKey:storage,flowType:"pkce",detectSessionInUrl:false}});
  client.auth.onAuthStateChange((event,s)=>{
    if(event==="PASSWORD_RECOVERY"){
      recovering=true;views();if(!$("cloud").open) $("cloud").showModal();
    }
    if(event==="SIGNED_OUT"){identity("");recovering=false;views()}
    if(event==="SIGNED_IN"&&s?.user.id!==userId&&!busy)
      setTimeout(()=>run(()=>enter(s)),0);
  });
  const code=new URLSearchParams(location.search).get("code");
  if(code){
    const res=await client.auth.exchangeCodeForSession(code);
    history.replaceState(null,"",location.pathname);
    if(res.error||!res.data.session){
      views();tell("Link ungültig oder abgelaufen. Bitte im ursprünglichen Browser neu anfordern.");return;
    }
    recovering=res.data.redirectType==="PASSWORD_RECOVERY";
    await enter(res.data.session);
    return;
  }
  const {data:sessionInfo,error}=await client.auth.getSession();
  if(error) throw error;
  await enter(sessionInfo.session);
}
const queueKey=tag=>"vg-rounds:"+tag;
function pending(tag){return JSON.parse(localStorage.getItem(queueKey(tag))||"[]")}
async function flush(){
  if(flushing||!accountData||!navigator.onLine) return;
  flushing=true;
  const tag=accountData.tag;
  try{
    while(tag===accountData?.tag){
      const item=pending(tag)[0];if(!item) break;
      await rpc("report",item);
      localStorage.setItem(queueKey(tag),JSON.stringify(pending(tag).filter(x=>x.match!==item.match||x.round!==item.round)));
    }
  }catch{say("Ergebnis lokal gespeichert. Synchronisierung folgt bei Verbindung.")}
  finally{flushing=false}
}
window.reportGame=(g,kind,seat,other)=>{
  if(!accountData||!validUuid(g.id)||!Number.isInteger(g.round)||g.round<1||g.round>2147483647) return;
  const row={match:g.id,round:g.round,kind,score:g.result?(g.result===seat?1:-1):0,opponent:validUuid(other)?other:null};
  try{
    const tag=accountData.tag;
    localStorage.setItem(queueKey(tag),JSON.stringify([...pending(tag),row]));flush();
  }catch{rpc("report",row).catch(()=>say("Ergebnis konnte nicht gespeichert werden."))}
};
window.challengeFriend=async(tag,room)=>{
  try{await rpc("invite",{tag,room});say("Einladung gesendet. Sie gilt drei Minuten.")}
  catch{say("Einladung fehlgeschlagen. Du kannst den Raumcode teilen.")}
};
window.cancelChallenge=room=>rpc("cancel",{room}).catch(()=>{});
window.addEventListener("online",flush);
setInterval(async()=>{
  if(!accountData||busy||document.hidden||!navigator.onLine) return;
  try{
    await rpc("ping");
    if($("cloud").open&&pane==="Friends") contacts();
    flush();
  }catch{}
},20000);
$("portrait").replaceChildren(...icons.map(icon=>make("option",icon)));
$("dismiss").onclick=()=>$("cloud").close();
$("cloud").onclose=()=>{$("password").value="";$("newPassword").value="";tell("")};
$("account").onclick=()=>{
  $("cloud").showModal();
  if(!enabled) return tell("Die Konto-Verbindung wird noch eingerichtet. Als Gast kannst du bereits spielen.");
  views();tabs("Me");
  if(!client) tell("Verbindung wird aufgebaut …");
  run(async()=>{if(!client){await init();tell("")}else if(userId){await rpc("load");draw()}});
};
for(const tab of ["Me","Friends","Top"]) bind("tab"+tab,async()=>{
  tabs(tab);await rpc("load");draw();
});
function credentials(){
  return {email:value("email"),password:$("password").value};
}
bind("loginForm",async()=>{
  const r=await client.auth.signInWithPassword(credentials());
  if(r.error) throw r.error;
  $("password").value="";await enter(r.data.session);
});
bind("signup",async()=>{
  if(!$("loginForm").reportValidity()) return;
  if($("password").value.length<8) return tell("Bitte mindestens acht Zeichen verwenden.");
  const r=await client.auth.signUp({...credentials(),options:{emailRedirectTo:redirect}});
  if(r.error) throw r.error;
  $("password").value="";
  if(r.data.session) await enter(r.data.session);
  else tell("Bitte öffne den Bestätigungslink im selben Browser und melde dich danach an.");
});
bind("forgot",async()=>{
  if(!$("email").reportValidity()) return;
  const r=await client.auth.resetPasswordForEmail(value("email"),{redirectTo:redirect});
  if(r.error) throw r.error;
  tell("Falls das Konto existiert, öffne den Link aus der E-Mail im selben Browser.");
});
bind("google",async()=>{
  const r=await client.auth.signInWithOAuth({provider:"google",options:{redirectTo:redirect}});
  if(r.error) throw r.error;
});
bind("recovery",async()=>{
  const r=await client.auth.updateUser({password:$("newPassword").value});
  if(r.error) throw r.error;
  $("newPassword").value="";recovering=false;draw();tell("Passwort geändert.");
});
bind("profileForm",async()=>{
  if(value("handle").length<2) return tell("Der Name braucht mindestens zwei Zeichen.");
  await rpc("profile",{name:value("handle"),avatar:$("portrait").selectedIndex,listed:$("listed").checked});
  draw();tell("Profil gespeichert.");
});
bind("friendForm",async()=>{
  await rpc("request",{name:value("friendName")});$("friendName").value="";draw();
});
bind("logout",async()=>{
  await rpc("away").catch(()=>{});
  const r=await client.auth.signOut({scope:"local"});
  if(r.error) throw r.error;
  identity("");views();$("email").value="";$("cloud").close();
});
if(enabled){
  const callback=new URLSearchParams(location.search).has("code");
  let stored=false;
  try{stored=!!localStorage.getItem(storage)}catch{}
  if(callback||stored){
    if(callback){views();$("cloud").showModal()}
    run(init);
  }
}
})();

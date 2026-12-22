// node review.test.cjs im Projektordner ausführen
const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict");
const html=fs.readFileSync("index.html","utf8");
const elements={};
function $(id){
  return elements[id]??={classList:{add(){},remove(){}},addEventListener(){},append(){}};
}
const ctx=vm.createContext({$,document:{createElement:()=>({append(){}})},clearTimeout});
const run=code=>vm.runInContext(code,ctx);
run(html.slice(html.indexOf("let peer=null"),html.indexOf("</script>",html.indexOf("let peer=null"))));
function connect(host){
  const events={};
  ctx.channel={open:true,on:(k,f)=>events[k]=f,send:m=>ctx.last=m};
  run("onConnection(channel,"+host+")");
  events.open();
  return events;
}
const old=connect(true);
old.data({type:"move",col:1});
assert.equal(run("board.filter(Boolean).length"),0);
for(let i=0;i<3;i++){
  run("playColumn(0)");
  old.data({type:"move",col:null});
  old.data({type:"move",col:1});
}
run("playColumn(0)");
assert.equal(ctx.last.redScore,1);
assert.match($("status").textContent,/Du hast gewonnen/);
const guest=connect(false);
guest.data(ctx.last);
assert.match($("status").textContent,/Gegner hat gewonnen/);
guest.data({...ctx.last,turn:2,board:ctx.last.board.map(x=>x===1?2:0)});
assert.match($("status").textContent,/Du hast gewonnen/);
guest.data({...ctx.last,board:[..."112211222112211122112221122111221122211221"].map(Number)});
assert.equal($("status").textContent,"Unentschieden!");
old.close();
assert.equal(run("connected"),true);
guest.data({type:"leave"});
assert.equal(run("connected"),false);
const before=run("JSON.stringify(makeState())");
$("rematch").onclick();
guest.data(ctx.last);
assert.equal(run("JSON.stringify(makeState())"),before);
const host=connect(true);
host.error();
assert.equal(run("connected"),false);
const handlers={},deleted=[];
const cache={match:async key=>key==="./index.html"?"HTML":undefined};
vm.runInNewContext(fs.readFileSync("sw.js","utf8"),{
  self:{registration:{scope:"https://example.org/game/"},clients:{claim(){}},addEventListener:(k,f)=>handlers[k]=f},
  caches:{open:async()=>cache,keys:async()=>["vier-gewinnt-v5","vier-gewinnt-v6","andere-app"],delete:k=>deleted.push(k)},
  URL,Response,fetch:async()=>{throw Error("offline")}
});
(async()=>{
  let pending;
  handlers.activate({waitUntil:p=>pending=p});
  await pending;
  assert.deepEqual(deleted,["vier-gewinnt-v5"]);
  function offline(path,mode){
    let result;
    handlers.fetch({request:{method:"GET",url:"https://example.org/"+path,mode},respondWith:p=>result=p});
    return result;
  }
  assert.equal(offline("other/","navigate"),undefined);
  assert.equal(await offline("game/","navigate"),"HTML");
  assert.equal((await offline("game/icon.svg","cors")).type,"error");
  console.log("OK: Spielzüge, Ergebnis, Verbindungsabbruch, Cache und Offline-Fallback");
})().catch(e=>{console.error(e);process.exitCode=1});

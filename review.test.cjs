const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const {lines,slot,win,choose}=require("./engine.js");
assert.equal(lines.length,69);
for(const line of lines){
  const b=Array(42).fill(0);
  for(const i of line)b[i]=1;
  for(const i of line)assert.deepEqual(win(b,i),line);
}
const b=Array(42).fill(0);
for(const c of [-1,7,3.5,null,"0"])assert.equal(slot(b,c),-1);
for(let i=0;i<6;i++)b[slot(b,3)]=1+i%2;
assert.equal(slot(b,3),-1);
for(const level of [1,2,3]){
  for(const player of [1,2]){
    const pos=Array(42).fill(0);
    pos.fill(player,35,38);
    const copy=pos.slice();
    assert.equal(choose(pos,level),3);
    assert.deepEqual(pos,copy);
  }
}
for(const level of [0,1,2,3]){
  const pos=Array(42).fill(0);
  for(let n=0;n<42;n++){
    const p=n%2+1;
    const c=choose(pos,level,p),i=slot(pos,c);
    assert.ok(i>=0);
    pos[i]=p;
    if(win(pos,i))break;
  }
}
const handlers={},deleted=[];
const cache={match:async key=>key==="./index.html"?"HTML":undefined};
vm.runInNewContext(fs.readFileSync("sw.js","utf8"),{
  self:{registration:{scope:"https://example.org/game/"},clients:{claim(){}},addEventListener:(k,f)=>handlers[k]=f},
  caches:{open:async()=>cache,keys:async()=>["vier-gewinnt-v9","vier-gewinnt-v10","andere-app"],delete:k=>deleted.push(k)},
  URL,Response,fetch:async()=>{throw Error("offline")}
});
(async()=>{
  let pending;
  handlers.activate({waitUntil:p=>pending=p});
  await pending;
  assert.deepEqual(deleted,["vier-gewinnt-v9"]);
  function offline(path,mode){
    let result;
    handlers.fetch({request:{method:"GET",url:"https://example.org/"+path,mode},respondWith:p=>result=p});
    return result;
  }
  assert.equal(offline("other/","navigate"),undefined);
  assert.equal(await offline("game/","navigate"),"HTML");
  assert.equal((await offline("game/icon.svg","cors")).type,"error");
  console.log("OK: Bot-Stufen, Spielzüge, Gewinnlinien, Cache und Offline-Fallback");
})().catch(e=>{console.error(e);process.exitCode=1});

const html=fs.readFileSync("index.html","utf8");
const latest=fs.readFileSync("CHANGELOG.md","utf8").match(/^## (\d+\.\d+\.\d+)/m)[1];
assert.ok(html.includes("<footer>Version "+latest+"</footer>"));
assert.ok(!html.includes("Versionsverlauf"));

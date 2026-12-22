"use strict";
const order=[3,2,4,1,5,0,6];
function slot(b,c){
  if(!Number.isInteger(c)||c<0||c>6) return -1;
  for(let i=c+35;i>=0;i-=7) if(!b[i]) return i;
  return -1;
}
const lines=[];
for(let i=0;i<42;i++) for(const d of [1,7,8,6]){
  const end=i+3*d;
  if(end<42 && Math.abs(end%7-i%7)<=3)
    lines.push([i,i+d,i+2*d,end]);
}
const through=Array.from({length:42},(_,i)=>lines.filter(line=>line.includes(i)));
function win(b,i){
  return b[i] && through[i].find(line=>line.every(j=>b[j]===b[i]));
}
function choose(b,level,player=2){
  const valid=order.filter(c=>!b[c]);
  if(!valid.length) return -1;
  if(!level) return valid[Math.floor(Math.random()*valid.length)];
  for(const p of [player,3-player]) for(const c of valid){
    const i=slot(b,c);
    b[i]=p;
    const won=win(b,i);
    b[i]=0;
    if(won) return c;
  }
  function evaluate(p){
    let score=0;
    for(const line of lines){
      let ours=0,theirs=0;
      for(const i of line) if(b[i]===p) ours++; else if(b[i]) theirs++;
      if(!theirs) score+=[0,1,6,40][ours];
      if(!ours) score-=[0,1,6,40][theirs];
    }
    return score;
  }
  function search(p,depth,alpha,beta){
    if(depth===0) return evaluate(p);
    let best=-Infinity;
    for(const c of order){
      const i=slot(b,c);
      if(i<0) continue;
      b[i]=p;
      const score=win(b,i)?10000+depth:-search(3-p,depth-1,-beta,-alpha);
      b[i]=0;
      best=Math.max(score,best);
      alpha=Math.max(alpha,best);
      if(alpha>=beta) break;
    }
    return best===-Infinity?0:best;
  }
  let best=-Infinity,pick=valid[0];
  for(const c of valid){
    const i=slot(b,c);
    b[i]=player;
    const value=-search(3-player,[0,1,3,6][level],-Infinity,-best);
    b[i]=0;
    if(value>best){best=value;pick=c}
  }
  return pick;
}
if(typeof module!=="undefined") module.exports={slot,win,choose,lines};

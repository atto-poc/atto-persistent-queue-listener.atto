// Executable abstract specification, not a durable production inbox.
import { readFileSync } from "node:fs";
function verify(fixture) {
  const check=(b,m)=>{if(!b)throw Error(m)};
  function Inbox(snapshot={clock:0,rows:[]}) {
    const state=JSON.parse(JSON.stringify(snapshot));
    const rows=new Map(state.rows);
    function time(now){if(!Number.isSafeInteger(now)||now<state.clock)return false;state.clock=now;return true}
    function deadline(now,ttl){return Number.isSafeInteger(now)&&now>=0&&Number.isSafeInteger(ttl)&&ttl>0&&Number.isSafeInteger(now+ttl)}
    return {
      admit(id,payload){const row=rows.get(id);if(row)return row.payload===payload;rows.set(id,{payload,epoch:0,deadline:0,done:false});return true},
      claim(id,now,ttl){if(!deadline(now,ttl)||!time(now))return null;const r=rows.get(id);if(!r||r.done||r.deadline>now||r.epoch===Number.MAX_SAFE_INTEGER)return null;r.epoch++;r.deadline=now+ttl;return r.epoch},
      renew(id,epoch,now,ttl){if(!Number.isSafeInteger(epoch)||epoch<=0||!deadline(now,ttl)||!time(now))return false;const r=rows.get(id);if(!r||r.done||r.epoch!==epoch||r.deadline<=now||r.deadline>=now+ttl)return false;r.deadline=now+ttl;return true},
      complete(id,epoch,now){if(!Number.isSafeInteger(epoch)||epoch<=0||!time(now))return false;const r=rows.get(id);if(!r||r.done||r.epoch!==epoch||r.deadline<=now)return false;r.done=true;return true},
      snapshot(){return JSON.parse(JSON.stringify({clock:state.clock,rows:[...rows]}))}
    }
  }
  let assertions=0;
  for(const trace of fixture.traces){let a=Inbox();for(const [op,...args] of trace.steps){if(op==="reopen"){a=Inbox(a.snapshot());continue}const expected=args.pop();const actual=a[op](...args);check(actual===expected,`${trace.name}: ${op} ${JSON.stringify(args)} expected ${expected} got ${actual}`);assertions++}}
  // Abstract durable handoff model: three messages, two retained slots.
  // The broker owns each message until an acknowledgement; crash loses only
  // the volatile staged write. A terminal row is retained as a dedup tombstone.
  function explore(mutant) {
    const start=[0,0,0,0,0,0,0,0,0]; // triples: staged, durable (0/1/2), ack
    const seen=new Set([start.join("")]),queue=[start];let edges=0;
    for(let k=0;k<queue.length;k++){
      const s=queue[k];
      function next(n){edges++;if(n.some((v,i)=>i%3===2&&v&&n[i-1]===0))return false;if(n.filter((v,i)=>i%3===1&&v>0).length>2)return false;const key=n.join("");if(!seen.has(key)){seen.add(key);queue.push(n)}return true}
      let crash=s.map((v,i)=>i%3===0?0:v);if(!next(crash))return {safe:false,states:seen.size,edges};
      for(let i=0;i<9;i+=3){
        for(const op of ["stage","commit","ack","finish"]){
          const n=s.slice();
          if(op==="stage"&&!s[i+2])n[i]=1;
          else if(op==="commit"&&s[i]&&(s[i+1]||mutant==="capacity"||s.filter((v,j)=>j%3===1&&v>0).length<2)){n[i]=0;n[i+1]=Math.max(1,n[i+1])}
          else if(op==="ack"&&(s[i+1]||(mutant==="earlyAck"&&s[i])))n[i+2]=1;
          else if(op==="finish"&&s[i+1]===1)n[i+1]=2;
          else continue;
          if(!next(n))return {safe:false,states:seen.size,edges}
        }
      }
    }
    return {safe:true,states:seen.size,edges}
  }
  const baseline=explore("");check(baseline.safe,"baseline invariant violation");
  const controls=["earlyAck","capacity"].map(explore);check(controls.every(x=>!x.safe),"negative control escaped");
  return {traces:fixture.traces.length,assertions,baseline,controls};
}
const fixture=JSON.parse(readFileSync(new URL("../conformance/delivery-v1.json",import.meta.url),"utf8"));
console.log(JSON.stringify(verify(fixture)));

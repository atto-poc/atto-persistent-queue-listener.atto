// Bounded abstract retry/dead-letter safety model, not production storage.
function verifyRetry(){
const max=2, horizon=7;
const initial={time:0,phase:"ready",epoch:0,attempt:0,deadline:0,next:0,dlq:false,acked:false};
const encode=s=>JSON.stringify(s);
function explore(mutant=""){
 const seen=new Set([encode(initial)]),queue=[initial];let edges=0;
 for(let i=0;i<queue.length;i++){
 const s=queue[i], candidates=[];
 const emit=(op,n)=>candidates.push([op,n]);
 if(s.time<horizon)emit("tick",{...s,time:s.time+1});
 emit("crash-reopen",{...s});
 if(s.phase==="ready"&&(s.time>=s.next||mutant==="early-retry")&&(s.attempt<max||mutant==="unbounded-attempts"))
  emit("claim",{...s,phase:"leased",epoch:s.epoch+1,attempt:s.attempt+1,deadline:s.time+2});
 if(s.phase==="leased"){
  if(s.time<s.deadline) {
   emit("renew",{...s,deadline:s.deadline+1});
   emit("complete",{...s,phase:"done"});
   if(mutant==="stale-complete"&&s.epoch>1)emit("stale-complete",{...s,phase:"done"});
   emit("fail",{...s,phase:s.attempt>=max&&mutant!=="unbounded-attempts"?"dead-pending":"ready",next:s.time+s.attempt});
  }
  if(s.time>=s.deadline)emit("expire",{...s,phase:s.attempt>=max&&mutant!=="unbounded-attempts"?"dead-pending":"ready",next:s.time+s.attempt});
 }
 if(s.phase==="dead-pending") {
  emit("persist-dlq",{...s,phase:"dead",dlq:true});
  if(mutant==="early-dlq-ack")emit("ack",{...s,acked:true});
 }
 if(s.phase==="dead"&&!s.acked)emit("ack",{...s,acked:true});
 for(const [op,n] of candidates){
  edges++;
  const violation=n.attempt>max||n.epoch!==n.attempt||n.time<s.time||
   (n.acked&&!n.dlq)||(n.phase==="dead"&&!n.dlq)||
   (op==="claim"&&(s.phase!=="ready"||s.time<s.next||n.attempt!==s.attempt+1))||
   (op==="complete"&&(s.phase!=="leased"||s.time>=s.deadline))||op==="stale-complete"||
   ((s.phase==="done"||s.phase==="dead")&&n.phase!==s.phase)||
   (op==="renew"&&(s.time>=s.deadline||n.deadline<=s.deadline))||
   (op==="crash-reopen"&&encode(s)!==encode(n));
  if(violation)return {safe:false,states:seen.size,edges,op,state:s,next:n};
  // The time horizon also bounds repeated renewals; cap deadline to a finite abstract domain.
  if(n.deadline>horizon+2)continue;
  const k=encode(n);if(!seen.has(k)){seen.add(k);queue.push(n)}
 }
 }
 return {safe:true,states:seen.size,edges};
}
const baseline=explore();if(!baseline.safe)throw Error(JSON.stringify(baseline));
const controls=["early-retry","unbounded-attempts","stale-complete","early-dlq-ack"].map(name=>({name,...explore(name)}));if(controls.some(x=>x.safe))throw Error(JSON.stringify(controls));
const MAX=9223372036854775807n;
function deadline(now,delay){if(now<0n||delay<=0n||now>MAX||delay>MAX-now)return null;return (now+delay).toString()}
const vectors=[["0","1","1"],["9223372036854775806","1","9223372036854775807"],["9223372036854775807","1",null],["-1","1",null],["1","0",null],["1","-1",null],["0","9223372036854775807","9223372036854775807"],["1","9223372036854775807",null]];
for(const [now,delay,want] of vectors)if(deadline(BigInt(now),BigInt(delay))!==want)throw Error("i64 mismatch");
return {baseline,controls,vectors};
}
console.log(JSON.stringify(verifyRetry()));

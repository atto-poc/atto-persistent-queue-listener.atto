import {readFileSync} from "node:fs";
function verify(fixture){
function utf8(s){let n=0n;for(const c of s){const v=c.codePointAt(0);if(v>=0xd800&&v<=0xdfff)throw Error("surrogate");n+=v<=0x7f?1n:v<=0x7ff?2n:v<=0xffff?3n:4n}return n}
let checks=0;
for(const trace of fixture.traces){let m=new Map(),used=0n;const rowLimit=BigInt(trace.rows),byteLimit=BigInt(trace.bytes);
for(const [op,key,hex,want,rows,bytes] of trace.steps){let got;
if(op==="reopen"){m=new Map([...m]);got=true}
else if(m.has(key)){got=m.get(key)===hex}
else{if(!/^(?:[0-9a-f]{2})*$/.test(hex))throw Error("bad payload");const charge=utf8(key)+BigInt(hex.length/2);got=op==="admit"&&BigInt(m.size)<rowLimit&&charge<=byteLimit-used;if(got){m.set(key,hex);used+=charge}}
if(got!==want||BigInt(m.size)!==BigInt(rows)||used!==BigInt(bytes))throw Error(trace.name+":"+op);
checks++}}
return {traces:fixture.traces.length,checks};
}
console.log(JSON.stringify(verify(JSON.parse(readFileSync(new URL("../conformance/usage-v1.json",import.meta.url),"utf8")))));

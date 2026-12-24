import {readFileSync} from "node:fs";
function verify(ts){let checks=0;for(const t of ts){let s=t.initial;for(const [op,want,next] of t.steps){let ok=false;if(s!=="missing"){if(op==="valid"){s=1;ok=true}else if(op==="unchecked"&&(s==="absent"||s===0)){s=0;ok=true}}if(ok!==want||s!==next)throw Error(JSON.stringify({op,s,ok,want,next}));checks++}}return checks}
const f=JSON.parse(readFileSync(new URL("../conformance/checkpoint-open-gate-v1.json",import.meta.url),"utf8"));
console.log(verify(f.traces)+" startup gate reference assertions passed");

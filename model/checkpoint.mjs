import {readFileSync} from "node:fs";import {createHmac} from "node:crypto";
const f=JSON.parse(readFileSync(new URL("../conformance/checkpoint-v1.json",import.meta.url),"utf8"));
for(const v of f.vectors){const b=Buffer.alloc(v.values.length*8);v.values.forEach((n,i)=>b.writeBigInt64BE(BigInt(n),i*8));const got=createHmac("sha256",Buffer.from(f.key,"hex")).update("atto.listener.checkpoint."+v.role+".v1\0").update(Buffer.from(f.source,"hex")).update(Buffer.from(f.destination,"hex")).update(b).digest("hex");if(got!==v.tag)throw Error("checkpoint mismatch")}
console.log(f.vectors.length+" checkpoint vectors passed");

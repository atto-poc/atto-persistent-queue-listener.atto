import {readFileSync} from "node:fs";
import {createHmac} from "node:crypto";
const f=JSON.parse(readFileSync(new URL("../conformance/retirement-ack-v1.json",import.meta.url),"utf8"));
for(const v of f.vectors){
 const b=Buffer.alloc(8);b.writeBigInt64BE(BigInt(v.floor));
 const mac=domain=>createHmac("sha256",Buffer.from(f.secret,"hex")).update(Buffer.from(domain+"\0")).update(Buffer.from(f.source,"hex")).update(Buffer.from(f.destination,"hex")).update(b).digest("hex");
 if(mac(f.domain)!==v.tag||mac("atto.listener.dlq.retire.v1")===v.tag)throw Error("ack vector mismatch");
}
console.log(f.vectors.length+" retirement acknowledgement vectors passed");

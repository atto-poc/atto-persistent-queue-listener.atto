import {readFileSync} from "node:fs";
import {createHash,createHmac} from "node:crypto";
const f=JSON.parse(readFileSync(new URL("../conformance/receipt-v1.json",import.meta.url),"utf8"));
for(const v of f.vectors){
 const k=Buffer.from(v.key,"utf8"),nums=Buffer.alloc(24);
 nums.writeBigUInt64BE(BigInt(k.length),0);nums.writeBigInt64BE(BigInt(v.epoch),8);nums.writeBigInt64BE(BigInt(v.fence),16);
 const frame=Buffer.concat([Buffer.from("atto.listener.dlq.receipt.v1\0"),Buffer.from(f.source,"hex"),Buffer.from(f.destination,"hex"),nums.subarray(0,8),k,nums.subarray(8),createHash("sha256").update(Buffer.from(v.payload,"hex")).digest()]);
 const got=createHmac("sha256",Buffer.from(f.secret,"hex")).update(frame).digest("hex");
 if(got!==v.tag)throw Error("receipt vector mismatch");
}
console.log(f.vectors.length+" known-answer receipt vectors passed");

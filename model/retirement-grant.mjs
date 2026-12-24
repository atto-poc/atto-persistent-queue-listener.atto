import {readFileSync} from "node:fs";
import {createHmac} from "node:crypto";
const f=JSON.parse(readFileSync(new URL("../conformance/retirement-grant-v1.json",import.meta.url),"utf8"));
for(const v of f.vectors){const b=Buffer.alloc(8);b.writeBigInt64BE(BigInt(v.floor));const got=createHmac("sha256",Buffer.from(f.secret,"hex")).update(Buffer.from(f.domain+"\0")).update(Buffer.from(f.source,"hex")).update(Buffer.from(f.destination,"hex")).update(b).digest("hex");if(got!==v.tag)throw Error("grant mismatch")}
console.log(f.vectors.length+" retirement grant vectors passed");

const DELTA = 0x9E3779B9;
function toWords(b){ const n = b.length>>2; const v = new Array(n); for(let i=0;i<n;i++) v[i]=b.readUInt32LE(i*4); return v; }
function fromWords(v){ const b = Buffer.alloc(v.length*4); for(let i=0;i<v.length;i++) b.writeUInt32LE(v[i]>>>0, i*4); return b; }
function enc(v, k, rounds){ const n=v.length; let s=0, z=v[n-1], y;
  for(let q=0;q<rounds;q++){ s=(s+DELTA)>>>0; const e=(s>>>2)&3;
    for(let p=0;p<n-1;p++){ y=v[p+1];
      const mx=((((z>>>5 ^ y<<2)+(y>>>3 ^ z<<4))>>>0) ^ (((s^y)>>>0) + (k[(p&3)^e]^z))>>>0)>>>0;
      v[p]=(v[p]+mx)>>>0; z=v[p]; }
    y=v[0];
    const mx=((((z>>>5 ^ y<<2)+(y>>>3 ^ z<<4))>>>0) ^ (((s^y)>>>0) + (k[((n-1)&3)^e]^z))>>>0)>>>0;
    v[n-1]=(v[n-1]+mx)>>>0; z=v[n-1]; }
  return v; }
function xxteaEncrypt(buf, key16){
  const outLen=(buf.length+7)&~3;
  const pad=Buffer.alloc(outLen); buf.copy(pad,0); pad.writeUInt32LE(buf.length, outLen-4);
  const v=toWords(Buffer.from(pad)); const k=toWords(key16);
  return fromWords(enc(v,k,6+Math.floor(52/v.length)));
}
module.exports={xxteaEncrypt};

'use strict';
// Tencent JCE / WUP wire format — decoder + encoder (pure Node, no deps)
//
// head byte = (tag << 4) | type ; tag >= 15 => head (15<<4)|type then 1 byte tag
//   type 0 byte(1B)  1 short(2B)  2 int(4B)  3 long(8B)  4 float(4B)  5 double(8B)
//        6 str(len1B) 7 str4(len4B) 8 map  9 list  10 struct_begin  11 struct_end
//       12 zero       13 simple_list
//
// map  := head(tag,8) size(<value>) (key(<value>) value(<value>)) * size
// struct := head(tag,10) fields... head(any,11)

const T = {
  BYTE: 0, SHORT: 1, INT: 2, LONG: 3, FLOAT: 4, DOUBLE: 5,
  STR: 6, STR4: 7, MAP: 8, LIST: 9, BEGIN: 10, END: 11, ZERO: 12, SLIST: 13,
};
const TNAME = {
  0: 'byte', 1: 'short', 2: 'int', 3: 'long', 4: 'float', 5: 'double',
  6: 'str', 7: 'str4', 8: 'map', 9: 'list', 10: 'begin', 11: 'end',
  12: 'zero', 13: 'slist',
};

// ---------------------------------------------------------------- decode
class Reader {
  constructor(buf, i = 0) { this.buf = buf; this.i = i; }
  u8() {
    if (this.i >= this.buf.length) throw new Error('eof at ' + this.i);
    return this.buf[this.i++];
  }
  take(n) {
    const v = this.buf.slice(this.i, this.i + n);
    if (v.length !== n) throw new Error('eof (need ' + n + ' at ' + this.i + ')');
    this.i += n;
    return v;
  }
}

function readHead(r) {
  const h = r.u8();
  let tag = h >> 4;
  const ty = h & 0xf;
  if (tag === 15) tag = r.u8();
  return { tag, ty, off: r.i - 1 };
}

function parseField(r) {
  const h = readHead(r);
  const n = { off: h.off, tag: h.tag, ty: h.ty, tname: TNAME[h.ty] };
  switch (h.ty) {
    case T.END: n.value = null; break;
    case T.ZERO: n.value = null; break;
    case T.BYTE: n.value = r.u8(); break;
    case T.SHORT: n.value = r.take(2).readUInt16BE(0); break;
    case T.INT: n.value = r.take(4).readUInt32BE(0); break;
    case T.LONG: {
      const b = r.take(8);
      const hi = b.readUInt32BE(0), lo = b.readUInt32BE(4);
      n.value = hi * 4294967296 + lo;
      break;
    }
    case T.FLOAT: n.value = r.take(4).readFloatBE(0); break;
    case T.DOUBLE: n.value = r.take(8).readDoubleBE(0); break;
    case T.STR: { const k = r.u8(); n.value = r.take(k); break; }
    case T.STR4: { const k = r.take(4).readUInt32BE(0); n.value = r.take(k); break; }
    case T.BEGIN: {
      n.type = 'struct';
      n.fields = [];
      for (;;) {
        // the SDK never writes the closing struct_end of the outermost
        // container: the buffer just stops after the last field.
        if (r.i >= r.buf.length) { n.end = r.i; n.eofEnd = true; break; }
        const f = parseField(r);
        if (f.ty === T.END) { n.end = f.off; break; }
        n.fields.push(f);
      }
      break;
    }
    case T.MAP: {
      n.type = 'map';
      n.size = parseField(r).value;
      n.entries = [];
      for (let i = 0; i < n.size; i++) n.entries.push([parseField(r), parseField(r)]);
      break;
    }
    case T.LIST: {
      n.type = 'list';
      n.size = parseField(r).value;
      n.items = [];
      for (let i = 0; i < n.size; i++) n.items.push(parseField(r));
      break;
    }
    case T.SLIST: {
      n.type = 'slist';
      n.size = parseField(r).value;
      n.sub = r.u8();
      n.value = r.take(n.size);
      break;
    }
    default:
      throw new Error('unknown type ' + h.ty + ' at ' + h.off);
  }
  n.len = r.i - n.off;
  return n;
}

function parse(buf, start = 0) {
  const r = new Reader(buf, start);
  const n = parseField(r);
  return { node: n, end: r.i };
}

// ---------------------------------------------------------------- encode
class Writer {
  constructor() { this.parts = []; }
  raw(b) { this.parts.push(Buffer.isBuffer(b) ? b : Buffer.from(b)); return this; }
  buf() { return Buffer.concat(this.parts); }
}

function wHead(w, tag, ty) {
  if (tag < 15) w.raw([(tag << 4) | ty]);
  else { w.raw([(15 << 4) | ty]); w.raw([tag & 0xff]); }
}
function wByte(w, tag, v) { wHead(w, tag, T.BYTE); w.raw([v & 0xff]); }
function wShort(w, tag, v) { wHead(w, tag, T.SHORT); w.raw([(v >> 8) & 0xff, v & 0xff]); }
function wInt(w, tag, v) {
  wHead(w, tag, T.INT);
  w.raw([(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]);
}
function wLong(w, tag, v) {
  wHead(w, tag, T.LONG);
  const hi = Math.floor(v / 4294967296), lo = v - hi * 4294967296;
  w.raw([(hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff,
    (lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff]);
}
function wZero(w, tag) { wHead(w, tag, T.ZERO); }
function wBody(w, tag, body) {
  if (body.length <= 0xff) { wHead(w, tag, T.STR); w.raw([body.length]); }
  else { wHead(w, tag, T.STR4); w.raw([(body.length >>> 24) & 0xff, (body.length >>> 16) & 0xff, (body.length >>> 8) & 0xff, body.length & 0xff]); }
  w.raw(body);
}
function wStr(w, tag, s) { wBody(w, tag, Buffer.from(s, 'utf8')); }
// Integers use the signed byte range for the 1-byte form: 23 -> 00 17 but
// 200 -> 01 00 c8 (verified on the port table key in both samples).
function wKey(w, v) { if (v >= -0x80 && v <= 0x7f) wByte(w, 0, v); else wShort(w, 0, v); }
function wSize(w, v) { if (v >= -0x80 && v <= 0x7f) wByte(w, 0, v); else wShort(w, 0, v); }
function wStructBegin(w, tag) { wHead(w, tag, T.BEGIN); }
function wStructEnd(w) { wHead(w, 0, T.END); }

module.exports = {
  T, TNAME, Reader, Writer, parse, parseField,
  wHead, wByte, wShort, wInt, wLong, wZero, wStr, wBody, wKey, wSize,
  wStructBegin, wStructEnd,
};

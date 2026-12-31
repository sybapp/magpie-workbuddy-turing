'use strict';
// buildPayload(env) -> Buffer : reconstructs the TuringShield p1 plaintext payload
// (the zlib-uncompressed JCE blob). Pure Node, no third-party deps.
//
// The byte layout is fixed by the SDK (see SCHEMA.md).  Every value that varies
// between runs is taken from `env`; anything missing falls back to DEFAULTS
// (run22 sample values).

const {
  T, Writer, parse,
  wByte, wShort, wInt, wLong, wStr, wZero, wKey, wSize, wStructBegin, wStructEnd,
} = require('./jce.js');
const { MAP_FIELDS } = require('./spec.js');
const DEFAULTS = require('./defaults.js');

// ---- structural constants that never vary -------------------------------
const ALT_VENDORS = [[1, 'apple'], [2, 'arm64'], [3, '109144'], [4, '']];
// tag 8 struct inside the inner struct (all empty / zero in every sample)
const TRAILER8 = [
  ['s8_str0', 0, 'str'],
  ['s8_str2', 2, 'str'],
  [null, 3, 'zero'],
  ['s8_str4', 4, 'str'],
  ['s8_str5', 5, 'str'],
];

function pick(env, key) {
  if (env && Object.prototype.hasOwnProperty.call(env, key) && env[key] !== undefined) {
    return env[key];
  }
  if (Object.prototype.hasOwnProperty.call(DEFAULTS, key)) return DEFAULTS[key];
  return '';
}

function asBuf(v) {
  if (Buffer.isBuffer(v)) return v;
  if (v && typeof v === 'object' && v.b64) return Buffer.from(v.b64, 'base64');
  if (Array.isArray(v)) return Buffer.from(v.join(','), 'utf8');
  return Buffer.from(String(v), 'utf8');
}
const asStr = (env, k) => asBuf(pick(env, k)).toString('utf8');
const asNum = (env, k) => Number(pick(env, k));

function buildPayload(env) {
  const w = new Writer();
  wStructBegin(w, 0);

  // 1) tiny map: {1:apple 2:arm64 3:109144 4:""} — arch/vendor triple
  wHeadMap(w, 0, function () { return ALT_VENDORS.length; }, ALT_VENDORS.map(([k, v]) => [k, v]));

  // 2) request timestamp (ms)
  wLong(w, 1, asNum(env, 'req_ts_ms'));

  // 3) the device struct
  wStructBegin(w, 4);
  wLong(w, 0, asNum(env, 'dev_ts_ms'));
  wStructBegin(w, 1);
  wInt(w, 0, asNum(env, 'int0_build'));
  wStr(w, 1, asStr(env, 'int1_build_str'));
  wStr(w, 2, asStr(env, 'serial'));
  wStr(w, 3, asStr(env, 'int3_build'));
  wByte(w, 4, asNum(env, 'int4_byte'));
  wStructEnd(w);

  // fingerprint map: fixed id order, values from env
  wHeadMap(w, 2, () => MAP_FIELDS.length, MAP_FIELDS.map(([id, name]) => [id, asStr(env, name)]));

  wStructBegin(w, 3);
  wStr(w, 0, asStr(env, 't3_str0'));
  wStr(w, 1, asStr(env, 't3_str1'));
  wStructEnd(w);

  wHeadMap(w, 5, () => 1, [[10, asStr(env, 'm5_rand_hex')]]);

  wStructBegin(w, 8);
  for (const [key, tag, kind] of TRAILER8) {
    if (kind === 'zero') wZero(w, tag);
    else wStr(w, tag, asStr(env, key));
  }
  wStructEnd(w);
  wStructEnd(w); // closes tag 4

  wByte(w, 5, asNum(env, 'err_code'));
  wStr(w, 6, asStr(env, 'err_text'));
  wStr(w, 7, asStr(env, 'signkey_line'));
  // NOTE: the SDK does not emit a closing struct_end for the outermost
  // container; the buffer simply ends after tag 7 (verified on 12 samples).
  return w.buf();
}

// map with size + pairs, values written as strings (tag 1) or raw buffers
function wHeadMap(w, tag, sizeFn, pairs) {
  const { wHead } = require('./jce.js');
  wHead(w, tag, T.MAP);
  const size = sizeFn();
  wSize(w, size);
  for (const [k, v] of pairs) {
    wKey(w, k);
    if (Buffer.isBuffer(v)) {
      wHead(w, 1, v.length <= 0xff ? T.STR : T.STR4);
      if (v.length <= 0xff) w.raw([v.length]);
      else w.raw([(v.length >>> 24) & 0xff, (v.length >>> 16) & 0xff, (v.length >>> 8) & 0xff, v.length & 0xff]);
      w.raw(v);
    } else {
      wStr(w, 1, v);
    }
  }
}

// ---- env extraction from an existing payload (used by verify.js) --------
function extractPayload(buf) {
  const { node } = parse(buf);
  const env = {};
  const kv = (n) => n.value === null ? '' : n.value.toString('utf8');
  const top = node;
  const map0 = top.fields[0];
  const [, reqTs, devStruct, b5, s6, s7] = top.fields;
  env.req_ts_ms = reqTs.value;
  env.dev_ts_ms = devStruct.fields[0].value;
  const s1 = devStruct.fields[1];
  env.int0_build = s1.fields[0].value;
  env.int1_build_str = kv(s1.fields[1]);
  env.serial = kv(s1.fields[2]);
  env.int3_build = kv(s1.fields[3]);
  env.int4_byte = s1.fields[4].value;
  const mapFp = devStruct.fields[2];
  const byId = new Map();
  for (const [k, v] of mapFp.entries) byId.set(k.value, v);
  for (const [id, name] of MAP_FIELDS) env[name] = kv(byId.get(id));
  const t3 = devStruct.fields[3];
  env.t3_str0 = kv(t3.fields[0]);
  env.t3_str1 = kv(t3.fields[1]);
  const m5 = devStruct.fields[4];
  env.m5_rand_hex = kv(m5.entries[0][1]);
  const t8 = devStruct.fields[5];
  const grab = (tag) => {
    const f = t8.fields.find((x) => x.tag === tag);
    return f && f.value !== null && Buffer.isBuffer(f.value) ? f.value.toString('utf8') : '';
  };
  env.s8_str0 = grab(0); env.s8_str2 = grab(2); env.s8_str4 = grab(4); env.s8_str5 = grab(5);
  env.err_code = b5.value;
  env.err_text = kv(s6);
  env.signkey_line = kv(s7);
  void map0;
  return env;
}

module.exports = { buildPayload, extractPayload, DEFAULTS, MAP_FIELDS };

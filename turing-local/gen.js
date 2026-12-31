// TuringShield device token generator — pure Node (no SDK, no native addon)
// token = `v3:${b64(p1)}#0#${b64(p3)}`
//   p1 = 0x01 ‖ RSA-2048-PKCS1(20-byte random ascii) ‖ XXTEA(zlib(protobuf payload), MD5(key20))
//   p3 = IV(16) ‖ AES-256-CBC-PKCS7(zlib(json), SHA256(signKey))
const crypto = require('crypto'), fs = require('fs'), zlib = require('zlib');
const { xxteaEncrypt } = require('./xxtea.js');
const PUB = JSON.parse(fs.readFileSync(__dirname + '/pubkey.json', 'utf8'));

const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function randStr(n, alpha = ALNUM) {
  const b = crypto.randomBytes(n); let s = '';
  for (let i = 0; i < n; i++) s += alpha[b[i] % alpha.length];
  return s;
}

function rsaEncryptPkcs1(msg) {
  const n = BigInt('0x' + PUB.n), e = BigInt('0x' + PUB.e), k = PUB.bytes;
  if (msg.length > k - 11) throw new Error('message too long');
  const ps = crypto.randomBytes(k - msg.length - 3);
  for (let i = 0; i < ps.length; i++) while (ps[i] === 0) ps[i] = crypto.randomBytes(1)[0];
  const em = Buffer.concat([Buffer.from([0, 2]), ps, Buffer.from([0]), msg]);
  let m = 0n; for (const byte of em) m = (m << 8n) | BigInt(byte);
  let c = 1n, base = m, ex = e;
  while (ex > 0n) { if (ex & 1n) c = (c * base) % n; base = (base * base) % n; ex >>= 1n; }
  return Buffer.from(c.toString(16).padStart(k * 2, '0'), 'hex');
}

function buildP1(templatePayload, key20) {
  const z = zlib.deflateSync(templatePayload);
  const body = xxteaEncrypt(z, crypto.createHash('md5').update(key20).digest());
  return Buffer.concat([Buffer.from([1]), rsaEncryptPkcs1(Buffer.from(key20)), body]);
}

const DEFAULT_ENV = {
  '1': 'oci-a1', '2': 'arm64', '3': 'arm64', '4': 'Darwin 25.4.0(25E246)', '5': '26.4.0',
  '6': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)',
  '7': 'Etc/UTC', '10': 'en-US', '11': 'Ethernet', '13': 'NO',
  '14': '', '15': '', '16': '[]', '18': '[]',
};

function buildP3(signKey, env = {}) {
  const now = Date.now();
  const e = Object.assign({}, DEFAULT_ENV, env);
  e['8'] = new Date(now).toUTCString().replace('GMT', 'UTC');
  e['9'] = String(env['9'] != null ? env['9'] : require('os').uptime());
  e['12'] = env['12'] || Object.values(require('os').networkInterfaces()).flat()
    .filter((i) => i && !i.internal).map((i) => i.address).join(',');
  e['17'] = String(now);
  e['20'] = env['20'] || 'Generic GPU;;0x0000,;;0x0000';
  const json = JSON.stringify(e);
  const iv = crypto.randomBytes(16);
  const c = crypto.createCipheriv('aes-256-cbc', crypto.createHash('sha256').update(signKey).digest(), iv);
  const ct = Buffer.concat([c.update(zlib.deflateSync(Buffer.from(json))), c.final()]);
  return Buffer.concat([iv, ct]);
}

// payload 尾部内嵌了本次运行的 signKey（32 字符），必须与 p3 的 AES key 保持一致
function rebindSignKey(payload, oldSignKey, newSignKey) {
  const from = Buffer.from(oldSignKey), to = Buffer.from(newSignKey);
  if (from.length !== to.length) throw new Error('signKey length mismatch');
  const i = payload.indexOf(from);
  if (i < 0) return payload; // 模板里没有内嵌 signKey：原样使用
  const out = Buffer.from(payload); to.copy(out, i);
  return out;
}

function requirePayloadBuilder() {
  return require('./build.js');
}

function buildToken({ payloadTemplate, templateSignKey, signKey = randStr(32), key20 = randStr(20), env, accountKey } = {}) {
  let payload;
  let payloadEnv = env || null;
  if (payloadTemplate) {
    payload = templateSignKey ? rebindSignKey(payloadTemplate, templateSignKey, signKey) : payloadTemplate;
  } else {
    // 无模板：按 env 现场构造 46.7KB payload（JCE 编码，见 ../schema/build.js）
    const { localEnv } = require('./mkenv.js');
    const { buildPayload } = requirePayloadBuilder();
    payloadEnv = localEnv({ ...(env || {}), signKey, accountKey });
    payload = buildPayload(payloadEnv);
  }
  const p1 = buildP1(payload, key20);
  // p3 与 payload 描述的是同一台机器：主机名/uptime 从 payload env 对齐
  const p3env = { ...(env || {}) };
  if (payloadEnv) {
    p3env['1'] = p3env['1'] || payloadEnv.f4022_cpu_brand;
    p3env['9'] = payloadEnv.f4069_uptime_secs;
  }
  const p3 = buildP3(signKey, p3env);
  return { token: `v3:${p1.toString('base64')}#0#${p3.toString('base64')}`, signKey, key20, p1, p3 };
}

module.exports = { buildToken, buildP1, buildP3, rebindSignKey, randStr, rsaEncryptPkcs1 };

if (require.main === module) {
  const template = process.argv[2] ? fs.readFileSync(process.argv[2]) : null;
  const t = buildToken({ ...(template ? { payloadTemplate: template } : {}), accountKey: process.argv[3] || '' });
  process.stdout.write(JSON.stringify({ token: t.token, signKey: t.signKey, key20: t.key20 }) + '\n');
}

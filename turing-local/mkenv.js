'use strict';
// mkenv.js —— 生成本机环境的 payload env
// 稳定字段（硬件/系统身份）沿用 run22 样本；运行时字段按当前系统现算。
const os = require('os');
const crypto = require('crypto');
const fs = require('fs');

const DEFAULTS = require('./defaults.js');
const { buildErrText, synthesizePointer } = require('./errtext.js');

const up = (() => { try { return os.uptime(); } catch { return 0; } })();
const boot = Math.round(Date.now() / 1000 - up);

function diskFree() {
  try {
    const s = fs.statfsSync('/');
    return String(s.bavail * s.bsize);
  } catch { return DEFAULTS.f4005_disk_bytes2; }
}

function diskTotal() {
  try {
    const s = fs.statfsSync('/');
    return String(s.blocks * s.bsize);
  } catch { return DEFAULTS.f4006_disk_bytes; }
}

function memSize() {
  try {
    const m = /MemTotal:\s+(\d+)\s+kB/.exec(fs.readFileSync('/proc/meminfo', 'utf8'));
    if (m) return String(Number(m[1]) * 1024);
  } catch {}
  return DEFAULTS.f4007_memsize;
}

function cpuFreq() {
  try {
    const m = /cpu MHz\s*:\s*([0-9.]+)/.exec(fs.readFileSync('/proc/cpuinfo', 'utf8'));
    if (m) return String(Math.round(Number(m[1]) * 1e6));
  } catch {}
  return DEFAULTS.f4070_cpu_freq;
}

// 网卡地址：4009 = "iface:ipv4,iface:ipv6"（IPv6 的冒号写成 %3a）
//           4078 = "iface;addr,iface;addr"（分隔符是 ;，IPv6 原样）
function ifaceLists() {
  const v4 = [], all = [];
  const nets = os.networkInterfaces();
  for (const [name, addrs] of Object.entries(nets)) {
    for (const a of addrs || []) {
      if (!a || a.internal) continue;
      if (a.family === 'IPv4') {
        v4.push(`${name}:${a.address}`);
        all.push(`${name};${a.address}`);
      } else if (a.family === 'IPv6') {
        v4.push(`${name}:${a.address.replace(/:/g, '%3a')}`);
        all.push(`${name};${a.address}`);
      }
    }
  }
  if (!v4.length) return null;
  return { f4009_iface_ipv4: v4.join(','), f4078_ipv6_addresses: all.join(',') };
}

const GPU_INFO = 'Generic GPU;;0x0000,;;0x0000';

// 账号级设备身份：同一台机器上多个 WorkBuddy 账号必须各自有一套稳定但彼此不同的
// 设备指纹字段，否则上游会把「同一设备 token 挂多个账号」当成异常（429）。
// 以 accountKey 做确定性派生，同一账号每次生成的字段保持不变。
const SERIAL_ALPHABET = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
function accountIdentity(accountKey) {
  const key = String(accountKey || '');
  const hex = (label, n = 32) => crypto.createHash('sha256').update('wbturing-device-v1\n' + label + '\n' + key).digest('hex').slice(0, n);
  const up = (x) => x.toUpperCase();
  const uuidFrom = (h) => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
  const serialBytes = crypto.createHash('sha256').update('wbturing-device-v1\nserial\n' + key).digest();
  let serial = '';
  for (let i = 0; i < 16; i++) serial += SERIAL_ALPHABET[serialBytes[i] % SERIAL_ALPHABET.length];
  const md5 = (label, upper) => { const d = crypto.createHash('md5').update('wbturing-device-v1\n' + label + '\n' + key).digest('hex'); return upper ? d.toUpperCase() : d; };
  return {
    serial,
    f4034_device_uuid: uuidFrom(up(hex('uuid', 32))),
    f4002_volume_uuid: 'V' + uuidFrom(up(hex('volume', 32))),
    f4022_cpu_brand: 'mac-' + hex('host', 6),
    f4057_os_uname: `Darwin,25.4.0,199506,25E246,${up(hex('uname', 64))},nil`,
    f4058_md5_a: md5('md5a', false),
    f4049_md5_b: md5('md5b', true),
    f4047_md5_c: md5('md5c', true),
    f4079_md5_d: md5('md5d', false),
  };
}

// 只覆盖「每次运行必然变化」的字段（见 schema/SCHEMA.md §4 差异表）
function localEnv(opts = {}) {
  const accountKey = opts.accountKey || '';
  const clean = { ...opts };
  delete clean.accountKey;
  const now = Date.now();
  const env = { ...DEFAULTS, ...clean };
  env.req_ts_ms = now;
  env.dev_ts_ms = now;
  env.f4004_now_epoch = (now / 1000).toFixed(6);
  env.f4069_uptime_secs = String(up);
  env.f4003_boot_epoch = String(boot);
  env.f4005_disk_bytes2 = diskFree();
  env.m5_rand_hex = crypto.randomBytes(9).toString('hex');
  // err_text = "TSLocalErrorDomain: 21(<NSError description>)"；唯一自由变量是 UserInfo 的堆地址
  if (!clean.err_text) env.err_text = buildErrText({ code: Number(env.err_code || 21), pointerHex: synthesizePointer() });
  if (clean.signKey) env.signkey_line = 'v ' + clean.signKey;
  // 主机名 / 网卡 IP / GPU / 内存 / 磁盘 / 核数 / 主频：按当前环境现算，保证 payload 与 p3 不打架
  env.f4022_cpu_brand = clean.hostname || os.hostname();
  const ips = ifaceLists();
  if (ips) Object.assign(env, ips);
  env.f4077_gpu = GPU_INFO;
  env.f4007_memsize = memSize();
  env.f4006_disk_bytes = diskTotal();
  env.f4051_cpu_cores = String(os.cpus().length);
  env.f4070_cpu_freq = cpuFreq();
  if (accountKey) {
    Object.assign(env, accountIdentity(accountKey));
    if (clean.hostname) env.f4022_cpu_brand = clean.hostname;
  }
  return env;
}

module.exports = { localEnv, accountIdentity, DEFAULTS, GPU_INFO };

if (require.main === module) {
  const e = localEnv();
  const diff = Object.entries(e).filter(([k, v]) => String(v) !== String(DEFAULTS[k]));
  console.log('变化的字段：');
  for (const [k, v] of diff) console.log(`  ${k}: ${String(DEFAULTS[k]).slice(0, 40)}  ->  ${String(v).slice(0, 40)}`);
}

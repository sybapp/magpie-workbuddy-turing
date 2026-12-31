'use strict';
// errtext.js — synthesise TuringShield's payload field `root[5] err_text`
// (the 209-byte UTF-8 string) instead of copying a sample value.
//
// Reverse-engineered in REPORT.md (same directory). Summary of the format:
//
//   err_text = DOMAIN + ": " + CODE + "(" + NSError.description + ")"
//   NSError.description (CoreFoundation CFError format):
//            = 'Error Domain=' + DOMAIN + ' Code=' + CODE + ' "' + LOCALIZED_DESC + '"'
//              + (userInfo ? ' UserInfo=' + PTR + ' {' + ENTRIES + '}' : '')
//
// where, for the failure state we actually see (Shark skin return code 15):
//   DOMAIN        = 'TSLocalErrorDomain'                 (literal, cfstring @0x8af00)
//   CODE          = 21                                   (== root[4] err_code)
//   LOCALIZED_DESC= 'The operation couldn’t be completed. ' + failureReason
//   failureReason = 'Shark skin return code: 15'          (format @"Shark skin return code: %d")
//   PTR           = address of the userInfo NSDictionary  <-- the ONLY free variable
//   ENTRIES       = 'NSLocalizedFailureReason=' + failureReason   (', '-joined)
//
// Pure Node, no dependencies.

const DOMAIN_DEFAULT = 'TSLocalErrorDomain';
const CODE_DEFAULT = 21;
const REASON_DEFAULT = 'Shark skin return code: 15';
const USERINFO_KEY_DEFAULT = 'NSLocalizedFailureReason'; // CF prints the key w/o the "ErrorKey" suffix
const LOCALIZED_PREFIX = 'The operation couldn’t be completed. '; // NOTE U+2019 (3 UTF-8 bytes)

// ---------------------------------------------------------------------------
// pointer helpers
// ---------------------------------------------------------------------------

// Format like printf("%p"): "0x" + lowercase hex, no padding.
function fmtPointer(p) {
  if (typeof p === 'bigint') return '0x' + p.toString(16);
  if (typeof p === 'number') {
    if (!Number.isFinite(p) || p < 0) throw new RangeError('pointerHex: bad number ' + p);
    return '0x' + Math.trunc(p).toString(16);
  }
  const s = String(p).trim().toLowerCase();
  if (!/^0x[0-9a-f]+$/.test(s)) throw new TypeError('pointerHex must look like 0x600001749940, got ' + JSON.stringify(p));
  return s;
}

// A plausible userInfo-dictionary heap address on 64-bit Darwin:
// the observed samples are 0x600001749940 / 0x600001749e40, i.e. the
// "malloc medium / xzone" region that starts at 0x600001000000.
function synthesizePointer(rand = Math.random) {
  const lo = Math.floor(rand() * 0x1000000); // 24 bits
  return '0x600001' + lo.toString(16).padStart(6, '0');
}

// ---------------------------------------------------------------------------
// builder
// ---------------------------------------------------------------------------

/**
 * buildErrText({ code, domain, failureReason, pointerHex, localizedDescription,
 *                userInfo, userInfoKey }) -> string
 *
 * Everything except `pointerHex` is derivable; `pointerHex` defaults to a
 * synthesised plausible value.
 */
function buildErrText(opts = {}) {
  const domain = opts.domain === undefined ? DOMAIN_DEFAULT : String(opts.domain);
  const code = opts.code === undefined ? CODE_DEFAULT : Number(opts.code);
  if (!Number.isInteger(code)) throw new TypeError('code must be an integer, got ' + opts.code);

  const reason = opts.failureReason === undefined ? REASON_DEFAULT : String(opts.failureReason);

  const localized =
    opts.localizedDescription !== undefined
      ? String(opts.localizedDescription)
      : reason
        ? LOCALIZED_PREFIX + reason
        : // CF's fallback when no NSLocalizedFailureReason/NSLocalizedDescription is set;
          // never observed in the samples, kept for completeness.
          LOCALIZED_PREFIX + '(' + domain + ' error ' + code + '.)';

  // userInfo entries: [{key, value}] — default is the single failure-reason pair.
  let entries;
  if (opts.userInfo !== undefined) {
    entries = opts.userInfo.map((e) => [String(e.key), String(e.value)]);
  } else if (reason) {
    entries = [[opts.userInfoKey === undefined ? USERINFO_KEY_DEFAULT : String(opts.userInfoKey), reason]];
  } else {
    entries = []; // nil/filtered userInfo -> CF omits the whole " UserInfo=..." section
  }

  const desc = rootErrorText(opts, domain, code, localized, entries);
  return domain + ': ' + code + '(' + desc + ')';
}

// The CoreFoundation part: `Error Domain=… Code=… "…"[ UserInfo=%p {k=v}]`
function rootErrorText(opts, domain, code, localized, entries) {
  let s = 'Error Domain=' + domain + ' Code=' + code + ' "' + localized + '"';
  if (entries && entries.length) {
    const ptr = opts.pointerHex === undefined ? synthesizePointer(opts.rand) : fmtPointer(opts.pointerHex);
    s += ' UserInfo=' + ptr + ' {' + entries.map(([k, v]) => k + '=' + v).join(', ') + '}';
  }
  return s;
}

// ---------------------------------------------------------------------------
// parser / normaliser (for tests and for "variable-blind" byte comparison)
// ---------------------------------------------------------------------------

const RE_FULL =
  /^(?<domain>[^:]+): (?<code>-?\d+)\(Error Domain=(?<domain2>[^ ]+) Code=(?<code2>-?\d+) "(?<localized>[\s\S]*)"(?: UserInfo=(?<ptr>0x[0-9a-f]+) \{(?<entries>[\s\S]*)\})?\)$/;

function parseErrText(s) {
  const m = RE_FULL.exec(String(s));
  if (!m) return null;
  const g = m.groups;
  const entries = g.entries === undefined ? [] : g.entries.split(', ').map((kv) => {
    const i = kv.indexOf('=');
    return { key: kv.slice(0, i), value: kv.slice(i + 1) };
  });
  return {
    domain: g.domain,
    code: Number(g.code),
    localizedDescription: g.localized,
    pointerHex: g.ptr === undefined ? undefined : g.ptr,
    userInfo: entries,
  };
}

// Replace the only run-varying part so two samples from different runs compare equal.
function normalizeErrText(s, placeholder = '0xPTR') {
  return String(s).replace(/UserInfo=0x[0-9a-f]+/g, 'UserInfo=' + placeholder);
}

module.exports = {
  buildErrText,
  parseErrText,
  normalizeErrText,
  synthesizePointer,
  fmtPointer,
  DOMAIN_DEFAULT,
  CODE_DEFAULT,
  REASON_DEFAULT,
  LOCALIZED_PREFIX,
};

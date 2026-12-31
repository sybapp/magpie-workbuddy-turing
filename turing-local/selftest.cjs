'use strict';
const assert = require('assert');
const { makeToken } = require('./token.cjs');

const a = makeToken({ accountKey: 'selftest-a|' });
const a2 = makeToken({ accountKey: 'selftest-a|' });
const b = makeToken({ accountKey: 'selftest-b|' });
assert.ok(a.token.startsWith('v3:'), 'token prefix');
assert.ok(a.token.length > 1000, 'token length');
assert.ok(a.token.includes('#0#'), 'token separator');
assert.ok(a2.token.startsWith('v3:'), 'second token valid');
assert.notStrictEqual(a.signKey, b.signKey, 'signKey random');
assert.notStrictEqual(a.token, b.token, 'per-account token');
console.log(JSON.stringify({ ok: true, tokenLen: a.token.length, signKeyLen: a.signKey.length, key20Len: a.key20.length, distinct: a.token !== b.token }));

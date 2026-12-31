'use strict';
// token.cjs —— 本地 WorkBuddy CN X-Device-Token（Turing v3）生成入口
// 零依赖、纯 Node（>= 18），不需要 SDK / wine / 网络。
//
//   const { makeToken } = require('./token.cjs')
//   const { token, signKey, key20 } = makeToken({ accountKey: 'uid|enterpriseId' })
//
// CLI:
//   node token.cjs                       # 使用默认设备身份
//   node token.cjs "uid|enterpriseId"    # 按账号派生独立设备身份
const { buildToken } = require('./gen.js');

function makeToken(opts) {
  return buildToken(opts || {});
}

module.exports = { makeToken };

if (require.main === module) {
  try {
    const accountKey = process.argv[2] || '';
    const r = makeToken({ accountKey });
    process.stdout.write(JSON.stringify({ token: r.token, signKey: r.signKey, key20: r.key20 }) + '\n');
  } catch (e) {
    process.stderr.write('makeToken failed: ' + (e && e.message) + '\n');
    process.exit(1);
  }
}

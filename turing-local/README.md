# turing-local

纯 Node.js（>= 18）、零依赖的 WorkBuddy CN Turing v3 `X-Device-Token` 生成器。

```bash
node token.cjs                        # 输出 { token, signKey, key20 }
node token.cjs "uid|enterpriseId"     # 按账号派生独立设备身份
npm test                              # 等价于 node selftest.cjs
```

插件默认使用本目录，调用 `token.cjs` 的 `makeToken({ accountKey })`；设置 `WORKBUDDY_TURING_LOCAL=0` 可退回 SDK/file 模式。

文件：

- `gen.js`：p1/p3 组装（RSA-2048 PKCS#1、XXTEA、AES-256-CBC、SHA256）
- `build.js` `jce.js` `spec.js` `defaults.js`：JCE/WUP 编码与 59 字段模板
- `mkenv.js`：按当前系统与账号派生设备环境字段
- `errtext.js`：`err_text` 合成
- `xxtea.js` `pubkey.json`：XXTEA 与 RSA 公钥

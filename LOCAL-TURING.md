# 本地 Turing v3 token 模式（fork 附加功能）

本 fork 在 upstream `wscffaa/magpie-workbuddy-turing` 的基础上增加了：

- **纯 JavaScript 离线生成** WorkBuddy CN `X-Device-Token`（`v3:`），不需要 TuringShield SDK、Wine、macOS 或网络
- **按 WorkBuddy 账号隔离设备 token**：同一台机器登录多个账号时，每个账号得到独立设备指纹（serial / UUID / hostname / uptime 等）
- 上报埋点 `machineId` 同样按账号隔离，避免多账号被识别为同一设备

## 启用

本地 token 生成是**默认行为**，不需要任何环境变量。

如果需要退回 upstream 的 SDK / file / Wine / macOS native 探测链，设置：

```bash
WORKBUDDY_TURING_LOCAL=0
```

显式设置 `WORKBUDDY_DEVICE_TOKEN_FILE` 时仍优先使用该文件（除非同时设置 `WORKBUDDY_TURING_LOCAL=1`）。

## 生成器

`turing-local/` 是独立、零依赖的 Node.js（>= 18）实现：

```bash
node turing-local/token.cjs                        # JSON: { token, signKey, key20 }
node turing-local/token.cjs "uid|enterpriseId"     # 按账号派生设备身份
npm run test:local                                 # 自检
```

作为模块：

```js
const { makeToken } = require('./turing-local/token.cjs')
const { token } = makeToken({ accountKey: 'uid|enterpriseId' })
```

`accountKey` 由插件按 `uid|enterpriseId` 传入；同一账号保持稳定，不同账号必须不同。

## token 结构

```
v3:<base64(p1)>#0#<base64(p3)>

p1 = 0x01 ‖ RSA-2048-PKCS1(20 字节 key20) ‖ XXTEA(zlib(JCE/WUP payload), MD5(key20))
p3 = IV(16) ‖ AES-256-CBC-PKCS7(zlib(JSON env), SHA256(signKey))
```

`payload` 尾部内嵌本次 `signKey`，与 `p3` 的 AES key 同源；主机名、网卡、CPU、内存、磁盘、核数等按当前运行环境现算。

## 安装

```bash
magpie plugin add github:sybapp/magpie-workbuddy-turing
```

或固定到某个 commit：

```bash
magpie plugin add github:sybapp/magpie-workbuddy-turing#<commit>
```

建议在 Magpie 里关闭该插件的自动更新（`magpie plugin autoupdate <name> off`），需要升级时再手动同步 upstream。

## 说明

- 本 fork 的 token 是自造设备令牌，服务端是否接受、账号是否触发风控由上游服务决定；请只用于自己有权使用的账号。
- `turing-local/` 中的公钥、JCE 字段模板与 XXTEA/AES 格式来自对 WorkBuddy CN 客户端的逆向分析，仅用于互操作研究。
- 与 upstream 同步时：`git remote add upstream https://github.com/wscffaa/magpie-workbuddy-turing`、`git fetch upstream`、`git rebase upstream/main`，然后重跑 `npm test` 与 `npm run test:local`；若 upstream 修改了 `turing-token.mjs` / `index.mjs` 的相关函数，需要重新适配本地补丁。

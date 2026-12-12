# Focus Forge 0.5.0-alpha · 人物、角色与任用验收记录

core `schemaVersion=2`、工程包装 `formatVersion=3`、稳定原生文件 UID、谱系和整份文本合并规则不变。本版从 0.4.0 发布提交 `9c88c2dee4d9635563103d1c490df5e21c579097` 建立独立分支；旧发行、旧测试记录和私有 v6 保留。全部结果 `engineVerified=false`，没有运行游戏。

## 当前源实跑

Windows，Node.js **v24.21.0**，Microsoft Edge **159.0.4402.55**。要求 Node.js 22+，无需 npm install。下表是 2026-12-12T22:01–22:04Z（北京时间 2026-12-13 06:01–06:04）本轮真实结果，所有通过轮次退出码为 0。

| 命令 | 结果 | 覆盖 |
|---|---:|---|
| `node test-core.cjs` | 30/30 PASS | 原生编译、引用、ZIP、旧 schema1 原始输出兼容 |
| `node test-project.cjs` | 28/28 PASS | 指纹、谱系、三方合并、旧 wrapper 迁移 |
| `node test-project-v3.cjs` | 30/30 PASS | 文件 UID、路径碰撞、全文冲突、512 祖先、UTF-8 预算 |
| `node test-native-import.cjs` | 33/33 PASS | strict 子集、旧包、篡改／额外文件与路径负例 |
| `node test-country.cjs` | 25/25 PASS | 政治、外交、陆军、初始科技与正确 setter |
| `node test-state.cjs` | 24/24 PASS | 州表单目录、作用域、保存／合并／原生往返与真实旧输出 |
| `node test-characters.cjs` | 32/32 PASS | 人物／instance／角色、Unicode、费用、共享候选、opaque traits、历史 0.4 原始输出 |
| `node test-browser.cjs` | 52/52 PASS | 基础编辑、真实下载、离线帮助、窄屏和工程保持 |
| `node test-country-browser.cjs` | 54/54 PASS | 四优先模块、JSON／ZIP、重导入、二次导出、恢复 |
| `node test-state-browser.cjs` | 47/47 PASS | 州全部目录、可信输入、两次 GUID ZIP 和磁盘目录回导 |
| `node test-characters-browser.cjs` | 67/67 PASS | 人物五角色、四头像引用、五任用、真实 JSON／两次 ZIP、Unicode／十进制／共享候选／opaque traits |
| `node test-workflows.cjs` | 14 场景／89 断言 PASS | 600 次可信输入、长历史、迁移、三方合并、严格导入 |

七套单元合计 **202 项**。五套浏览器使用各自独占的无头进程和隔离 profile，不使用日常浏览器；功能源前后 SHA-256 相同，无应用外部请求或运行时错误。每套报告核对当前 12 份功能文件（包括人物模块和离线 FAQ）。

源目录报告名与 SHA-256：

| 报告 | SHA-256 |
|---|---|
| `browser-2026-12-12T22-04-52-812Z/summary.json` | `952330364e9aa362298244d798bbf1dd7c793446ecf9c9b169e1540d5e850c1d` |
| `country-browser-2026-12-12T22-01-28-172Z/summary.json` | `cdf0ca351432009222f111880425767b0ab7c1f7a7503b36693f1bf1f9b71d53` |
| `state-browser-2026-12-12T22-01-25-358Z/summary.json` | `ae82fbd3cd7621d6044cb854ff6974d779f0d520a67503aa4c74ab6f5cdcca83` |
| `characters-browser-2026-12-12T22-01-22-119Z/summary.json` | `a681988bd2f27a57c7efcf6b81c5e35505cb16abca9b4722929b13c7856fee92` |
| `workflows-2026-12-12T22-01-30-516Z/summary.json` | `3d6902fd3c5c0ca6440796d6369e56acadacc5071fd41c61df7920a1aa9e4982` |

首轮基础浏览器帮助检查观察到两个新页面目标，未满足恰好一个的断言。失败报告保留；仅给失败详情增加目标身份记录，严格断言未放宽。复跑通过。该暂态现象的根因未据此宣布已解决。更早的失败、早轮次报告和历史 TESTED 文件均保留，不覆盖。

## 人物专项与兼容

- 六份完全原创 AAA／BBB 文件含人物根、两个 instance、五类角色、四头像引用和五国家任用；未知字段、注释、BOM、CRLF、重复日期／角色、IF 与 TAG 分支保留，不推断运行时分支。
- 字母起始、后续 Unicode 字母／组合标记／数字／`_.-`、最多 128 码点的 ID 精确保形；组合与分解拼写是不同身份。文件 ID 仍沿用原 ASCII 规则。新增、招募、JSON／ZIP 往返检查不做 NFC 或大小写合并。
- 顾问费用支持 0–1000000 有限十进制并保留 `175.500`／`176.250` 等原文；技能仍为整数。拒绝布尔、空值、十六进制、分隔符、字符串指数与越界。
- 共享 idea_token 保留所有候选的文件、人物、角色、instance 和完整 AST 索引；依赖与警告都带候选，不擅自选取或推断条件互斥。逗号／变量 traits 原文保留，逐项添加／编辑／移除原子阻止猜测。
- malformed 角色、比较操作符、重复标量、错误日期与歧义提拔保持可修复草稿；错误返回诊断而非崩溃，当前导出／合并受阻。
- wrapper3 保存／重开／恢复、稳定 UID 和整文件冲突；真实工程 JSON 及两个独立 GUID 绑定 ZIP，独立 CRC、磁盘解压目录回导、明确二次编辑再导出，未选原文精确一致。
- 当前 `character-role-v1`、历史 state-only 0.4 与更早完整包分别序列化；全部预期文件／字节核对且禁止额外／缺失／更改，随后对旧包做当前规则复检。原文问题保留草稿，不删除未知项制造成功。

真实冻结 0.4 编译器对自写负顾问费用夹具生成的便携证据是 `test-fixtures/characters-legacy-v040.json`，源提交 `9c88c2dee4d9635563103d1c490df5e21c579097`。固定旧 ZIP SHA-256：

```text
db378b3d815dc23c80db815d9ddb69ca975df4e9ed465a797293be223cfa9a84
```

## 功能源冻结

| 文件 | SHA-256 |
|---|---|
| `native-characters.js` | `419934a95a6e88080cd2620978f514c2e4cdc7a0689fb2004e59ee80f2710e8e` |
| `native-states.js` | `b65fb833e681a8fa89340c2591169651f83837952a2c23701defdc473545181e` |
| `native-workspace.js` | `251acfa2c7af75e6ddba7b3c41a81c36f10775effdf17f53f0c35492e617eea3` |
| `native-ui.js` | `8cc81532553c6f1f7035e4e789406390e6256aacef16ba5a973f853976b2d6e9` |
| `core.js` | `d18efa29b6ac3dc5afb7396b1d0083fabf1e8630d2b7d30fe9e2b254def210f7` |
| `native-import.js` | `5a96bc42dc87f45bcc823029d59a4bd9424a268e1c7bdc6c0e58ca6beb00414b` |
| `FAQ.html` | `98bcd5fd470bb0d292078959aa8aea5f86bd4db0589edc8fa21b2c137fac98fd` |

离线帮助有 26 问答；真实可信点击打开本地新标签，noopener／noreferrer、420px 窄屏与无外部请求通过，关闭后工程、dirty、视图和恢复槽逐字相同。

## 发行包与剩余工作边界

打包器和独立验包器分别维护相同的 **57 份显式白名单**，加 release-manifest 共 **58 条 ZIP 条目**。独立验包器检查 STORE、UTF-8、本地头／中央目录／EOCD、路径、CRC32、每份 SHA-256 与原文件字节，解压目标须全新。实际候选 ZIP 的解压重跑、报告和四附件哈希写入独立 verification JSON；该记录不提前声明发布或私有移植成功。上传后回读四附件核对长度、摘要和字节，Node22／24 CI 另行核对。

Windows 目录选择器在很深路径可能读取失败；用 `FOCUS_FORGE_TEST_OUT` 指定较短的新目录，保留失败证据，不删源文件。人物样例缺国家、特质、意识形态、槽位、地图与图像外部定义，不是完整可玩 MOD。没有全部游戏内容表单、全条件求值、人物关系、头像二进制编辑、直接 ZIP 输入或自然语言自动编译。

私有 Terra Dawn v7 仅在独立版公开回读后生成新副本；保留 56 树／5233 国策、807 份原文与已有身份，旧 v6 和玩家 r20-hf1 不动。私有原文、工程、备注、profile、凭据不进公开仓库。游戏、存档和设置保持原样，其余系统按 COVERAGE 继续扩展。

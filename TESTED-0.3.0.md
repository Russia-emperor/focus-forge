# Focus Forge 0.3.0-alpha · 实际测试记录

本记录对应 2026-12-12 冻结的独立工具。核心 `schemaVersion=2`，保存文档 `formatVersion=3`。所有检查均为静态、Node 或浏览器文件往返验证，`engineVerified=false`。历史 [0.2 测试记录](TESTED.md)保持原字节，不能作为新增能力通过证明。

## 最终追加帮助后的实跑结果

帮助按钮与 [离线 Q&A](FAQ.html)加入后重新冻结页面；本节取代下方“帮助入口追加前”轮次作为最终页面证据，下方旧轮次和其哈希原样保留作历史记录。

| 套件 | 本轮报告目录 | 实际结果 |
|---|---|---|
| 基础编辑器与帮助 | `browser-2026-12-12T07-47-45-279Z` | 52/52 checks PASS，保留旧48项＋新增4项 |
| 国家工作区 | `country-browser-2026-12-12T07-43-27-284Z` | 41/41 checks PASS |
| 工作流 | `workflows-2026-12-12T07-43-33-223Z` | 14/14场景、89/89断言 PASS |

进程退出码均为0。基础套件用真实鼠标可信事件点击帮助入口，Target前后对比确认只打开一个FAQ新标签；展开21个Q&A核对安装目录、描述符、本地化、history、工程JSON和验证边界。帮助页重载只有本地文件请求，420px窄屏无横向溢出，`window.opener===null`；关闭后完整工程文档、未保存状态、画布视图和localStorage所有键值精确相同。未启动游戏，`engineVerified=false`。

最终10份功能源码测试前后哈希一致，其中新增／变化文件为：

| 文件 | SHA-256 |
|---|---|
| [index.html](index.html) | `398ad1c670afd02508de9c6627b52777677bf4f2cabd2fe45111d36490a03a43` |
| [style.css](style.css) | `0a10854abbfbe86321148827e37fbf7a6fb4eb4c7f9b9d61f751e1f31319404c` |
| [FAQ.html](FAQ.html) | `6d8143b638e0c91284103cd755a2fe6eece0a23a5eb7a71745faa90736f8ce5c` |
| [test-browser.cjs](test-browser.cjs) | `f42ffb2b6df576ee1d76d8671e07157b9add546b86a92f5d68013d4d79bff015` |

其余7份应用JS沿用下方表中的精确哈希。143项单元结果仍适用于相同冻结的模型／编译／导入实现。最终发行ZIP还须在全新目录解压后重新运行单元及三套浏览器测试；包哈希、结果和回读证据由独立验证附件记录，不将未完成动作写作通过。

## 帮助入口追加前的实跑结果

环境：Windows、Node.js v24.21.0、Microsoft Edge 158.0.4370.61。要求 Node.js 22+；本机此轮实跑版本为 24，CI 配置 22/24，远端 CI 结果须单独核对。

| 测试命令 | 实际结果 | 覆盖重点 |
|---|---:|---|
| `node test-core.cjs` | 30/30 PASS | 精确 schema、图与引用、原生编译、BOM、ZIP、旧版输出字节兼容 |
| `node test-project.cjs` | 28/28 PASS | 稳定 UID、谱系与指纹、三方合并、旧包装迁移 |
| `node test-project-v3.cjs` | 30/30 PASS | 原生文件 UID、路径碰撞显式选择、整份文本冲突、512祖先、预算、v2原指纹验证 |
| `node test-native-import.cjs` | 33/33 PASS | 有限 strict 语法、旧 schema1完整包、篡改／额外文件拒绝 |
| `node test-country.cjs --write-example` | 22/22 PASS | 多国原生文本与四类优先内容、保存／编译／导入／再次导出、未知块与边界负例 |
| `node test-browser.cjs` | 48/48 checks PASS | 编辑、保存、撤销、恢复、真实工程与 ZIP 下载 |
| `node test-workflows.cjs` | 14/14场景、89/89断言 PASS | 真实输入、长编辑历史、迁移、合并、严格导入、下载与恢复 |
| `node test-country-browser.cjs` | 41/41 checks PASS | 国家工作区专项完整链路，日期／DLC作用域，原生导入与重编辑 |

单元合计 **143 项**。三套浏览器分别统计，不能将场景与断言相加重复计算。所有进程退出码为 0，检查过相关 JS/CJS 语法。测试使用自有虚构夹具，不读取或写入玩家游戏状态。

## 帮助入口追加前的冻结浏览器轮次

以下为各自独立报告目录名。完整原始报告、隔离 profile 和真实下载仅留本机，未加入公开白名单。

| 套件 | 最终报告轮次 | 状态 |
|---|---|---|
| 基础编辑器 | `browser-2026-12-12T06-56-35-087Z` | 48 checks PASS |
| 工作流 | `workflows-2026-12-12T06-56-35-088Z` | 14 cases / 89 assertions PASS |
| 国家工作区 | `country-browser-2026-12-12T06-54-34-681Z` | 41 checks PASS |

三套运行前后功能源码哈希相同，且与帮助追加前的冻结源码一致。较早轮次仍保留；最终含帮助页面以上方追加测试和发行验证附件为准。

国家专项包括7次 `isTrusted=true` 真实输入、可信 Ctrl+S 提交尚未应用的原生全文；修改政治数值、顾问引用、外交关系、多国科技 0/1；修改营／支援连与真实初始 `division` 数量；编制改名同步当前作用域引用，兄弟 DLC 分支逐字不变；未知 AST 值/key 与全文编辑；撤销、真实下载、解压目录导入、再次编辑导出及刷新恢复。科技控制字段 `popup` 不会被误当科技等级。

基础／工作流最终下载额外回读：9份 wrapper3/schema2 JSON 均能完整重新打开，长历史保存512祖先；12,739字节、10文件 ZIP 逐 CRC、UTF-8、重新编译逐文件一致，strict 原生导入恢复相同项目。该原创测试 ZIP 的 SHA-256 为 `7542f4cc527ebae92f10fc70d151be27524d7833a32ae2162942f5d2773229a6`。国家专项另回读两份实际下载 ZIP，与各自已保存原生文本逐文件一致。三套均没有应用外部请求或页面运行异常。

## 新增负例与兼容性

- 修改 scalar 尾部注释不能吞掉后续未知字段；替换／删除相邻 token 保持边界。
- 注释、BOM、CRLF、重复块、未知块的未选中文本保持原样。不能表示的语法明确拒绝，不能删除字段制造成功。
- 支持率总和、真实选举日期、数值范围、初始师省份、编制坐标、支持连坐标以及已知执行作用域内的数据检查。
- 未知作用域不被递归误判为已知部署；宏和外部定义提示未验证依赖。
- 同路径、大小写路径碰撞、生成／原生定义碰撞拒绝；三方合并路径冲突必须显式选边。
- descriptor同一行的依赖、注释和其它字段不被path更新删除；内部descriptor原文保留。
- 混合 typed Forge 包不能通过“加入原生目录”仅提取nativeFiles而丢掉结构化内容，须完整导入。
- 1024文件、单文件4MiB、合计16MiB UTF-8的边界及超限拒绝；含大量转义文本的最大自有包可以重导入。
- 旧 wrapper2先以原 schema1及身份映射验原指纹，再确定性迁移；保留谱系、UID及旧head祖先；来自相同旧base的分支仍可合并。
- 独立执行历史提交 `1cddd7253cc84829c29654d1999219a6787da713` 的旧编译器，原创schema1夹具10文件及完整ZIP与新编译器逐字节一致。基线 ZIP SHA-256：`abb9b4e1c4b09e4c5660358af9f3454270246e995dab1ab53edc4edc2ffacd49`。

## 功能源文件 SHA-256

| 文件 | SHA-256 |
|---|---|
| [index.html](index.html) | `0af8b33f77ded9b61e40c39a29b29d52c67ef0f67fd53373ec313755af6ff697` |
| [app.js](app.js) | `5ce7c6a29df3d596fc84970a5e6d83a88b339cad1666d9de563fa0b7cba1d77e` |
| [core.js](core.js) | `a914c399c067e937cf9b646bd45c86fa4963b1bba1f660f00bbdd36488f025a5` |
| [project.js](project.js) | `b9c850ef6005cfceecea0cdc040ec5553dc8fadb3abf1b0643cf10dedef61802` |
| [native-import.js](native-import.js) | `b781f43abc635ff8d86ace798b1e95f2fde1378a2a4bff3fea03164c53f4ced7` |
| [native-workspace.js](native-workspace.js) | `08b8550918fc4de3324dbcdd0820631cad42577e5f809768c5bc3f377fe8a66f` |
| [native-ui.js](native-ui.js) | `101740969de0be86be9b213278886a4815c6f5e3cea2bf2545820d7f5f81dc83` |
| [workflow-ui.js](workflow-ui.js) | `7209c35d1878ab1ba31d14b4f731edac653f6a0071abc3389eccc113af4ebce1` |
| [style.css](style.css) | `c71d85790f83a6f36905cf376d2f1b55fbccbed94aa0b76f7de090526780159a` |

## 打包验证与发布状态的区分

[打包器](package.cjs)只读显式命名的42份独立代码／文档／自有样例（含离线FAQ），另加一份 release-manifest。现有同名发行文件拒绝覆盖。[独立验包脚本](verify-release.cjs)不调用编译器ZIP reader，检查精确白名单、STORE、UTF-8、本地头／中央目录／EOCD、CRC32、每文件SHA-256，并可与源文件逐字节比较及安全解压至新目录。

```sh
node package.cjs
node verify-release.cjs dist/focus-forge-0.3.0-alpha.zip --source . --extract NEW_EMPTY_PATH
```

最终发行ZIP的哈希、解压后实跑、远端提交／tag、发布URL、上传后附件回读证据记录在各次发行附带的验证文件中。这份冻结源码测试报告不提前宣称远端发布或未来CI已完成。

## 未验证与真实缺口

政治表单编辑初始引用及有限字段；人物角色、法律、意识形态等完整定义仍须原生AST／全文。军队专用表单覆盖初始陆军，不覆盖全部海空与装备变体语义；科技页是初始等级，不是全科技树图形设计器。其它被接收的UTF-8文件可以保留编辑，但不表示全部游戏内容已有专用表单或语义验证。

未支持任意完整MOD、直接ZIP输入、自然语言自动编译和二进制素材编辑。自有国家样例的AAA/BBB为虚构TAG，含用于检验保留行为的未知语句；它是编辑与往返教学夹具，依赖目标环境的国家、州、省份、兵种和科技GUI等定义，不能当作完整可玩MOD安装。

没有启动游戏、游戏实测、自动安装、存档／设置修改，也未改变玩家测试版本。所有导出 `engineVerified=false`。完整范围与逐环节验收见 [覆盖表](COVERAGE.md)。

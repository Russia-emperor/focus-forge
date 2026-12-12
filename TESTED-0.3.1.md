# Focus Forge 0.3.1-alpha · 新版验收记录

本版核心 schemaVersion=2、工程包装 formatVersion=3。旧版 TESTED.md、TESTED-0.3.0.md 和各次原始报告保留；旧报告不作为这次政治字段修正的通过证据。所有结果保持 engineVerified=false，没有运行游戏。

## 政治原生命令修正

国家政治数值表单读取、编辑真实原生命令 set_stability、set_war_support、set_political_power、set_research_slots；capital 保持国家历史的原生写法。稳定度和战争支持率使用实际国家历史中的 0–1 表示。官方 effects 文档的示例值与实际 history 存在差异，不能据此声称引擎实测。

表单修改选定根、日期或条件作用域内已有 setter，重复项要求明确使用 AST 选择。旧文本中的 stability、war_support、political_power、research_slots 原样保留，显示 native_opaque 诊断，不自动改名、删除或当作正确设值效果；没有 setter 时表单不拿这些旧标识冒充初始值。此修正没有改变工程结构、文件 UID、谱系、保存路径或三方合并规则。用户如需修正旧文本，必须明确通过 AST／全文编辑。

## 本地实跑

Windows，Node.js v24.21.0，Microsoft Edge 158.0.4370.61。开发测试要求 Node.js 22+，无需 npm install；本机实跑 Node 24，远端 Node 22/24 CI 结果应另行回读。

| 命令 | 本次实际结果 | 覆盖 |
|---|---:|---|
| node test-core.cjs | 30/30 PASS | 结构校验、原生输出、ZIP、旧 schema1 逐字节兼容 |
| node test-project.cjs | 28/28 PASS | 指纹、谱系、三方合并、旧包装迁移 |
| node test-project-v3.cjs | 30/30 PASS | 文件 UID、路径冲突、整份内容冲突、512祖先、预算 |
| node test-native-import.cjs | 33/33 PASS | strict 子集、旧包、篡改／额外文件拒绝 |
| node test-country.cjs | 25/25 PASS | 多国四优先模块往返、setter有限校验与身份保留，以及非法设值运算符阻断 |

合计146项。新增三项覆盖四 setter 在根、日期、DLC条件作用域的非法数值、重复项提示；原位编辑、保存重开、UID不变、原生编译／回导精确一致、旧标识与未知文本保留；以及4命令×6非法运算符×3作用域的72个草稿保留／导出和导入阻断案例。最终源码国家专项浏览器54/54 PASS、退出码0（2026-12-12T09-03-50-232Z），包括政治表单拒绝非法比较符且原文不改。自有九文件样例已更新为真实 setter 写法；AAA/BBB 为虚构国家，包含保留行为探针，不能当作完整可玩 MOD。

## 最终发行 ZIP 的验收方式

程序源码冻结后，显式白名单打包到新的目录，旧候选包不覆盖。独立验包器检查43份独立源码／文档／自有样例与一个 release-manifest，共44个 ZIP 条目，逐项核对路径、UTF-8、STORE、本地头／中央目录／EOCD、CRC32、SHA-256及原文件字节，再解压到新目录。

随后直接从该解压副本执行全部146项单元和下列三套隔离浏览器测试，并检查真实下载文件。每次报告另存新目录，记录测试前后的功能文件哈希；最终轮次、检查数、实际结果及发行 ZIP 哈希由本次发行的 verification JSON 附件记录。此文档不把尚未回读的远端 CI 或发布动作写成已通过。

- test-browser.cjs：保留48项基础检查，加4项帮助页检查。使用可信鼠标打开唯一离线FAQ标签，检查22问答、安装路径、无外部请求、窄屏及 opener；关闭后完整工程、dirty、视图和恢复槽应逐字一致。
- test-country-browser.cjs：政治四setter的已存在值读取／原位编辑、根／日期／DLC隔离、AST拒绝错误裸字段；外交、多国科技0/1、实际开局division数量和编制引用；真实工程JSON、ZIP解压／导入／重编辑／再导出及刷新恢复。
- test-workflows.cjs：14场景／89断言，覆盖可信输入、长编辑历史、迁移、三方合并、严格原生导入、下载与恢复。

## 发布与私有移植的边界

只上传白名单独立工具与自有样例。上传后重新下载附件，逐项比较哈希，再回读公开发行状态。GitHub workflow 权限缺失曾导致先前提交推送被整体拒绝；用户完成补充授权后已确认 repo/workflow 权限。0.3.0本地候选和标签保留；本版使用全新的0.3.1-alpha标签，不强推、不改写旧发行。

Terra Dawn 私有适配在独立发布核验后使用相同模块哈希生成新的本机副本，另行记录真实数据与浏览器报告。公开 ZIP 不包含 Terra Dawn、游戏原文、私人工程、备注、profile或凭据。

仍未覆盖全部游戏系统的语义表单、任意完整MOD、直接ZIP输入、二进制资产或自然语言编译。科技页编辑初始等级，军队专用页主要编辑初始陆军；外部定义、DLC及目标环境有效性须另行核验。没有自动启动游戏、安装MOD、修改玩家r20-hf1、存档或设置。

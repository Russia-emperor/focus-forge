# Focus Forge 0.4.0-alpha · 州与领土验收记录

core `schemaVersion=2`、保存包装 `formatVersion=3`，原生文件 UID、谱系与全文原子合并规则不变。此版本从 0.3.1 发布提交 `1c2a1b7fe2f2a3d411e9099ab47d29c2dae8f581` 独立分支开发；旧发行、旧测试报告与私有 v5 保留。所有结果 `engineVerified=false`，未运行游戏。

## 本版实际实跑

Windows，Node.js **v24.21.0**，Microsoft Edge **159.0.4402.55**。要求 Node.js 22+，无需 npm install。以下为 2026-12-12T18:18–18:19Z（北京时间 2026-12-13 02:18–02:19）实际源目录回归，所有进程退出码 0；此前失败／早轮次报告各自保留，不覆盖。

| 命令 | 结果 | 关键覆盖 |
|---|---:|---|
| `node test-core.cjs` | 30/30 PASS | 原生编译、结构与数值、引用、ZIP、旧 schema1 逐字节兼容 |
| `node test-project.cjs` | 28/28 PASS | 指纹、谱系、三方合并、旧包装迁移 |
| `node test-project-v3.cjs` | 30/30 PASS | 文件 UID、路径碰撞、全文冲突、512 祖先、UTF-8 预算 |
| `node test-native-import.cjs` | 33/33 PASS | strict 子集、旧包、篡改／额外文件及无效路径拒绝 |
| `node test-country.cjs` | 25/25 PASS | 多国政治／外交／初始陆军／初始科技往返、正确 setter 和未知文本保留 |
| `node test-state.cjs` | 24/24 PASS | 州全部目录字段、scope、负例、保存身份／合并、编译／导入／再编辑、历史真实输出兼容 |
| `node test-browser.cjs` | 52/52 PASS | 基础编辑、实际下载、离线帮助与窄屏／工程保持 |
| `node test-country-browser.cjs` | 54/54 PASS | 四优先模块、实际 JSON／ZIP 及再次导出、刷新恢复 |
| `node test-state-browser.cjs` | 47/47 PASS | 完整州专用 UI、真实输入、原文保真、JSON／两次 ZIP／磁盘回导、再次编辑与恢复 |
| `node test-workflows.cjs` | 14 场景／89 断言 PASS | 600 次可信输入、长历史保存恢复、迁移、三方合并与严格导入 |

六套单元合计 **170 项**。四套浏览器分别使用独占隔离 profile，记录功能源前后 SHA-256，无应用外部请求或运行时错误；不使用用户浏览器状态。

本轮原始报告目录名：

- 基础：`browser-2026-12-12T18-18-50-183Z/summary.json`。
- 国家：`country-browser-2026-12-12T18-19-05-842Z/summary.json`。
- 州：`state-browser-2026-12-12T18-19-03-223Z/summary.json`。
- 工作流：`workflows-2026-12-12T18-19-08-062Z/summary.json`。

它们是本机新轮次证据，不捆绑 owned profile 或用户数据到发行包。实际发行 ZIP 的解压重跑、报告哈希和附件哈希另写本次发行的 verification JSON；该附件与公开回读凭据才确认最终包和发布状态，不用早轮次冒充最终验收。

## 州专项检查

- 五项州根属性、六种资源、11 种州建筑和四种省份建筑；owner/controller、单条核心／宣称指令；重复日期与 IF 条件按明确原始索引选择，根属性不会误写进历史 scope。州 ID／province 列表只读。
- ID／province 跨州重复、数字别名 `1/01`、列表形状、错误比较运算符、负数／越界、TAG／公历日期、建筑州省层级和输入强制转换负例；重复已知项可见并阻止表单猜测，未知块仍原样保留。
- 真实可信键盘／鼠标、文件选择器、Ctrl+S 提交全文；未改文本的 BOM／CRLF、注释、未知块、重复日期、国家 TAG 子块逐字比较；全文只将实际变化范围映射回原字符位置。
- 真实工程 JSON 下载重开，完整 wrapper3 和四份原创源精确一致；原生 ZIP 由独立 STORE/CRC 读取器核对后写盘解压，经真实目录选择器回导；再改人口并下载第二 ZIP，GUID 独立、内容 SHA 不同、同建议文件名互不覆盖；第二 ZIP 也解压回导继续编辑。
- 双槽刷新恢复、撤销重做、非法原始语法草稿保留、语义草稿保存但当前导出阻止；测试不删未知字段来过检。
- 新州包的 `focus-forge-state-workspace.json`、依赖 profile、原生文件逐项验证；缺失／改动／额外文件失败。旧未标记包先按历史序列化逐字比对，再复检；包含新检查发现问题时完整保留为待修复草稿，当前导出继续阻止。

历史兼容证据文件 `test-fixtures/state-legacy-v031.json` 是旧提交真实编译器对完全自写负人口夹具的输出，不是游戏或私有 MOD 内容。固定旧 ZIP SHA-256：

```text
eef6163fefe7aa534e84124d196a4049f8d5e881e56601d135cd7444f5713eb1
```

## 源冻结与发行验证

本轮功能快照：

| 文件 | SHA-256 |
|---|---|
| `native-states.js` | `b65fb833e681a8fa89340c2591169651f83837952a2c23701defdc473545181e` |
| `native-ui.js` | `af062da4bb99a0dab2229d26252aa4d51d8da833e984cb53ac1f7153846327f7` |
| `core.js` | `bf68045af47c387f592aa53127e42c00def750af1d40cd16f8604a438601a484` |
| `native-import.js` | `da09ef2c16d3defc10322422bd9c70efcf1b2d866cc6c30a1da5d8493d2f7d8b` |
| `native-workspace.js` | `93bfdbac53cce2492b65295a1a1647a0c92ed4dc5383699b9a9f670f74cde08f` |
| `FAQ.html` | `397c11f2c2ab193365b2116c75dfc421b5139acaa33eb1807881061589ea9938` |

打包器与独立验包器使用相同的、分别审查的 **50 份显式白名单**；加一个 release-manifest，共 **51 个 ZIP 条目**。验包器不导入编译器或 ZIP writer，检查 UTF-8、STORE、本地头／中央目录／EOCD、路径、无额外字节、CRC32、每份 SHA-256 和原文件字节，解压目录全新且禁止覆盖。

发行流程必须从实际解压副本再执行全部六套单元与四套隔离浏览器，检查真实下载；之后仅正常提交／推送／新 tag／新发行，不强推、不覆盖旧包。上传后回读附件核对文件名、长度和 SHA-256。Node22/24 远端 CI 结果单独回读，未回读不提前断言通过。

## 范围与后续

州样例含两州、四虚构省份及虚构 AAA/BBB 和双语 BOM 本地化，没有地图／国家／类别定义，带保留行为探针，**不是完整可玩 MOD**。原生 history 是同路径完整文件覆盖，先导入完整基底。

没有全内容表单、胜利点表单、地图绘制或州省拆并、直接 ZIP 输入、自然语言编译、二进制资产编辑或全部依赖数据库。参考建筑上限不当作全部 MOD 的硬上限。真实游戏引擎效果未验证。

Terra Dawn 只在独立版发布回读后移植到新私有目录，保留多树和旧版；另做真实库存与实际下载验证，并更新“天灾前夜通用编辑器”桌面入口。私有数据、游戏原文、工程、备注、profile 和凭据不上传公开仓库。玩家 r20-hf1、游戏、存档和设置保持原样。其余系统按 [覆盖矩阵](COVERAGE.md)持续扩展。

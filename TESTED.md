# Focus Forge 0.2.0-alpha · 本地验证记录

这是离线工具的**独立测试记录，不是游戏引擎证书**。本记录对应当前冻结源码与发行候选；`engineVerified` 始终为 `false`。

## 已实际执行

- 环境：Windows；Node.js v24.21.0；Microsoft Edge `Edg/158.0.4370.61` 无头测试进程；每轮使用独立临时 profile 与本机 CDP WebSocket。
- 核心编译与安全：`node test-core.cjs`，**29 / 29 通过**。覆盖精确 schema、有限目录、引用闭合、AND/OR 前置与互斥可达性、原生文本层次、州／国家作用域、模板先定义后使用、字符串转义、BOM 本地化、完整 ZIP CRC 与字节回读。
- 工程身份与合并：`node test-project.cjs`，**27 / 27 通过**。覆盖 v1 独立迁移、v2 稳定 UID、显式重命名与引用改写、字段级三方合并、删除／修改和 ID 碰撞冲突、错误谱系／过期 base 拒绝、调用方不可变、计划防篡改、原型／accessor／预算防护，以及 600 次连续编辑后的滚动祖先窗口与长历史分支合并。历史最多保留最近 512 个祖先头；过期 base 会明确拒绝，继续编辑不会被阻塞。
- 有限原生导入：`node test-native-import.cjs`，**32 / 32 通过**。覆盖手写原生树与双语本地化、编译往返、BOM／注释、截断／ malformed operator、未知文件／字段／效果／selector、重复标量／本地化键、未拥有键、转义拒绝、悬空前置、未知 idea modifier、资源作用域、选择标记、篡改内嵌编译文件、额外文件、路径遍历／绝对路径／Windows 语法／原型键／危险标识符、accessor／非文本、引号与深度／文件预算。报告中的 `engineVerified=false` 保持不变。
- 编辑器浏览器：`node test-browser.cjs`，**47 / 47 通过**。覆盖真实指针拖动、国策／精神／师编制编辑、前置与互斥校验、下载工程／备注／MOD ZIP、真实文件导入、刷新恢复、三类 ID 未失焦时 Ctrl+S 保存及引用更新、坏恢复槽与有效槽共存、恢复待选择保护、异常工程预渲染拒绝、边界编辑回滚、跨工程撤销分组。无页面运行异常或外部应用请求。
- 真实 UI 工作流：`node test-workflows.cjs`，**14 / 14 cases、88 / 88 assertions 通过，退出码 0**。其中 600 次由 CDP `Input.insertText` 触发的真实输入全部 `isTrusted=true`，产生 600 个不同 revision、无拒绝；滚动祖先精确保留最近 512 条，lineage 与稳定 UID 不变，第 601 次输入仍可提交；保存的工程 JSON 可精确重新导入，刷新恢复与重新打开下载文件均一致。无 runtime exception、console error 或外部应用请求。
- 发布包：独立 Python 标准库验证器检查实际 ZIP 的 CRC、UTF-8、路径遍历／大小写重复、显式白名单、逐文件 SHA-256、外部与内嵌 manifest、HTML 依赖顺序及安全解压；随后在解压目录复跑全部源码测试（29 + 27 + 32 单元测试、47 项浏览器检查、14 cases／88 assertions 工作流均通过）。发行包只含 `tools/focus-forge` 的自有文件，不含上级 MOD、游戏素材、个人工程、浏览器 profile 或凭据。

## 可复核报告与源码哈希

发行候选经独立验证：33 个 ZIP 条目（32 个白名单源文件 + 内嵌 manifest），逐文件哈希与源码一致，`engineVerified: false`。最终归档 SHA-256 由发行目录中的外部验证记录及发布说明提供；不会嵌入 ZIP 本身，以避免自引用哈希。

600 输入工作流和 47 项浏览器回归的完整机器报告保留在开发工作区的独立审计记录中，未作为工具发行内容打包；发行包内包含测试脚本及可复现步骤。
- 功能文件 SHA-256（600 输入报告前后完全一致）：

```text
index.html      3eeca140b1b3f7b327cd825ab9bd3833e66ac07b3d58933ea835d27a07cb01ad
app.js          b1b5543ff234ce91c45e107f7e61128e55e46f361f7cb100494380341edc54c6
core.js         53956a8e25c1e0fc710343fa1e8428df7db34a8cde83f2147a4836c4cd9fb005
project.js      3dc25686bba203ad75871bfb0a5e0f5ad488a63c1e89cdf678bdff498cdcc15c
native-import.js c70822c0182c4fd18f94509bceceba3d683e1521be33741e03c4a360479b7e21
workflow-ui.js  0ce35528af7afa776286f0cedb3e1e19b4e6d7f66ff1a8922c5f16a40945ac47
style.css       c71d85790f83a6f36905cf376d2f1b55fbccbed94aa0b76f7de090526780159a
```

测试脚本 SHA-256：

```text
test-workflows.cjs 514648693a3df54355daa0099c84a45e54240e982595d83139498dc3457012ba
```

## 不能由这些测试推出的结论

- 没有启动 HOI4 或其他游戏引擎；导出始终保持 `engineVerified: false`。静态编译和原生有限解析不是原版引擎验证。
- 没有证明国策树在所有主模组中可用、存档兼容、所有州与单位在目标模组中存在、AI 与数值平衡，或生成单位实际支付库存／人力。
- 没有读取或修改玩家存档、已有 MOD 安装、游戏启动器或私人设计工程；没有自动安装、运行游戏或联网发布。
- 本版是单个已有国家、单棵树和有限条件／效果目录。任意原生文件、多国包、复杂脚本、完整训练队列以及未知字段都不在支持范围；未知输入会拒绝而不是静默丢弃。

## 复现

完整解压发行 ZIP 后进入工具目录运行：

```text
node --check core.js
node --check project.js
node --check native-import.js
node --check app.js
node --check workflow-ui.js
node test-core.cjs
node test-project.cjs
node test-native-import.cjs
node test-browser.cjs
node test-workflows.cjs
```

非默认 Windows Edge 环境请设置 `FOCUS_FORGE_BROWSER` 指向 Chromium／Edge 可执行文件。测试只启动自己的浏览器，不连接日常浏览器会话；页面正常打开不需要联网，测试中的本机 CDP 通信不属于工具的网络依赖。

# 有限原生文件导入格式 · 0.2.0-alpha

导入器的目的是把一个**完整且可无损表示**的受支持小工程转换为 Focus Forge 工程草稿；它不是通用 Clausewitz parser、MOD 合并器或引擎验证器。所有路径均相对于用户明确选择的解压目录。内部 API `FocusForgeNative.inspectNativeFiles(files, options)` 只收相对 POSIX 路径到 UTF-8 文本的普通对象，不访问文件系统、网络、游戏或存档；调用方另行负责文件选择。返回对象包含 `ok`、`project`（失败时恒为 `null`）、带路径/行号的 `errors`、`warnings`、`unsupported`、`sourceFiles` 和 `engineVerified: false`。

## 两种互斥的输入模式

### A. Focus Forge 完整生成目录

最可靠方式是解压本工具导出的 MOD 包，然后在“导入原生文件”中选择**整个 MOD 根目录**。也可选择 MOD 内实际生成内容目录（含 `focus-forge-project.json`）。目录选择会剥离用户选中的那一层名称，但保留其余相对目录。

目录必须包含 `focus-forge-project.json`。导入器会用核心校验该数据、重新编译，并逐文件逐字比对本工具应生成的原生脚本、本地化、描述文件及依赖文件。少文件、多文件、内容修改或生成器版本内容不一致均拒绝；不能只凭内嵌 JSON 信任输入。完整包中的精神和师编制可以依此方式往返。

### B. 手写原生支持子集

不包含 `focus-forge-project.json` 时，导入器只接受以下路径，并要求恰好一个 `focus_tree`：

```text
common/national_focus/<filename>.txt
common/ideas/<filename>.txt                  # 可选
localisation/simp_chinese/<filename>.yml
localisation/english/<filename>.yml
```

要求同时提供中、英文国策名称／说明。所有给出的本地化键必须确实归属于导入对象；孤立键、重复键和可能丢数据的文本均拒绝。核心只有一套国家精神名称和说明，因此同一精神的中英文不一致会拒绝导入。英文空文本会被编译器回退为中文，也拒绝映射，以免改义。树名称由 tree ID 派生；原生国策 ID、顺序、坐标、互斥、可支持的条件／效果和白名单精神修正按有限核心表示。国策选择效果的工程一次性 flag 必须符合工具结构；重复项目标记歧义则拒绝。可直接查看本仓库自制例子：`examples/import-hand-authored.focus.txt`、`examples/import-hand-authored-ideas.txt`、`examples/import-l_english.yml`、`examples/import-l_simp_chinese.yml`。

**明确不支持：** 多树、多国家、其他根目录或脚本、原版／复杂第三方 MOD 完整导入、未知字段／块／效果、动态国家选择、自定义/复杂触发器、附加国策/精神、AI 权重、任意图像、压缩 ZIP。任何额外文件都可能包含不可表示数据，因此一律拒绝，而不是忽略。原生师编制/生成师脚本不是本手写子集；含额外单位文件的完整本工具导出应走 A 模式。

## 安全、编码与限制

- 用专用 tokenizer/parser 生成 AST；绝不 `eval` 或执行文件中的脚本。
- 危险/路径穿越/绝对路径、反斜杠、盘符、重复大小写路径、原型敏感键、访问器对象、非字符串文件值、无效 UTF-8、未知文件或未知语法 fail closed。
- 有效 UTF-8 可带 BOM；本地化 YAML 的 BOM 被消费为编码标记，进入 AST 的文本保留其余字符。只接受文档描述的简单 `key:0 "quoted string"` 行与受支持转义；不解析通用 YAML。
- API 上限：128 个文件、每文件 4194304 个 UTF-16 code units、合计 8388608 个 UTF-16 code units；每脚本最多 200000 tokens、嵌套 32 层。UI 同样限制 128 个文件，另在解码前限制总计 16 MiB 原始字节；API 文本预算仍生效。
- 语义最终通过 Focus Forge 核心校验。拒绝任何它不能保留或重新表示的内容。成功仅表示“有限语法可以转换”，不代表 HOI4 实际可载入或效果正确。
- 导入始终生成独立新谱系；不会因为工程／树／节点 ID 相同而伪造项目历史。UI 只预览，明确点击替换后才修改当前工作区；替换可撤销。

静态负例与正例可运行 `node test-native-import.cjs`。完整浏览器目录/预览/替换与拒绝回归见 `node test-workflows.cjs`。所有结果均保持 `engineVerified: false`。

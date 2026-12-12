# 原生文件导入格式 · 0.5.0-alpha

[导入器](native-import.js) 的 `FocusForgeNative.inspectNativeFiles(files, options)` 接收相对 POSIX 路径到 UTF-8 文本的普通对象，不访问文件系统、网络、游戏或存档。调用方负责选择和解码文件。返回值含 `ok`、`project`（失败时为 `null`）、带路径／行号的 `errors`、`warnings`、`unsupported`、`sourceFiles` 和 `engineVerified: false`。

默认 `options.mode` 为 `strict`；只有明确传入 `mode: 'workspace'` 才使用保留原文的工作区模式。其余可选字段为 `id/name/tag/treeId`，未知选项拒绝。浏览器须先加载 [native-states.js](native-states.js)、[native-characters.js](native-characters.js)、[native-workspace.js](native-workspace.js)、[core.js](core.js)，再加载 [native-import.js](native-import.js)。**成功导入不表示所有脚本语义有效，也不表示游戏实测通过。**

## A. 完整 Focus Forge 导出包

先解压 MOD ZIP，然后在顶部“导入原生文件”选择整个导出目录，也可选择内部实际内容目录（含内嵌工程 JSON）。目录选择只剥离用户选中的最外一层名称，其余路径保持原样。

任何模式发现 `focus-forge-project.json` 时，都优先走完整包验证：核心校验内嵌 schema 1／2，重新编译，并逐文件逐字比对应有的原生脚本、本地化、描述文件及依赖文件。缺文件、额外文件、改过内容或生成器内容不一致均拒绝。不能仅凭内嵌 JSON 信任输入，也不会忽略额外内容来制造成功。

顶部完整导入恢复结构化国策／精神／编制和原生文件，预览后显式替换当前工程，替换可撤销。它使用新谱系：原生包嵌入 core JSON，不含保存包装文档的 UID／祖先历史；继续可合并分支应打开原 wrapper 工程 JSON。

“国家与原生工作区 → 加入已解压原生目录”只加入 `nativeFiles`。如果完整 Forge 包还含结构化国策、精神或编制，这个入口会拒绝部分提取，并提示改走顶部完整导入，避免丢失结构化内容。仅原生文件的已验证包可以加入当前工程；重复路径仍整批拒绝。

含州原文的新包附 `focus-forge-state-workspace.json`，配置为 `state-territory-v1`。标记缺失、修改、配套脚本不符或额外文件仍导致完整包验证失败。未标记历史包按旧序列化精确比对，再运行当前州规则；新诊断以 `legacy_state_revalidation/legacy_state_draft` 列出，原文作为待修复草稿保留，当前导出与合并继续阻止。普通 UI 导出不使用历史配置。详见 [STATE-FORMAT.md](STATE-FORMAT.md)。

含人物定义或国家历史的当前包增加 `focus-forge-character-workspace.json`（`character-role-v1`）。有该标记按当前序列化核对；只有州标记按 0.4 状态序列化核对；两者都无则使用更早序列化。所有配置仍比对完整路径集与每份文本字节。旧包验真后当前州／人物规则复检，新增问题以 `legacy_state_revalidation/legacy_character_revalidation/legacy_native_draft` 保留完整草稿，当前导出与合并受阻。详见 [CHARACTER-FORMAT.md](CHARACTER-FORMAT.md)。

## B. 默认 strict：手写国策支持子集

没有内嵌工程时，默认模式只接受下列路径，并要求恰好一个可表示的 `focus_tree`：

```text
common/national_focus/<filename>.txt
common/ideas/<filename>.txt                  # 可选
localisation/simp_chinese/<filename>.yml
localisation/english/<filename>.yml
```

须同时提供中英文国策名称／说明。所有给出的本地化键必须属于导入对象；孤立键、重复键、不能保留含义的文本拒绝。结构化精神只有一套名称／说明，中英文不一致或英文空值会拒绝映射。树名由 tree ID 派生；国策 ID、顺序、坐标、互斥、受支持条件／效果和精神修正按有限核心表示。一次性选择 flag 必须符合工具结构，有歧义则拒绝。

自制子集示例：[国策](examples/import-hand-authored.focus.txt)、[精神](examples/import-hand-authored-ideas.txt)、[英文](examples/import-l_english.yml)、[中文](examples/import-l_simp_chinese.yml)。将它们放入上面的对应路径再选择目录；示例文件在仓库中的扁平摆放方式不是可安装 MOD 目录。

此手写子集仍拒绝多树、多国、动态国家选择、未知字段／效果、复杂触发器、AI 权重、额外文件和不能完整表示的语法。OOB 与其它原生定义应走 C 模式；本工具完整生成包走 A 模式。strict 不会因为新增工作区而静默放宽。

## C. 显式 workspace：保留原生文本

浏览器“国家与原生工作区 → 加入已解压原生目录”使用此模式。选择包含 `common/`、`history/` 等目录的内容根；成功预览后再加入。API 形式：

```js
const result = FocusForgeNative.inspectNativeFiles(files, { mode: 'workspace' });
```

每个接收文件映射到 schema 2 的精确记录 `{id,path,content}`。`content` 保留完整原文，包括未知字段、注释、重复块、BOM 和 CRLF。多个国家可在同一工作区编辑，专用政治／外交／初始陆军／初始科技／州／人物角色表单直接修改真实原生文本。其它内容可用 AST／全文；不会通过删除未识别字段缩成单树模型。

支持的路径为根 `descriptor.mod`，或下列根目录下的文本：`common`、`history`、`events`、`decisions`、`interface`、`localisation`、`map`、`gfx`、`music`、`sound`、`tutorial`、`portraits`。后缀限 `.txt/.gui/.gfx/.asset/.mod/.yml/.yaml/.csv/.lua/.json/.md`。这不是任意目录或任意完整 MOD 支持；图片、音频、压缩包及其它二进制资源不支持。

- `.txt/.gui/.gfx/.asset/.mod` 使用有限 tokenizer／AST：标量、引号字符串、键值、比较符、列表、匿名块以及 `rgb/hsv/hsv360` 块。无法解析的语法拒绝；未知键能保留不表示其语义已验证。
- JSON 做 JSON 解析；其它接收文本保留全文，不提供通用 YAML／Lua／地图／GUI 语义验证。原生本地化的编码／键／引用正确性仍由创作者核验。
- AST 使用源范围定位，修改后重解析；重复字段由索引明确选择，不猜测替换。单值输入须恰好一个值／块，尾随行注释可能遮住邻字段时拒绝，可改在全文中编辑。
- 选择根／日期／条件作用域后再用专用表单。DLC 分支、其它国家作用域和未知块保留，工具不会推断开局实际执行哪个分支。
- 0.3.1 国家数值表单只读取／写入 `set_research_slots/set_stability/set_war_support/set_political_power`，首都仍用 `capital`；稳定度和战争支持度采用实际 history 的 0–1 比例。旧原文的 `research_slots/stability/war_support/political_power` 保留并列 `native_opaque` 警告，不自动更名或删除，不当作已确认设值效果。作者须明确用 AST／全文修复正确作用域；schema 2／wrapper 3、文件 UID／路径／整份文本合并规则不变。
- 初始数量写入 OOB 真实 `division` 条目；`location` 是省份 ID。编制改名同步明确作用域中的部署引用，嵌套同名定义造成遮蔽歧义时拒绝。海空与复杂 OOB 仍走 AST／全文。
- 科技等级编辑写入 `set_technology`，通常 1 为解锁，0 为未解锁／撤销等级；移除记录不能冒称撤销解锁。`popup` 和动态块保留，不当作科技等级。科技树定义本身在 `common/technologies` 中编辑。

州表单编辑 `history/states/*.txt` 的五个根属性、六资源，以及明确历史作用域内的归属／控制／核心／宣称和十五种州／省份建筑。州 ID 与省份划分只读；未知、DLC 和国家子块原样保留。州诊断进入预览、核心校验和编译依赖清单；完整界限见 [STATE-FORMAT.md](STATE-FORMAT.md)。

人物表单对 `common/characters/*.txt` 的人物根与重复 instance、五类角色和逐项特质分别明确选取；国家 history 中五种任用命令区分人物 ID 与顾问 idea_token。Unicode ID 精确保形、费用十进制、共享候选不丢弃、opaque 特质不猜测，详见人物格式文档。

**国家 history／OOB／州 history／人物定义必须从目标完整基底开始。** 编译按原路径覆盖完整文件，不会与未导入的原版 history 自动合并。导出不会自动创建目标 TAG、领土、人物、旗帜、单位、装备、科技、关系修正或 DLC。外部引用以警告／依赖说明列出，不证明它们在目标环境存在。自有 [国家示例](examples/country-workspace.focus-forge.json) 的 `AAA/BBB` 为虚构国家，只用于演示；不能当作原版完整 history 安装。

## 编码、安全与两层预算

所有文件必须为有效 UTF-8；浏览器用严格解码拒绝损坏编码，原生文本可带 BOM。路径须为安全的相对 POSIX 路径，最多 512 字符，拒绝绝对路径、盘符、反斜杠、跳转、空段、Windows 保留名、危险原型段和大小写碰撞。文件值、选项及工程是未信任数据，访问器对象、非字符串值、无效 Unicode 和控制字符拒绝。不 `eval`、不运行原生脚本。

| 输入类别 | 接收门槛与独立限制 |
|---|---|
| workspace 原生源文件 | 最多 1024 份；每份 4 MiB、合计 16 MiB UTF-8；每脚本 400000 tokens、64 层 |
| strict 手写子集 | 128 份；API 每文件 4194304、合计 8388608 UTF-16 code units；每脚本 200000 tokens、32 层 |
| 完整 Forge 包 | 最多 1100 份、包接收总量 128 MiB、内嵌 core JSON 接收量 112 MiB；重编译验证后，实际原生源仍受 1024／4／16 MiB 界限约束 |
| 浏览器文件选择／工程 JSON | 目录原始字节合计最多 128 MiB；工程文件最多 128 MiB；解码后仍须通过对应源文本与对象预算 |

包和工程门槛较大用于容纳原生全文、JSON 转义及包装开销，不是扩大源文件预算。浏览器恢复还受 localStorage 配额约束，达到工程文件门槛不保证能自动恢复。

新旧模块、工程迁移及真实浏览器下载的复现命令见 [README](README.md)。当前结果见 [0.5 测试证据](TESTED-0.5.0.md)；[0.4 结果](TESTED-0.4.0.md)、[0.3.1 结果](TESTED-0.3.1.md)、[0.3.0 结果](TESTED-0.3.0.md)和[更早测试记录](TESTED.md)保持历史状态，不能替代本次数值 setter 修复的验收。所有模式始终 `engineVerified: false`。

# Focus Forge schema 2 / 核心接口 · 0.5.0-alpha

这是零依赖纯 JavaScript 的有限结构化国策模型与原生文本工作区。浏览器使用 `globalThis.FocusForge`，Node 使用 `require('./core.js')`，两者为同一实现；浏览器须先加载 [native-states.js](native-states.js)、[native-characters.js](native-characters.js)、[native-workspace.js](native-workspace.js)，再加载 [core.js](core.js)。核心不读写磁盘、网络、游戏安装或存档；调用方负责 JSON 保存与下载。所有导出保持 `engineVerified: false`。结构化区仍是一国一树，原生文件可覆盖多个国家；这不代表已实现所有游戏字段的语义编辑或任意完整 MOD 导入。

## API

```js
createProject({ id, name, tag, treeId }) // -> schema 2 project；也可省略参数
migrateProject(project)               // -> 脱离输入的 schema 2 副本；schema 1 增加 nativeFiles: []
addFocus(project, partialNode)         // 原地加入并返回 node；错误时不更改 project
validateProject(project)              // -> { ok, errors: [{path,code,message}], warnings: [...] }
compileProject(project)               // -> { files: { relativePath: text }, warnings, engineVerified: false }
zipStore(files)                       // -> Uint8Array；UTF-8、CRC32、STORE 无压缩 ZIP
```

- `createProject`、`addFocus`、`compileProject` 失败抛 `Error`，`error.issues` 是具体问题数组。`zipStore` 的路径/尺寸/类型错误抛普通 `Error`/`TypeError`/`RangeError`。
- `addFocus` 对加入前/后的整个工程验证，拒绝在本身已无效的草稿上继续操作；插入的数组脱离调用者数组，返回对象就是工程中的可变节点。
- `validateProject` 不修复、不丢弃未知字段、不自动补齐导入记录；默认值仅由工厂生成。
- 目录同时可通过 `catalogs.effects/conditions/modifiers/units/resources/icons` 及同名顶层属性访问；目录及其嵌套内容只读冻结。

## 工程与节点的完整形状

```js
{
  schemaVersion: 2,
  id: 'my_patch', name: '我的工程', tag: 'GER', notes: '',
  trees: [{ id: 'my_tree', name: '我的工程', nodes: [] }],
  ideas: [], templates: [],
  nativeFiles: [
    { id: 'native_file_1', path: 'history/countries/AAA - Example.txt', content: '# 自有原生文本\n' }
  ]
}

// addFocus 的默认字段（partialNode 可覆盖已知字段）
{
  id: 'my_patch_focus_1', name: '新国策 1',
  en: '', description: '', descriptionEn: '',
  x: 0, y: 0, cost: 10,
  icon: 'GFX_goal_generic_national_unity',
  prerequisites: [], exclusive: [], available: [],
  selectEffects: [], effects: [], notes: ''
}
```

结构化区支持**一个已有国家、恰好一棵树**；原生工作区可包含多个国家的历史、OOB、科技定义与其它受支持文本。`tag` 是结构化树目标，必须匹配 `^[A-Z][A-Z0-9]{2}$`，如 `GER`、`U05`；修改它不创建国家、地图或剧本。ID 匹配 `^[A-Za-z][A-Za-z0-9_]{0,63}$`，树/节点/精神/编制 ID 在结构化区不得重复，原生文件 ID 在文件列表内唯一。节点与精神生成的 `_desc` 本地化键也不得相撞。核心会拒绝已导入原生树／国策／精神定义与结构化定义的可检测碰撞；未导入目标环境的完整数据库仍无法检查。

上述记录列出的 JSON 字段**全部必需、全部精确**；未知 JSON 键、未知结构化类型、非 JSON 对象、稀疏数组、对象访问器、非有限数字/数字字符串均拒绝。原生脚本只可放在明确的 `nativeFiles[].content` 文本中，不接受在国策对象上添加 `raw` 或扩展元数据。原生文本内的未知字段按原文保留，不因此认定其游戏语义有效。说明与备注只是文本，不执行、不尝试编译自然语言需求。

旧 schema 1 的精确形状不含 `nativeFiles`，核心继续接受其校验与编译以支持旧导出包比对；新建与保存使用 schema 2。`migrateProject` 不改输入；包装文档的原修订验证、UID 与谱系迁移由 [PROJECT-FORMAT.md](PROJECT-FORMAT.md) 所述文档层处理。

### 限制

| 内容 | 范围 |
|---|---|
| 工程/树/节点/精神名称 | 非空，最多 160 UTF-16 code units |
| 节点 `en` | 可空，最多 160 |
| 节点/精神说明 | 可空，最多 10000 |
| 工程/节点备注 | 可空，最多 20000 |
| 编制、生成师名称 | 非空，最多 120 |
| 节点坐标 | `x` 整数 -100..100；`y` 整数 0..100 |
| `cost` | 有限数字 0..100；原生国策 cost 单位，通常每 1 为 7 天，非本工具承诺的引擎天数 |
| 数量 | 节点 ≤500，精神 ≤200，编制 ≤100；每节点效果/选择效果/条件各 ≤100 |
| 前置 | 外层组 ≤30，每组 ID ≤30，不能空组；整个节点不可重复同一前置 ID |
| 互斥 | ID ≤100，不能重复、自指 |

文本支持中文/emoji/换行；拒绝不成对 UTF-16 代理字符与除制表/换行外的控制字符。原生字符串/本地化做转义。生成师与编制的原生名称把换行/制表规范为单空格，避免嵌套脚本分词被名称破坏。

## 原生工作区

`nativeFiles` 每条记录精确为 `{ id, path, content }`。`content` 是权威原文，保存、恢复和原生导出不通过重建 AST 来删除未知内容。AST 仅定位选定语句的源文本范围，修改值／字段名、添加或删除语句后重新解析；重复字段须用明确索引选择。值片段必须恰好表示一个原生值／块，不能附加遮住邻接字段的尾随行注释。

| 内容 | 核心工作区界限 |
|---|---|
| 文件数与 UTF-8 文本 | 最多 1024 文件；每份 4 MiB；总计 16 MiB |
| 脚本解析 | 每文件最多 400000 tokens、64 层嵌套；已接收未知键不做语义推断 |
| 路径 | 安全 POSIX 相对路径，最多 512 字符；大小写不敏感唯一；拒绝跳转、盘符、反斜杠、空段、Windows 保留名和危险原型段 |
| 目录／后缀 | `descriptor.mod`，或 `common/history/events/decisions/interface/localisation/map/gfx/music/sound/tutorial/portraits` 下的 `.txt/.gui/.gfx/.asset/.mod/.yml/.yaml/.csv/.lua/.json/.md` 文本 |
| 编码 | 有效 Unicode／UTF-8；BOM、CRLF、注释和重复块保留；二进制和禁用控制字符拒绝 |

`.txt/.gui/.gfx/.asset/.mod` 使用有限 Clausewitz 语法检查，含比较符、列表、匿名块和 `rgb/hsv/hsv360` 块；JSON 另做 JSON 解析。其它文本保留和全文编辑，不承诺完整 YAML、Lua、地图或 GUI 语义。更多语法和入口预算见 [IMPORT-FORMAT.md](IMPORT-FORMAT.md)。

国家 history 的有限语义检查针对根、识别的国家／日期／条件执行作用域。国家数值 setter 为 `set_research_slots`（整数科研槽）、`set_stability`（0–1）、`set_war_support`（0–1）、`set_political_power`（政治点）；首都字段继续使用 `capital`。表单只读取／修改这些正确命令，检查其数值与其它选举日期／开关、支持率总和 100、科技直接等级 0–100／`popup` 控制。变量和未知块保留并列警告。OOB 检查当前作用域的唯一编制名、营／支援坐标、部署师引用与数值。外部 OOB、角色、法律、精神、国家、自治等级、关系修正、单位、装备、科技与省份仍是目标环境依赖，警告不证明存在性。

0.3.1 不改变 schema 2／wrapper 3。旧原文的 `research_slots/stability/war_support/political_power` 原样保留并列 `native_opaque` 警告，不自动映射成已确认设值效果；它们也不会因为保存、导出或打开旧工程而改名／删除。作者须核对正确作用域后明确用 AST／全文修复；原生文件 ID、UID、路径与整份 `content` 合并单位保持不变，明确编辑产生普通新修订。

专用 UI 编辑政治、外交、初始陆军、初始科技、州与领土及有限人物角色／任用；其它已接收内容可用 AST／全文。数值表单将科学计数输入转换为普通十进制原生数值。编制改名同步所选作用域的部署引用，嵌套同名定义存在歧义时拒绝改名。日期／DLC 条件必须由用户选择正确作用域，工具不会评价开局分支。

`native_shape`／`native_path` 是不可保存的结构错误；有限 `native_syntax`／`native_semantic` 错误可作为文档草稿保存修复，但会阻止编译和三方合并。全文输入尚未提交时先保留当前版本，语法未通过不自动应用。

## 州与领土原文配置（0.4）

州表单仍编辑 `nativeFiles[].content`，core schema 2／wrapper 3、稳定文件 UID 和整文件合并规则不变。五个州根属性、六资源、归属／控制／核心／宣称及十五种州／省份建筑采用明确的 history、日期或 IF 执行作用域；州 ID 和省份列表只读。未知块和未选文本保留，完整规则、模型界限与 API 见 [STATE-FORMAT.md](STATE-FORMAT.md)。

当前 `validateProject` 和 `compileProject` 包含州错误与依赖警告。含州文件的新包生成 `focus-forge-state-workspace.json`，profile 为 `state-territory-v1`，依赖 JSON 增加 `stateValidationProfile/stateHistory`。完整包回导逐字核对全部配套文件和旁文件。

`legacyPackageForVerification(project)` 仅为未标记历史内嵌包提供旧序列化识别；普通 UI 导出始终使用当前配置。历史包先精确比对，再按当前州规则复检；新发现的语义问题保留为草稿并阻止当前编译与合并。旧 schema 1 和非州包的序列化兼容性另有回归，历史测试记录不替代当前验证。

## 人物、角色与任用原文配置（0.5）

人物定义位于 `common/characters/*.txt`，任用命令位于明确国家历史根／日期／IF／TAG 作用域。原生全文、文件 ID／UID、core schema 2／wrapper 3 不变；同一人物根与每个重复 instance、同类角色均按完整 AST 索引独立编辑。五角色、四头像引用、逐项 traits、新增人物及五任用命令见 [CHARACTER-FORMAT.md](CHARACTER-FORMAT.md)。

人物标识符保留精确 Unicode 拼写，字母起始、后续字母／组合标记／数字／`_.-`，最多 128 码点；文件和结构化模型 ID 仍遵守各自旧规则。顾问成本接受 0–1000000 有限十进制并保留字符串拼写；技能为 0–100 整数。共享顾问 token 保留所有人物／角色／分支候选并警告，不推断条件互斥；逗号／变量特质保留 opaque，逐项表单阻止猜测。

当前人物包带 `focus-forge-character-workspace.json`，profile `character-role-v1`，依赖清单包含 `characters/characterReferences`。完整包有此标记使用当前序列化；仅州标记使用 `statePackageForVerification(project)`；都无标记使用 `legacyPackageForVerification(project)`。历史 API 只用于精确核对旧包，普通导出始终当前规则。所有模式严格比较每份文件字节与完整路径集；旧包验真后当前新增语义错误作为完整草稿保留，修复前阻止导出／合并。

## 前置、互斥与可达性

`prerequisites` 是 **ID 二维数组**，外层 AND、同一内组 OR：

```js
prerequisites: [['A', 'B'], ['C']]
// 原生：prerequisite = { focus = A focus = B }
//       prerequisite = { focus = C }
// 意义：(A 或 B) 且 C。
exclusive: ['D']
// D 也必须在其 exclusive 中写回当前节点 ID。
```

检查引用存在、自指、重复、全部前置边构成 DAG、互斥对称、必需祖先互斥冲突，以及 AND-of-OR 前置组合的可满足性。`available` 中 `hasCompletedFocus` 也参与完成依赖与排除路径检查。对每个节点查找至少一个不含互斥对的完成闭包；不是只看线条或字符串。

可满足性搜索有整个工程 **2000000 步安全预算**。超预算返回 `graph_limit` 错误并拒绝编译，而不是猜测合法；可简化复杂 OR 组合。布局重叠只是 `overlap` 警告。空树可验证/保存，返回 `empty_tree` 警告；若 schema 2 含原生文件，可编译且不生成替代国策树；既无国策又无原生文件时，编译抛 `empty_tree`。

条件中的日期、战争、政治点数等是运行时门槛，静态验证不保证未来会达成，也不证明所有条件在目标模组内同时可达。

## 有限效果

`effects` 在完成时按数组顺序输出；`selectEffects` 在选择时按顺序输出。选择效果由**每国/每国策一次性 flag** 防取消重选刷取，取消不退款；不是周期性成本系统。效果各记录只允许下列字段：

| `type` | 完整其余字段 | 边界/原生映射 |
|---|---|---|
| `politicalPower` | `value` | -2000..2000 → `add_political_power` |
| `stability` | `value` | -1..1 → `add_stability`；0.1 = 10 个百分点 |
| `warSupport` | `value` | -1..1 → `add_war_support` |
| `resource` | `stateId, resource, amount` | 州 ID 整数 1..99999；数量整数 1..1000；州作用域 `add_resource = { type = … amount = … }` |
| `addIdea` | `ideaId` | 工程精神引用 → `add_ideas` |
| `removeIdea` | `ideaId` | 工程精神引用 → `remove_ideas` |
| `swapIdea` | `fromId, toId` | 不同工程精神引用 → `swap_ideas = { remove_idea = … add_idea = … }` |
| `createDivision` | `templateId, stateId, name` | 工程编制引用、州 ID 整数、名称 → 有保护的 `create_unit`，**非训练** |

资源只接受 `oil`、`aluminium`、`rubber`、`tungsten`、`steel`、`chromium`。以上**国策有限效果目录**不提供任意装备、科技授予、经验、阵营、战争、事件等未列出操作；国家历史中的外交、初始科技及其它原生命令通过原生工作区编辑，不会自动变成国策效果目录。

资源增加与师生成均在执行时重新检查 `owns_state` **且** `controls_state`，否则跳过，不自动搬到首都、不夺取外国领土。离线核心不知道州是否真实存在，也不把这两个检查夸大为每个省份都完全控制。

## 有限条件

`available` 数组所有记录 AND。只支持以下形状：

```js
{ type: 'politicalPower', op: '>=', value: 100 } // 数值 -2000..2000
{ type: 'stability',      op: '>=', value: 0.5 } // 数值 0..1
{ type: 'warSupport',     op: '>=', value: 0.5 } // 数值 0..1
{ type: 'date',          op: '>=', value: '1936.1.1' }
{ type: 'hasIdea', ideaId: 'spirit_id' }
{ type: 'controlsState', stateId: 64 }
{ type: 'hasWar', value: false }
{ type: 'hasCompletedFocus', focusId: 'focus_id' }
```

比较符仅 `>=`、`>`、`<=`、`<`、`=`。日期为四位年、1..2 位月/日的真实公历日期（年 0001..9999）；不用任意脚本日期。原生触发器是 `has_political_power` / `has_stability` / `has_war_support` / `date`，不是同名效果键。为避免发出未经核实的 `>=` token，`>= v` 降为 `NOT = { key < v }`，`<= v` 降为 `NOT = { key > v }`，`= v` 降为两个排除式的 AND。日期判断粒度/浮点精度以目标引擎为准。

## 国家精神

```js
{
  id: 'shared_work', name: '共同事业', description: '说明',
  modifiers: [{ key: 'political_power_gain', value: 0.5 }]
}
```

`modifiers` 的记录精确为 `{key,value}`，同一精神不可重复键，最大数量为目录长度。国家精神使用 `ideas = { country = { id = { modifier = { … } } } }`，不是自造容器。名称/说明在中英文文件都输出同一文字；本版本精神没有单独英文字段，也没有创建自定义图像。

当前白名单及范围：

| key | min..max |
|---|---|
| `political_power_gain` | -2..5 |
| `political_power_factor` | -0.9..2 |
| `stability_factor`, `war_support_factor` | -1..1 |
| `research_speed_factor`, `industrial_capacity_factory`, `industrial_capacity_dockyard` | -0.9..1 |
| `production_speed_buildings_factor` | -0.9..1 |
| `consumer_goods_factor` | -0.5..0.5 |
| `army_org_factor`, `army_morale_factor`, `army_attack_factor`, `army_defence_factor` | -0.9..1 |
| `conscription` | -0.1..0.1 |
| `training_time_factor`, `supply_consumption_factor` | -0.9..1 |

这些是编辑器安全界限，不是对每个国家/模组平衡性的保证。

## 师编制与生成语义

```js
{
  id: 'reserve_infantry', name: '预备步兵师',
  regiments: [{ unit: 'infantry', x: 0, y: 0 }],
  support: [{ unit: 'engineer', x: 0, y: 0 }]
}
```

- 至少 1 个战斗营，最多 25；5×5 坐标 `x,y` 均为整数 0..4；同一列只能同一原生 group。同槽不重复。
- 支援连最多 5 个；`x=0`，`y=0..4`；同支援类型不能重复。两个数组分属独立槽位，不互相占用。
- `regiment` 单位：`infantry`（infantry）；`cavalry`、`motorized`（mobile）；`artillery_brigade`、`anti_tank_brigade`、`anti_air_brigade`（combat_support）。
- `support` 单位：`engineer`、`recon`、`artillery`、`anti_tank`、`anti_air`、`field_hospital`、`logistics_company`、`maintenance_company`、`signal_company`。
- 每个编制输出一个 country-scope scripted-effect 初始化器，以 country flag 确保每国只定义一次。**每次** `create_unit` 前先调用对应初始化器；不是把 `division_template` 放进无效的新顶层目录。
- 原生编制名称为 `name [FF:工程ID:编制ID]`，避免同名编制误引用；脚本生成师名与编制名均逐层转义。
- `createDivision` 是脚本生成师，`start_experience_factor = 0`、`start_equipment_factor = 0`、`start_manpower_factor = 1`。**没有真实排队招募、训练、装备与人力扣除保证**；不宣称完成训练、满装或合法消耗库存。
- 本工具不授予兵种科技或装备原型，不暗造装备。未被任何生成效果使用的编制仅输出惰性初始化器，不自动给国家创建可招募编制。

## 导出结构与依赖

```text
README-focus-forge.txt
focus_forge_PROJECT.mod                    # path="mod/focus_forge_PROJECT"
focus_forge_PROJECT/
  descriptor.mod                          # 自动生成，或原样保留导入的描述文件
  common/national_focus/focus_forge_PROJECT.txt # 结构化树有节点时
  common/ideas/focus_forge_PROJECT.txt      # 有精神时
  common/scripted_effects/focus_forge_PROJECT_templates.txt # 有编制时
  localisation/simp_chinese/*_l_simp_chinese.yml
  localisation/english/*_l_english.yml
  focus-forge-project.json
  focus-forge-dependencies.json
```

`PROJECT` 是安全的工程 ID。结构化国家选择权重为 `factor=10` + 本国 `add=100`，另以非本国 `factor=0` modifier 排除其它国家；生成器自身不添加 `replace_path`。与其它模组树的优先级冲突仍需用户配置/新开局确认；不保证压过所有现有树。

schema 2 的 `nativeFiles` 另按原路径写入同一目录，例如 `history/countries/AAA - Example.txt` 和 `history/units/AAA_sample.txt`。原生路径与自动生成文件碰撞时拒绝导出，不覆盖或丢弃其中一份；原生国策／精神与结构化对象的可检测定义碰撞也拒绝。导入的 `descriptor.mod` 在内部原样保留，外置 `.mod` 只精确改写唯一根 `path` 的值或新增该项，保留旁字段、注释、依赖与用户声明；重复根 `path` 阻止导出。用户提供的 `replace_path` 等声明也会保留，须自行审查其范围。

两份自动生成本地化均以 UTF-8 BOM 开始。节点英文字段空白时回退中文；原生本地化按输入原文保留。导出 core JSON 包含备注、结构化内容与原生全文，完整的稳定身份／谱系需另存 wrapper v3 工程。依赖 JSON 列出国家、州、单位、图标、精神、编制初始化器、原生路径及 warnings。国家历史是完整同路径覆盖，需以目标完整基底编辑；所需外部国家、定义和 DLC 不会凭空补齐。无游戏/第三方素材捆绑、无自动安装、无引擎启动。

`zipStore` 支持值为字符串或 `Uint8Array`（Node Buffer 兼容）；稳定排序，STORE 方法、UTF-8 标志、CRC32、中央目录、固定 1980-01-01 时间。拒绝绝对路径、反斜杠、盘符、`..`、空路径分段、Windows 保留名/非法字符、大小写碰撞和非字节值。最多 65535 文件、总输出最多 256 MiB，不提供 ZIP64 或加密。

## 验证

```sh
node test-core.cjs
```

模块覆盖应包含 CommonJS/浏览器 global、精确 schema 和边界、引用闭合、DAG/OR/互斥、名称转义、原生 AST 结构、编制定义/使用顺序、国家/州作用域、BOM、本地化、完整 ZIP 头/CRC 及逐字节回读。新增工作区须另运行国家、迁移及隔离浏览器往返测试；命令见 [README](README.md)，当前结果见 [0.5 测试证据](TESTED-0.5.0.md)，旧记录见 [0.4 证据](TESTED-0.4.0.md)、[0.3.1 证据](TESTED-0.3.1.md)、 [0.3.0证据](TESTED-0.3.0.md)及[更早结果](TESTED.md)，不能替代 setter 修复的重新验证。这些都不能代替游戏引擎、存档或玩法实测。

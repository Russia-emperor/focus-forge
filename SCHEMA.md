# Focus Forge schema 1 / 核心接口

这是零依赖纯 JavaScript 的**有限结构化模型**，不是 HOI4 任意脚本编辑器。浏览器使用 `globalThis.FocusForge`，Node 使用 `require('./core.js')`，两者为同一实现。不读写磁盘、网络、游戏安装或存档；调用方自行处理 JSON 保存与下载。所有导出始终 `engineVerified: false`。

## API

```js
createProject({ id, name, tag, treeId }) // -> project；也可省略参数使用演示默认值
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
  schemaVersion: 1,
  id: 'my_patch', name: '我的工程', tag: 'GER', notes: '',
  trees: [{ id: 'my_tree', name: '我的工程', nodes: [] }],
  ideas: [], templates: []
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

仅支持**一个已有国家、恰好一棵树**，不是新建国家/地图/剧本工具。`tag` 必须匹配 `^[A-Z][A-Z0-9]{2}$`，如 `GER`、`U05`。ID 匹配 `^[A-Za-z][A-Za-z0-9_]{0,63}$`，树/节点/精神/编制 ID 在工程内不得重复。节点与精神生成的 `_desc` 本地化键也不得相撞。实际目标游戏中已有的同名 ID 无法由离线核心发现，应使用独特前缀。

上述记录列出的字段**全部必需、全部精确**；任何层级未知键、未知类型、非 JSON 对象、稀疏数组、对象访问器、非有限数字/数字字符串均拒绝。不支持 `raw`、脚本字段、自定义操作符或扩展元数据。说明与备注只是文本，不执行、不尝试编译自然语言需求。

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

可满足性搜索有整个工程 **2000000 步安全预算**。超预算返回 `graph_limit` 错误并拒绝编译，而不是猜测合法；可简化复杂 OR 组合。布局重叠只是 `overlap` 警告。空树可验证/保存，返回 `empty_tree` 警告；编译空树抛带操作建议的 `empty_tree` 问题。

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

资源只接受 `oil`、`aluminium`、`rubber`、`tungsten`、`steel`、`chromium`。此版本不提供任意装备 ID/科技授予/装备库存脚本、军事经验、阵营、战争、事件等未列出操作；不能用近似文本假装已支持。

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
  descriptor.mod                          # 内置描述，无外置 path
  common/national_focus/focus_forge_PROJECT.txt
  common/ideas/focus_forge_PROJECT.txt      # 有精神时
  common/scripted_effects/focus_forge_PROJECT_templates.txt # 有编制时
  localisation/simp_chinese/*_l_simp_chinese.yml
  localisation/english/*_l_english.yml
  focus-forge-project.json
  focus-forge-dependencies.json
```

`PROJECT` 是安全的工程 ID。国家选择权重为 `factor=10` + 本国 `add=100`，另以非本国 `factor=0` modifier 排除其它国家；不设 `replace_path`。与其它模组树的优先级冲突仍需用户配置/新开局确认；不保证压过所有现有树。

两份本地化均以 UTF-8 BOM 开始。节点英文字段空白时回退中文。导出工程 JSON 包含全部备注及创作状态；依赖 JSON 列出国家、州、单位、图标、精神、编制初始化器和 warnings。无游戏/第三方图像、无自动安装、无引擎启动。

`zipStore` 支持值为字符串或 `Uint8Array`（Node Buffer 兼容）；稳定排序，STORE 方法、UTF-8 标志、CRC32、中央目录、固定 1980-01-01 时间。拒绝绝对路径、反斜杠、盘符、`..`、空路径分段、Windows 保留名/非法字符、大小写碰撞和非字节值。最多 65535 文件、总输出最多 256 MiB，不提供 ZIP64 或加密。

## 验证

```sh
node test-core.cjs
```

测试包含 CommonJS/浏览器 global、精确 schema 和边界、引用闭合、DAG/OR/互斥、名称转义、原生 AST 结构、编制定义/使用顺序、国家/州作用域、BOM、本地化、完整 ZIP 中央目录/本地头/CRC 及逐字节回读。全部为静态验证；不是游戏引擎、存档或玩法实测。

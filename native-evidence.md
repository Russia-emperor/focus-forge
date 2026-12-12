# Native adapter evidence / 原生导出证据与边界

## 结论和核查环境

本核心输出的是 **HOI4 1.20 静态补丁**：结构化国策和显式原生文本工作区共享导出流程。它不是游戏引擎验证器。`compileProject` 无论是否通过静态测试都返回 `engineVerified: false`。原生证据核查没有启动 HOI4，也不写入游戏安装、用户 mod 目录或存档。目录只包含原创代码、文档和符号名，不打包游戏图片、脚本或其它游戏素材。

本次只读核查根目录为 `D:\Hearts of Iron IV`。实际版本依据 [launcher-settings.json:1–8](<D:/Hearts of Iron IV/launcher-settings.json#L1-L8>)：

- `version`: `Operation Postern v1.20.0.0.8873 (0c4f)`
- `rawVersion`: `1.20.0.0`
- EXE 的 Windows ProductVersion/FileVersion 都仅为 `1.0`，因此**没有**把这个属性误当实际游戏版本。

本机路径只是本次只读核查的可复查来源，不是发布包运行依赖，也不会要求其他使用者拥有同样盘符。独立工具不依赖任何上级项目或 MOD 生成器；如需复核，请在自己的合法游戏安装中按相同相对目录定位原生文件。运行时代码不读取本机安装路径。

## 可复查的有限原生形式

以下是读过的源文件位置与本工具采用的对应形式；“找到原生实例”不等于已经在目标 MOD、存档或引擎中实测本工具全部组合。

| 功能 | 本机原生证据 | 核心采用/收窄的形式 |
|---|---|---|
| 国策树/位置/成本/奖励 | [generic.txt:18–58](<D:/Hearts of Iron IV/common/national_focus/generic.txt#L18-L58>) | `focus_tree`、`focus`、`id/icon/x/y/cost`、`completion_reward`；不发出假想 JSON 脚本 |
| 国家树选择器 | [germany.txt:24–34](<D:/Hearts of Iron IV/common/national_focus/germany.txt#L24-L34>) | `country` 内 `factor` 与 `modifier = { add = … tag = … }`。本工具按约定 factor 10、本国 add 100，额外以非本国 factor 0 排除其它国家；不保证胜过竞争模组更高权重树 |
| OR 前置 | [germany.txt:1036](<D:/Hearts of Iron IV/common/national_focus/germany.txt#L1036>)；[germany.txt:1203](<D:/Hearts of Iron IV/common/national_focus/germany.txt#L1203>) | 一块 `prerequisite` 内重复 `focus` 是 OR；多个 prerequisite 块是 AND。工程保留二维数组，不把所有前置错误合并成一组 |
| 互斥与选择效果 | [germany.txt:128](<D:/Hearts of Iron IV/common/national_focus/germany.txt#L128>)；[germany.txt:6371](<D:/Hearts of Iron IV/common/national_focus/germany.txt#L6371>) | `mutually_exclusive` 与 `select_effect`；工具要求互斥双向，并自行做 DAG/组合可达检查 |
| 政治点/稳定变化 | [argentina.txt:939–940](<D:/Hearts of Iron IV/common/national_focus/argentina.txt#L939-L940>)；[argentina.txt:76](<D:/Hearts of Iron IV/common/national_focus/argentina.txt#L76>) | `add_stability` 与 `add_political_power`，不是任意自造 effects 容器 |
| 战争支持变化/精神增删 | [germany.txt:2877–2882](<D:/Hearts of Iron IV/common/national_focus/germany.txt#L2877-L2882>)；[germany.txt:11443–11447](<D:/Hearts of Iron IV/common/national_focus/germany.txt#L11443-L11447>) | `add_war_support`、`add_ideas`、`remove_ideas` |
| 精神替换 | [AAT_Norway.txt:451–465](<D:/Hearts of Iron IV/events/AAT_Norway.txt#L451-L465>) | `swap_ideas = { remove_idea = … add_idea = … }`；两端只能引用工程定义的精神 |
| 精神定义 | [argentina.txt:1–23](<D:/Hearts of Iron IV/common/ideas/argentina.txt#L1-L23>) | `ideas = { country = { ID = { allowed … removal_cost … modifier … } } }`；不是国家历史里的自造 spirit 定义 |
| 州资源 | [afghanistan.txt:421–436](<D:/Hearts of Iron IV/common/national_focus/afghanistan.txt#L421-L436>) | 在州作用域 `STATE = { add_resource = { type = steel amount = 16 } }`；本工具另外在**执行时**要求拥有且控制该州 |
| 控制与拥有检查 | [australia_taog.txt:5700–5705](<D:/Hearts of Iron IV/common/national_focus/australia_taog.txt#L5700-L5705>)；[afghanistan.txt:422–424](<D:/Hearts of Iron IV/common/national_focus/afghanistan.txt#L422-L424>) | 使用已知 `owns_state`、`controls_state` 组合保护资源和师生成；没有把“控制州”夸大成每个省份都完全控制 |
| 师编制先定义 | [argentina.txt:951–972](<D:/Hearts of Iron IV/common/national_focus/argentina.txt#L951-L972>) | country scope `division_template = { name … regiments … }` 在州 scope `create_unit` 之前，`owner = ROOT` |
| 支援连、模板存在性、州内生成 | [germany.txt:9784–9825](<D:/Hearts of Iron IV/common/national_focus/germany.txt#L9784-L9825>) | 读到 `has_template`、`regiments/support`、`is_fully_controlled_by`、`create_unit` 与 `owner=ROOT`。本工具以 country flag 和独特名称实现本工程编制 once 初始化，不复制/删除原有编制 |
| 师名嵌套引号 | [argentina.txt:969–986](<D:/Hearts of Iron IV/common/national_focus/argentina.txt#L969-L986>) | `division` 是包含 `name = \"…\" division_template = \"…\"` 的字符串；本工具分别转义内外两层，不把师名拼成裸脚本 |
| 政治点触发器 | [anti_japan_infiltration.txt:18–23](<D:/Hearts of Iron IV/common/decisions/anti_japan_infiltration.txt#L18-L23>) | `has_political_power < 150`，**不是** `political_power < …` |
| 稳定度触发器 | [achievements.txt:6901–6904](<D:/Hearts of Iron IV/common/achievements.txt#L6901-L6904>) | `has_stability > 0.999`，**不是** `stability > …` |
| 战争支持触发器 | [generic_leader_abilities.txt:37–43](<D:/Hearts of Iron IV/common/abilities/generic_leader_abilities.txt#L37-L43>) | `has_war_support > 0.1`，**不是** `war_support > …` |
| 日期比较 | [germany.txt:9090](<D:/Hearts of Iron IV/common/national_focus/germany.txt#L9090>)；[germany.txt:12359](<D:/Hearts of Iron IV/common/national_focus/germany.txt#L12359>) | `date < YYYY.M.D` 与 `date > YYYY.M.D`；包含式比较改写为 NOT，等值为两个 NOT 的 AND，不凭空发出 `>=` token |
| country flags | [germany.txt:18541–18578](<D:/Hearts of Iron IV/common/national_focus/germany.txt#L18541-L18578>) | `has_country_flag` / `set_country_flag`。本工具用工程/对象 ID 隔离 template 与 once-selection flags |

## 0.3.1 国家数值 setter 的纠正证据

0.3.1 纠正国家 history 的数值表单与有限检查：正确命令见下表，`capital` 继续沿用原生首都字段。这里记录命令符号和采用范围，不复制游戏脚本或素材，也未运行游戏。

| 数值 | 官方文档位置 | 正确命令与界限来源 |
|---|---|---|
| 政治点 | [effects文档:7519](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L7519>) | `set_political_power` 是 COUNTRY 设值命令；不以裸 `political_power` 冒充 |
| 科研槽 | [effects文档:7643](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L7643>)；[ENG历史:118](<D:/Hearts of Iron IV/history/countries/ENG - Britain.txt#L118>) | `set_research_slots` 设置科研槽数量，实际 history 使用整数 |
| 稳定度 | [effects文档:7674](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L7674>)；[AST历史:4](<D:/Hearts of Iron IV/history/countries/AST - Australia.txt#L4>)、[ENG历史:120](<D:/Hearts of Iron IV/history/countries/ENG - Britain.txt#L120>) | `set_stability`；按实际 history 的 0.7／0.6 等比例值采用表单 0–1 |
| 战争支持度 | [effects文档:7942](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L7942>)；[AST历史:5](<D:/Hearts of Iron IV/history/countries/AST - Australia.txt#L5>)、[ENG历史:121](<D:/Hearts of Iron IV/history/countries/ENG - Britain.txt#L121>) | `set_war_support`；按实际 history 的 0／0.1 等比例值采用表单 0–1 |

本机 effects 文档的稳定度／战争支持度示例写作 80，和实际原生 history 的比例形式有差异。本工具依据实际 history 采用 0–1；符号与值域核查不是引擎实测，也不宣称所有版本采用完全相同的解释。国策的 `add_stability/add_war_support/add_political_power` 与触发器 `has_*` 保持各自语义，不能全局替换为 setter。

旧用户原文中的 `research_slots/stability/war_support/political_power` 不会自动改名、删除或被当作已确认设值命令；它们保留并列 `native_opaque` 警告。表单只读取／写入正确 setter。schema 2／wrapper 3 及原生文件 UID、路径、全文合并语义不变；作者须核对作用域后明确用 AST／全文修复旧文本，普通保存与导出不构成隐式语义迁移。本次修复结果见 [0.3.1测试证据](TESTED-0.3.1.md)，旧报告不替代本次回归。

## 0.3 国家工作区的新增只读证据

以下仅列可复查位置、命令形状与采用范围，不复制游戏脚本文件；官方文档与本机实例都不是本工具的引擎实测。路径根仍为上述只读安装。

| 内容 | 只读位置 | 采用范围／边界 |
|---|---|---|
| 政治与支持率 | [effects_documentation.md:7528](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L7528>)、[7542](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L7542>)；[ABK历史:88](<D:/Hearts of Iron IV/history/countries/ABK - Abkhazia.txt#L88>) | set_politics内ruling_party、elections_allowed；history实例含last_election和election_frequency。set_popularities直接项必须合计100，未列意识形态置零；未知政治字段保留 |
| 人物招募／顾问 | [effects文档:5697](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L5697>)、[640](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L640>)、[3440](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L3440>) | recruit_character附加人物；activate_advisor／deactivate_advisor任免角色槽。角色及画像定义不是由一个引用自动建立 |
| 外交方向与条约 | [effects文档:4566](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L4566>)、[4588](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L4588>)、[3565](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L3565>) | give_guarantee、give_military_access目标国家；diplomatic_relation块使用country/relation/active。给予通行与保障的方向须按当前国家作用域理解 |
| 阵营模板 | [effects文档:3116](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L3116>) | create_faction_from_template支持标量模板ID，也支持template/name/icon/color块；新增表单使用标量，已有块保留可AST编辑 |
| 自治等级 | [ENG历史:255](<D:/Hearts of Iron IV/history/countries/ENG - Britain.txt#L255>)；[effects文档:6587](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L6587>) | 实际history用set_autonomy的target/autonomous_state/freedom_level；本机effects文档示例拼作autonomy_state，存在差异。本工具表单依据实际history采用autonomous_state，保留未知字段；不把文档／实例差异称引擎验证 |
| 开局OOB注册 | [effects文档:7469](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L7469>)、[6574](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L6574>)、[7423](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L7423>)；[GER历史:4](<D:/Hearts of Iron IV/history/countries/GER - Germany.txt#L4>) | set_oob／set_air_oob／set_naval_oob注册开局文件并替换相应已注册OOB；需保留DLC分支。 [load_oob文档:4791](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L4791>)为立即加载，不能冒充初始数量编辑 |
| 初始编制与部署 | [GER_1936.txt:1](<D:/Hearts of Iron IV/history/units/GER_1936.txt#L1>)、[101](<D:/Hearts of Iron IV/history/units/GER_1936.txt#L101>)、[107](<D:/Hearts of Iron IV/history/units/GER_1936.txt#L107>) | division_template含name/regiments/support，units含实际division条目。批量数量展开成条目；location按省份处理，不用国策create_unit替代 |
| 初始科技 | [effects文档:7807](<D:/Hearts of Iron IV/documentation/effects_documentation.md#L7807>)；[GER历史:38](<D:/Hearts of Iron IV/history/countries/GER - Germany.txt#L38>)、[86](<D:/Hearts of Iron IV/history/countries/GER - Germany.txt#L86>) | set_technology设置等级并允许popup=no；history含DLC条件分支。表单写入直接等级0–100，通常1为解锁，0保留为等级撤销请求；特定科技撤销、动态块、前置及装备关系仍需目标环境核验 |

国家工作区以完整原文件为基底、同路径覆盖，保留未知块、注释、BOM和CRLF，不称可无条件导入全部MOD。科技树定义、完整人物／法律、海空复杂数据等只有已接收文本的AST／全文入口，没有全部语义表单；二进制资产不支持。自有虚构样例不包含游戏原文件或素材，也不能当作原版完整国家基底。所有新增功能验收以新版单元／隔离浏览器实际文件往返为工具证据，engineVerified=false。

## 目录符号证据

### 原生图标（只引用符号，不包含图像）

在 [goals.gfx](<D:/Hearts of Iron IV/interface/goals.gfx>) 实际找到以下声明：

| 符号 | 行 |
|---|---|
| `GFX_goal_generic_scientific_exchange` | [406](<D:/Hearts of Iron IV/interface/goals.gfx#L406>) |
| `GFX_goal_generic_trade` | [421](<D:/Hearts of Iron IV/interface/goals.gfx#L421>) |
| `GFX_goal_generic_national_unity` | [501](<D:/Hearts of Iron IV/interface/goals.gfx#L501>) |
| `GFX_goal_generic_construct_mil_factory` | [511](<D:/Hearts of Iron IV/interface/goals.gfx#L511>) |
| `GFX_goal_generic_construct_civ_factory` | [516](<D:/Hearts of Iron IV/interface/goals.gfx#L516>) |
| `GFX_goal_generic_army_doctrines` | [531](<D:/Hearts of Iron IV/interface/goals.gfx#L531>) |
| `GFX_goal_generic_political_pressure` | [678](<D:/Hearts of Iron IV/interface/goals.gfx#L678>) |

### 单位与 regiment group

- `infantry` 的 `group = infantry`：[infantry.txt:7–23](<D:/Hearts of Iron IV/common/units/infantry.txt#L7-L23>)。
- `motorized` 的 `group = mobile`：[infantry.txt:410–423](<D:/Hearts of Iron IV/common/units/infantry.txt#L410-L423>)；`cavalry` 相同：[cavalry.txt:7–18](<D:/Hearts of Iron IV/common/units/cavalry.txt#L7-L18>)。
- `artillery_brigade` 的 `group = combat_support`：[artillery_brigade.txt:3–17](<D:/Hearts of Iron IV/common/units/artillery_brigade.txt#L3-L17>)；防空营：[anti-air_brigade.txt:7–20](<D:/Hearts of Iron IV/common/units/anti-air_brigade.txt#L7-L20>)。因此不能把炮兵营错误当 infantry group 塞同一列。
- 支援例：`engineer`：[engineer.txt:2–16](<D:/Hearts of Iron IV/common/units/engineer.txt#L2-L16>)；`recon`：[recon.txt:3–16](<D:/Hearts of Iron IV/common/units/recon.txt#L3-L16>)；`logistics_company`：[logistics.txt:2–16](<D:/Hearts of Iron IV/common/units/logistics.txt#L2-L16>)；`maintenance_company`：[maintenance.txt:2–16](<D:/Hearts of Iron IV/common/units/maintenance.txt#L2-L16>)；`field_hospital`：[field_hospital.txt:2–16](<D:/Hearts of Iron IV/common/units/field_hospital.txt#L2-L16>)。
- 模板可以使用尚未研究的单位符号，不代表国家已解锁或可正常训练。核心不免费授予研究或装备。目标模组可以改写这些定义，必须重新检查兼容。

### 国家精神 modifier 例证

实际原生精神中出现的目录键示例：

- `stability_factor`、`war_support_factor`：[argentina.txt:18–21](<D:/Hearts of Iron IV/common/ideas/argentina.txt#L18-L21>)。
- `production_speed_buildings_factor`：[argentina.txt:128](<D:/Hearts of Iron IV/common/ideas/argentina.txt#L128>)。
- `consumer_goods_factor`、`industrial_capacity_factory`：[argentina.txt:148–150](<D:/Hearts of Iron IV/common/ideas/argentina.txt#L148-L150>)。
- `supply_consumption_factor`：[argentina.txt:404](<D:/Hearts of Iron IV/common/ideas/argentina.txt#L404>)；`research_speed_factor`：[argentina.txt:425](<D:/Hearts of Iron IV/common/ideas/argentina.txt#L425>)。
- `training_time_factor`：[argentina.txt:737](<D:/Hearts of Iron IV/common/ideas/argentina.txt#L737>)；`army_attack_factor`：[argentina.txt:758](<D:/Hearts of Iron IV/common/ideas/argentina.txt#L758>)。
- `industrial_capacity_dockyard`：[argentina.txt:841](<D:/Hearts of Iron IV/common/ideas/argentina.txt#L841>)；`political_power_factor`：[argentina.txt:949](<D:/Hearts of Iron IV/common/ideas/argentina.txt#L949>)。
- `army_org_factor`：[australia.txt:639](<D:/Hearts of Iron IV/common/ideas/australia.txt#L639>)；`army_morale_factor`：[baltic_shared.txt:714](<D:/Hearts of Iron IV/common/ideas/baltic_shared.txt#L714>)。
- `political_power_gain`：[belgium.txt:41–44](<D:/Hearts of Iron IV/common/ideas/belgium.txt#L41-L44>)；`army_defence_factor`：[afghanistan.txt:165–168](<D:/Hearts of Iron IV/common/ideas/afghanistan.txt#L165-L168>)。
- `conscription`（适役人口的比例加值）：[afghanistan.txt:939](<D:/Hearts of Iron IV/common/ideas/afghanistan.txt#L939>)；[argentina.txt:908](<D:/Hearts of Iron IV/common/ideas/argentina.txt#L908>)。最终逐目录复核纠正了初稿的 `recruitable_population` 假键；后者不再被目录接受或导出。

目录范围是本工具的编辑安全界限，不是游戏原生 min/max，也不构成平衡性承诺；其余常用符号不能因目录存在就被称为本次引擎验证通过。

## 导出内保证与运行时依赖的分界

### 导出内保证

- 精确有限结构化 schema，结构化精神/编制/国策引用闭合；其未知 JSON 键/类型、NaN/Infinity、越界、缺项均拒绝。schema2 原生工作区显式保留收到的未知文本，不代表已验证未知命令或外部引用；不执行脚本。
- 前置 OR 组不是字符串猜测：DAG、双向互斥、强制祖先冲突、组合可达性均检查；有界 SAT 搜索超 2000000 步报错，不把“未算完”当成功。
- 所有编制只有一处 `division_template` 定义，位于对应 country-scope 初始化器；初始化器先定义后置 flag，每个生成师效果先调用它再进入州创建部队。
- 师生成与资源增加以 `owns_state` + `controls_state` 在执行时复核；不满足就跳过，不转移领土或静默改变目标州。
- `create_unit` 的 `division` 字符串设置师名、匹配的编制名、经验 0、装备 0、人力 factor 1；只是一种脚本生成方式。**不是训练，不证明消耗了人力或装备库存**。
- 选择效果每国每节点一次，取消不退款；没有把不可逆选择奖励误称退款/训练/招募。
- 资源使用原生州作用域 `add_resource`；没有虚构 `add_equipment`、任意装备模板、训练队列等此版本未支持 API。
- 外置 `.mod` 与同级工程文件夹一起输出，`path="mod/focus_forge_ID"` 指向正确目录。自动生成描述符不添加 `replace_path`；导入的 descriptor 在内部原样保留，外置仅精确改写／新增唯一根 path，保留依赖、旁字段和用户声明。重复path或与生成文件的路径冲突拒绝；用户已有replace_path的影响仍须审查。
- 中英文本地化均有 UTF-8 BOM；ZIP 为 UTF-8 标志、STORE、CRC32、本地头、中央目录、EOCD 的完整归档，含工程/依赖 JSON 和安装 README。

### 明确没有保证

1. 目标 TAG、州 ID、单位/装备/科技、图标在特定主模组中存在；离线核心没有安装数据库。
2. 与所有模组的 ID/flag/树权重无冲突；请用独特工程前缀并手工配置加载顺序。已有战役不会自动切换到新树。
3. 师生成位置所有省份均完全控制、可招募性、装备/人力支付、补给、部队部署成功，或名称双重转义在所有历史引擎版本均一致。
4. 日期等值是否跨引擎小时粒度完全一致、浮点条件是否有游戏内部容差，以及动态 available 条件未来必然满足。
5. 游戏启动无错误日志、完整玩法平衡、AI 走法、存档兼容或任意“已能玩/已训练完成”的引擎实测。

## 早期独立测试记录（历史）

命令：

```sh
node test-core.cjs
```

以下是早期核心的历史记录：Node v24.21.0 实跑 **29 项通过**。此数字保留原记录，不代表0.3工作区新增功能已通过；当前修复结果见 [0.3.1测试证据](TESTED-0.3.1.md)；[0.3.0记录](TESTED-0.3.0.md)与[更早测试记录](TESTED.md)仍按历史保存。

- CommonJS 与 browser global；没有 TextEncoder 的浏览器替代路径；中文/emoji UTF-8。
- 工程默认值、addFocus 原地返回与输入数组隔离、失败原子性、空树保存/编译边界。
- 多层未知字段/类型、有限数字/整数、ID/版本/TAG、日期、文本控制字符、引用、重复键、坐标、编制 group/support 负例。
- DAG、自指、互斥双向、AND-of-OR 可满足与不可满足组合、局部前置合法但组合冲突的反例。
- 独立的有限 Clausewitz AST reader 验证输出层次、国家选择器、触发器名称/比较、精神 modifier、州作用域和 guard、ROOT owner、初始化器定义先于使用，以及嵌套师名引号的双层回读。
- BOM/中英文回退/文字换行与引号转义/备注绝不执行/descriptor wrapper/依赖 manifest。
- 独立 CRC 位运算与 ZIP 读取器逐一核对本地头、UTF-8 flag、STORE、中央目录、大小、偏移、CRC、每份导出字节回读及恶意路径拒绝。ZIP 包含纯文本和 Uint8Array 二进制测试。

测试 AST reader 只验证本工具有限语法，不是 Paradox 的完整 parser；所有结果均保持 `engineVerified=false`。真实游戏测试仍须由用户在独立新战役进行，不能用这些静态测试替代引擎结论。

## 0.4 州／领土原文适配证据

本节仅记录只读核对的位置与符号，不将安装目录中的游戏文本或私有 MOD 文件复制进公开样例。

- [1-France.txt:2–29](<D:/Hearts of Iron IV/history/states/1-France.txt#L2-L29>)：州根 `id/name/manpower/state_category/provinces`、开局 `history/owner`、重复 `add_core_of` 和州／省份两级建筑位置。
- [44-Albania.txt:40–45](<D:/Hearts of Iron IV/history/states/44-Albania.txt#L40-L45>)：日期历史的 `owner/controller/remove_claim_by`。同文件的资源接受小数，州根有建筑因子；便利表单不假设日期执行结果。
- [593-Guangdong.txt:19–28](<D:/Hearts of Iron IV/history/states/593-Guangdong.txt#L19-L28>)：历史 `IF/limit` 条件块；[同文件:56–69](<D:/Hearts of Iron IV/history/states/593-Guangdong.txt#L56-L69>)：日期内的国家 TAG 子作用域与州命令不同，不递归猜作州历史表单。
- [00_buildings.txt:34–113](<D:/Hearts of Iron IV/common/buildings/00_buildings.txt#L34-L113>)、[151–199](<D:/Hearts of Iron IV/common/buildings/00_buildings.txt#L151-L199>)、[226–354](<D:/Hearts of Iron IV/common/buildings/00_buildings.txt#L226-L354>)、[403–430](<D:/Hearts of Iron IV/common/buildings/00_buildings.txt#L403-L430>)：州级和省份级建筑定义及参考上限。防空符号为 `anti_air_building`；`fuel_silo` 未见独立 `state_max_level`，目录不伪造其最大值。DLC 或 MOD 定义可能改变容量与类型。

模型范围（人口 0–2147483647、资源 0–1000000、建筑因子与建筑等级至 1000）是本工具有限输入约束，不当作游戏全部硬上限。目录参考上限只给出警告；海岸、省份地图、槽位、科技、类别与 DLC 是显式外部依赖。州 ID 与 province 列表不经便利表单修改。

0.4 原创验收夹具只有虚构 AAA/BBB、两州和四省份及本地化，带未知字段保留探针，不含安装目录／Terra Dawn 原文。完整脚本逐字输出、旧包逐字兼容、新 profile、负例及两次实际 ZIP 往返见 [本版证据](TESTED-0.4.0.md) 与 [州格式](STATE-FORMAT.md)。游戏未运行，`engineVerified=false`。


## 0.5 人物／角色／任用证据

仅记录只读安装文档的位置与符号，不复制游戏或私有 MOD 原文到公开样例。

- 本机 `documentation/effects_documentation.md:716–738` 的 `add_advisor_role` 以及 `:986–1005` 的 `add_country_leader_role` 显示人物可具有不同角色；专用表单编辑定义，不执行这些命令。
- 同文档 `:5697–5706` 的 `recruit_character`、`:6437–6446` 的 `retire_character` 使用人物 ID；`:640–650` 的 `activate_advisor` 与 `:3440–3449` 的 `deactivate_advisor` 使用顾问 idea_token。
- 同文档 `:5150–5171` 的 `promote_character` 在 COUNTRY 作用域接受人物标量或含 character/ideology 的块。工具只处理明确国家根／日期／IF／TAG 执行作用域；CHARACTER 动态语义仍由 AST／全文保留。
- 本机 `common/characters/SWI.txt:1–220` 显示重复 instance、条件、名称／头像和兼任角色；`common/characters/AFG.txt:653–692` 显示海军 skill/maneuvering/coordination 字段。日期 expire 允许年月日或带小时。

Unicode ID、费用十进制及共享候选检查是有限文本兼容规则，不构成运行时命令或条件互斥证明。原创 AAA／BBB 六文件夹具不含上述原文／图像；未包含特质、槽位、意识形态、本地化、画像和动态角色由目标环境提供。所有结果保持 `engineVerified=false`，没有启动游戏。

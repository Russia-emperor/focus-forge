# 人物、角色与任用原文配置 · 0.5.0-alpha

本模块编辑 `nativeFiles[].content` 的明确文本范围。core `schemaVersion=2`、工程包装 `formatVersion=3`、文件 ID／UID／路径身份及整份文本三方合并规则保持不变。新增专用界面不把原生文件转换成丢失未知字段的简化人物对象。

## 路径、身份与分支

- 人物定义：`common/characters/*.txt`，`characters = { PERSON_ID = { … } }`。
- 国家任用：`history/countries/TAG*.txt` 的完整国家历史。
- 人物根及每个重复 `instance` 分别列为可选分支；同一分支中的重复角色分别列为记录，操作使用完整 AST 索引。`allowed/visible/available/limit`、DLC 和未知扩展保持原文，不推断生效分支。
- 人物 ID 在表单中只读。新增人物要求唯一、字母起始且最多 128 Unicode 码点的标识符，后续允许字母、组合标记、数字和 `_.-`；不做 NFC／大小写归一。跨文件重复人物 ID 报错；共享顾问 `idea_token` 保留全部候选并报告 `character_ambiguous` 警告，不认定条件互斥，也不覆盖任何角色。没有自动全局重命名或删除人物功能，避免遗漏外部引用。
- 文件完整同路径覆盖，须先导入目标环境的完整原文件。不会自动把少量新字段合并回游戏原文件。

## 已实现的专用编辑

| 内容 | 可编辑字段／动作 | 静态界限与依赖 |
|---|---|---|
| 名称 | 人物根或选定 instance 的 `name` | 非空单行文本／本地化键，至多 512 UTF-16 单位；不自动补写本地化 |
| 头像引用 | `portraits.civilian/army.large/small` | 四个引用通道；只保存引用，不读取、复制或生成游戏立绘 |
| `country_leader` | `ideology`、`expire`、逐条 traits | 意识形态 ID；真实公历 `YYYY.M.D` 或 `YYYY.M.D.H`，小时 0–23 |
| `advisor` | `slot`、`idea_token`、`cost`、`can_be_fired`、逐条 traits | 成本为 0–1000000 有限十进制，保留 `50.000` 等原生拼写，拒绝隐式类型转换／分隔符／溢出；可解雇为 yes/no；槽位、特质和条件依赖目标定义 |
| `corps_commander`／`field_marshal` | `skill/attack_skill/defense_skill/planning_skill/logistics_skill`、逐条 traits | 每项为 0–100 整数，属于工具静态范围，不证明游戏上限 |
| `navy_leader` | `skill/attack_skill/defense_skill/maneuvering_skill/coordination_skill`、逐条 traits | 同上；不把陆军规划／后勤字段写入海军角色 |
| 创建／删除角色 | 在选定人物根／instance 中添加或删除一条角色 | 领导人需 ideology，顾问需 slot/idea_token；同类角色独立保留 |
| 国家任用 | 添加、编辑、删除 `recruit_character/retire_character/activate_advisor/deactivate_advisor/promote_character` | 前两项和提拔引用人物 ID，顾问启停引用 idea_token；选择明确国家根、日期、IF 或 TAG 执行作用域 |

`promote_character` 支持标量人物 ID 或 `{ character = ID ideology = ID }`。已包含人物有多个领导人意识形态时须明确 ideology。表单空意识形态表示明确移除该字段；API 参数 `undefined` 保留原字段。外部动态添加的角色不做运行时推断，未包含定义列为依赖。

特质按列表项索引编辑、添加和移除；尾随注释不会吞掉新条目。比较操作符、异常块、重复标量不会被表单猜测修复，需在 AST／全文中明确处理。变量、逗号或标点特质项原文保留并产生 `character_opaque` 警告；这类列表的逐项添加／编辑／移除都原子阻止，使用 AST／全文明确处理。

## API

浏览器先加载 `native-states.js`、`native-characters.js`、`native-workspace.js`，再加载 core／导入／应用；人物适配器公开为 `FocusForgeCharacters`。Node 使用 `require('./native-characters.js')`，无 npm 依赖。

```js
describe(source, path = '$')
historyScopes(source, path)
setName(source, branch, value)
setPortrait(source, branch, kind, size, value)
setRoleField(source, indices, key, value)
addRole(source, branch, kind, seed = {})
removeRole(source, indices)
addTrait(source, role, trait)
setTrait(source, role, indices, trait)
removeTrait(source, role, indices)
addCharacter(source, id)
addHistoryReference(source, path, scope, command, id, ideology = '')
setHistoryReference(source, path, scope, indices, id, ideology)
removeHistoryReference(source, path, scope, indices)
inspectFiles(files, providedAsts)
validId(value)
```

修改函数返回新字符串，失败不改输入。`branch/role/scope/indices` 均为明确的 AST 索引数组。`inspectFiles` 返回 `{ok,errors,warnings,characters,references}`；共享 token 的警告及任用引用带 `candidates`，每项保留 `id/path/fileId/indices/branch/line/conditional`；候选不等于目标游戏中有效任职的推断。全局校验仍通过 `FocusForge.validateProject` 或工作区 `inspectFiles` 入口。

## 三代完整包兼容

当前包含人物定义或国家历史的导出增加内容根旁文件 `focus-forge-character-workspace.json`，`validationProfile="character-role-v1"`、`formatVersion=1`、`engineVerified=false`，列出相关原路径与文件 ID。依赖 JSON 增加 `characters/characterReferences`，人物警告进入 UI、校验和编译说明。含州原文时仍同时保留州旁文件。

| 完整包配置 | 精确核对用序列化 | 核对后的处理 |
|---|---|---|
| 有人物旁文件 | 当前 `compileProject` | 当前州＋人物规则 |
| 无人物旁文件、有州旁文件（0.4） | `statePackageForVerification` | 验真后按当前规则复检 |
| 无这两类旁文件（较早包） | `legacyPackageForVerification` | 验真后按当前规则复检 |

历史序列化 API 只用于识别旧包，普通 UI 导出始终使用当前规则。所有配置都逐文件比较路径和文本字节，并阻止缺失、修改或额外文件；不会删除未知内容制造导入成功。旧包新发现的语义问题作为完整可修复草稿保留，当前编译与合并在修复前受阻。工程 JSON 继续保留稳定文件 UID；原生包只含 core JSON，回导会建立新谱系。

## 验收与未覆盖项

原创 [人物样例](examples/character-workspace.focus-forge.json) 使用虚构 AAA／BBB、人物、头像引用和特质，缺目标国家、地图、图像及外部定义，不是完整可玩 MOD。[专用单元测试](test-characters.cjs) 与 [隔离浏览器测试](test-characters-browser.cjs) 检查模型、UI、校验、保存恢复、真实 JSON／两次 ZIP 下载、独立 CRC、磁盘解压回导、再次编辑导出，以及真实旧 0.4 序列化夹具。当前实测见 [TESTED-0.5.0.md](TESTED-0.5.0.md)。

尚无人物关系、全部角色子字段、任职条件／脚本的完整语义表单；自定义角色、全部特质定义、头像二进制、本地化批量编辑、全局引用数据库和任意完整 MOD 保证仍有缺口。AST／全文可保留并编辑已接收文本，有限静态验证不证明未知语义。所有输出保持 `engineVerified=false`，未启动游戏或修改玩家存档／设置。

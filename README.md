# 猛男三国

具体玩法和bug提交 可加Q群 : 1139589821

一张为 **1–4 人合作 PvE** 设计的 Dota 2 游廊 RPG 地图，从 War3 风格 RPG 中汲取玩法灵感。项目使用 TypeScript 编写服务端逻辑，编译为 Lua。

**当前进度**　[八章分卷地形](docs/design/README.md)、[82 名开局英雄和 1 名继承英雄](docs/design/hero-roster.md)、[转生、转职与专属技能](docs/design/hero-growth.md)、[950 项物品目录和测试面板](docs/design/items.md)已接入本地游戏。本机已按原图配置 83 名英雄的全身模型、头像与 332 个基础技能槽图标，并接入[英雄语音和战场音效](docs/design/audio.md)。修罗只能通过物品继承。

从[东卷](docs/design/east.svg)常山开局，前五章同图。常山向赵云终报后从北口过河，在北岸沿路走进虎牢关南门，再到城西找李儒。详见[主线触发顺序和 NPC 位置](docs/design/east-npcs.md#主线走法)。曹操战后对白和第二届比武结束后，队伍首次进驻荆州即开启[三路守城与首领战](docs/design/east-defense.md)。守住主城并击败卢瑟儿本体后，听完诸葛亮的嘱托，进入最后一届比武。[西卷](docs/design/west.svg)包含第六至八章地形，需单独载入。

东卷通关后选择「保存」即可生成[个人存档码](docs/design/east-save.md)。点「一键复制」，再粘贴到自己的笔记中保存，无需额外工具。西卷读取与跨卷传送尚未开放。

**玩家 PK**　到虎牢关城内东南角找战场管理员购买邀请函，向队友发起个人决斗或红蓝团队竞技。主线另有四届个人混战，参赛人数不足两人时跳过。详见[比武场、参战方式与奖励](docs/design/east-arena.md)。

**设计资料**　[东卷改造方案 v1.5](docs/war3地图/神降三国Dota2游廊改造方案/神降三国Dota2游廊1-4人PvE详细改造方案.md)记录《猛男三国》的剧情、成长和经济设计。[原地图系统分析报告](docs/war3地图/神降三国原地图系统分析报告/神降三国原地图系统分析报告.md)保留《神降三国》的原始名称和机制，供对照查阅。参考地图、提取明细和含明细的离线报告仅保留在本地。

## 选择与试用英雄

选将时，房主可点顶栏的「−」「+」切换全队难度。东卷默认难七「诛神」，最低为难一「普通」。选将结束后锁定，详见[怪物属性与击杀金币](docs/design/east-npcs.md#难度人数与击杀金币)。

英雄按[原图基础值与成长](docs/design/hero-growth.md#三围与护甲)计算属性。一级裸装三围各 1，开局纪念勋章随机增加三围，放在随身背包即可生效。每点力量增加 10 生命，每点智力增加 1 法力，每 10 敏捷增加 1 护甲。在「属性」可查看实际护甲减伤或负甲增伤。

每名玩家开局自动获得本局 VIP、100 种子和 [VIP 礼包](docs/design/items.md#开局专属物品)。击杀经验增加 30%，击杀金币增加 20%，普通复活缩短 3 秒。礼包在 1、10、20、30 级各可领取一次。输入 `-vip` 可切换英雄头顶和聊天昵称前的金色 VIP 标记，权益保留。

在[称号使者](docs/design/east-npcs.md#送水和揭榜)处选择显示称号后，英雄头顶和新发的队聊、全聊消息都会显示对应颜色的称号。称号与 VIP 可同时显示，也可分别隐藏。

所有英雄的基础视野白天至少 2400，夜间至少 1800。东、西两卷默认镜头距离为 2300，输入 `JT0` 可复位。远处地形可见，敌方单位仍受战争迷雾影响。

英雄最高 **150 级**。将鼠标移到战场底栏的经验条上，可查看累计经验、距下一级的差额和本章普通击杀经验上限。进驻荆州后击杀经验翻倍，第四届比武结束或跳过后可继续打怪升到满级。详见[升级与击杀经验](docs/design/hero-growth.md#升级与击杀经验)和[逐级经验表](docs/design/hero-experience.csv)。

进入天辉后，可按来源筛选，或输入英雄名、编号、职业、技能名和英文载体名称搜索。口令、积分、专属和限定分组均免费开放。选中英雄后可切换全身、近景和头像。右栏与局内「战技」均有「基础招式」「转生与转职」「专属与联动」三页，标明解锁条件和当前接入状态。点击「确认出战」锁定英雄。限时 90 秒，超时默认盾牌守卫。任一队员可点「暂停游戏」无限期暂停倒计时，期间仍可选将和确认，点「继续游戏」恢复。支持多人选同一英雄。东卷开局锁定四招，达到 10、20、30、60 级后可分别使用[对应技能书](docs/design/hero-roster.md#东卷技能学习)，基础被动在学会后生效。专属被动在转职后生效，联动沿用基础技能按键。详见[成长条件](docs/design/hero-growth.md)和[逐人实测](docs/design/growth-trials.csv)。

战场底栏显示当前英雄属性、技能、主栏和背包。按住鼠标左键，可在 6 格主栏与 3 格随身背包之间拖放物品。拖到空格会移动，拖到已有物品的格子会交换，在栏外松开可取消。右键物品仍可打开「行囊」。随身背包首枚符石自动提供被动，手动启用的符石优先。左下角小地图可展开查看地点，也可切换回原生地图。右上角有「战技」「属性」「行囊」「仓库」「改键」和「原生栏」。在「改键」依次点击两个技能即可交换位置，等级和冷却随技能保留。选中主动技能，点亮起的字母或数字添加本局副键。「恢复默认」恢复原顺序并清除副键。原图私有资源与导入说明见[外观与特效](docs/design/appearance.md)。

在「改键」中选「符石技能」，点亮起的字母或数字，即可[从随身背包施放符石主动技能](docs/design/items.md#符石技能快捷键)。按键跟随当前生效的符石。闪烁时鼠标指向落点，死亡之指指向敌人，其他主动按键即放。

在 Workshop Tools 本地对局输入 `-dummy` 可在面前生成测试石像。再次输入会移除，未移除时最多持续 180 秒。完整的局内检查见[英雄实测记录](docs/design/hero-verification.md)。

## 发放与试用物品

打开「行囊」，点选开局的[纪念勋章](docs/design/items.md#开局专属物品)，点击「领取补给」可获得 1 个爆竹和 1 木材，每人每局一次。也可把勋章移到主栏直接使用。勋章保留，在背包中依然提供属性加成。使用爆竹会消耗 1 木材抽奖。选将页同时列出英雄专属装备和魂石，每人只发一次。

点击东卷任务栏的[指令](docs/design/east-npcs.md#聊天指令)查看用法。聊天输入 `-hc` 返回[当前剧情复活点](docs/design/east-npcs.md#阵亡与复活)，`JT2600` 拉远镜头，`JT0` 复位，`-36` 查看计策进度。双头年兽每 15 分钟在常山或虎牢关随机出现。

打开[行囊和仓库](docs/design/items.md#行囊和仓库)可管理 6 格主栏、3 格随身背包和 36 格个人仓库。支持拖动换位、一键存取、单件出售和批量出售。随身物品可在行囊中选中后丢到脚下。击破常山 5 个指定岩石堆完成「树上开花」后，按 A 点地上的可售装备也能卖出。

在野外和城中向 NPC 购买物品。Dota 原生商店、快捷购买和预购已停用。英雄属性中，白字为基础值，绿字为额外加成，红字为净减益。

建房时开启作弊模式，进入战场后才会显示左上角「物品测试」。输入名称或编号，例如 `I03R`，选 1–6 份，点「发给自己」。可以开关木桩、试穿高阶装备、补充木材和种子。连续两次点回收只移除自己栏位中的测试品，不会重置已生效的消耗品。

全部 950 项都可发放。「非装备」可筛出 326 项，「成长试炼」可筛出 5 项。可按「心魔挑战」「本转材料」「转职材料」逐步测试，或用「六转与专属」直接试招。平台道具仅按本局模拟点数结算，原生引用物件保留原编号。普通对局可从东卷商人、任务和部分敌人处获得物品。刷装备可查[关卡掉落](docs/design/east-loot.md)、[荆州营地](docs/design/east-wild-loot.md)与[击杀额外收益](docs/design/items.md#击杀额外收益)。详见[物品说明、组合示例和验收范围](docs/design/items.md)及[逐件核对表](docs/design/item-audit.csv)。

## 本地开发

使用 Node.js 24。仓库名沿用 `worldTreeDelusion`，Dota 2 插件 ID 为 `world_tree_delusion`。仅检查脚本和开发技能时无需安装 Dota 2。

```powershell
git clone https://github.com/tryking123/worldTreeDelusion.git
cd worldTreeDelusion
npm ci --ignore-scripts
npm run skills:link
npm run check
```

`npm run check` 校验开发技能、生成英雄与物品配置并编译脚本。持续开发时运行 `npm run dev` 监听 TypeScript 变更。修改英雄、技能或物品参数后先运行 `npm run heroes` 更新 KV、文本及选人和物品目录，再编译并重开地图。已链接的 Workshop Tools 会直接读取仓库中的输出。

英雄来源和职业在 [roster.ts](src/vscripts/roster.ts)，按原名单行序编排。战斗逻辑在 [kits](src/vscripts/kits/)，分别覆盖第 1–28、29–55、56–82 名。保持四位编号唯一。数值按 Dota 2 的战力和节奏换算。攻击系数取当前实际面板攻击，法强基数为 80 加智力。攻击特效与法术触发分开处理，英雄死亡会停止未完成的延迟回调。

[生成脚本](src/scripts/build-heroes.mjs)管理 `npc_heroes_custom.txt`、`herolist.txt`、`npc_abilities_custom.txt`、`npc_units_custom.txt`、两份 `addon_*.txt` 和 `wtd_catalog.js`。这些文件由构建重写，修改请从对应源码入手。

## 使用开发助手

Codex 和 Claude Code 共用 [8 个项目技能](AGENTS.md)。在 Codex 中用 `$技能名`，在 Claude Code 中用 `/技能名`，也可以直接描述任务。以下是可以直接使用的提示词。

- `$rpg-design 设计一个单人能独立完成、四人可分工的首个关卡，先给玩法和验收条件。`
- `$rpg-encounter 设计两批分时刷怪，处理第一批提前清空和中途重试。`
- `$rpg-progression 检查四人同时击败 Boss 后，怎样让每位符合条件的玩家只领一次奖励。`

技能源文件位于 `.claude/skills`，`npm run skills:link` 在本机创建 `.agents/skills` 目录链接。新增技能后同步 [索引](AGENTS.md)，并运行 `npm run skills:check`。

用 `npm run dota:api -- entity_killed` 查看事件字段，或用 `npm run dota:api -- SetCustomGameTeamMaxPlayers` 查看引擎方法签名。查询使用锁定版本的本地声明。

## 公开游廊构建

游廊名称为「猛男三国」。发布包使用独立插件目录 `mengnan_sanguo`，默认东卷 `wtd_east`，另提供西卷 `wtd_west`。开发用的对照图和命令行试验不面向游廊玩家。物品发放入口随房间作弊设置开放。

在不带本机素材的干净检出中运行 `npm run check`，或在构建进程中设置 `WTD_PUBLIC=1` 后运行该命令。公开构建使用 Dota 模型和图标。重新编译该版本的 Panorama，只打包两卷地图与总览、自制建筑模型和材质、脚本、配置、文本和界面。不要直接打包含本机素材的开发目录。使用[公开封面](docs/design/workshop.jpg)和仓库源码地址。

### 游廊发布计划

每次更新[《猛男三国》创意工坊页面](https://steamcommunity.com/sharedfiles/filedetails/?id=3864435148)时，核对以下两处文案。各自的首行只保留一次，正文从下一段开始。

| 位置 | 固定首行 |
| --- | --- |
| [游戏介绍](docs/design/workshop-description.txt) | `具体玩法和bug提交 可加Q群 : 1139589821` |
| 每次发布的更新日志（改动说明） | `欢迎加群 : 1139589821` |

## 在 Workshop Tools 中验证

安装 Dota 2 与 [Workshop Tools](https://developer.valvesoftware.com/wiki/Dota_2_Workshop_Tools)。Windows 默认检查当前用户的 Steam 安装目录。如果游戏位于其他库，先将环境变量 `DOTA2_PATH` 设为该库中 `dota 2 beta` 的完整路径。

```powershell
npm run dota:check
npm run dota:link
npm run build
```

第一条命令只读检查。第二条在游戏的 `game/dota_addons` 和 `content/dota_addons` 下创建名为 `world_tree_delusion` 的目录链接，分别指向仓库的 `game` 与 `content`，遇到冲突会停止。链接建好后，编辑器和仓库直接共用源文件。

在 Workshop Tools 选择 `world_tree_delusion`。首次检出项目或修改[东卷建筑](docs/design/east-architecture.png)后，在 Asset Browser 中编译 `materials/wtd_east/architecture.vmat` 和 `models/wtd_east/` 下的 10 个 `.vmdl`。模型的 `.obj` 源网格与 `.vmdl` 放在一起。

首次检出项目或修改地形后，用 Hammer 打开 `maps/wtd_east.vmap` 或 `maps/wtd_west.vmap`，按 F9 进行完整编译。生成的 `game/maps/*.vpk` 仅保留在本地。

首次检出或更新[小地图底图](content/materials/overviews/)后，在 Asset Browser 中重新编译 `materials/overviews/` 下与地图同名的 `.vmat`。生成的材质和纹理位于 `game/materials/overviews/`。在 Hammer 中保留 `Create minimap on load` 为关闭状态，以免自动截图覆盖底图。地图范围改变时，同步更新[小地图坐标](game/resource/overviews/)。

首次检出或更新选人界面后，在 Asset Browser 重新编译 [custom_ui_manifest.xml](content/panorama/layout/custom_game/custom_ui_manifest.xml) 及其引用的布局、样式和脚本。Panorama 编译结果和 Lua 构建文件只在本地保留。

在 VConsole 选择一行执行。第一行从常山开始，第二行直接查看龙之幻境。

```text
dota_launch_custom_game world_tree_delusion wtd_east
dota_launch_custom_game world_tree_delusion wtd_west
```

预期出现 `[world_tree_delusion] Activate`。入口设置天辉 4 个玩家席位，夜魇 0 个。单人开局和四人同队的实测步骤见 [实机验证](.claude/skills/dota-live-test/SKILL.md)。

另保留两张对照图。将命令末尾的地图名改为 `wtd_changshan` 可查看常山 2 倍样图，改为 `world_tree_delusion` 可查看旧版八章全景。旧版含临时通道，核对原图通行关系时请使用东卷和西卷。

## 目录

| 路径 | 用途 |
| --- | --- |
| `src/vscripts/` | 游戏入口与服务端 TypeScript 源码 |
| `src/scripts/` | 技能、API 查询与本地目录链接工具 |
| `game/scripts/npc/` | 单位、技能和物品 KV |
| `game/scripts/shops.txt` | 原生商店空货单，打包时需保留 |
| `game/resource/` | 中文及英文文本 |
| `content/maps/` | Hammer 地图源文件 |
| `game/scripts/vscripts/` | 自动生成的 Lua，本地构建后可见 |

## 参考与许可

工程结构和开发助手接入方式参考 [Windy10v10AI](https://github.com/windy10v10ai/game)。项目独立开发，使用 [ModDota 类型声明](https://github.com/ModDota/TypeScriptDeclarations) 和 [TypeScriptToLua](https://typescripttolua.github.io/)。

源代码采用 [GNU GPL v3](LICENSE)，另有 [Steam 和 Dota 2 创意工坊分发附加许可](LICENSE.EXCEPTIONS.md)。

---
name: dota-map
description: 为 1–4 人 PvE 规划原创 Hammer 地图、区域动线、出生点、触发区及与脚本约定的实体名，处理地图编译与加载问题。波次逻辑由 rpg-encounter 处理。
---

# 关卡与脚本对接

1. 查看 `content/maps`、`game/addoninfo.txt` 和入口使用的地图名。默认地图为 `world_tree_delusion`。新关卡使用独立的源文件，不覆盖其他插件及游戏本体的地图。
2. 先给出可走通的灰盒路线，标注队伍出生、交战区、目标和出口。检查单人能否完成全部交互，四人能否同时出生、通过窄路和进入战斗。检查卡位、绕路跳关、镜头遮挡与敌人回程。
3. 为脚本依赖的每个实体写出 Hammer 名称、用途、是否允许多个、缺失时处理方式。例如 `wtd_gate_exit` 唯一，`wtd_spawn_north_01` 表示一个刷怪位置。以实际地图为准，在 `src/vscripts` 核对查找和空值处理。
4. 在 Workshop Tools 中用 Hammer 保存并编译 `.vmap`，检查编译日志与 `game/maps` 中的输出。切换可用地图时同步 `addoninfo.txt` 中的地图列表、对应人数上限和启动命令。保留 1–4 人约束。

用 `dota_launch_custom_game world_tree_delusion 地图名` 验证实际加载、玩家出生与实体查找。无编辑器或未编译时交付布局、实体表和待测步骤，明确完成到哪一层。`npm run build` 只编译脚本。

---
name: dota-live-test
description: 验证 world_tree_delusion 的本地 Workshop Tools 挂载、Lua 入口和 1–4 人同队 PvE，排查插件不显示、地图加载失败与实机行为异常。仅用于开发测试。
---

# 从构建到实机

1. 先运行 `npm run check`，检查 `game/scripts/vscripts/addon_game_mode.lua` 中的 `Precache` 和 `Activate`。记录提交版本和本次要观察的行为。
2. `npm run dota:check` 只检查路径。看到“可链接”表示尚未挂载。需要联调且用户已授权本地接入时执行 `npm run dota:link`，再次检查两条路径均指向当前仓库。冲突时保留已有内容。其他 Steam 库可设置 `DOTA2_PATH` 指向 `dota 2 beta`。
3. 确认当前没有会被打断的对局。在本地 Workshop Tools 的 VConsole 中运行 `dota_launch_custom_game world_tree_delusion world_tree_delusion`。若已更换地图，以 `game/addoninfo.txt` 为准。观察新日志中的 `[world_tree_delusion] Activate` 和首条脚本错误。地图或 KV 改动后重新加载地图。
4. 根据改动挑选场景。验证单人可开始、2 至 4 人同队且对面没有玩家席位。战斗或进度改动加测一人掉线重连、最后一击归属、重复领取和结算次数。记录实际客户端数量，区分模拟与真人联机。

输出操作、预期、观察到的日志或界面、结论和未测范围。仅生成 Lua 时标为构建通过。入口日志只能证明脚本启动，不能代替关卡、技能或联机验证。

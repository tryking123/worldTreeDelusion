export {};

// Dota 在当前脚本环境查找这两个回调。模块导出不会自动注册到该环境。
const env = getfenv();

env.Precache = function (this: void, _context: CScriptPrecacheContext): void {
  // 自定义资源在这里按需预载。
};

env.Activate = function (this: void): void {
  // 所有玩家同队。敌人由关卡脚本控制，无需为其预留玩家席位。
  GameRules.SetCustomGameTeamMaxPlayers(DotaTeam.GOODGUYS, 4);
  GameRules.SetCustomGameTeamMaxPlayers(DotaTeam.BADGUYS, 0);
  print("[world_tree_delusion] Activate");
};

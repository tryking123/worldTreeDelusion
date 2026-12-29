// 只切换出战单位，不改玩家席位、控制权或场外队友的阵营。
export function arenaTeam(team:DotaTeam) {
  return team>=DotaTeam.CUSTOM_1 && team<=DotaTeam.CUSTOM_4;
}
export function sameBattle(a:CDOTA_BaseNPC,b:CDOTA_BaseNPC) {
  return arenaTeam(a.GetTeamNumber())===arenaTeam(b.GetTeamNumber());
}
export function arenaBoundary(source:EntityIndex|undefined,target:EntityIndex) {
  if(source===undefined || source<=0 || target<=0 || source===target) return true;
  const a=EntIndexToHScript(source),b=EntIndexToHScript(target);
  return !a || !b || !a.IsBaseNPC() || !b.IsBaseNPC() || sameBattle(a,b);
}

// 原图 gg_rct_PK___u。红蓝出生带分别是区域 102、103。
export function insideArena(p:Vector) {
  return p.x>=-7328 && p.x<=-3200 && p.y>=-2720 && p.y<=-992;
}

declare global {
  interface CustomGameEventDeclarations {
    wtd_camera: {distance:number;flight:number};
  }
}

/** 原图 J5628、5857–5889。只匹配独立口令，聊天中夹带的 JT 不改变视角。 */
function requestedDistance(input:string) {
  const command=input.startsWith("-")?input.slice(1):input;
  if(!command.startsWith("jt")) return;
  const digits=command.slice(2).trim();
  let value=0;
  for(let i=0;i<digits.length;i++) {
    if(digits[i]<"0" || digits[i]>"9") return;
    value=Math.min(3500,value*10+Number(digits[i]));
  }
  // JT0 交由客户端按舆图的默认镜头距离复位。
  return value===0?0:Math.max(500,value);
}

const following:Partial<Record<PlayerID,boolean>>={};
/** 使用流星装置实际生效的高度。失去装备、死亡或落地也要结束临时镜头。 */
function followFlight(pid:PlayerID) {
  type Pilot=CDOTA_BaseNPC_Hero & {wtdBag?:{coldStar?:{height:number}}};
  if(following[pid]) return;
  following[pid]=true;
  let last=0;
  GameRules.GetGameModeEntity().SetContextThink("wtd_camera_flight_"+pid,()=>{
    if(GameRules.State_Get()!==GameState.GAME_IN_PROGRESS) {delete following[pid];return undefined;}
    const h=PlayerResource.GetSelectedHeroEntity(pid) as Pilot|undefined;
    const height=h && !h.IsNull() && h.IsAlive()?h.wtdBag?.coldStar?.height ?? 0:0;
    if(height!==last) {
      const player=PlayerResource.GetPlayer(pid);
      if(player) {
        // J42186–42198 上下限为专门的镜头距离，中间按实际飞行高度换算。
        const distance=height===0?0:height<=300?2300:height>=1000?3300:Math.round(2000+height*1.3);
        CustomGameEventManager.Send_ServerToPlayer(player,"wtd_camera",{distance,flight:1});
        last=height;
      }
    }
    if(height>0) return .2;
    delete following[pid];
    return undefined;
  },.05);
}

/** 仅给发指令者发消息，避免全局相机设置覆盖队友的镜头。 */
export function installCamera() {
  const env=getfenv() as {wtdCameraListener?:EventListenerID};
  if(env.wtdCameraListener!==undefined) StopListeningToGameEvent(env.wtdCameraListener);
  const map=GetMapName();
  if(map!=="wtd_east" && map!=="wtd_west") return;
  env.wtdCameraListener=ListenToGameEvent("player_chat",e=>{
    const pid=e.playerid;
    if(GameRules.State_Get()!==GameState.GAME_IN_PROGRESS || !PlayerResource.IsValidPlayerID(pid) ||
      PlayerResource.GetTeam(pid)!==DotaTeam.GOODGUYS || PlayerResource.GetConnectionState(pid)!==ConnectionState.CONNECTED) return;
    const text=e.text.trim().toLowerCase();
    if(text.startsWith("-gd")) {followFlight(pid);return;}
    const distance=requestedDistance(text);
    if(distance===undefined) return;
    const player=PlayerResource.GetPlayer(pid);
    if(player) CustomGameEventManager.Send_ServerToPlayer(player,"wtd_camera",{distance,flight:0});
  },undefined);
}

/** [资源、几分之一、数量]。各条独立判定，固定金币不再乘击杀赏金加成。 */
type Roll=["gold"|"wood"|"seed",number,number];
const gold:Roll=["gold",10,70],wood:Roll=["wood",10,1];
export const killIncome:Record<string,Roll[]>={
  // J49015–49024、49066–49094，鏖杀公各阶段。
  I0FC:[["seed",1,1]],I0FD:[["seed",2,1]],I0FE:[["seed",4,1]],I0FF:[["seed",4,1]],
  // J49128–49158，草雉剑。J50594–50604，只有魂离·改同时有金币和木材判定。
  I0FI:[gold],I0FJ:[gold],I0FK:[gold],I0FL:[gold],
  I0H7:[gold,wood],I0H8:[gold,wood],I0H9:[gold,wood],I0HA:[gold,wood],
  // J53952–54009，按击杀单位所属玩家的主英雄读取已生效的符石。
  I0EB:[wood],I0FO:[wood]
};

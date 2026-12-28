/** J38727、30538。一次死亡只掷一次基础金，难度不额外乘金币。 */
export function rollBounty(level:number,roll:number) {
  return level<=1?0:Math.floor(level*roll);
}

/** J38687–38696、30496–30501。先按人数分摊，再加个人百分比，最后取整。 */
export function bountyShare(base:number,count:number,bonusPct=0) {
  if(count<=0 || base<=0) return 0;
  // (1 + 0.25 × (人数 − 1)) / 人数。合并分母，避免整金因浮点误差少发一枚。
  return Math.floor(base*(count+3)*(100+bonusPct)/(400*count));
}

// J5479、5481–5482，资源房按领奖区域判定，和刷怪点所在的小矩形不同。
const resourceRooms:Record<string,[number,number,number,number]>={
  e004:[-9376,-992,-7008,320],
  efon:[-9408,1760,-6976,3200],
  e005:[-9440,448,-7296,1696]
};
export function inResourceRoom(raw:string,x:number,y:number) {
  const bounds=resourceRooms[raw];
  if(!bounds) return false;
  const [left,bottom,right,top]=bounds,scale=1.55;
  return x>=Math.round(left*scale) && x<=Math.round(right*scale) &&
    y>=Math.round(bottom*scale) && y<=Math.round(top*scale);
}

import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {basename} from "node:path";

// 只提取本次实机检查的战斗记录，不复制 Steam 日志中的账号、路径和联网信息。
const input=process.argv[2];
if(!input) throw Error("请传入本地试招对局的 console.log 路径，成长实测另加 --growth");
const script=readFileSync("content/panorama/scripts/custom_game/wtd_catalog.js","utf8");
const [regular,inherited]=script.trimEnd().split(/;\r?\nvar WTD_INHERITED = /);
const catalog=JSON.parse(regular.split("var WTD_CATALOG = ")[1]);
catalog.push(JSON.parse(inherited.slice(0,-1)));
function writeReport(output,rows) {
  const quote=x=>'"'+String(x).replaceAll('"','""')+'"';
  writeFileSync(output,"\uFEFF"+rows.map(r=>r.map(quote).join(",")).join("\n")+"\n");
}
const lines=readFileSync(input,"utf8").split(/\r?\n/);
// 成长报告必须使用完整的继承、材料和战斗轮测。限制英雄的局部重跑不可覆盖全表。
function growthReport() {
  const start=lines.findLastIndex(l=>l.includes("[WTD-PATH]\tinheritance\t"));
  assert(start>=0,"请用 -wtd_growth_trial -wtd_inherit 进行完整测试");
  const records=lines.slice(start);
  assert(!records.some(l=>/\[WTD-(?:GROW|PATH)\].*\bFAIL\b|[Ss]cript [Rr]untime [Ee]rror|\.lua:\d+:|stack traceback/.test(l)),"本轮出现脚本或成长检查失败");
  const checks=records.filter(l=>l.includes("[WTD-PATH]\t") && /\tOK\s*$/.test(l));
  assert.equal(new Set(checks.map(l=>l.split("\t")[1])).size,28,"继承与物品流程尚未全部通过");
  const end=records.findLast(l=>l.includes("[WTD-GROW] END"));
  assert(end && end.split("[WTD-GROW] END")[1].trim()===catalog.length+"\t0","没有完整的成长结果");
  const rows=[["原编号","英雄","转职称号","六转与转职属性及冷却","额外转生","专属被动","组合分支","触发项实测","触发项目标","主动施法实测","主动技能数","技能粒子创建次数","遗漏项","实测时间","日志批次"]];
  let hits=0,casts=0,particles=0;
  for(const hero of catalog) {
    const match=records.filter(l=>l.includes("[WTD-GROW] RESULT\t"+hero.id+"\t"));
    assert.equal(match.length,1,hero.id+" 成长记录不唯一");
    const [stamp,,ok,hit,total,cast,active,,count]=match[0].split("\t");
    const branches=["转生","专属被动","组合分支"].map(kind=>
      hero.extras.filter(s=>s.kind===kind && s.name!=="六次转生").map(s=>s.name));
    assert(+ok===1 && hit===total && +total===branches.flat().length,hero.id+" 成长触发项不完整");
    assert(cast===active && +active===hero.skills.filter(s=>s[3]!=="passive").length,hero.id+" 主动施法不完整");
    assert(Number.isInteger(+count) && +count>0,hero.id+" 没有技能粒子记录");
    const when=stamp.match(/\d\d\/\d\d \d\d:\d\d:\d\d/)?.[0];
    assert(when,hero.id+" 缺少时间");
    rows.push([hero.id,hero.name,hero.promotion,"通过",...branches.map(list=>list.join("、")||"无"),hit,total,cast,active,count,"无",when,basename(input)]);
    hits+=+hit;casts+=+cast;particles+=+count;
  }
  writeReport("docs/design/growth-trials.csv",rows);
  console.log("已校验",catalog.length,"名英雄",hits,"项成长",casts,"个主动",particles,"次粒子创建");
}
if(process.argv.includes("--growth")) {
  growthReport();
  process.exit(0);
}
const start=lines.findLastIndex(l=>/\[WTD-TEST\] BEGIN\s+1\s+H000/.test(l));
assert(start>=0,"未找到检查起点");
const records=lines.slice(start);
const final=records.find(l=>l.includes("[WTD-TEST] END"));
assert(final,"未找到结束记录，对局还在进行或已中断");
assert(!records.some(l=>/\[WTD-TEST\] (?:KV|MISS|invalid NPC)|[Ss]cript [Rr]untime [Ee]rror|\.lua:\d+:|stack traceback/.test(l)),"出现异常或未完成的技能，请先核对控制台");
const counts=final.split("[WTD-TEST] END")[1].trim().split(/\s+/).map(Number);
const checks=records.filter(line=>line.includes("[WTD-TEST] CHECK"));
assert(checks.length>=9 && checks.every(l=>/\bOK\s*$/.test(l)),"专项检查未全部通过");
const tags={damage:"造成伤害",attackStart:"攻击前摇",summonHit:"召唤物攻击",nearbyAttack:"附近攻击",absorb:"法术格挡",cast:"施法",hit:"普攻",hurt:"受击",block:"伤害前",stats:"常驻属性",kill:"击杀",tick:"周期",death:"阵亡"};
const rows=[["原编号","英雄","来源","Dota 2 英雄载体","Q","W","E","R","靶子失血","自身生命变化","局内记录时间"]];
let casts=0,passives=0;
for(const hero of catalog) {
  const unit="npc_dota_hero_"+hero.base;
  const match=records.filter(l=>l.includes("[WTD-TEST] RESULT\t"+hero.id+"\t"));
  assert.equal(match.length,1,hero.id+" 记录不唯一");
  const cols=match[0].split("\t");
  const when=cols[0].match(/\d\d:\d\d:\d\d/)?.[0];
  const actions=cols[2].trim().split(/\s+/);
  assert.equal(actions.length,4);
  assert(records.some(l=>l.includes("[WTD] equipped\t"+hero.id+"\t"+unit+"\t-1")),hero.id+" 实例不符");
  const confirmed=hero.skills.map(([id,name,,mode],i)=>{
    const hook=actions[i];
    assert(tags[hook],id+" 未识别的触发记录");
    if(mode==="passive") {
      assert.notEqual(hook,"cast",id);
      passives++;
    } else {
      assert.equal(hook,"cast",id);
      assert(records.some(l=>l.includes("[WTD] cast\t"+id+"\t")),id+" 未收到施法日志");
      casts++;
    }
    return name+"（"+tags[hook]+"）";
  });
  assert(when && Number.isFinite(+cols[4]) && Number.isFinite(+cols[6]));
  rows.push([hero.id,hero.name,hero.group,unit,...confirmed,Number(cols[4]),Number(cols[6]),when]);
}
assert.deepEqual(counts,[catalog.length,casts,passives,0,0,checks.length,0]);
const output="docs/design/hero-trials.csv";
writeReport(output,rows);
console.log("已校验",catalog.length,"个载体",casts,"个主动",passives,"个被动",checks.length,"项专项检查",output);

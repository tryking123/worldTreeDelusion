import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";

// 只提取本次实机检查的战斗记录，不复制 Steam 日志中的账号、路径和联网信息。
const input=process.argv[2];
if(!input) throw Error("请传入本地 -wtd_trial 对局的 console.log 路径");
const script=readFileSync("content/panorama/scripts/custom_game/wtd_catalog.js","utf8");
const catalog=JSON.parse(script.slice(script.indexOf("["),script.lastIndexOf("]")+1));
const lines=readFileSync(input,"utf8").split(/\r?\n/);
const start=lines.findLastIndex(l=>/\[WTD-TEST\] BEGIN\s+1\s+H000/.test(l));
assert(start>=0,"未找到检查起点");
const records=lines.slice(start);
const final=records.find(l=>l.includes("[WTD-TEST] END"));
assert(final,"未找到结束记录，对局还在进行或已中断");
assert(!records.some(l=>/\[WTD-TEST\] (?:KV|MISS|invalid NPC)|[Ss]cript [Rr]untime [Ee]rror|\.lua:\d+:|stack traceback/.test(l)),"出现异常或未完成的技能，请先核对控制台");
const counts=final.split("[WTD-TEST] END")[1].trim().split(/\s+/).map(Number);
const checks=records.filter(line=>line.includes("[WTD-TEST] CHECK"));
assert(checks.length>=9 && checks.every(l=>/\bOK\s*$/.test(l)),"专项检查未全部通过");
const tags={cast:"施法",hit:"普攻",hurt:"受击",block:"伤害前",stats:"常驻属性",kill:"击杀",tick:"周期",death:"阵亡"};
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
const quote=x=>'"'+String(x).replaceAll('"','""')+'"';
const output="docs/design/hero-trials.csv";
writeFileSync(output,"\uFEFF"+rows.map(r=>r.map(quote).join(",")).join("\n")+"\n");
console.log("已校验",catalog.length,"个载体",casts,"个主动",passives,"个被动",checks.length,"项专项检查",output);

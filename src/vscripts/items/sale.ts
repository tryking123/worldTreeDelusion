import {idOf,Instance} from "./state";

// 原图 war3mapMisc.txt 的 PawnItemRate 为 0.2。取 ItemData.slk 中可典当的装备，
// 按金币和木材原价分别向下取整。排除「其他」类的纪念、成就、任务物品和双零价装备。
const values:Record<string,[number,number]>={};
function group(gold:number,wood:number,ids:string) {
  for(const id of ids.split(" ")) values[id]=[gold,wood];
}

group(0,1,"I00K I00Q I00R I00S I024 I09S I09T I09U I09V");
group(0,2,"I01P I01R I020 I022 I023 I025");
group(0,3,"I01O I027 I028 I029");
group(0,4,"I02A I02B I02C I02E I02H I02I I02J I02K I02N I09I I09J");
group(0,5,"I02D I02G I02L I09K");
group(0,6,"I02M");
group(0,7,"I02V I02W I02X I02Y I030 I032 I033 I034 I09N I09O I09P I0A1 I0HU");
group(0,8,"I02F I02U I031 I056 I09M I0A2 I0HV");
group(0,10,"I02T I02Z I0A0");
group(0,12,"I037 I038 I039 I03A I03D I03G I03H I03I");
group(0,14,"I036 I03F");
group(0,16,"I035 I03C I03E I058");
group(0,20,"I03O I03P I03S I03U I03V I03Y I040 I041 I042 I044 I045 I04Y I04Z I050 I051 I052 I053 I054");
group(0,20,"I055");
group(0,24,"I03N I03T I03Z I043 I059 I05J I05U I065 I06G I06R I072 I07D I07O I0A3");
group(0,28,"I03R I03X I05K I05V I066 I06H I06S I073 I07E I07P");
group(0,32,"I05A I05B I05L I05W I067 I06I I06T I074 I07F I07Q");
group(0,36,"I048 I04C I04F I04G I04I I04K I04L I04N I04R I04S I04U I04V I04W I05M I05X I068 I06J I06U");
group(0,36,"I075 I07G I07R");
group(0,40,"I03M I03W I05C I05N I05Y I069 I06K I06V I076 I07H I07S");
group(0,44,"I05O I05Z I06A I06L I06W I077 I07I I07T");
group(0,45,"I04E I04M I04Q I04T");
group(0,48,"I05D I05P I060 I06B I06M I06X I078 I07J I07U");
group(0,50,"I047 I049 I04B I04D I04H I04O I04P");
group(0,52,"I05Q I061 I06C I06N I06Y I079 I07K I07V");
group(0,56,"I05E I05R I062 I06D I06O I06Z I07A I07L I07W");
group(0,60,"I05S I063 I06E I06P I06Q I070 I07B I07M I07X");
group(0,64,"I05F I05T I064 I06F I071 I07C I07N I07Y");
group(0,72,"I05G");
group(0,80,"I00J I046 I04A I04J I05H I05I I0A4 I0A6 I0A8 I0A9 I0AA I0AB I0AC I0AD I0AE I0AF I0AH I0AI");
group(0,80,"I0AJ I0AK I0AL I0AM I0AN I0AO I0AR I0AS I0AT I0AU I0AV I0AW I0AX I0AY I0AZ I0B0 I0B1 I0B2");
group(0,80,"I0B3 I0B4 I0B6 I0B7 I0B8");
group(0,120,"I0BL I0BM I0BN I0BO I0BP I0BQ I0BS I0BT I0BU I0BV I0BW I0BX I0BY I0BZ I0C0 I0C1 I0C2 I0C3");
group(0,120,"I0C4 I0C5 I0C6 I0CA I0CB I0CC I0CD I0CE I0CF I0CG I0CH I0CI I0CJ I0CK I0CL I0CM I0CN I0CO");
group(0,120,"I0CP I0CQ I0CR I0CS I0CT I0CU");
group(0,200,"I0GT I0GU I0GV I0GW");
group(10,0,"I004");
group(11,0,"I0C8");
group(16,0,"I00A");
group(20,0,"I006 I009 I0C9");
group(26,0,"I008");
group(30,0,"I005 I007");
group(40,0,"I00O");
group(50,0,"I00N I00P");
group(60,0,"I00U I00V");
group(70,0,"I00M");
group(80,0,"I00L I00W I0DQ I0DR");
group(100,0,"I01Q I01S I01U I01X I01Z");
group(120,0,"I00T I01Y");
group(150,0,"I01N I01T I01W");
group(200,0,"I0DN I0DO I0DS I0DV");
group(220,0,"I01V");
group(400,0,"I02S I0DP I0DT I0DU I0DW I0DX I0E2 I0EB I0EN I0ET I0F2 I0F7 I0FG I0FH I0FN I0FO I0FY I0FZ");
group(400,0,"I0G9 I0GK I0H5 I0H6 I0HJ I0HO I0HY I0I0 I0I1 I0I2 I0I3 I0I4 I0I5 I0I6 I0I7 I0I8 I0I9 I0IA");
group(400,0,"I0IB I0IC I0ID I0IE I0IF I0IG I0IH I0II I0IJ I0IK");
group(700,0,"I02P I02R");
group(1000,0,"I03K I03L I0A7 I0EG I0EH I0EI I0EJ");
group(1000,36,"I0DZ");
group(1600,0,"I03J I0HP");
group(2000,0,"I0EK");

function quote(it:Instance) {
  if(it.IsNull() || it.bound!==undefined || it.labOwner!==undefined || it.dropAmount!==undefined) return;
  const id=idOf(it);
  return id?values[id]:undefined;
}

export function salePrice(it:Instance) {return quote(it)?.[0] ?? 0;}
export function saleWood(it:Instance) {return quote(it)?.[1] ?? 0;}
export function canDrop(it:Instance) {
  return it.bound===undefined && it.labOwner===undefined && idOf(it)!==undefined && it.IsDroppable();
}

// 主动放下的装备只有放下者能在地上点金。队友正常接手后，可自行选择入库或再次放下。
type Dropped=Instance & {wtdDroppedBy?:PlayerID};
export function markDropped(it:Dropped,pid:PlayerID|undefined) {it.wtdDroppedBy=pid;}
export function droppedBy(it:Dropped) {return it.wtdDroppedBy;}

type Offset=[number,number];
export type Camp={raw:string;anchor:string;sites:Offset[]};

/** 水道三块独立的可走区。没有 Hammer 实体，用各区登船点校验寻路。 */
export const shoals:Record<string,Offset>={
  shoal_01:[-10720,-6816],shoal_02:[-6368,-7072],shoal_03:[-928,-7328]
};

/**
 * 原图 J5142–5252 的中立敌对非建筑。各出生位相对地标偏移，按东卷 1.55 倍地形
 * 映射到可走格，避开巡路交接点和码头。张梁营孤立，沿用岸边接战点。
 */
export const camps:Camp[]=[
  {raw:"nban",anchor:"wtd_c01_patrol_01",sites:[[1266,-419],[0,0],[1413,-489],[149,-361],[811,749]]},
  {raw:"nban",anchor:"wtd_c01_patrol_02",sites:[[995,-128],[1322,68],[0,0]]},
  {raw:"nban",anchor:"wtd_c01_patrol_03",sites:[[-1169,331],[167,-1462],[0,0],[-972,478]]},
  {raw:"nbrg",anchor:"wtd_c01_patrol_03",sites:[[1038,722]]},
  {raw:"nbrg",anchor:"wtd_c01_patrol_04",sites:[[-1238,34],[0,0],[171,-150],[14,-209]]},
  {raw:"nbrg",anchor:"wtd_c01_patrol_05",sites:[[81,291],[169,155],[-124,237],[0,0]]},
  {raw:"H00D",anchor:"wtd_c01_tower",sites:[[0,0]]},
  {raw:"H00E",anchor:"wtd_c01_camp_02",sites:[[0,0]]},
  {raw:"E000",anchor:"wtd_c01_camp_03",sites:[[0,0]]},
  {raw:"ngno",anchor:"wtd_c02_commission_01",sites:[
    [941,584],[743,392],[-298,1135],[-300,997],[-159,921],[-339,-40],[-477,-86],[-361,-193],
    [215,-808],[64,-829],[458,-1203],[240,-1190]
  ]},
  {raw:"nkob",anchor:"wtd_c02_commission_02",sites:[
    [-142,-193],[-64,-292],[263,1754],[141,1739],[314,973],[91,694],[322,471],
    [-1116,-1],[-2196,-16],[-2027,-136],[-1058,-124]
  ]},
  {raw:"nslh",anchor:"wtd_c02_commission_03",sites:[
    [3125,3750],[2858,3549],[690,3659],[787,3298],[2876,1627],[2761,1418],[2640,1281],[2949,1399],[3098,3301]
  ]},
  {raw:"N00J",anchor:"wtd_c02_commission_03",sites:[[0,0]]},
  {raw:"nskg",anchor:"wtd_c02_commission_02",sites:[[493,-5522],[229,-5511],[-25,-5510],[-258,-5532],[-531,-5513]]},
  {raw:"U001",anchor:"wtd_c05_temple",sites:[[215,-249]]},
  {raw:"nnsw",anchor:"shoal_01",sites:[[304,508],[737,532],[311,-445],[720,-409]]},
  {raw:"nnsw",anchor:"shoal_02",sites:[[223,489],[724,500],[929,66],[735,-279],[420,-340]]},
  {raw:"nnsw",anchor:"shoal_03",sites:[
    [-1034,91],[-1028,-516],[-407,294],[-384,-352],[431,272],[388,-361],[1048,287],[1071,-345]
  ]}
];

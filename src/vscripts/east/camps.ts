type Offset=[number,number];
export type Camp={raw:string;anchor:string;sites:Offset[]};

/** 水道三块独立的可走区。没有 Hammer 实体，用各区登船点校验寻路。 */
export const shoals:Record<string,Offset>={
  shoal_01:[-6916,-4397],shoal_02:[-4108,-4563],shoal_03:[-599,-4728]
};

/**
 * 原图 J5142–5252 的中立敌对非建筑。各出生位相对地标偏移，按东卷原尺寸
 * 映射到可走格，避开巡路交接点和码头。张梁营孤立，沿用岸边接战点。
 */
export const camps:Camp[]=[
  {raw:"nban",anchor:"wtd_c01_patrol_01",sites:[[817,-270],[0,0],[912,-315],[96,-233],[523,483]]},
  {raw:"nban",anchor:"wtd_c01_patrol_02",sites:[[642,-83],[853,44],[0,0]]},
  {raw:"nban",anchor:"wtd_c01_patrol_03",sites:[[-754,214],[108,-943],[0,0],[-627,308]]},
  {raw:"nbrg",anchor:"wtd_c01_patrol_03",sites:[[670,466]]},
  {raw:"nbrg",anchor:"wtd_c01_patrol_04",sites:[[-799,22],[0,0],[110,-97],[9,-135]]},
  {raw:"nbrg",anchor:"wtd_c01_patrol_05",sites:[[52,188],[109,100],[-80,153],[0,0]]},
  {raw:"H00D",anchor:"wtd_c01_tower",sites:[[0,0]]},
  {raw:"H00E",anchor:"wtd_c01_camp_02",sites:[[0,0]]},
  {raw:"E000",anchor:"wtd_c01_camp_03",sites:[[0,0]]},
  {raw:"ngno",anchor:"wtd_c02_commission_01",sites:[
    [607,377],[479,253],[-192,732],[-194,643],[-103,594],[-229,12],[-357,-180],[-101,-116],
    [139,-521],[91,-628],[283,-820],[155,-820]
  ]},
  {raw:"nkob",anchor:"wtd_c02_commission_02",sites:[
    [-92,-125],[-41,-188],[170,1132],[91,1122],[203,628],[59,448],[208,304],
    [-720,-1],[-1417,-10],[-1308,-88],[-683,-80]
  ]},
  {raw:"nslh",anchor:"wtd_c02_commission_03",sites:[
    [2016,2419],[1844,2290],[445,2361],[575,2262],[1855,1050],[1781,915],[1703,826],[1903,903],[2047,2070]
  ]},
  {raw:"N00J",anchor:"wtd_c02_commission_03",sites:[[0,0]]},
  {raw:"nskg",anchor:"wtd_c02_commission_02",sites:[[318,-3563],[148,-3555],[-16,-3555],[-166,-3569],[-343,-3557]]},
  {raw:"U001",anchor:"wtd_c05_temple",sites:[[96,-160]]},
  {raw:"nnsw",anchor:"shoal_01",sites:[[196,328],[475,343],[201,-287],[465,-264]]},
  {raw:"nnsw",anchor:"shoal_02",sites:[[144,315],[467,323],[599,43],[474,-180],[271,-219]]},
  {raw:"nnsw",anchor:"shoal_03",sites:[
    [-667,59],[-663,-333],[-263,190],[-248,-227],[278,175],[250,-233],[676,185],[691,-223]
  ]}
];

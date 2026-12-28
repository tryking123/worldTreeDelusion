export type EastOption={
  id:string;label:string;detail:string;tag:string;disabled?:string;icon?:string;confirm?:string;
};
export type EastPin={name:string;kind:string;x:number;y:number};
export type EastState={
  cityHP:number;cityMax:number;saveReady:number;
  near:{id:string;name:string;role:string;entity:number;mark:string;range:number}[];
  track:string;personal:string;message:string;wallet:string;pins?:EastPin[];
  npc:string;name:string;role:string;line:string;portrait:string;token:number;options:EastOption[];
};
declare global {
  interface CustomGameEventDeclarations {
    wtd_east_state:EastState;
    wtd_east_act:{npc:string;action:string;token:number};
  }
}

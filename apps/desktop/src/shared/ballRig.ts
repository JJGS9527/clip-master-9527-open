export type BallRigNode={id:number; name:string; parent:number; type:'MESH'|'EMPTY'|'LIGHT'|'CAMERA'}
export type BallRigInfo={first:number;last:number;camera:number;nodes:BallRigNode[]}
export type BallRigLayer={
  ids:number[];frame:number;edit:Partial<Record<'x'|'y'|'z'|'size'|'angle'|'tilt'|'turn'|'alpha'|'metalness'|'roughness'|'blink'|'talk'|'shock'|'look'|'gaze'|'slide'|'view',number>>&{tint?:string}
}
export type BallRigInput={ref:string;action:'list'|'release'|'draw';width?:number;height?:number;frame?:number;items?:BallRigLayer[]}
export type BallRigResult={info?:BallRigInfo;image?:Uint8Array}

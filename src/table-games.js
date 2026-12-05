export function tableGameAvailability({inside,paused,alone,paired,cups,ownCups=cups,magic,anyMagic=magic,waiting,transition}){
 const allowed=inside&&!paused&&!transition;
 const idle=!cups&&!magic&&!waiting;
 return {showMagic:allowed&&!cups&&!waiting,canStartMagic:allowed&&idle,soloEnabled:allowed&&alone&&idle,cupEnabled:allowed&&paired&&idle&&!anyMagic,personalCupEnabled:allowed&&!ownCups&&!anyMagic&&!waiting};
}
export function pickTableGameOffer(magic,cups,random=Math.random){const games=[magic&&'magic',cups&&'cups',cups&&'dice'].filter(Boolean);return games.length?games[Math.floor(random()*games.length)]:null;}
export const showTableMagic=(available,round,offer)=>available&&!!(round||offer);

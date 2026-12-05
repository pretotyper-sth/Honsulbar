export const barMusic = [
  { title: 'Bossa Antigua', file: 'bossa-antigua', isrc: 'USUAN1700069' },
  { title: 'Lobby Time', file: 'lobby-time', isrc: 'USUAN1600054' },
  { title: 'Casa Bossa Nova', file: 'casa-bossa-nova', isrc: 'USUAN1600012' },
  { title: 'BossaBossa', file: 'bossabossa', isrc: 'USUAN1600055' },
  { title: 'Local Forecast', file: 'local-forecast', isrc: 'USUAN1300010' },
  { title: 'George Street Shuffle', file: 'george-street-shuffle', isrc: 'USUAN1300035' },
  { title: 'Smooth Lovin', file: 'smooth-lovin', isrc: 'USUAN1700077' },
  { title: 'Backbay Lounge', file: 'backbay-lounge', isrc: 'USUAN1700068' },
  { title: 'Airport Lounge', file: 'airport-lounge', isrc: 'USUAN1100806' },
  { title: 'Backed Vibes (clean)', file: 'backed-vibes-clean', isrc: 'USUAN1100479' },
];

export const holidayMusic=[
 {title:'We Wish You a Merry Christmas',file:'we-wish-you-a-merry-christmas',isrc:'USUAN1100369'},
 {title:'Deck the Halls B',file:'deck-the-halls-b',isrc:'USUAN1100368'},
];

const nightMusic={title:'Floating Cities',file:'floating-cities',isrc:'USUAN1600018'};
export const themeMusic={
  aurora:[nightMusic],
  greenhouse:[nightMusic],
  izakaya:[{title:'Ishikari Lore',file:'ishikari-lore',isrc:'USUAN1100192'}],
};
export const allBarMusic=[...new Map([...barMusic,...holidayMusic,...Object.values(themeMusic).flat()].map(track=>[track.file,track])).values()];
export const themeMusicPriority={
  original:['bossabossa','lobby-time'],
  izakaya:['backed-vibes-clean','backbay-lounge'],
  speakeasy:['george-street-shuffle','smooth-lovin','backbay-lounge'],
  rooftop:['airport-lounge','backed-vibes-clean'],
  greenhouse:['backed-vibes-clean','backbay-lounge'],
  aurora:['airport-lounge','backed-vibes-clean'],
  sunset:['smooth-lovin','lobby-time','backbay-lounge'],
  tropical:['bossa-antigua','casa-bossa-nova','bossabossa'],
  secret:['backed-vibes-clean','backbay-lounge'],
};
function shuffle(queue){
 for(let i=queue.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[queue[i],queue[j]]=[queue[j],queue[i]];}
 return queue;
}
export function shuffleBarMusic(previousTrack,tracks,theme){
 const available=tracks?barMusic.filter(track=>tracks.includes(track.file)):[...barMusic];
 const priorityIds=themeMusicPriority[theme]||[];
 const exclusive=shuffle([...(theme==='holiday'?holidayMusic:themeMusic[theme]||[])]);
 const preferred=shuffle(available.filter(track=>priorityIds.includes(track.file)));
 const rest=shuffle(available.filter(track=>!priorityIds.includes(track.file)));
 const playlist=[...exclusive,...preferred,...rest];
 const opening=exclusive.length||preferred.length||rest.length;
 if(opening>1&&playlist[0]?.file===previousTrack?.file)[playlist[0],playlist[1]]=[playlist[1],playlist[0]];
 return playlist;
}

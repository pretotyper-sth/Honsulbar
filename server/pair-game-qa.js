import {readFileSync} from 'node:fs';
import {randomUUID,randomInt} from 'node:crypto';
import {newShellRound,shellAction,shellPublic} from '../src/shell-game.js';

export function createPairGameLab() {
  const photo=n=>`data:image/jpeg;base64,${readFileSync(new URL(`../scripts/local-guests/${n}.jpg`,import.meta.url)).toString('base64')}`;
  const base=[['a','느긋한 토끼',4,'female',2],['b','옆자리 손님',5,'male',1],['c','구경하는 손님',8,'female',4]].map(([id,nickname,seat,gender,n])=>({id:`pair-qa-${id}`,nickname,seat,gender,photo:photo(n),facing:0,mic:true,drinkId:'highball',seconds:1200,away:false}));
  let people,partners,requests,round;
  const byRole=role=>people.find(p=>p.id===`pair-qa-${role}`)||people[0];
  function reset(mode='bar-pair-shell') {
    people=structuredClone(base);requests=[];round=null;
    if(mode==='bar-pair-left-lamp'){people[0].seat=0;people[1].seat=1;}
    if(mode==='bar-pair-right-lamp'){people[0].seat=9;people[1].seat=10;}
    partners=mode==='bar-pair-request'?{}:{[people[0].id]:people[1].id,[people[1].id]:people[0].id};
    if(mode==='bar-pair-request')requests=[{id:'pair-focus-request',kind:'focus',sender:people[1].id,receiver:people[0].id,receiver_seat:4,expires_at:new Date(Date.now()+3600000).toISOString()}];
    if(['bar-pair-disagree','bar-pair-ready','bar-pair-hit','bar-pair-miss','bar-pair-watch','bar-pair-flat','bar-pair-ending','bar-pair-expiring','bar-pair-left-lamp','bar-pair-right-lamp'].includes(mode)){
      round=newShellRound({id:randomUUID(),players:people.slice(0,2).map(p=>p.id),seats:people.slice(0,2).map(p=>p.seat),seed:42,ball:1,now:Date.now()-8000});
      if(mode==='bar-pair-disagree')round={...round,picks:{[people[0].id]:0,[people[1].id]:1}};
      if(mode==='bar-pair-ready')round={...round,picks:{[people[0].id]:round.ball,[people[1].id]:round.ball},confirmed:[]};
      if(mode==='bar-pair-hit'||mode==='bar-pair-miss'||mode==='bar-pair-expiring'){
        const cup=mode==='bar-pair-miss'?(round.ball+1)%3:round.ball;
        for(const p of people.slice(0,2))round=shellAction(round,p.id,{op:'pick',cup,roundId:round.id});
        round=shellAction(round,people[0].id,{op:'confirm',cup,roundId:round.id});
        if(mode==='bar-pair-expiring'){round.startedAt-=65000;round.endedAt-=55000;round.expiresAt-=55000;}
      }
    }
  }
  reset();
  function snapshot(role) {
    const me=byRole(role),now=Date.now();
    if(round && (partners[round.players[0]]!==round.players[1] || round.players.some(id=>people.find(p=>p.id===id)?.away)))round=null;
    return {member:{...me,adult:true,photoChecked:true,balance:10000},visit:{id:`visit-${me.id}`,region:'서울',number:17,seat:me.seat,drinkId:me.drinkId,seconds:1200,clockEndMs:now+1200000,soloPaused:false,away:me.away},clockSampleMs:now,rooms:[{region:'서울',number:17,count:people.filter(p=>!p.away).length}],guests:people.filter(p=>p.id!==me.id&&!p.away),partners,requests,signals:[],notifications:[],reportedIds:[],seatNeutralClock:true,shellGamesEnabled:true,shellGames:[shellPublic(round,now)].filter(Boolean)};
  }
  function request(role,body,method='POST') {
    if(method==='GET')return {apiReady:true,iceServers:[],shellGamesReady:true};
    const {action,data={}}=body||{};let result;const me=byRole(role);
    if(action==='lab-reset'){reset(data.scenario);return {state:snapshot(role)};}
    if(action==='heartbeat') {if(Number.isFinite(data.facing))me.facing=data.facing;}
    if(action==='respond') {
      const offer=requests.find(r=>r.id===data.id&&r.receiver===me.id);
      if(offer&&data.accept)partners={[offer.sender]:offer.receiver,[offer.receiver]:offer.sender};
      requests=requests.filter(r=>r!==offer);
    }
    if(action==='request'&&data.kind==='focus')requests.push({id:randomUUID(),kind:'focus',sender:me.id,receiver:data.targetId,receiver_seat:people.find(p=>p.id===data.targetId)?.seat,expires_at:new Date(Date.now()+45000).toISOString()});
    if(['focus-end','leave','block','report','move'].includes(action)) {
      if(action==='move'&&(!Number.isInteger(data.seat)||data.seat<0||data.seat>11||people.some(p=>!p.away&&p.id!==me.id&&p.seat===data.seat)))throw new Error('다른 빈자리를 골라 주세요.');
      const partner=partners[me.id];delete partners[me.id];if(partner)delete partners[partner];round=null;
      if(action==='leave')me.away=true;
      if(action==='move') {
        me.seat=data.seat;
      }
    }
    if(action==='shell-game') {
      const other=people.find(p=>p.id===partners[me.id]);
      if(!other||partners[other.id]!==me.id||me.away||other.away)throw new Error('1:1 대화 중에만 함께할 수 있어요.');
      if(data.op==='start'){
        if(round && shellPublic(round) && round.phase!=='revealed')throw new Error('진행 중인 판을 먼저 마쳐 주세요.');
        round=newShellRound({id:randomUUID(),players:[me.id,other.id],seats:[me.seat,other.seat],seed:randomInt(2147483647),ball:randomInt(3),now:Date.now()+1600});
      }else round=shellAction(round,me.id,data);
      result=shellPublic(round);
    }
    return {state:snapshot(role),result};
  }
  return {request,reset,snapshot};
}

export function pairGameQaPlugin(enabled) {
  if(!enabled)return null;
  const lab=createPairGameLab();
  return {name:'local-pair-game-qa',configureServer(server){
    server.middlewares.use('/__pair-lab',(req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(readFileSync(new URL('./pair-qa.html',import.meta.url),'utf8'));});
    server.middlewares.use('/__pair-qa',async(req,res)=>{
      res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
      if(!['GET','POST'].includes(req.method)){res.statusCode=405;res.end('{}');return;}
      try{
        let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>8192)throw new Error('요청이 너무 커요.');}
        const url=new URL(req.url,'http://localhost');
        const body=raw?JSON.parse(raw):null;
        res.end(JSON.stringify(lab.request(url.searchParams.get('role')||'a',body,req.method)));
      }catch(error){res.statusCode=error.status||400;res.end(JSON.stringify({error:error.message}));}
    });
  }};
}

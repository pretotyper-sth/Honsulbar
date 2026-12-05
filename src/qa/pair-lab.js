import {PAIR_QA_GROUPS} from './pair-scenarios.js';
import {DRINKS} from '../model.js';
import {createSecretRoomLab} from './secret-room-lab.js';
import {changeMagic,magicPublic,magicContextValid,magicSessions,MAGIC_REVEAL_WAIT_MS} from '../table-magic.js';

const randomUUID=()=>crypto.randomUUID(),randomInt=max=>Math.floor(Math.random()*max);
import {newShellRound,shellAction,shellPublic} from '../shell-game.js';

export function createPairGameLab({clock=Date.now,photos={}}={}) {
  const photo=n=>photos[n]||null;
  const base=[['a','느긋한 토끼',4,'female',2],['b','옆자리 손님',5,'male',1],['c','구경하는 손님',8,'female',4]].map(([id,nickname,seat,gender,n])=>({id:`pair-qa-${id}`,nickname,seat,gender,photo:photo(n),facing:0,mic:true,drinkId:'highball',seconds:1200,away:false}));
  let people,partners,requests,round,soloRounds={},secretLab,lastClock,mode='bar-pair-idle',magic={},signals=[],signalId=0,tickets=[];
  const byRole=role=>people.find(p=>p.id===`pair-qa-${role}`)||people[0];
  function reset(next='bar-pair-idle') {
    mode=next;
    people=structuredClone(base);lastClock=clock();secretLab=createSecretRoomLab(people,{clock});requests=[];round=null;soloRounds={};magic={};signals=[];tickets=[];
    if(mode==='bar-pair-left-lamp'){people[0].seat=0;people[1].seat=1;}
    if(mode==='bar-pair-right-lamp'){people[0].seat=9;people[1].seat=10;}
    partners=(mode.startsWith('bar-pair-theme-')||mode.startsWith('bar-pair-secret-')||mode.startsWith('bar-pair-magic-')&&!['bar-pair-magic-private','bar-pair-magic-couple','bar-pair-magic-blocked'].includes(mode)||['bar-pair-request','bar-pair-all','bar-pair-shell-offer','bar-pair-shell-solo','bar-pair-shell-parallel','bar-pair-dice-offer','bar-pair-dice-solo'].includes(mode))?{}:{[people[0].id]:people[1].id,[people[1].id]:people[0].id};
    if(mode==='bar-pair-request')requests=[{id:'pair-focus-request',kind:'focus',sender:people[1].id,receiver:people[0].id,receiver_seat:4,expires_at:new Date(clock()+3600000).toISOString()}];
    if(['bar-pair-shell','bar-pair-disagree','bar-pair-ready','bar-pair-hit','bar-pair-miss','bar-pair-watch','bar-pair-flat','bar-pair-ending','bar-pair-expiring','bar-pair-left-lamp','bar-pair-right-lamp'].includes(mode)){
      round=newShellRound({id:randomUUID(),players:people.slice(0,2).map(p=>p.id),seats:people.slice(0,2).map(p=>p.seat),seed:42,ball:1,now:mode==='bar-pair-shell'?clock()+1600:clock()-8000});
      if(mode==='bar-pair-disagree')round={...round,picks:{[people[0].id]:0,[people[1].id]:1}};
      if(mode==='bar-pair-ready')round={...round,picks:{[people[0].id]:round.ball,[people[1].id]:round.ball},confirmed:[]};
      if(mode==='bar-pair-hit'||mode==='bar-pair-miss'||mode==='bar-pair-expiring'){
        const cup=mode==='bar-pair-miss'?(round.ball+1)%3:round.ball;
        for(const p of people.slice(0,2))round=shellAction(round,p.id,{op:'pick',cup,roundId:round.id},clock());
        round=shellAction(round,people[0].id,{op:'confirm',cup,roundId:round.id},clock());
        if(mode==='bar-pair-expiring'){round.startedAt-=65000;round.endedAt-=55000;round.expiresAt-=55000;}
      }
    }
    if(mode.startsWith('bar-pair-secret-')||['bar-pair-magic-room','bar-pair-room-picker','bar-pair-room-shell','bar-pair-dice-room'].includes(mode)){
      const receiving=['bar-pair-secret-receive','bar-pair-secret-reverse','bar-pair-secret-blocked'].includes(mode),watching=mode==='bar-pair-secret-watch';
      if(mode!=='bar-pair-secret-invite'){
        const sender=receiving?people[1]:watching?people[1]:people[0],receiver=receiving?people[0]:watching?people[2]:people[1];
        secretLab.action(sender.id,{op:'invite',targetId:receiver.id});const session=secretLab.get();
        if(['bar-pair-secret-reverse','bar-pair-secret-blocked'].includes(mode))secretLab.action(receiver.id,{op:'decline',id:session.id,permanent:mode==='bar-pair-secret-blocked'});
        else if(!receiving){
          secretLab.action(receiver.id,{op:'accept',id:session.id});
          if(mode!=='bar-pair-secret-greeting'){
            session.deadline=clock()-1;secretLab.tick();
            if(!['bar-pair-secret-departing','bar-pair-secret-watch'].includes(mode)){
              session.deadline=clock()-1;secretLab.tick();
              for(const id of [session.sender,session.receiver])secretLab.action(id,{op:'ready',id:session.id});
              if(mode==='bar-pair-secret-short')secretLab.shorten();if(mode==='bar-pair-secret-warning')secretLab.shorten(50);
              if(mode==='bar-pair-secret-timeout')secretLab.shorten(5);
            }
          }
        }
      }
    }
    if(['bar-pair-shell-solo','bar-pair-shell-parallel'].includes(mode)){request('a',{action:'shell-game',data:{op:'start',personal:true}});if(mode==='bar-pair-shell-parallel')request('b',{action:'shell-game',data:{op:'start',personal:true}});}
    if(['bar-pair-dice-solo','bar-pair-dice-couple','bar-pair-dice-room'].includes(mode))request('a',{action:'shell-game',data:{op:'start',personal:mode==='bar-pair-dice-solo',kind:'dice'}});
    const publicMagic=['bar-pair-magic-public','bar-pair-magic-choosing','bar-pair-magic-result','bar-pair-magic-watch','bar-pair-magic-parallel','bar-pair-magic-flat-return'];
    if(publicMagic.includes(mode)||['bar-pair-magic-private','bar-pair-magic-couple','bar-pair-magic-room'].includes(mode)){
      const paired=['bar-pair-magic-private','bar-pair-magic-couple','bar-pair-magic-room'].includes(mode),controller=mode==='bar-pair-magic-watch'||mode==='bar-pair-magic-private'||mode==='bar-pair-magic-couple'?'b':'a';
      request(controller,{action:'table-magic',data:{op:'start',personal:!paired}});
      if(mode==='bar-pair-magic-parallel')request('b',{action:'table-magic',data:{op:'start',personal:true}});
      if(['bar-pair-magic-choosing','bar-pair-magic-result'].includes(mode)){
        const record=magic.sessions[people[0].id],context={people:people.map(p=>({...p,visitId:p.visitId||`visit-${p.id}`})),partners};
        let at=clock()-3000;
        record.round.changedAt=at;
        magic.sessions[people[0].id]=changeMagic(record,people[0].id,{op:'ready',roundId:record.round.id,version:record.round.version},context,at);
        if(mode==='bar-pair-magic-result')for(let i=0;i<3;i++){at+=700;const record=magic.sessions[people[0].id];magic.sessions[people[0].id]=changeMagic(record,people[0].id,{op:'choose',row:0,roundId:record.round.id,version:record.round.version},context,at);}
        magic.sessions[people[0].id].round.expiresAt=clock()+(mode==='bar-pair-magic-result'?MAGIC_REVEAL_WAIT_MS:60000);
      }
    }
    if(['bar-pair-magic-blocked','bar-pair-room-shell'].includes(mode))request('a',{action:'shell-game',data:{op:'start'}});

  }
  reset();
  function tickPublicClock(){
    const now=clock(),elapsed=Math.max(0,(now-lastClock)/1000);
    lastClock=now;
    const active=people.filter(p=>!p.away&&!p.secretId),session=secretLab.get();
    for(const person of people.filter(p=>!p.secretId)){
      const inTransition=session&&['greeting','departing','connecting','active'].includes(session.phase)&&[session.sender,session.receiver].includes(person.id);
      if((person.away||active.length>1)&&!inTransition)person.seconds=Math.max(0,person.seconds-elapsed);
      if(person.seconds===0)person.away=true;
    }
  }
  function snapshot(role) {
    tickPublicClock();secretLab.tick();
    if(mode.startsWith('bar-pair-secret-')&&secretLab.get()?.phase==='connecting'){const session=secretLab.get();for(const id of [session.sender,session.receiver].filter(id=>id!==people[0].id))secretLab.action(id,{op:'ready',id:session.id});}
    const me=byRole(role),now=clock();
    const secretState=secretLab.snapshot(me.id);
    const inSecret=!!me.secretId;
    const visiblePeople=people.filter(p=>p.secretId===me.secretId&&!p.away).map(p=>({...p,seconds:Math.ceil(p.seconds)}));
    const pair=secretLab.get();
    const visiblePartners=inSecret?{[pair.sender]:pair.receiver,[pair.receiver]:pair.sender}:Object.fromEntries(Object.entries(partners).filter(([id])=>!people.find(p=>p.id===id)?.secretId));
    const roundPartners=round&&people.find(p=>p.id===round.players[0])?.secretId&&pair?{[pair.sender]:pair.receiver,[pair.receiver]:pair.sender}:partners;
    if(round && (roundPartners[round.players[0]]!==round.players[1] || round.players.some(id=>people.find(p=>p.id===id)?.away)))round=null;
    for(const [id,r] of Object.entries(soloRounds))if(!shellPublic(r,now)||r.players.some((id,i)=>!people.some(p=>p.id===id&&!p.away&&p.seat===r.seats[i])))delete soloRounds[id];
    const sessions=magicSessions(magic);
    for(const record of Object.values(sessions)){
      const owner=people.find(p=>p.id===record.round?.sender),scope=people.filter(p=>p.secretId===owner?.secretId).map(p=>({...p,visitId:p.visitId||`visit-${p.id}`}));
      if(record.round&&!magicContextValid(record.round,scope,owner?.secretId&&pair?{[pair.sender]:pair.receiver,[pair.receiver]:pair.sender}:partners)){record.lastEnd=now;record.round={...record.round,phase:'ended',expiresAt:now};}
    }
    const visibleMagics=Object.values(sessions).map(r=>magicPublic(r,now)).filter(r=>r&&r.players.every(id=>visiblePeople.some(p=>p.id===id))&&(r.phase!=='invited'||r.players.includes(me.id)));
    const visibleMagic=visibleMagics.find(r=>r.players.includes(me.id))||visibleMagics[0]||null;
    const inTransition=secretState.secretRoom&&secretState.secretRoom.phase!=='invited';
    const soloPaused=inSecret?secretState.secretRoom?.phase==='connecting':!!inTransition||visiblePeople.length<2;
    const seconds=inSecret?secretState.secretRoom?.remaining??0:Math.ceil(me.seconds);
    const clockEndMs=soloPaused?null:inSecret?Math.round(pair.clock_at+pair.remaining*1000):Math.round(now+me.seconds*1000);
    return {...secretState,qaScenario:mode,qaTheme:mode.startsWith('bar-pair-theme-')?mode.slice(15):undefined,qaDiceOffer:mode==='bar-pair-dice-offer'&&me.id===people[0].id,qaShellOffer:mode==='bar-pair-shell-offer'&&me.id===people[0].id,qaMagicOffer:mode==='bar-pair-magic-offer'&&me.id===people[0].id,tableMagicEnabled:true,tableMagics:visibleMagics,tableMagic:visibleMagic?.phase==='invited'&&!visibleMagic.players.includes(me.id)?null:visibleMagic,member:{...me,adult:true,photoChecked:true,balance:me.balance},visit:{id:me.visitId||`visit-${me.id}`,region:inSecret?'__secret__':'서울',number:17,seat:me.seat,drinkId:me.drinkId,seconds,clockEndMs,soloPaused,away:me.away},clockSampleMs:now,rooms:[{region:'서울',number:17,count:people.filter(p=>!p.away&&!p.secretId).length}],guests:visiblePeople.filter(p=>p.id!==me.id),partners:visiblePartners,requests,signals:signals.filter(s=>s.receiver===me.id&&now-s.data.sentAt<6000),notifications:[],inquiries:tickets.filter(t=>t.member_id===me.id),reportedIds:[],seatNeutralClock:true,shellGamesEnabled:true,shellGames:[round,...Object.values(soloRounds)].filter(r=>r?.players.every(id=>visiblePeople.some(p=>p.id===id))).map(r=>shellPublic(r,now)).filter(Boolean)};
  }
  function request(role,body,method='POST') {
    if(method==='GET')return {apiReady:true,iceServers:[],shellGamesReady:true,tableMagicReady:true};
    const {action,data={}}=body||{};let result;const me=byRole(role);
    if(action==='lab-prepare'){if(mode!==data.scenario||people.every(p=>p.away))reset(data.scenario);return {state:snapshot(role)};}
    if(action==='lab-reset'){reset(data.scenario);return {state:snapshot(role)};}
    if(action==='lab-topup'){me.balance+=50000;return {state:snapshot(role)};}
    tickPublicClock();secretLab.tick();
    if(action==='enter'){
      if(!me.away)return {state:snapshot(role),result:{}};
      const drink=data.drinkId?DRINKS.find(d=>d.id===data.drinkId):null;
      if(data.drinkId&&!drink)throw new Error('음료를 확인해 주세요.');
      if(!drink&&me.seconds<=0)throw new Error('남은 시간이 없어요. 음료를 골라 다시 입장해 주세요.');
      const occupied=people.filter(p=>p.id!==me.id&&!p.away&&!p.secretId).map(p=>p.seat);
      const seat=occupied.includes(me.seat)?Array.from({length:12},(_,i)=>i).find(i=>!occupied.includes(i)):me.seat;
      if(seat===undefined)throw new Error('빈자리가 없어요.');
      if(drink){if(me.balance<drink.price)throw new Error('포인트가 부족해요.');me.balance-=drink.price;me.seconds=drink.minutes*60;me.drinkId=drink.id;me.visitId=randomUUID();}
      me.away=false;me.secretId=null;me.seat=seat;
      return {state:snapshot(role),result:{}};
    }
    if(action==='ticket'){
      if(!['inquiry','report'].includes(data.kind)||!data.message?.trim()||data.message.length>500)throw new Error('접수할 내용을 입력해 주세요.');
      const ticket={id:randomUUID(),member_id:me.id,kind:data.kind,category:data.category,message:data.message.trim(),status:'pending',created_at:new Date(clock()).toISOString()};tickets.push(ticket);return {state:snapshot(role),result:{id:ticket.id}};
    }
    if(action==='secret-room'){secretLab.action(me.id,data);if(['accept','ready'].includes(data.op)){if(round?.players.includes(me.id))round=null;delete soloRounds[me.id];for(const r of Object.values(magicSessions(magic)))if(r.round?.players.includes(me.id)){r.round.phase='ended';r.round.expiresAt=clock();}}return {state:snapshot(role),result:{}};}
    if(action==='order'){
      const drink=DRINKS.find(d=>d.id===data.drinkId),session=secretLab.get();
      if(me.away||!drink)throw new Error('음료와 입장 상태를 확인해 주세요.');
      if(me.secretId)secretLab.action(me.id,{...data,op:'order',id:session.id});
      else{
        if(session&&['greeting','departing','connecting'].includes(session.phase)&&[session.sender,session.receiver].includes(me.id))throw new Error('이동을 마친 뒤 주문해 주세요.');
        if(me.balance<drink.price)throw new Error('포인트가 부족해요.');
        me.balance-=drink.price;me.drinkId=drink.id;me.seconds+=drink.minutes*60;
      }
    }
    if(action==='lab-secret-short'){if(secretLab.get()?.phase!=='active')throw new Error('시크릿 룸 입장 항목을 먼저 선택해 주세요.');secretLab.shorten();return {state:snapshot(role)};}
    if(action==='heartbeat') {if(Number.isFinite(data.facing))me.facing=data.facing;}
    if(action==='respond') {
      const offer=requests.find(r=>r.id===data.id&&r.receiver===me.id);
      if(offer&&data.accept)partners={[offer.sender]:offer.receiver,[offer.receiver]:offer.sender};
      requests=requests.filter(r=>r!==offer);
    }
    if(action==='request'&&data.kind==='focus')requests.push({id:randomUUID(),kind:'focus',sender:me.id,receiver:data.targetId,receiver_seat:people.find(p=>p.id===data.targetId)?.seat,expires_at:new Date(clock()+45000).toISOString()});
    if(['focus-end','leave','block','report','move'].includes(action)) {
      if(action==='move'&&(!Number.isInteger(data.seat)||data.seat<0||data.seat>11||people.some(p=>!p.away&&p.id!==me.id&&p.seat===data.seat)))throw new Error('다른 빈자리를 골라 주세요.');
      const partner=partners[me.id];delete partners[me.id];if(partner)delete partners[partner];round=null;delete soloRounds[me.id];
      if(action==='leave'){if(me.secretId)secretLab.end('leave');me.away=true;}
      if(action==='move') {
        me.seat=data.seat;
      }
    }
    if(action==='signal'&&data.signal?.type==='reaction'&&people.some(p=>p.id===data.targetId&&!p.away)){signals.push({id:++signalId,sender:me.id,receiver:data.targetId,data:data.signal});signals=signals.slice(-200);}
    if(action==='table-magic'){
      snapshot(role);
      const sessions=magicSessions(magic),active=Object.values(sessions).map(r=>magicPublic(r,clock())).filter(Boolean);
      const existing=active.find(r=>r.players.includes(me.id));
      if(data.op==='start'&&existing)return {state:snapshot(role),result:existing};
      const owner=data.op==='start'?me.id:Object.keys(sessions).find(id=>sessions[id].round?.id===data.roundId);
      if(!owner)throw new Error('마술이 끝났어요.');
      const scope=people.filter(p=>p.secretId===me.secretId),privatePair=me.secretId?secretLab.get():null;
      const gamePartners=privatePair?{[privatePair.sender]:privatePair.receiver,[privatePair.receiver]:privatePair.sender}:partners;
      if(data.op==='start'&&!data.personal&&active.some(r=>r.players.includes(gamePartners[me.id])))throw new Error('상대의 마술이 끝난 뒤 함께할 수 있어요.');
      sessions[owner]=changeMagic(sessions[owner],me.id,data,{people:scope.map(p=>({...p,visitId:p.visitId||`visit-${p.id}`})),personal:data.personal===true,privateRoom:!!me.secretId,partners:gamePartners,shellBusy:!!shellPublic(round,clock())||Object.values(soloRounds).some(r=>shellPublic(r,clock())),id:randomUUID()},clock());
      magic={sessions};result=magicPublic(sessions[owner],clock());
    }
    if(action==='shell-game') {
      if(Object.values(magicSessions(magic)).some(r=>magicPublic(r,clock())))throw new Error('테이블 마술이 끝나면 해볼 수 있어요.');
      const personal=data.personal===true;
      const privatePair=me.secretId?secretLab.get():null;
      const gamePartners=privatePair?{[privatePair.sender]:privatePair.receiver,[privatePair.receiver]:privatePair.sender}:partners;
      const other=people.find(p=>p.id===gamePartners[me.id]);
      if(me.away||!personal&&(!other||gamePartners[other.id]!==me.id||other.away))throw new Error(personal?'바에 입장한 뒤 다시 시작해 주세요.':'1:1 대화를 다시 확인해 주세요.');
      let current=personal?soloRounds[me.id]:round;
      if(data.op==='start'){
        if([round,...Object.values(soloRounds)].some(r=>r&&r!==current&&shellPublic(r,clock())&&r.players.includes(me.id)))throw new Error('진행 중인 게임을 마친 뒤 시작해 주세요.');
        if(current&&shellPublic(current,clock())&&shellPublic(current,clock()).phase!=='revealed')return {state:snapshot(role),result:shellPublic(current,clock())};
        const players=personal?[me]:[me,other],kind=data.kind||'cups';current=newShellRound({id:randomUUID(),personal,kind,players:players.map(p=>p.id),seats:players.map(p=>p.seat),seed:randomInt(2147483647),ball:kind==='dice'?randomInt(6)+1:randomInt(3),now:clock()+(kind==='dice'?0:1600)});
      }else current=shellAction(current,me.id,data,clock());
      if(personal){if(current)soloRounds[me.id]=current;else delete soloRounds[me.id];}else round=current;
      result=shellPublic(current,clock());
    }
    return {state:snapshot(role),result};
  }
  return {request,reset,snapshot};
}

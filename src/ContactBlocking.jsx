import React,{useEffect,useRef,useState} from 'react';
import {ChevronDown,ChevronRight} from 'lucide-react';
import {Device} from '@apps-in-toss/web-framework';
import {Button,SheetTitle} from './ui';
import {insideToss} from './api';
import {normalizeContactPhone} from './contact-phone';
import './contact-blocking.css';
import {track} from './ubl';

export const ContactBlocking=React.forwardRef(function ContactBlocking({run,onLogin},ref){
 const [state,setState]=useState(null),[mode,setMode]=useState('manage'),[contacts,setContacts]=useState([]),[selected,setSelected]=useState(new Set()),[query,setQuery]=useState(''),[name,setName]=useState(''),[number,setNumber]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[removing,setRemoving]=useState(null),[limit,setLimit]=useState(50),[manualOpen,setManualOpen]=useState(false);
 const alive=useRef(true);
 function returnToManage(){setMode('manage');setContacts([]);setSelected(new Set());setQuery('');setLimit(50);setRemoving(null);setNotice('');setError('');}
 React.useImperativeHandle(ref,()=>({back(){
  if(busy)return true;
  if(mode==='manage')return false;
  returnToManage();return true;
 }}),[mode,busy]);
 useEffect(()=>{alive.current=true;run('contacts',{op:'list'}).then(s=>{if(alive.current)setState(s);}).catch(e=>{if(alive.current)setError(e.message);});return()=>{alive.current=false;};},[]);
 function chooseContacts(rows){
  const unique=new Map();
  for(const item of rows){const phone=normalizeContactPhone(item.phoneNumber);if(phone&&!unique.has(phone))unique.set(phone,{name:String(item.name||'이름 없음').slice(0,40),phoneNumber:phone});}
  setContacts([...unique.values()]);setSelected(new Set());setQuery('');setMode('pick');
  if(!unique.size)setNotice('등록할 휴대전화 연락처가 없어요. 번호를 직접 입력할 수 있어요.');
 }
 async function importContacts(){
  track('contact_import_start');
  if(!insideToss()){track('contact_import_error');setError('주소록은 토스 앱에서 불러올 수 있어요. 번호를 직접 입력해 주세요.');return;}
  setBusy(true);setError('');setNotice('');
  try{
   if(typeof Device?.getContacts!=='function')throw new Error('최신 토스 앱에서 연락처를 불러와 주세요. 번호를 직접 입력할 수도 있어요.');
   const permission=await Device.getContacts.getPermission();
   if(permission==='osPermissionDenied')throw new Error('기기 설정에서 토스의 연락처 권한을 허용해 주세요. 직접 입력도 가능해요.');
   if(permission!=='allowed'&&await Device.getContacts.openPermissionDialog()!=='allowed')throw new Error('연락처 권한을 허용하지 않았어요. 번호를 직접 입력할 수 있어요.');
   const rows=[];let offset=0;
   while(alive.current){
    const page=await Device.getContacts({size:100,offset});rows.push(...page.result);
    if(page.done||page.nextOffset==null)break;
    if(page.nextOffset===offset)throw new Error('연락처를 불러오지 못했어요. 다시 시도해 주세요.');
    offset=page.nextOffset;
    if(rows.length>=50000){setNotice('연락처 50,000개를 불러왔어요. 나머지는 번호로 직접 등록해 주세요.');break;}
   }
   if(alive.current){chooseContacts(rows);track('contact_import_success');}
  }catch(e){track('contact_import_error');if(alive.current)setError(({NOT_ALLOWED:'최신 토스 앱에서 연락처를 불러와 주세요. 직접 입력도 가능해요.',PERMISSION_DENIED:'연락처 권한을 허용하지 않았어요. 번호를 직접 입력할 수 있어요.',OS_PERMISSION_DENIED:'기기 설정에서 토스의 연락처 권한을 허용해 주세요. 직접 입력도 가능해요.'})[e.code]||e.message||'연락처를 불러오지 못했어요. 직접 입력해 주세요.');}
  finally{if(alive.current)setBusy(false);}
 }
 async function save(entries,source='manual'){
  track('contact_registration_start');
  setBusy(true);setError('');setNotice('');let saved=0;
  try{
   for(let i=0;i<entries.length;i+=100){const result=await run('contacts',{op:'add',source,entries:entries.slice(i,i+100)});saved+=Math.min(100,entries.length-i);if(!alive.current)return;setState(result);}
   setContacts([]);setSelected(new Set());setMode('manage');setNumber('');setName('');
  }catch(e){track('contact_registration_error');if(alive.current){setError((saved?`${saved}명까지 등록했어요. `:'')+e.message);run('contacts',{op:'list'}).then(s=>{if(alive.current)setState(s);}).catch(()=>{});}}
  finally{if(alive.current)setBusy(false);}
 }
 async function remove(id){
  track('contact_unblock_start');
  setBusy(true);setError('');setNotice('');
  try{const result=await run('contacts',{op:'remove',id});if(alive.current){setState(result);setRemoving(null);setNotice('지인 차단을 해제했어요.');}}
  catch(e){track('contact_unblock_error');if(alive.current)setError(e.message);}finally{if(alive.current)setBusy(false);}
 }
 const filtered=contacts.filter(c=>c.name.toLowerCase().includes(query.toLowerCase())||c.phoneNumber.includes(query.replace(/\D/g,''))&&/\d/.test(query));
 const picked=contacts.filter(c=>selected.has(c.phoneNumber));
 const imported=state?.contacts.filter(c=>c.source==='contacts')||[];
 const manual=state?.contacts.filter(c=>c.source!=='contacts')||[];
 const managing=mode==='imported'||mode==='manual';
 const managed=(mode==='manual'?manual:imported).filter(c=>c.name.toLowerCase().includes(query.trim().toLowerCase())||/\d/.test(query)&&c.suffix.includes(query.replace(/\D/g,'')));
 function blockedRow(c){return <li key={c.id} className="contact-person"><div className="shop-row"><div><strong>{c.name}</strong><small>번호 끝자리 {c.suffix}</small></div><Button size="small" variant="weak" color="dark" disabled={busy} onClick={()=>setRemoving(removing===c.id?null:c.id)}>해제</Button></div>{removing===c.id&&<div className="contact-remove"><p>이 지인의 차단을 해제할까요?</p><div className="actions"><Button variant="weak" color="dark" size="small" disabled={busy} onClick={()=>setRemoving(null)}>취소</Button><Button size="small" disabled={busy} onClick={()=>remove(c.id)}>차단 해제</Button></div></div>}</li>;}
 return <div className="contact-blocking" aria-busy={busy||!state&&!error}><SheetTitle>{mode==='pick'?'차단할 지인 선택':mode==='imported'?'연락처 차단 관리':mode==='manual'?'직접 차단 관리':'지인 차단'}</SheetTitle>
  <p className="sheet-description">{mode==='pick'?'차단할 지인을 선택해 주세요.':managing?'이름이나 번호 끝자리로 찾을 수 있어요.':'등록한 지인과 서로 같은 바에 연결되지 않아요.'}</p>
  {error&&<p className="contact-message is-error" role="alert">{error}</p>}{notice&&<p className="contact-message" role="status">{notice}</p>}
  {!state&&!error&&<span className="contact-sr-only" role="status">불러오는 중이에요.</span>}
  {state?.verified===false?<><p className="shop-note">토스 로그인에서 전화번호 제공에 동의해 주세요.</p><Button size="xlarge" display="block" onClick={onLogin}>전화번호 동의하고 계속하기</Button></>:<>
   {mode==='manage'?<>
    <Button className="contact-import" size="xlarge" display="block" disabled={busy||!state} aria-busy={busy} onClick={importContacts}>연락처 불러오기</Button>
    <p className="shop-note contact-privacy">선택한 연락처만 등록해요. 상대에게는 알려주지 않아요.</p>
    <div className="contact-manual-section"><button type="button" className="contact-manual-toggle" aria-expanded={manualOpen} aria-controls="contact-manual-form" disabled={busy||!state} onClick={()=>{if(!manualOpen)track('contact_manual_open');setManualOpen(v=>!v);}}>번호로 직접 등록<ChevronDown size={18} aria-hidden="true" className={manualOpen?'is-open':''}/></button>
    {manualOpen&&<form id="contact-manual-form" className="contact-manual" onSubmit={e=>{e.preventDefault();if(normalizeContactPhone(number))save([{name:name.trim()||'직접 등록',phoneNumber:number}]);}}>
     <label className="profile-field"><span>이름 <small>선택</small></span><input value={name} maxLength={40} autoComplete="off" onChange={e=>setName(e.target.value)} placeholder="내가 알아볼 이름"/></label>
     <label className="profile-field"><span>휴대전화 번호</span><div className="contact-input-row"><input className="custom-region-input" type="tel" inputMode="tel" aria-label="휴대전화 번호" value={number} maxLength={40} autoComplete="off" onChange={e=>setNumber(e.target.value)} placeholder="010-0000-0000"/><Button disabled={busy||!normalizeContactPhone(number)} type="submit">등록</Button></div></label>
    </form>}</div>
    <section className="contact-history" aria-label="차단한 지인">
     <button type="button" className="contact-summary-row" disabled={busy||!state} onClick={()=>{setMode('imported');setQuery('');setLimit(50);setRemoving(null);setNotice('');}}><span>연락처로 차단한 지인</span><span className="contact-summary-value"><strong>{state?`${imported.length.toLocaleString()}명`:'—'}</strong><ChevronRight size={16} aria-hidden="true"/></span></button>
     <button type="button" className="contact-summary-row" disabled={busy||!state} onClick={()=>{setMode('manual');setQuery('');setLimit(50);setRemoving(null);setNotice('');}}><span>직접 차단한 지인</span><span className="contact-summary-value"><strong>{state?`${manual.length.toLocaleString()}명`:'—'}</strong><ChevronRight size={16} aria-hidden="true"/></span></button>
    </section>
    <p className="shop-note contact-footnote">대화 중인 지인을 등록하면 로비로 이동해요.</p>
   </>:managing?<>
    <label className="profile-field contact-search"><span className="contact-sr-only">차단한 지인 검색</span><input value={query} maxLength={40} onChange={e=>{setQuery(e.target.value);setLimit(50);}} placeholder="이름 또는 번호 끝자리"/></label>
    <ul className="contact-person-list">{managed.slice(0,limit).map(blockedRow)}</ul>{!managed.length&&<p className="contact-empty">{query?'검색 결과가 없어요.':mode==='manual'?'직접 차단한 지인이 없어요.':'연락처로 차단한 지인이 없어요.'}</p>}{managed.length>limit&&<Button display="block" variant="weak" onClick={()=>setLimit(v=>v+50)}>더 보기</Button>}
    <Button variant="weak" color="dark" display="block" onClick={returnToManage}>돌아가기</Button>
   </>:<>
    <label className="profile-field contact-search"><span className="contact-sr-only">연락처 검색</span><input value={query} maxLength={40} onChange={e=>{setQuery(e.target.value);setLimit(50);}} placeholder="이름 또는 전화번호"/></label>
    <div className="contact-pick-summary"><span>{selected.size.toLocaleString()}명 선택</span><button disabled={busy||!filtered.length} onClick={()=>setSelected(previous=>{const next=new Set(previous),all=filtered.every(c=>next.has(c.phoneNumber));for(const c of filtered){if(all)next.delete(c.phoneNumber);else if(next.size<5000)next.add(c.phoneNumber);}return next;})}>{filtered.length&&filtered.every(c=>selected.has(c.phoneNumber))?'선택 해제':'검색 결과 선택'}</button></div>
    <ul className="contact-pick-list">{filtered.slice(0,limit).map(c=><li key={c.phoneNumber}><label><input type="checkbox" checked={selected.has(c.phoneNumber)} disabled={busy||!selected.has(c.phoneNumber)&&selected.size>=5000} onChange={()=>setSelected(previous=>{const next=new Set(previous);next.has(c.phoneNumber)?next.delete(c.phoneNumber):next.add(c.phoneNumber);return next;})}/><span><strong>{c.name}</strong><small>{c.phoneNumber.replace(/^\+82(10)(\d{4})(\d{4})$/,'0$1-$2-$3')}</small></span></label></li>)}</ul>{!filtered.length&&<p className="contact-empty">검색 결과가 없어요.</p>}{filtered.length>limit&&<Button variant="weak" display="block" onClick={()=>setLimit(v=>v+50)}>더 보기</Button>}
    <div className="contact-picker-actions"><Button size="xlarge" display="block" disabled={busy||!picked.length} onClick={()=>save(picked,'contacts')}>{busy?'등록 중이에요':`${picked.length.toLocaleString()}명 차단하기`}</Button><Button variant="weak" color="dark" display="block" disabled={busy} onClick={returnToManage}>취소</Button></div>
   </>}
  </>}
 </div>;
});

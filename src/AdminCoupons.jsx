import React,{useEffect,useState} from 'react';
import {Button} from './ui';
import './coupons.css';
const dateLabel=value=>new Date(value).toLocaleString('ko-KR');
export function AdminCoupons({token,request,styles}) {
 const [coupons,setCoupons]=useState([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [benefitDays,setBenefitDays]=useState(7),[claimDetails,setClaimDetails]=useState({}),[claimsLoading,setClaimsLoading]=useState(null);
 const [code,setCode]=useState(''),[name,setName]=useState('홍보 이벤트'),[maxUses,setMaxUses]=useState(100),[expiresAt,setExpiresAt]=useState(''),[review,setReview]=useState(false),[stopping,setStopping]=useState(null);
 async function load(){setLoading(true);try{setCoupons((await request(token,'admin-coupons')).coupons);}catch(e){setMessage(e.message);}finally{setLoading(false);}}
 useEffect(()=>{load();},[token]);
 async function save(op){if(busy)return;setBusy(true);setMessage('');try{const response=await request(token,'admin-coupons',{op,code:op==='disable'?stopping:code,name,maxUses:Number(maxUses),benefitDays:Number(benefitDays),expiresAt:expiresAt?new Date(expiresAt+'T23:59:59+09:00').toISOString():null});setCoupons(response.coupons);setReview(false);setStopping(null);if(op==='create')setCode('');setMessage(op==='create'?'쿠폰을 발급했어요. 코드를 복사해 공유해 주세요.':'신규 등록을 중지했어요. 등록한 손님의 혜택은 유지돼요.');}catch(e){setMessage(e.message);}finally{setBusy(false);}}
 async function showClaims(code,page=0){
  setClaimsLoading(code);setMessage('');
  try{const details=await request(token,'admin-coupons',{op:'claims',code,page});setClaimDetails(current=>({...current,[code]:details}));}
  catch(e){setMessage(e.message);}finally{setClaimsLoading(null);}
 }
 return <section style={styles.card} className="coupon-admin" aria-labelledby="coupons-title">
  <h2 id="coupons-title">쿠폰 발급</h2><p style={styles.meta}>무료 이용 쿠폰을 발급해요. 등록 시점부터 지정한 기간 동안 입장·연장·미리보기에 적용돼요.</p>
  <form onSubmit={e=>{e.preventDefault();const date=e.currentTarget.elements.namedItem('expiresAt').value;if(!date||!Number.isFinite(Date.parse(date))){setMessage('등록 기한을 선택해 주세요.');return;}setExpiresAt(date);setMessage('');setReview(true);}}>
   <fieldset disabled={busy||review} className="coupon-fields">
    <label>쿠폰명<input required maxLength={60} value={name} onChange={e=>setName(e.target.value)} placeholder="홍보 이벤트"/></label>
    <div className="coupon-code-field"><label htmlFor="admin-coupon-code">쿠폰 코드</label><div className="coupon-code-input"><input id="admin-coupon-code" required minLength={4} maxLength={32} pattern="[A-Z0-9-]{4,32}" value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="예: WELCOME7" autoCapitalize="characters" spellCheck={false}/><button type="button" style={styles.weak} onClick={()=>setCode('FREE7-'+crypto.randomUUID().slice(0,8).toUpperCase())}>자동 생성</button></div></div>
    <label>무료 이용 기간<input type="number" required min={1} max={365} value={benefitDays} onChange={e=>setBenefitDays(e.target.value)}/><small style={styles.meta}>일 · 기본 7일</small></label>
    <label>등록 인원 한도<input type="number" required min={1} max={100000} value={maxUses} onChange={e=>setMaxUses(e.target.value)}/></label>
    <label>등록 기한<input type="date" name="expiresAt" required defaultValue="" min={new Date(Date.now()+60000-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)} onChange={e=>setExpiresAt(e.target.value)}/></label>
   </fieldset>
   <p style={styles.meta}>계정당 코드별 1회. 무료 이용·구독 중에는 등록할 수 없어요.</p>
   {!review&&<button style={styles.button} disabled={busy||loading} type="submit">발급 내용 확인</button>}
  </form>
  {review&&<div className="coupon-review" role="region" aria-label="쿠폰 발급 확인"><strong>이 내용으로 발급할까요?</strong><p>{name} · <b>{code}</b></p><p>최대 {Number(maxUses).toLocaleString()}명 · {dateLabel(expiresAt+'T23:59:59+09:00')}까지 등록</p><p>등록 후 {benefitDays}일 무료 · 발급 후 조건 변경 불가</p><div className="coupon-actions"><button style={styles.weak} disabled={busy} onClick={()=>setReview(false)}>수정</button><button style={styles.button} disabled={busy} onClick={()=>save('create')}>{busy?'발급 중…':'쿠폰 발급'}</button></div></div>}
  {message&&<p role="status" className="coupon-message">{message}</p>}
  <div className="coupon-list-heading"><h3>발급 내역 <small style={styles.meta}>최근 100개</small></h3><button style={styles.weak} disabled={busy||loading} onClick={load}>새로고침</button></div>
  {loading?<p role="status">불러오는 중…</p>:!coupons.length?<p style={styles.meta}>발급한 쿠폰이 없어요.</p>:<ul className="coupon-list">{coupons.map(c=>{
   const ended=c.disabled||Date.parse(c.expires_at)<=Date.now()||Number(c.used)>=c.max_uses;
   return <li key={c.code}><div className="coupon-list-heading"><strong>{c.name}</strong><span className={`coupon-badge${ended?' ended':''}`}>{c.disabled?'중지됨':Date.parse(c.expires_at)<=Date.now()?'기한 종료':Number(c.used)>=c.max_uses?'소진':'등록 가능'}</span></div><code>{c.code}</code><p>{Number(c.used).toLocaleString()} / {c.max_uses.toLocaleString()}명 등록 · {c.benefit_days||7}일 무료</p><p style={styles.meta}>등록 기한 {dateLabel(c.expires_at)}</p><p style={styles.meta}>발급 {dateLabel(c.created_at)} · {c.created_by}</p>{c.disabled&&<p style={styles.meta}>중지 {c.disabled_at?dateLabel(c.disabled_at):'-'} · {c.disabled_by||'-'}</p>}<div className="coupon-actions"><button style={styles.weak} disabled={claimsLoading===c.code} onClick={()=>showClaims(c.code)}>{claimsLoading===c.code?'불러오는 중…':'등록자 보기'}</button><button style={styles.weak} onClick={async()=>{try{await navigator.clipboard.writeText(c.code);setMessage('쿠폰 코드를 복사했어요.');}catch{setMessage('코드를 선택해서 복사해 주세요.');}}}>코드 복사</button>{!ended&&<button style={styles.weak} disabled={busy} onClick={()=>setStopping(c.code)}>발급 중지</button>}</div>{stopping===c.code&&<div className="coupon-review"><p>신규 등록을 중지할까요? 이미 등록한 혜택은 유지돼요.</p><div className="coupon-actions"><button style={styles.weak} disabled={busy} onClick={()=>setStopping(null)}>취소</button><button style={styles.button} disabled={busy} onClick={()=>save('disable')}>등록 중지</button></div></div>}
   {claimDetails[c.code]&&<div className="coupon-claim-details"><h4>등록자 {Number(claimDetails[c.code].total).toLocaleString()}명</h4><p style={styles.meta}>탈퇴한 계정은 표시되지 않으며, 총 사용 건수는 유지돼요.</p>{!claimDetails[c.code].claims.length?<p style={styles.meta}>등록자가 없어요.</p>:<ul className="coupon-claim-list">{claimDetails[c.code].claims.map(person=><li key={person.memberId}><strong>{person.nickname||'프로필 미등록'}</strong><small>회원 번호 {person.memberId}</small><small>등록 {dateLabel(person.registeredAt)}</small><small>사용 기간 {dateLabel(person.registeredAt)} ~ {dateLabel(person.expiresAt)}</small></li>)}</ul>}<div className="coupon-actions"><button style={styles.weak} disabled={claimsLoading===c.code||claimDetails[c.code].page===0} onClick={()=>showClaims(c.code,claimDetails[c.code].page-1)}>이전</button><span>{claimDetails[c.code].page+1} / {Math.max(1,Math.ceil(claimDetails[c.code].total/20))}</span><button style={styles.weak} disabled={claimsLoading===c.code||(claimDetails[c.code].page+1)*20>=claimDetails[c.code].total} onClick={()=>showClaims(c.code,claimDetails[c.code].page+1)}>다음</button></div></div>}</li>;
  })}</ul>}
 </section>;
}
const couponPeriodDate=value=>new Date(value).toLocaleString('ko-KR',{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
export function CouponRegistration({onClaim,history=[],loading=false,historyError=''}){
 const [code,setCode]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function submit(e){e.preventDefault();if(busy)return;setBusy(true);setMessage('');try{await onClaim(code.trim().toUpperCase());setCode('');setMessage('쿠폰을 등록했어요.');}catch(e){setMessage(e.message);}finally{setBusy(false);}}
 return <div className="coupon-registration">
  <h3 className="section-title">쿠폰</h3>
  <form onSubmit={submit} className="coupon-redeem">
   <label htmlFor="coupon-code" className="coupon-sr-only">쿠폰 코드</label>
   <input id="coupon-code" className="custom-region-input" required minLength={4} maxLength={32} value={code} onChange={e=>{setCode(e.target.value.toUpperCase());setMessage('');}} placeholder="쿠폰 코드를 입력해 주세요" autoCapitalize="characters" autoComplete="off" spellCheck={false} disabled={busy}/>
   <Button size="large" variant="weak" display="block" disabled={busy||code.trim().length<4} type="submit">{busy?'등록 중…':'등록하기'}</Button>
  </form>
  {message&&<p role="status" className="coupon-message">{message}</p>}
  <h3 className="section-title">쿠폰 등록 내역 <small className="history-limit">최근 10건</small></h3>
  {historyError?<p className="coupon-history-note" role="status">{historyError}</p>:loading?<p className="coupon-history-note" role="status">불러오는 중…</p>:!history.length?<p className="coupon-history-note">등록한 쿠폰이 없어요.</p>:<div className="point-history coupon-history">{history.map(item=><div key={item.code}>
   <span className="history-item-label"><strong>{item.name}</strong><small>{item.code} · {new Date(item.registeredAt).toLocaleDateString('ko-KR')} 등록</small>{item.expiresAt&&<small>사용 기간 {couponPeriodDate(item.startsAt||item.registeredAt)} ~ {couponPeriodDate(item.expiresAt)}</small>}</span>
   <b>{item.expiresAt?(Date.parse(item.expiresAt)>Date.now()?'적용 중':'기간 종료'):'등록 완료'}</b>
  </div>)}</div>}
 </div>;
}

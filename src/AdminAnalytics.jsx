import {AdminSelect} from './AdminSelect';
import React,{useEffect,useState} from 'react';
import {UBL_EVENTS} from './ubl-events';
import './admin-analytics.css';
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
const ago=days=>{const d=new Date(today()+'T00:00:00+09:00');d.setUTCDate(d.getUTCDate()-days);return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(d);};
const percent=(n,d)=>d?`${(n/d*100).toFixed(1)}%`:'—';
function Funnel({title,steps,values}){return <div className="ubl-funnel"><h3>{title}</h3>{steps.map((name,i)=>{const n=Number(values[name]||0),previous=Number(values[steps[i-1]]||0),first=Number(values[steps[0]]||0);return <div className="ubl-step" key={name}><div><span>{i+1}. {UBL_EVENTS[name]}</span><strong>{n.toLocaleString()}회</strong></div><div className="ubl-track"><i style={{width:`${first?n/first*100:0}%`}}/></div><small>{i?`이전 단계 대비 ${percent(n,previous)} · 이탈 ${Math.max(0,previous-n).toLocaleString()}회`:'방문 세션 기준'}</small></div>;})}</div>;}
export function AdminAnalytics({token,request,styles}){
 const [from,setFrom]=useState(()=>ago(6)),[to,setTo]=useState(today),[test,setTest]=useState(()=>token.startsWith('local.')),[event,setEvent]=useState('');
 const [data,setData]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[updated,setUpdated]=useState('');
 async function load(e){e?.preventDefault();setLoading(true);setError('');try{const {result}=await request(token,'admin-analytics',{from,to,test,event});setData(result);setUpdated(new Date().toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul'}));}catch(e){setData(null);setError(e.message);}finally{setLoading(false);}}
 useEffect(()=>{load();},[token]);
 return <section style={styles.card} className="ubl-admin" aria-labelledby="ubl-title"><div className="ubl-heading"><div><h2 id="ubl-title">사용자 행동 · 구독 전환</h2><p style={styles.meta}>목표: 서버에서 검증된 첫 유료구독 완료. 쿠폰·갱신·모의 구독은 제외해요.</p></div>{test&&<span className="ubl-test">테스트 데이터</span>}</div>
 <form className="ubl-filters" onSubmit={load}><label>시작일<input aria-label="분석 시작일" type="date" required value={from} onChange={e=>setFrom(e.target.value)}/></label><label>종료일<input aria-label="분석 종료일" type="date" required min={from} max={today()} value={to} onChange={e=>setTo(e.target.value)}/></label><label>데이터<AdminSelect label="데이터" value={String(test)} onChange={value=>setTest(value==='true')} options={[{value:'false',label:'운영'},{value:'true',label:'테스트'}]}/></label><button style={styles.button} disabled={loading}>{loading?'조회 중…':'조회'}</button></form>
 <div className="ubl-presets">{[1,7,30,90].map(n=><button style={styles.weak} type="button" key={n} onClick={()=>{setFrom(ago(n-1));setTo(today());}}>{n===1?'오늘':`최근 ${n}일`}</button>)}<span>한국 시간 · 최대 90일 · {updated&&`${updated} 조회`}</span></div>
 {error&&<p role="alert" className="ubl-error">{error}</p>}
 {data&&<><div className="ubl-kpis">{[['방문 세션',data.funnel.app_open],['첫 유료구독 완료',data.goals],['방문→구독 전환율',percent(data.funnel.subscription_success,data.funnel.app_open)],['경로 미연결 구독',data.unattributedGoals]].map(([label,n])=><div key={label}><small>{label}</small><strong>{typeof n==='number'?n.toLocaleString():n}</strong></div>)}</div>
 <div className="ubl-funnels"><Funnel title="구독 퍼널" steps={['app_open','subscription_view','subscription_start','subscription_success']} values={data.funnel}/><Funnel title="입장 퍼널" steps={['app_open','entry_intent','enter_success']} values={data.funnel}/></div>
 <p style={styles.meta}>같은 탭 세션에서 위 순서대로 발생한 경로만 집계해요. 기존 로그인과 비로그인 모두 포함하며, 구독 영역 조회는 화면에 실제 노출됐을 때 기록해요. 방문→구독 전환율은 경로가 연결된 구독 기준이에요.</p>
 <h3>행동별 이벤트 수</h3><div className="ubl-event-counts">{Object.entries(UBL_EVENTS).map(([key,label])=><div key={key}><span>{label}</span><b>{Number(data.counts[key]||0).toLocaleString()}</b></div>)}</div>
 <div className="ubl-heading"><h3>최근 행동 로그 <small>최신 100건</small></h3><label>이벤트<AdminSelect label="이벤트 필터" value={event} onChange={setEvent} options={[{value:'',label:'전체 이벤트'},...Object.entries(UBL_EVENTS).map(([value,label])=>({value,label}))]}/></label></div><p style={styles.meta}>필터를 바꾼 뒤 조회를 눌러 주세요. 이름·사진·입력 내용은 수집하지 않아요. 로그 보관 기간은 90일이에요.</p>
 {!data.logs.length?<p style={styles.meta}>선택한 기간에 기록된 로그가 없어요.</p>:<div className="ubl-log-wrap"><table className="ubl-logs"><thead><tr><th>시각</th><th>행동</th><th>기록</th><th>방문 / 계정</th></tr></thead><tbody>{data.logs.map((item,i)=><tr key={i}><td>{new Date(item.created_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}</td><td>{UBL_EVENTS[item.name]||item.name}</td><td>{item.source==='server'?'서버 확인':'사용자 행동'}</td><td><span title={item.session_id||''}>{item.session_id?.slice(0,8)||'미연결'}</span> / <span title={item.member_id||''}>{item.member_id?.slice(0,8)||'비로그인'}</span></td></tr>)}</tbody></table></div>}</>}
 </section>;
}

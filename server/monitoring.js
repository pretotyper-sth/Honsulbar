export const MONITOR_LABELS={web:'서비스 화면',api:'서비스 API',database:'데이터베이스'};
export function monitorFindings(checks,metrics={}){
 const issues=[];
 for(const check of checks){
  if(!check.ok)issues.push({code:`${check.name}_down`,level:'critical',text:`${MONITOR_LABELS[check.name]} 연결 실패`});
  else if(check.ms>=3000)issues.push({code:`${check.name}_slow`,level:'warning',text:`${MONITOR_LABELS[check.name]} 응답 지연 ${Math.round(check.ms)}ms`});
 }
 for(const [code,value,budget,label] of [
  ['database_size',metrics.databaseBytes,500*1024*1024,'DB 용량'],
  ['connections',metrics.connections,metrics.maxConnections,'DB 연결 수'],
 ])if(Number.isFinite(value)&&budget>0&&value/budget>=.8)issues.push({code,level:value/budget>=.9?'critical':'warning',text:`${label} ${Math.round(value/budget*100)}% (${Math.round(value).toLocaleString()}/${budget.toLocaleString()})`});
 return issues;
}
export function monitorMessage(report){
 const {kind,checks,metrics}=report;
 if(!['alert','recovery','test'].includes(kind)||!Array.isArray(checks)||checks.length!==3||new Set(checks.map(c=>c.name)).size!==3||checks.some(c=>!Object.hasOwn(MONITOR_LABELS,c.name)||typeof c.ok!=='boolean'||!Number.isFinite(c.ms)||c.ms<0||c.ms>120000))throw new Error('invalid_monitor_report');
 if(!metrics||Object.keys(metrics).some(k=>!['databaseBytes','connections','maxConnections','activeVisits','ublEvents24h'].includes(k))||Object.values(metrics).some(v=>!Number.isFinite(v)||v<0||v>1e15))throw new Error('invalid_monitor_metrics');
 const issues=monitorFindings(checks,metrics);
 const level=issues.some(i=>i.level==='critical')?'긴급':'주의';
 return {subject:kind==='test'?'[혼술바 모니터링] 메일 연결 시험':kind==='recovery'?'[혼술바 모니터링] 정상 복구':`[혼술바 모니터링 ${level}] 확인이 필요합니다`,text:[
  kind==='test'?'실제 장애가 아닌 모니터링 메일 연결 시험입니다.':kind==='recovery'?'앞서 감지한 경고 조건이 해소됐습니다.':'외부 점검에서 다음 조건을 감지했습니다.',
  ...issues.map(i=>i.text),...checks.map(c=>`${MONITOR_LABELS[c.name]}: ${c.ok?'정상':'실패'} · ${Math.round(c.ms)}ms`),
  `DB 용량: ${Math.round((metrics.databaseBytes||0)/1024/1024)} MiB / 무료 기준 500 MiB`,
  '점검 및 사용량 확인: https://honsulbar-app.vercel.app/?admin=1#health',
  'Vercel 전체 중단 등으로 이 메일 경로까지 실패하면 GitHub Actions 실패 알림을 확인해 주세요.',
 ].join('\n')};
}
export function shouldNotify(previous,fingerprint,now=Date.now()){
 if(!fingerprint)return !!previous?.fingerprint;
 return previous?.fingerprint!==fingerprint||!previous?.sentAt||now-previous.sentAt>=6*60*60*1000;
}

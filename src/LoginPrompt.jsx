import React,{useState} from 'react';
import {Button,SheetTitle} from './ui';
import {loginIntentLabel} from './guest-access';
export function LoginPrompt({local,intent,busy,phoneRequired=false,onContinue,onCancel}){
 const [marketing,setMarketing]=useState(false);
 return <><p className="eyebrow">{local?'로컬 미리보기 · 가상 토스 로그인':'토스 로그인'}</p>
 <SheetTitle>로그인하고 계속할까요?</SheetTitle>
 <p className="sheet-description">{loginIntentLabel(intent)} 로그인이 필요해요. 계정 확인과 성인 인증에 사용해요.</p>
 {local&&<div className="login-preview-info"><strong>혼술바에 제공할 정보</strong><p>이름 · 생년월일{phoneRequired?' · 휴대전화번호':''} · 토스 회원 식별 정보</p><small>실제 토스 인증 화면이 아닌 테스트 화면이에요.</small></div>}
 {local&&<label className="login-marketing"><input type="checkbox" checked={marketing} onChange={e=>setMarketing(e.target.checked)}/> [선택] 마케팅 정보 수신 동의</label>}
 <p className="shop-note">{local?'마케팅에 동의하지 않아도 이용할 수 있어요.':'마케팅 동의는 선택이며, 동의하지 않아도 이용할 수 있어요.'}</p>
 <Button size="xlarge" display="block" disabled={busy} onClick={onContinue}>{busy?'로그인 중…':local?'가상 로그인하고 계속':'토스로 계속하기'}</Button>
 <Button display="block" variant="weak" disabled={busy} onClick={onCancel}>계속 둘러보기</Button></>;
}

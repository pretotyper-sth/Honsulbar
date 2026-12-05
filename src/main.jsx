import {barActionEvent} from './ubl-events';
import {secretDrinkPrice} from './secret-room-model';
import {tableGameAvailability,showTableMagic} from './table-games';
import {SecretRoom,SecretStatus,SecretInviteFields,SecretTravelFade} from './SecretRoom';
import {TableMagic,TableGameDialog} from './TableMagic';
import {magicAnchorSeats} from './table-magic';
import {normalizeBarView} from './bar-view';
import {useTableGameOffer} from './useTableGameOffer';
import {createReviewPrompt} from './review-prompt';
import {LobbyWaitingGame} from './LobbyWaitingGame';
import {ContactBlocking} from './ContactBlocking';
import {track} from './ubl';
import {sheetNeedsLogin} from './guest-access';
import {LoginPrompt} from './LoginPrompt';
import {WelcomeLanding} from './WelcomeLanding';
import {entryRequirement} from './entry-check';
import {AccountTransferCode,AccountTransferEntry} from './AccountTransferCode';
import {visibleCheck,captureFacePair,profileCanSave,PhotoCaptureError,PHOTO_RETRY_HINTS} from './photo-verification';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { IAP, loadFullScreenAd, showFullScreenAd, SafeAreaInsets, NavigationBar, graniteEvent, Screen, Review } from '@apps-in-toss/web-framework';
import { Button, SheetTitle, Waves, BottomSheet, Badge, FaceCaptureNotice, FaceCaptureConsent, CameraVerificationStatus } from './ui';
import { ArrowRight, Bell, Camera, Check, ChevronDown, Clock3, DoorOpen, Coins, Gamepad2, MessageCircleMore, Mic, MicOff, Plus, Smile, Volume2, VolumeX, Speaker, Wine, X, ZoomIn, Flag, Wallet, Eye, LockKeyhole, ArrowLeftRight, Settings, UserRound } from 'lucide-react';
import { REGIONS, CAPACITY, DRINKS, DRINK_DURATION_VERSION } from './model';
import { findAvailableBars, getReturnRoom } from './quick-match';
import { useVoice } from './useVoice';
import { voicePeerIds, reactionPeerIds } from './social';
import { useMesh } from './useMesh';
import { useSfuVoice } from './useSfuVoice';
import { useBarAmbience } from './useBarAmbience';
import { allBarMusic } from './bar-music';
import { nextVisitTick, secondsOnVisitClock, syncVisitClock } from './visit-clock';
import { useFullVoiceRecording } from './useFullVoiceRecording';
import { VOICE_CONSENT_VERSION } from './voice-evidence';
import { call, getConfig, getBarOperations, login, clearSession, hasSession, assetUrl, insideToss, requestPushAgreement } from './api';
import { handleMiniappBack, subscribeMiniappBack, navigationBarOptions, contextualBarSheet } from './miniapp-back';
import { ExitConfirm } from './ExitConfirm';
import { Glass } from './Glass';
import { BarMusic } from './BarMusic';
import { BarWaitingGame } from './BarWaitingGame';
import { ShellTablePlay, ShellOffer, ShellCups, CoupleGamePicker } from './ShellGame';
import { barThemes, themeForBar } from './bar-themes';
import { BAR_OPERATIONS_DEFAULTS, DRINK_TIME_CHANGED } from './bar-operations';
import { BarScene, BarViewOptions } from './BarScene';
import { barVoice, FIRST_PERSON_WALK_SPEED, flatFacingIndicator, partnerFacing } from './bar-scene';
import { SEATS as positions, POINT_PACKS, SUBSCRIPTIONS, adjacent } from './social';
import {CouponRegistration} from './AdminCoupons';
import { AdminPage } from './admin';
import './style.css';
import './guest-browse.css';

const ANDROID_ACCOUNT_LINK_VISIBLE = false;
const SCREEN_PROFILE_PHOTO_ONLY = true;
const BAR_SHEETS = new Set(['bar-view', 'bar-seats', 'menu', 'guest', 'move', 'leave', 'incoming', 'seat-request', 'gift-send', 'gift-receive', 'table-games', 'couple-games', 'magic-start', 'magic-info', 'shell-start', 'dice-start', 'secret-invite', 'secret-receive', 'secret-leave']);
const BAR_REACTIONS = [['😊','미소'], ['😂','웃음'], ['🥹','울먹임'], ['👏','박수'], ['❤️','하트'], ['🥂','건배']];
const REACTION_MS = 2700;

const IAP_PACK_SKU = {
  1000: 'ait.0000078228.10e9c057.abb16a92b7.0232936136',
  3300: 'ait.0000078228.6ec058de.36dbc34bc4.0233037038',
  6000: 'ait.0000078228.f9cd1a54.c3649ea495.0233080906',
  10000: 'ait.0000078228.fd822515.cc48bf218d.0233160336',
  20000: 'ait.0000078228.8b1b9cbd.8529f22c7a.0233188045',
};
const IAP_SUB_SKU = 'sub.1od0.muf71ewh.de9ba197b4';

const FAQ_ITEMS = [
  ['입장하면 포인트가 얼마 차감되나요?', '첫 입장에 필요한 포인트와 이용시간은 음료를 고를 때 확인할 수 있어요. 입장 후 한 잔 더 주문해 시간을 연장할 수 있어요.'],
  ['바를 나가면 남은 시간이 어떻게 되나요?', '바를 나가도 같은 호점의 이용시간은 계속 흘러요. 자리가 있으면 남은 시간으로 다시 들어갈 수 있고, 다른 호점은 새로 입장해야 해요.'],
  ['입장 전에 손님 사진을 볼 수 있나요?', '미리보기 상품을 구매하면 현재 호점에 있는 손님들의 사진을 확인할 수 있어요. 미리보기는 입장이나 자리 예약을 포함하지 않아요.'],
  ['목소리가 불편한 손님은 어떻게 신고하나요?', '손님 프로필에서 신고를 선택하고 사유와 내용을 접수해 주세요. 신고한 손님의 목소리는 바로 들리지 않고, 서로 상대가 있는 바에는 입장할 수 없어요.'],
  ['정기 구독은 어떻게 해지하나요?', '토스 앱 결제 내역 → 혼술바 정기 구독 → 구독 해지. 해지 후 혼술바 설정에서 회원탈퇴를 다시 눌러 주세요.'],
  ['회원탈퇴는 어떻게 하나요?', '정기 구독이 유지 중이면 탈퇴할 수 없어요. 토스 결제 내역에서 구독을 먼저 해지한 뒤 설정에서 탈퇴해 주세요.'],
];
const LEGAL_ORIGIN = 'https://honsulbar-app.vercel.app';
const FULL_VOICE_VERSION = '2026-11-08-full';
const TERMS_URL = `${LEGAL_ORIGIN}/legal/terms.html`;
const COMMUNITY_POLICY_URL = `${LEGAL_ORIGIN}/legal/community.html`;
const LEGAL_DOCS = [
  ['이용약관', TERMS_URL],
  ['개인정보처리방침', `${LEGAL_ORIGIN}/legal/privacy.html`],
  ['커뮤니티 운영정책', COMMUNITY_POLICY_URL],
  ['결제·환불 정책', `${LEGAL_ORIGIN}/legal/refund.html`],
  ['성인 이용·청소년 보호', `${LEGAL_ORIGIN}/legal/age-safety.html`],
  ['모니터링 및 대응 정책', `${LEGAL_ORIGIN}/legal/monitoring.html`],
];
const REGION_REQUEST_GROUPS = [
  {title:'광역시·특별자치도', options:['광주','울산','세종','제주']},
  {title:'경기 도시', options:['고양','구리','군포','김포','부천','성남','수원','시흥','안산','안양','용인','의정부']},
  {title:'주요 도시', options:['강릉','김해','목포','양산','여수','원주','익산','전주','진주','창원','천안','청주','춘천','포항']},
];
const DAILY_SWAP_REWARD_LIMIT = 3;
const DAILY_SWAP_REQUEST_LIMIT = 5;
const NICKNAME_ADJECTIVES = ['느긋한','말랑한','반짝이는','조용한','포근한','신나는','담백한','달빛','차분한','몽글한'];
const NICKNAME_NOUNS = ['토끼','고양이','감자','잔','구름','여우','오렌지','달팽이','치즈','산책러'];
const BLOCKED_NICKNAME_WORDS = ['관리자','운영자','혼술바','토스','고객센터','섹스','조건만남'];
function validateNickname(value) {
  const nickname = value.trim();
  if (!nickname) return '닉네임을 입력해 주세요.';
  if (nickname.length < 2 || nickname.length > 16) return '닉네임은 2~16자로 입력해 주세요.';
  if (!/^[가-힣a-zA-Z0-9 ]+$/.test(nickname)) return '한글, 영문, 숫자와 띄어쓰기만 사용할 수 있어요.';
  if (BLOCKED_NICKNAME_WORDS.some(word => nickname.toLowerCase().includes(word.toLowerCase()))) return '사용할 수 없는 단어가 포함되어 있어요.';
  return '';
}
function randomNickname() {
  return `${NICKNAME_ADJECTIVES[Math.floor(Math.random() * NICKNAME_ADJECTIVES.length)]} ${NICKNAME_NOUNS[Math.floor(Math.random() * NICKNAME_NOUNS.length)]}`;
}
function faceBox(face) {
  const topLeft = face.topLeft || face.box?.topLeft || [face.box?.xMin || 0, face.box?.yMin || 0];
  const bottomRight = face.bottomRight || face.box?.bottomRight || [face.box?.xMax || 0, face.box?.yMax || 0];
  return { left: Number(topLeft[0]), top: Number(topLeft[1]), width: Math.max(1, Number(bottomRight[0]) - Number(topLeft[0])), height: Math.max(1, Number(bottomRight[1]) - Number(topLeft[1])) };
}
function faceIsWellFramed(face, width, height) {
  const box = faceBox(face);
  const centerX = (box.left + box.width / 2) / width;
  const centerY = (box.top + box.height / 2) / height;
  const size = Math.min(box.width / width, box.height / height);
  const features = (face.landmarks || []).slice(0, 4);
  return features.length === 4 && features.every(point => Array.isArray(point) && point.slice(0, 2).length === 2 && point.slice(0, 2).every(Number.isFinite) && point[0] >= 1 && point[0] < width - 1 && point[1] >= 1 && point[1] < height - 1)
    && centerX > 0.1 && centerX < 0.9 && centerY > 0.1 && centerY < 0.9 && size > 0.18 && size < 1.15;
}
function faceProbability(face) {
  const raw = face?.probability;
  if (typeof raw === 'number') return raw;
  if (Array.isArray(raw) && typeof raw[0] === 'number') return raw[0];
  try {
    if (raw && typeof raw.dataSync === 'function') return Number(raw.dataSync()[0]);
  } catch {}
  return NaN;
}
function isLikelyRealFace(face, width, height) {
  const box = faceBox(face);
  const probability = faceProbability(face);
  if (!Number.isFinite(probability) || probability < 0.85) return false;
  if (box.width / width < 0.18 || box.height / height < 0.22) return false;
  if (box.width / box.height < 0.5 || box.width / box.height > 1.5) return false;
  const [rightEye, leftEye, nose, mouth] = face.landmarks || [];
  if (![rightEye, leftEye, nose, mouth].every(point => Array.isArray(point) && point.every(Number.isFinite))) return false;
  const eyeY = (rightEye[1] + leftEye[1]) / 2;
  const eyeDistance = Math.hypot(leftEye[0] - rightEye[0], leftEye[1] - rightEye[1]);
  return eyeDistance > box.width * 0.2 && eyeDistance < box.width * 0.75
    && nose[1] > eyeY && mouth[1] > nose[1] && mouth[1] - eyeY > box.height * 0.15;
}
function resizePhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      try {
        for (const [size, quality] of [[720, 0.85], [720, 0.72], [480, 0.72]]) {
          const scale = Math.min(1, size / Math.max(image.width, image.height));
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
          const photo = canvas.toDataURL('image/jpeg', quality);
          if (photo.length <= 400000) { resolve(photo); return; }
        }
        reject(new Error('사진을 줄이지 못했어요. 다시 골라 주세요.'));
      } catch (error) {
        reject(error);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('사진을 읽지 못했어요. 다시 골라 주세요.')); };
    image.src = url;
  });
}
const DEFAULT_ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];


const WAITLIST_ALERT_KEY = 'honsulbar:alerts:waitlist:v1';
const PUSH_AGREED_KEY = 'honsulbar:push-agreed:v1';
const BGM_LEVEL_KEY = 'honsulbar:bgm-volume';
function storageFlag(key) { try { return localStorage.getItem(key) === '1'; } catch { return false; } }
function setStorageFlag(key, on) { try { on ? localStorage.setItem(key, '1') : localStorage.removeItem(key); } catch {} }

function App({qaControls, qaView, qaStart, qaViewGuide, qaPhotoRetry, QaDirectionAudio} = {}) {
  useEffect(()=>{track('app_open');},[]);
  const [waitlistAlerts, setWaitlistAlerts] = useState(() => storageFlag(WAITLIST_ALERT_KEY));
  const [pushAgreed, setPushAgreed] = useState(() => storageFlag(PUSH_AGREED_KEY));
  const waitlistAction = useRef(false);
  const [quickSearchStarted, setQuickSearchStarted] = useState(0);
  const [pendingSearch,setPendingSearch]=useState(false);
  const [reviewPending, setReviewPending] = useState(null);
  const reviewPrompt = useRef(null);
  if (!reviewPrompt.current) reviewPrompt.current = createReviewPrompt({
    isNative:insideToss, isSupported:() => Review.request.isSupported(), request:() => Review.request(),
    storage:() => localStorage, track,
  });
  const [quickOffer, setQuickOffer] = useState(null);
  const quickSearchRequest = useRef(Promise.resolve());
  const lobbyGameDismiss = useRef(null);
  const [config, setConfig] = useState(null);
  const [server, setServer] = useState(null);
  const [loginIntent,setLoginIntent]=useState(null);
  const [couponHistory,setCouponHistory]=useState([]);
  const [couponHistoryLoading,setCouponHistoryLoading]=useState(false);
  const [couponHistoryError,setCouponHistoryError]=useState('');
  const [syncedAt, setSyncedAt] = useState(Date.now());
  const [visitClock, setVisitClock] = useState(null);
  const [clockNow, setClockNow] = useState(() => performance.now());
  const [screen, setScreen] = useState(() => hasSession() ? 'loading' : 'lobby');
  const [busy, setBusy] = useState(false);
  const [accountTransfer,setAccountTransfer] = useState(null);
  const [connectAndroid,setConnectAndroid]=useState(false);
  const [transferCode,setTransferCode]=useState('');
  const [notifiedRoom, setNotifiedRoom] = useState(null);
  const [entryRoom, setEntryRoom] = useState(null);
  const [shopPack, setShopPack] = useState(POINT_PACKS[0]);
  const [historyLimit, setHistoryLimit] = useState(10);
  const historyLimitRef = useRef(10);
  historyLimitRef.current = historyLimit;
  const [facing, setFacing] = useState(0);
  const [audioFacing, setAudioFacing] = useState(0);
  const [waveSent, setWaveSent] = useState([]);
  const [focusSubscription, setFocusSubscription] = useState(false);
  const [region, setRegion] = useState('서울');
  const [sheet, setSheetState] = useState(null);
  const [exitOpen, setExitOpen] = useState(false);
  const [timeWarningOpen, setTimeWarningOpen] = useState(false);
  const warnedVisit = useRef(null);
  const backHandler = useRef(null);
  const [previewRoom, setPreviewRoom] = useState(null);
  const [previews, setPreviews] = useState({});
  const [profile, setProfile] = useState({ nickname: '', gender: null, photo: null });
  const [photoDraft, setPhotoDraft] = useState(null);
  const [draftVerified, setDraftVerified] = useState(false);
  const [faceConsent, setFaceConsent] = useState(false);
  const faceConsentRef = useRef(false);
  const verificationAttempt = useRef(0);
  const verificationFailures = useRef(0);
  const [photoRetryHint, setPhotoRetryHint] = useState('');
  const captureLock = useRef(false);
  const [photoProof, setPhotoProof] = useState(null);
  function changeFaceConsent(value) {
    faceConsentRef.current = value; setFaceConsent(value);
    if (!value) {
      verificationAttempt.current++; verificationController.current?.abort(); captureLock.current=false; setPhotoProof(null); setDraftVerified(false); setVerificationGuide({stage:'ready',progress:0});
      if (verificationState==='checking') setVerificationState('ready');
      setVerificationMessage('동의 해제 시 다시 촬영해야 해요.');
    } else if (verificationState==='verified' && !photoProof) { setVerificationState('ready'); setVerificationGuide({stage:'ready',progress:0}); setVerificationMessage('얼굴을 원 안에 맞춰 주세요.'); }
  }
  const [photoCheck, setPhotoCheck] = useState('idle');
  const [photoSelectionError, setPhotoSelectionError] = useState('');
  const [devSubscription, setDevSubscription] = useState(null);
  const [verificationState, setVerificationState] = useState('idle');
  const [verificationMessage, setVerificationMessage] = useState('');
  const [verificationGuide, setVerificationGuide] = useState({stage:'ready',progress:0});
  const [verificationStartedAt, setVerificationStartedAt] = useState(0);
  const verificationController = useRef(null);
  const [now, setNow] = useState(Date.now());
  const [magicExpanded,setMagicExpanded] = useState(false);
  const [magicControls,setMagicControls] = useState(null);
  const [magicWatching,setMagicWatching] = useState(false);
  const [magicLookRequest,setMagicLookRequest] = useState(0);
  const magicPrevious=useRef(null);
  const [magicWatchedId,setMagicWatchedId]=useState(null),[magicInspectId,setMagicInspectId]=useState(null);
  const magicUnavailable=useRef(false);
  const [shellDialog,setShellDialog] = useState(null);
  const [shellLookRequest,setShellLookRequest] = useState(0);
  const [barView, setBarView] = useState(normalizeBarView(qaView));
  const [viewGuideMember, setViewGuideMember] = useState(null);
  const seenViewGuide = useRef(new Set());
  const viewTrigger = useRef(null);
  const seatPickerTrigger = useRef(null);
  const [sceneMoving, setSceneMoving] = useState(false);
  const [reactionMenu, setReactionMenu] = useState(false);
  const [waitingGameType,setWaitingGameType]=useState('coaster');
  const magicStartBusy=useRef(false);
  const [gameVisitId, setGameVisitId] = useState(null);
  const waitingGameTrigger = useRef(null);
  const barStage = useRef(null);
  const previousWaitingGameOpen = useRef(false);
  const reactionTrigger = useRef(null);
  const [reactions, setReactions] = useState({});
  const [pendingSignals, setPendingSignals] = useState([]);
  const qaOpened = useRef(false);
  const [selection, setSelection] = useState('highball');
  const [speaker, setSpeaker] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [barOperations, setBarOperations] = useState(BAR_OPERATIONS_DEFAULTS);
  const { defaultDrinkMinutes, drinkMinutes } = barOperations;
  const drinks = useMemo(() => DRINKS.map(drink => ({
    ...drink, minutes:drinkMinutes[drink.id] ?? defaultDrinkMinutes,
  })), [defaultDrinkMinutes, drinkMinutes]);
  const [personalBgmLevel, setBgmLevel] = useState(() => {
    try {
      const saved = localStorage.getItem(BGM_LEVEL_KEY);
      if (saved !== null && /^\d{1,3}$/.test(saved)) return Math.min(100, Number(saved)) / 100;
    } catch {}
    return storageFlag('honsulbar:bgm-muted:v1') ? 0 : null;
  });
  const bgmDefault = barOperations.bgmVolume / 100;
  const bgmLevel = personalBgmLevel ?? (bgmDefault <= .02 ? 0 : bgmDefault);
  const [voiceVolume, setVoiceVolume] = useState(() => {
    try {
      const saved = localStorage.getItem('honsulbar:voice-volume');
      if (saved !== null && /^\d{1,3}$/.test(saved)) return Math.min(100,Number(saved));
    } catch {}
    return 70;
  });
  useEffect(() => {
    try { localStorage.setItem('honsulbar:voice-volume', String(voiceVolume)); } catch {}
  }, [voiceVolume]);
  const [mutedGuests, setMutedGuests] = useState([]);
  const [selectedGuest, setSelectedGuest] = useState(null);
  const guestPhotoDialog = useRef(null);
  const [giftToReview, setGiftToReview] = useState(null);
  const [pendingSeat, setPendingSeat] = useState(null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [inquiryType, setInquiryType] = useState('이용 방법 문의');
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [voiceAgreed, setVoiceAgreed] = useState(null);
  const voiceVersion = config?.fullVoiceReady ? FULL_VOICE_VERSION : config?.voiceEvidenceReady ? VOICE_CONSENT_VERSION : null;
  const hasVoiceConsent = !voiceVersion || voiceAgreed === voiceVersion;
  const recordingBlocked = useRef(null);
  const [voiceConsentChecked, setVoiceConsentChecked] = useState(false);
  const [attachVoice, setAttachVoice] = useState(true);
  const [reportAudio, setReportAudio] = useState(null);
  useEffect(()=>{
    const clear=()=>{if(document.hidden)setReportAudio(null);};
    document.addEventListener('visibilitychange',clear);return()=>document.removeEventListener('visibilitychange',clear);
  },[]);
  useEffect(()=>{if(sheet!=='report')setReportAudio(null);},[sheet]);
  const [reportReason, setReportReason] = useState('');
  const [reportMessage, setReportMessage] = useState('');
  const [openFaq, setOpenFaq] = useState(null);
  const [adInProgress, setAdInProgress] = useState(false);
  const [selectedInquiry, setSelectedInquiry] = useState(null);
  const [requestedRegion, setRequestedRegion] = useState('');
  const [customRegion, setCustomRegion] = useState('');
  const [showCustomRegion, setShowCustomRegion] = useState(false);
  const [pendingEntry, setPendingEntry] = useState(null);
  const [legalSrc, setLegalSrc] = useState(TERMS_URL);
  const upload = useRef(null);
  const cameraVideo = useRef(null);
  const cameraCanvas = useRef(null);
  const cameraView = useRef(null);
  const cameraStream = useRef(null);
  const cameraDraw = useRef(0);
  const photoInspect = useRef(0);
  const subscriptionSection = useRef(null);
  const subscriptionSeen=useRef(false);
  useEffect(()=>{if(sheet==='welcome-intro')track('welcome_open');if(sheet==='shop')track('shop_view');if(sheet==='settings')track('settings_view');if(sheet==='profile')track('profile_view');if(sheet==='contact-blocks')track('contact_blocking_view');},[sheet]);
  useEffect(()=>{
    if(sheet!=='shop'||!subscriptionSection.current)return;
    subscriptionSeen.current=false;
    const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){if(!subscriptionSeen.current)track('subscription_view');subscriptionSeen.current=true;observer.disconnect();}},{threshold:.3});
    observer.observe(subscriptionSection.current);return()=>observer.disconnect();
  },[sheet]);
  const barAudioContext = useRef(null);
  const orderLock = useRef(false);
  const secretOrderRequest=useRef(null);
  const previewLock = useRef(false);
  const polling = useRef(false);
  const sequence = useRef(0);
  const appliedSequence = useRef(0);
  const signalCursor = useRef(0);
  const previousState = useRef(null);
  const leaving = useRef(false);
  const entering = useRef(false);
  const pendingMove = useRef(null);
  const freezeTimer = useRef(0);
  const moveLockUntil = useRef(0);
  const [seatFrozen, setSeatFrozen] = useState(false);
  const stateHandler = useRef(null);
  const sheetStack = useRef([]);
  const contactBlocking = useRef(null);

  function setSheet(value) {
    if(value === 'report') { setReportAudio(mesh.evidenceFor(selectedGuest?.id)); setAttachVoice(!config?.fullVoiceReady); }
    if(value == null && sheet === 'report') setReportAudio(null);
    if (value == null) {
      sheetStack.current = [];
      setSheetState(null);
      return;
    }
    setSheetState(() => {
      const idx = sheetStack.current.lastIndexOf(value);
      if (idx !== -1) sheetStack.current = sheetStack.current.slice(0, idx);
      return value;
    });
  }
  function requestLogin(intent){
    if(busy)return;
    setLoginIntent(intent);setError('');
    if(import.meta.env.DEV&&!insideToss()&&config?.devLogin){open('login');return;}
    completeLogin();
  }
  function open(value) {
    if(!hasSession()&&sheetNeedsLogin(value)){requestLogin({kind:'sheet',sheet:value});return;}
    setError('');
    if(orderLock.current)return;
    if(value==='menu')secretOrderRequest.current=null;
    setSheetState(current => {
      if (!value || value === current) return current;
      const idx = sheetStack.current.lastIndexOf(value);
      if (idx !== -1) {
        sheetStack.current = sheetStack.current.slice(0, idx);
        return value;
      }
      if (current) sheetStack.current = [...sheetStack.current, current];
      return value;
    });
  }
  function closeSheet() {
    if(sheet==='contact-blocks'&&contactBlocking.current?.back())return;
    if(sheet==='login'||sheet==='welcome-intro'){if(busy)return;setLoginIntent(null);}
    if(sheet==='profile')setPendingSearch(false);
    if(sheet==='voice-consent' && busy)return;
    if(sheet==='voice-consent' && screen==='bar') { setPendingEntry(null);setSheet(null);run('leave').catch(fail);return; }
    setError('');
    setSheetState(() => sheetStack.current.pop() ?? null);
  }

  useEffect(() => {
    const trigger = sheet === 'bar-view' ? viewTrigger : sheet === 'bar-seats' ? seatPickerTrigger : null;
    if (trigger) return () => trigger.current?.focus({preventScroll:true});
  }, [sheet]);

  const member = server?.member || null;
  const me = member?.id;
  useEffect(()=>{
    if(!member){setCouponHistory([]);setCouponHistoryError('');setCouponHistoryLoading(false);return;}
    if(sheet!=='shop')return;
    let canceled=false;setCouponHistoryLoading(true);setCouponHistoryError('');
    call('coupon-history').then(({result})=>{if(!canceled)setCouponHistory(result);})
      .catch(()=>{if(!canceled)setCouponHistoryError('쿠폰 등록 내역을 불러오지 못했어요.');})
      .finally(()=>{if(!canceled)setCouponHistoryLoading(false);});
    return()=>{canceled=true;};
  },[sheet,member?.id,member?.couponExpiresAt]);
  useEffect(()=>{setVoiceAgreed(null);setReportAudio(null);},[me]);
  const myPhoto = assetUrl(member?.photo) || null;
  const secret=server?.secretRoom||null;
  const enteredSecret=useRef(null);
  useEffect(()=>{if(secret?.phase==='active'&&enteredSecret.current!==secret.id){enteredSecret.current=secret.id;track('secret_enter');}},[secret?.id,secret?.phase]);
  const inSecret=!!secret&&['connecting','active'].includes(secret.phase);
  const secretDoorEvent=[...(server?.secretDepartures||[]),...(server?.secretArrivals||[])][0];
  const secretArrival=(server?.secretArrivals||[]).find(event=>event.players.includes(me)&&Date.parse(event.deadline)>now);
  const secretReadySent=useRef(null);
  const secretPreviousView=useRef(null);
  useEffect(()=>{
    if(secret?.phase==='greeting'&&!secretPreviousView.current)secretPreviousView.current={view:barView,facing};
    if(secret?.phase==='departing')setBarView('third');
    if(!secret&&(secretPreviousView.current||secretArrival)){
      const restore=()=>{const previous=secretPreviousView.current||{view:'third',facing:0};secretPreviousView.current=null;setBarView(previous.view);setFacing(previous.facing);};
      if(secretArrival){setBarView('third');const timer=setTimeout(restore,Math.max(0,Date.parse(secretArrival.deadline)-Date.now()));return()=>clearTimeout(timer);}
      restore();
    }
  },[secret?.id,secret?.phase,secretArrival?.id]);
  const visit = server?.visit || null;
  const inside = !!(visit && !visit.away);
  const elapsed = Math.max(0, Math.floor((now - syncedAt) / 1000));
  const tick = (value, host) => host ? value : Math.max(0, value - elapsed);
  const seat = visit?.seat ?? 0;
  const guests = useMemo(() => (server?.guests || []).map(g => ({ ...g, photo: assetUrl(g.photo) })), [server?.guests]);
  const room = inside ? { region: visit.region, number: visit.number, count: guests.length + 1 } : entryRoom;
  const roomTheme = barOperations.roomThemes.find(item => item.region === room?.region && item.number === room?.number);
  const qaTheme=import.meta.env.VITE_QUICK_SEARCH_QA==='1'?server?.qaTheme:undefined;
  const assignedTheme=useMemo(()=>themeForBar(room),[room?.region,room?.number,visit?.id]);
  const barTheme = barThemes.find(theme => theme.id === (qaTheme||roomTheme?.theme)) ?? assignedTheme;
  const rooms = useMemo(() => {
    const grouped = Object.fromEntries(REGIONS.map(r => [r, []]));
    for (const r of server?.rooms || []) (grouped[r.region] ||= []).push({ number: r.number, count: r.count, hasReportedGuest: !!r.hasReportedGuest });
    for (const r of Object.keys(grouped)) { if (!grouped[r].length) grouped[r] = [{ number: 1, count: 0 }]; grouped[r].sort((a, b) => a.number - b.number); }
    return grouped;
  }, [server?.rooms]);
  const partners = useMemo(() => {
    const result = {};
    for (const [a, b] of Object.entries(server?.partners || {})) result[a === me ? 'me' : a] = b === me ? 'me' : b;
    return result;
  }, [server?.partners, me]);
  const activeFocus = partners.me;
  const magicEnabled=server?.tableMagicEnabled||config?.tableMagicReady;
  const magicClock=useRef({sample:null,offset:0});
  if(server?.clockSampleMs&&magicClock.current.sample!==server.clockSampleMs)magicClock.current={sample:server.clockSampleMs,offset:server.clockSampleMs-Date.now()};
  const magicNow=now+magicClock.current.offset;
  const magicRounds=(server?.tableMagics||(server?.tableMagic?[server.tableMagic]:[])).filter(r=>magicNow<r.expiresAt);
  const ownMagic=magicRounds.find(r=>r.players.includes(me));
  const magicRound=ownMagic||magicRounds.find(r=>r.id===magicWatchedId)||null;
  useEffect(()=>{if(sheet==='magic-info'&&!magicRounds.some(r=>r.id===magicInspectId))setSheet(null);},[magicInspectId,JSON.stringify(magicRounds.map(r=>r.id)),sheet]);
  useEffect(()=>{setMagicExpanded(!!magicRound && (magicRound.controller===me || magicRound.receiver===me || magicRound.sender===me));},[magicRound?.id,magicRound?.phase==='ready',me]);
  const magicParticipant=!!magicRound&&magicRound.phase!=='invited'&&magicRound.players.includes(me);
  function watchMagic(){
    if(!magicPrevious.current)magicPrevious.current={view:barView,facing,secretId:secret?.id};
    setMagicWatching(true);setMagicExpanded(true);
    if(!inSecret&&!magicUnavailable.current)setBarView('first');
    setMagicLookRequest(v=>v+1);
  }
  function restoreMagicView(){
    const previous=magicPrevious.current;magicPrevious.current=null;
    setMagicWatching(false);setMagicExpanded(false);
    if(previous&&previous.secretId===secret?.id){setBarView(normalizeBarView(previous.view));setFacing(previous.facing);}
  }
  useEffect(()=>{if(magicParticipant)watchMagic();},[magicRound?.id,magicParticipant]);
  useEffect(()=>{
    if(!magicWatching)return;
    if(!magicRound){restoreMagicView();return;}
    if(magicRound.phase==='revealed'&&magicRound.correct!==undefined){const timer=setTimeout(restoreMagicView,2200);return()=>clearTimeout(timer);}
  },[magicRound?.id,magicRound?.phase,magicRound?.correct,magicWatching]);
  const shellGames=server?.shellGames||[];
  const shellEnabled=server?.shellGamesEnabled||config?.shellGamesReady;
  const ownShellGame=shellGames.find(game=>game.players.includes(me));
  const shellBlocksMagic=shellGames.some(game=>game.phase!=='revealed'||!game.players.includes(me));
  const shellFirstLocked=['playing','rolling'].includes(ownShellGame?.phase)||ownShellGame?.kind==='dice'&&ownShellGame.phase==='revealed';
  const shellPreviousView=useRef(null);
  useEffect(()=>{
    if(shellFirstLocked){
      if(shellPreviousView.current===null)shellPreviousView.current={view:barView,facing,secretId:secret?.id};
      if(!inSecret)setBarView('first');setShellLookRequest(v=>v+1);
      return;
    }
    const restore=()=>{
      if(shellPreviousView.current!==null){const previous=shellPreviousView.current;shellPreviousView.current=null;if(previous.secretId===secret?.id){setBarView(previous.view);setFacing(previous.facing);}}
    };
    // Leave the result visible before returning to the original view.
    if(ownShellGame?.phase==='revealed'){const timer=setTimeout(restore,2200);return ()=>clearTimeout(timer);}
    restore();
  },[ownShellGame?.id,shellFirstLocked]);
  const inspectShell=id=>{if(shellGames.find(game=>game.id===id)?.players.includes(me)){setBarView('first');setShellLookRequest(v=>v+1);}else setShellDialog(id);};
  useEffect(()=>{if(shellDialog && !shellGames.some(game=>game.id===shellDialog))setShellDialog(null);},[shellDialog,activeFocus,server?.shellGames]);
  useEffect(()=>{if(sheet==='couple-games'&&(ownShellGame||magicRound))setSheet(null);},[ownShellGame?.id,magicRound?.id]);
  const previousPrivateContext=useRef(false);
  useEffect(()=>{
    const next=contextualBarSheet({sheet,previousPrivate:previousPrivateContext.current,inPrivate:inSecret,secretPhase:secret?.phase,paired:!!activeFocus,inside});
    previousPrivateContext.current=inSecret;
    if(next!==sheet)setSheet(next);
  },[sheet,secret?.id,secret?.phase,inSecret,activeFocus,inside]);
  const neighbors = guests.filter(g => adjacent(seat, g.seat));
  const soloPaused = inside && visit?.soloPaused === true;
  const canPlayWaitingGame = inside && !server?.safetyPaused && guests.length === 0;
  const waitingGameOpen = inside && !!visit?.id && gameVisitId === visit.id;
  const gameAvailability=tableGameAvailability({inside,paused:server?.safetyPaused,alone:guests.length===0,paired:!!activeFocus,cups:shellGames.length>0,ownCups:!!ownShellGame,magic:!!ownMagic,anyMagic:magicRounds.length>0,waiting:waitingGameOpen,transition:!!secretArrival||!!secret&&secret.phase!=='active'});
  useEffect(()=>{if(['magic-start','magic-info','shell-start','dice-start'].includes(sheet)&&(!inside||server?.safetyPaused||shellGames.length||waitingGameOpen||sceneMoving||secret&&secret.phase!=='active'))setSheet(null);},[inside,server?.safetyPaused,shellGames.length,waitingGameOpen,sceneMoving,secret?.phase,sheet]);
  useEffect(() => {
    if(previousWaitingGameOpen.current && !waitingGameOpen && screen==='bar' && inside){
      barStage.current?.focus({preventScroll:true});
      barStage.current?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});
    }
    if(waitingGameOpen&&!previousWaitingGameOpen.current)track('waiting_game_open');
    if(!waitingGameOpen&&previousWaitingGameOpen.current)track('waiting_game_close');
    previousWaitingGameOpen.current=waitingGameOpen;
  },[waitingGameOpen,screen,inside]);
  useEffect(() => {
    if (screen !== 'bar' || !inside) setGameVisitId(null);
  }, [screen, inside]);
  const unlimitedSeat = seat === 11 && !server?.seatNeutralClock;
  const seconds = visit ? (visitClock?.visitId === visit.id ? secondsOnVisitClock(visitClock, clockNow) : visit.seconds) : 0;
  const leftover = visit?.away && seconds > 0 ? visit : null;
  const voice = useVoice(screen === 'bar', setToast, seconds > 0 || unlimitedSeat);
  const pendingRequests = server?.requests || [];
  const activeGifts = pendingRequests.filter(request =>
    request.kind === 'drink-gift' && Date.parse(request.expires_at) > now);
  const incomingGift = activeGifts.find(request => request.receiver === me);
  const reviewedGift = activeGifts.find(request => request.id === giftToReview && request.receiver === me);
  const outgoingGift = activeGifts.find(request => request.sender === me);
  const giftSender = guests.find(guest => guest.id === reviewedGift?.sender);
  const giftDrink = DRINKS.find(drink => drink.id === reviewedGift?.gift_drink_id);
  const offeredDrink = giftDrink && { ...giftDrink, minutes:reviewedGift.gift_minutes ?? giftDrink.minutes };
  useEffect(() => {
    if (sheet === 'gift-receive' && !reviewedGift && !busy) {
      setSheet(null);
      setToast('한 잔 제안이 끝났어요.');
    }
  }, [sheet, reviewedGift?.id, busy]);
  const incomingRequest = pendingRequests.find(r => r.receiver === me && r.kind === 'swap');
  const incoming = incomingRequest ? { id: incomingRequest.id, guestId: incomingRequest.sender, expiresAt: Date.parse(incomingRequest.expires_at) } : null;
  useEffect(() => {
    if (!qaStart || !member || qaOpened.current) return;
    if (qaStart === 'incoming' && !incoming) return;
    if(qaStart==='secret-invite'&&!guests.length||qaStart==='magic-info'&&!server?.tableMagics?.length)return;
    qaOpened.current = true;
    if (qaStart === 'profile') {
      openProfileEditor();
      if (qaPhotoRetry) setPhotoRetryHint(PHOTO_RETRY_HINTS[qaPhotoRetry]);
    } else {if(qaStart==='secret-invite')setSelectedGuest(guests.find(p=>p.id==='pair-qa-b')||guests[0]);if(qaStart==='magic-info')setMagicInspectId(server.tableMagics[0].id);open(qaStart);}
  }, [qaStart, qaPhotoRetry, member, incoming?.id,guests,server?.tableMagics]);
  useEffect(() => {
    if (sheet === 'incoming' && !incoming) setSheet(null);
  }, [sheet, incoming?.id]);
  const incomingFocus = pendingRequests.find(r => r.receiver === me && r.kind === 'focus') || null;
  const outgoing = pendingRequests.find(r => r.sender === me && r.kind === 'swap') || null;
  const focusRequest = pendingRequests.find(r => r.sender === me && r.kind === 'focus') || null;
  const incomingSeconds = incoming ? Math.max(0, Math.ceil((incoming.expiresAt - now) / 1000)) : 0;
  const reportedIds = useMemo(() => new Set(server?.reportedIds || []), [server?.reportedIds]);
  useEffect(() => {
    reviewPrompt.current.observe({memberId:member?.id, visitId:visit?.id,
      active:screen === 'bar' && inside && !server?.safetyPaused,
      hasGuests:guests.some(person => !reportedIds.has(person.id)), visible:!document.hidden, at:now});
  }, [now, screen, inside, member?.id, visit?.id, guests, reportedIds, server?.safetyPaused]);
  useEffect(() => {
    if (!reviewPending) return;
    if (reviewPending !== member?.id || screen === 'bar' || quickSearchStarted) {setReviewPending(null); return;}
    if (screen !== 'lobby' || sheet || exitOpen || busy || server?.safetyPaused || document.hidden) return;
    const timer = setTimeout(() => {
      if (document.hidden) return;
      setReviewPending(null);
      void reviewPrompt.current.requestFor(reviewPending);
    }, 1200);
    return () => clearTimeout(timer);
  }, [reviewPending, member?.id, screen, sheet, exitOpen, busy, quickSearchStarted, server?.safetyPaused]);

  const wallet = { balance: member?.balance ?? 0, drinkId: visit?.drinkId ?? null, attendanceDate: server?.attendanceDate ?? null };
  const currentDrink = DRINKS.find(d => d.id === wallet.drinkId);
  const chosen = drinks.find(d => d.id === selection);
  const isWelcome = sheet === 'welcome';
  const price = inSecret?secretDrinkPrice(chosen):chosen.price;
  const menuFree=!inSecret&&(!!member?.subscribed||!!devSubscription||Date.parse(member?.couponExpiresAt)>Date.now());
  const previewKey = previewRoom ? `${previewRoom.region}:${previewRoom.number}` : null;
  const purchasedPreview = previews[previewKey];
  const previewOffer = previewRoom?.quickOfferId === quickOffer?.id ? quickOffer : null;
  const previewGuests = previewRoom?.quickOfferId
    ? (previewOffer ? [{...previewOffer.guest, photo:assetUrl(previewOffer.guest.photo)}] : null)
    : purchasedPreview?.guests;
  const dailySwapRewards = server?.swapRewardsToday ?? 0;
  const dailySwapRequests = server?.swapRequestsToday ?? 0;
  const seatRequestCounts = useMemo(() => Object.fromEntries((server?.requestedSeats || []).map(key => [key, 1])), [server?.requestedSeats]);
  const waitlist = server?.waitlist || [];
  const notifications = useMemo(() => (server?.notifications || []).map(n => ({ id: n.id, type: n.kind, title: n.title, body: n.body, unread: !n.read_at, inquiryId: n.data?.inquiryId, region: n.data?.region, number: n.data?.number })), [server?.notifications]);
  const inquiries = useMemo(() => (server?.inquiries || []).map(t => ({ id: t.id, type: t.category, message: t.message, answer: t.answer, createdAt: Date.parse(t.created_at) })), [server?.inquiries]);
  const ledger = useMemo(() => (server?.ledger || []).map(l => ({ id: l.id, label: l.label, amount: l.amount, date: Date.parse(l.created_at) })), [server?.ledger]);
  const ledgerCount = server?.ledgerCount ?? ledger.length;
  const accountPhotoVerified = !!(member?.photoChecked && member?.photo);
  const profileVerified = !!profile.photo && (accountPhotoVerified || profileCanSave({changed:true,consent:faceConsent,verified:draftVerified,proof:photoProof}));
  const screenedProfileReady = photoCheck === 'ok' || (accountPhotoVerified && !photoDraft);
  const canSaveProfile = SCREEN_PROFILE_PHOTO_ONLY ? screenedProfileReady : profileVerified;
  const nicknameError = validateNickname(profile.nickname || '');
  const paidSubscription = !!member?.subscribed || !!devSubscription;
  const couponActive = Date.parse(member?.couponExpiresAt) > Date.now();
  const subscription = paidSubscription || couponActive;
  const subscriptionCancelAt = member?.subscribed
    ? (member.subAutoRenew === false ? (member.subExpiresAt || null) : null)
    : (devSubscription?.cancelAt ? (devSubscription.expiresAt || null) : null);
  const firstPerson = barView === 'first';
  const facingLimit = firstPerson ? 180 : 90;
  const heardAngle = firstPerson ? facing : audioFacing;
  const {gains, pans, focusGains} = useMemo(() => {
    const gains = {}, pans = {}, focusGains = {};
    const volume = (voiceVolume / 100) ** 2;
    for (const guest of guests) {
      const spatial = barVoice({id:'me', seat}, guest, heardAngle, partners, mutedGuests, firstPerson);
      focusGains[guest.id] = spatial.gain;
      gains[guest.id] = soundOn && !reportedIds.has(guest.id) ? spatial.gain * volume : 0;
      pans[guest.id] = spatial.pan;
    }
    return {gains, pans, focusGains};
  }, [guests, soundOn, voiceVolume, reportedIds, mutedGuests, partners, seat, heardAngle, firstPerson]);
  const [relay, setRelay] = useState(null);
  useEffect(() => {
    if (!inside || !me || import.meta.env.VITE_QUICK_SEARCH_QA === '1') return;
    let canceled = false, timer;
    async function refresh() {
      try {
        const {result} = await call('voice-ice');
        if (canceled || !result?.iceServers?.length) return;
        setRelay({member:me, ...result});
        timer = setTimeout(refresh, Math.max(30_000,result.expiresAt-Date.now()-300_000));
      } catch (error) {
        if (!canceled && (error.status === 0 || error.status >= 500)) timer = setTimeout(refresh,30_000);
      }
    }
    refresh();
    return () => { canceled = true; clearTimeout(timer); };
  }, [inside, me]);
  const iceServers = relay && relay.member === me && relay.expiresAt > now ? relay.iceServers : (config?.iceServers?.length ? config.iceServers : DEFAULT_ICE);
  const sending = voice.mic && (seconds > 0 || unlimitedSeat) ? voice.stream : null;
  const micSending = !voice.interrupted && (sending?.getAudioTracks().some(track => track.enabled && !track.muted && track.readyState === 'live') ?? false);
  const localSpeaking = micSending && voice.level > .035;
  const latestHeartbeat = useRef(null);
  latestHeartbeat.current = {speaker, mic:micSending, facing:Math.round(facing), seat:visit?.seat, visitId:visit?.id};
  const voiceEnabled = import.meta.env.VITE_QUICK_SEARCH_QA !== '1' && (!config?.fullVoiceReady || recordingBlocked.current !== visit?.id) && screen === 'bar' && !!me && !!member?.photoChecked && !server?.safetyPaused && hasVoiceConsent;
  const pilotBuild = (import.meta.env.MODE === 'toss' || import.meta.env.VITE_TOSS_SFU_PILOT === '1') && insideToss();
  const pilotRoom = config?.tossSfuPilot;
  const inPilotRoom = pilotRoom && visit?.region === pilotRoom.region && visit?.number === pilotRoom.number;
  const useSfu = pilotBuild && !!visit && !voiceVersion &&
    (config?.tossSfuReady === true || (config?.tossSfuReady == null && !!inPilotRoom));
  const voicePeers = voicePeerIds(guests,partners,reportedIds);
  const prepareBarAudio = useCallback(() => {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    try {
      const context = barAudioContext.current || (barAudioContext.current = new AudioContext());
      if (context.state !== 'running') context.resume().catch(() => {});
      return context;
    } catch {
      return null;
    }
  }, []);
  const prepareCueAudio = useCallback(() => soundOn ? prepareBarAudio() : null, [soundOn, prepareBarAudio]);
  useEffect(() => () => {
    barAudioContext.current?.close().catch(() => {});
    barAudioContext.current = null;
  }, []);
  const meshVoice = useMesh({ enabled: voiceEnabled && !useSfu && (!pilotBuild || !!config), evidenceEnabled: !!config?.voiceEvidenceReady && hasVoiceConsent, recordingEnabled: !!config?.fullVoiceReady, selfId: me, peerIds: voicePeers, stream: sending, iceServers, gains, pans, prepareAudio:prepareBarAudio });
  const sfu = useSfuVoice({ enabled:voiceEnabled && useSfu && voicePeers.length>0, visitId:visit?.id, roomKey:inSecret?secret.id:visit?.id, partnerId:partners.me || null, stream:sending, peerIds:voicePeers, guests, seat, gains, pans, prepareAudio:prepareBarAudio });
  const mesh = {
    ...meshVoice,
    talking:useSfu ? sfu.talking : meshVoice.talking,
    resume:() => {
      if (pilotBuild) sfu.resume();
      if (!useSfu) meshVoice.resume();
    },
  };
  async function secretAction(data){const result=await run('secret-room',data);return result;}
  const secretOther=secret?(secret.sender===me?secret.receiver:secret.sender):null;
  const secretAudioReady=import.meta.env.VITE_QUICK_SEARCH_QA==='1'||(useSfu?sfu.connected:meshVoice.connected.includes(secretOther));
  useEffect(()=>{
    if(secret?.phase!=='connecting'||!secretAudioReady||secretReadySent.current===secret.id)return;
    secretReadySent.current=secret.id;
    const timer=setTimeout(()=>secretAction({op:'ready',id:secret.id}).catch(error=>{secretReadySent.current=null;fail(error);}),750);
    return()=>{clearTimeout(timer);secretReadySent.current=null;};
  },[secret?.id,secret?.phase,secretAudioReady]);
  useEffect(()=>{
    if(secret?.phase!=='active'||import.meta.env.VITE_QUICK_SEARCH_QA==='1')return;
    secretAction({op:'connection-state',id:secret.id,connected:secretAudioReady}).catch(()=>{});
  },[secret?.id,secret?.phase,secretAudioReady]);
  useFullVoiceRecording({
    enabled: !!config?.fullVoiceReady && hasVoiceConsent && screen === 'bar' &&
      recordingBlocked.current !== visit?.id && guests.some(person => gains[person.id] > 0),
    stream: mesh.recordingStream,
    visitId: visit?.id,
    onFailure: error => {
      recordingBlocked.current = visit?.id;
      voice.stop();
      setToast(error.message || '음성 보관을 완료하지 못했어요.');
      run('leave').catch(fail);
    },
  });

  const speakingGuest = mesh.talking.find(id => guests.some(g => g.id === id)) || null;
  const guest = guests.find(g => g.id === speakingGuest);

  useEffect(() => {
    if (!pendingSignals.length) return;
    const currentPeers = new Set(voicePeerIds(guests,partners,reportedIds));
    const sharedTable=magicRounds.some(r=>r.phase!=='invited');
    const visualPeers=new Set(reactionPeerIds(guests,partners,reportedIds,sharedTable));
    const signals=pendingSignals.filter(signal=>signal.data?.type==='reaction'?visualPeers.has(signal.sender):currentPeers.has(signal.sender));
    mesh.receive(signals.filter(signal => signal.data?.type !== 'reaction'));
    const next = {};
    for (const {id,sender,data} of signals) {
      if (data?.type === 'reaction' && BAR_REACTIONS.some(([emoji])=>emoji === data.emoji) &&
          Math.abs(Date.now()-data.sentAt) < 6000) next[sender] = {id,emoji:data.emoji,expiresAt:Date.now()+REACTION_MS};
    }
    if (Object.keys(next).length) setReactions(previous=>({...previous,...next}));
    setPendingSignals(previous=>previous.slice(pendingSignals.length));
  }, [pendingSignals, guests, partners, reportedIds, mesh.receive, JSON.stringify(magicRounds.map(r=>[r.id,r.phase]))]);

  useEffect(() => {
    setReactions({});
    setReactionMenu(false);
  }, [visit?.id, inside]);

  function sendReaction(emoji) {
    const sentAt=Date.now();
    setReactionMenu(false);
    reactionTrigger.current?.focus({preventScroll:true});
    setReactions(previous=>({...previous,[me]:{id:sentAt,emoji,expiresAt:sentAt+REACTION_MS}}));
    const signal={type:'reaction',emoji,sentAt};
    for (const targetId of reactionPeerIds(guests,partners,reportedIds,magicRounds.some(r=>r.phase!=='invited'))) {
      call('signal',{targetId,signal}).catch(()=>{});
    }
  }

  function renderReaction(id) {
    const reaction=reactions[id];
    return reaction && reaction.expiresAt>now
      ? <span key={reaction.id} className="bar-reaction" aria-hidden="true">{reaction.emoji}</span>
      : null;
  }

  function closeWaitingGame(restoreFocus = false) {
    setGameVisitId(null);
    if (restoreFocus) waitingGameTrigger.current?.focus({preventScroll:true});
  }

  const reactionPicker = <div className="bar-reaction-picker" onKeyDown={event => {
    if (event.key !== 'Escape' || !reactionMenu) return;
    event.stopPropagation();
    setReactionMenu(false);
    reactionTrigger.current?.focus({preventScroll:true});
  }}>
    {activeFocus&&(shellEnabled||magicEnabled)&&<button className="bar-stage-button" type="button" aria-label="커플 게임 선택" aria-haspopup="dialog" aria-expanded={sheet==='couple-games'} disabled={!!secret&&secret.phase!=='active'} onClick={()=>{setReactionMenu(false);open('couple-games');}}><ShellCups small/></button>}
    <button ref={waitingGameTrigger} type="button" className="bar-stage-button bar-waiting-trigger"
      aria-label="혼자 기다리기 게임" aria-haspopup="dialog" aria-expanded={sheet==='table-games'} aria-disabled={!gameAvailability.soloEnabled}
      onClick={()=>{if(!gameAvailability.soloEnabled){setToast(shellGames.length||ownMagic?'진행 중인 게임을 마친 뒤 이용해 주세요.':secret&&secret.phase!=='active'?'이동을 마친 뒤 이용해 주세요.':server?.safetyPaused?'안전 점검 중에는 이용할 수 없어요.':'혼자 있을 때 이용할 수 있어요.');return;}setReactionMenu(false);open('table-games');}}><Gamepad2 size={15} aria-hidden="true"/></button>
    <BarMusic volume={bgmLevel} onChange={value => {
      const level = value <= .02 ? 0 : value;
      setBgmLevel(level);
      try { localStorage.setItem(BGM_LEVEL_KEY, String(Math.round(level * 100))); } catch {}
    }} onOpen={() => { prepareCueAudio(); setReactionMenu(false); }}/>
    <button ref={reactionTrigger} className="bar-stage-button" type="button"
      aria-label="이모지 반응" aria-expanded={reactionMenu} aria-controls={reactionMenu ? 'bar-reaction-options' : undefined}
      onClick={() => setReactionMenu(value => !value)}><Smile size={15} aria-hidden="true"/></button>
    {reactionMenu && <div className="bar-reaction-options" id="bar-reaction-options" role="group" aria-label="반응 선택">
      {BAR_REACTIONS.map(([emoji,label])=><button key={emoji} type="button" aria-label={label} onClick={()=>sendReaction(emoji)}>{emoji}</button>)}
    </div>}
  </div>;

  stateHandler.current = (state, fresh, action) => {
    const fresher = state.signals?.filter(s => s.id > signalCursor.current) || [];
    if (fresher.length) {
      signalCursor.current = Math.max(...fresher.map(s => s.id));
      const ids = new Set((state.guests || []).map(g => g.id));
      setPendingSignals(previous=>[...previous,...fresher.filter(s=>ids.has(s.sender))]);
    }
    if (!fresh) return;
    if (entering.current && !(state.visit && !state.visit.away)) return;
    if (leaving.current && state.visit && !state.visit.away) { setScreen('lobby'); return; }
    const target = pendingMove.current;
    if (target != null && state.visit && state.visit.seat !== target) {
      state = { ...state, visit: { ...state.visit, seat: target } };
    }
    const before = previousState.current;
    const wanted = historyLimitRef.current;
    const incoming = state.ledger || [];
    const existing = before?.ledger || [];
    if (incoming.length < wanted && existing.length > incoming.length) {
      const seen = new Set(incoming.map(item => item.id));
      state = { ...state, ledger: [...incoming, ...existing.filter(item => !seen.has(item.id))].slice(0, wanted) };
    }
    if (state.visit && !state.visit.away && (state.visit.id !== before?.visit?.id || before?.visit?.away)) setBarView(!before && qaView ? qaView : 'third');
    const partnerBefore = before?.partners?.[state.member?.id];
    const partnerNow = state.partners?.[state.member?.id];
    if (partnerNow && partnerNow !== partnerBefore && state.visit && !state.visit.away) {
      const partnerSeat = state.guests?.find(person => person.id === partnerNow)?.seat;
      setFacing(partnerFacing(state.visit.seat, partnerSeat));
    }
    previousState.current = state;
    const receivedAt = performance.now();
    setVisitClock(previous => syncVisitClock(previous, state, receivedAt, action));
    setServer(state); setSyncedAt(Date.now()); setNow(Date.now());
    setScreen(current => {
      if (!['loading', 'onboarding', 'lobby', 'bar'].includes(current)) return current;
      if (leaving.current) return 'lobby';
      if (entering.current) return 'bar';
      const activeVisit = state.visit && !state.visit.away;
      const timedOut = activeVisit && state.visit.seconds === 0 && !state.visit.soloPaused &&
        !(state.visit.seat === 11 && !state.seatNeutralClock) && !state.safetyPaused;
      return activeVisit && (!timedOut || orderLock.current) ? 'bar' : 'lobby';
    });
    if (!before) return;
    if (before.visit && !before.visit.away && !state.visit && !leaving.current) { voice.stop(); setSpeaker(false); setSheet(null); setToast('이용시간이 끝나 바에서 나왔어요.'); }
    else if (before.visit?.away && !state.visit && !leaving.current) { setToast('남은 이용시간이 끝났어요.'); }
    const seen = new Set((before.notifications || []).map(n => n.id));
    const arrived = (state.notifications || []).filter(n => n.kind !== 'available' && !seen.has(n.id) && !n.read_at);
    if (arrived.length) { setToast(arrived[0].title); playCue('notification'); }
    const incomingBefore = new Set((before.requests || []).filter(r => r.receiver === state.member?.id).map(r => r.id));
    if ((state.requests || []).some(r => r.receiver === state.member?.id && !incomingBefore.has(r.id))) playCue('request');
    const sent = (before.requests || []).find(r => r.sender === state.member?.id && r.kind === 'swap');
    if (sent && !(state.requests || []).some(r => r.id === sent.id)) {
      if (state.declinedSwapIds?.includes(sent.id)) {
        setToast('요청이 거절돼 포인트는 그대로예요.');
        playCue('declined');
      } else if (inside && state.visit && !state.visit.away && state.visit.seat === sent.receiver_seat) {
        setToast('500P를 쓰고 자리를 바꿨어요.');
      } else if (inside && state.visit && !state.visit.away && Date.parse(sent.expires_at) <= Date.now()) {
        setToast('자리 양보 요청 시간이 끝났어요.');
      } else if (inside && state.visit && !state.visit.away) setToast('자리 양보 요청이 끝났어요.');
    }
    if (!partnerBefore && partnerNow) setToast('옆자리와 대화를 시작했어요.');
    if (partnerBefore && !partnerNow) setToast('전체 대화로 돌아왔어요.');
  };

  async function run(action, data, extra = {}, options = {}) {
    if(!hasSession()){requestLogin({kind:'action',action,data,extra});throw new Error('로그인 후 이용할 수 있어요.');}
    const id = ++sequence.current;
    let response;
    try{response=await call(action,data,{after:signalCursor.current,limit:historyLimitRef.current,...extra},options);}
    catch(error){const event=barActionEvent(action,data,false,inSecret);if(event)track(event);throw error;}
    const event=barActionEvent(action,data,true,inSecret);if(event)track(event);
    const fresh = id > appliedSequence.current;
    if (fresh) appliedSequence.current = id;
    if (response.state) stateHandler.current(response.state, fresh, action);
    return response.result;
  }
  function fail(e) {
    if (e?.status === 401) { clearSession(); setServer(null); setVisitClock(null); previousState.current = null; setScreen('lobby'); setSheet(null); setLoginIntent(null); }
    setToast(e?.message || '요청을 완료하지 못했어요.');
  }

  useEffect(() => {
    const mark = () => { if (insideToss()) document.documentElement.classList.add('in-toss'); };
    const apply = insets => {
      mark();
      if (!insideToss()) return;
      const top = Math.max(Number(insets?.top) || 0, 0);
      const chrome = top >= 80 ? top : Math.max(top, 44) + 48;
      document.documentElement.style.setProperty('--ait-chrome-top', `${chrome}px`);
    };
    mark();
    try { apply(SafeAreaInsets.get()); } catch {}
    let off = () => {};
    try { off = SafeAreaInsets.subscribe({ onEvent: apply }) || (() => {}); } catch {}
    return () => { try { off(); } catch {} };
  }, []);
  backHandler.current = () => {
    if (guestPhotoDialog.current?.open) {
      guestPhotoDialog.current.close();
      return;
    }
    return handleMiniappBack({
      dismissDialog: () => {
        if (showTimeWarning) { declineTimeWarning(); return true; }
        if (reactionMenu) { setReactionMenu(false); return true; }
        if (!sheet&&magicExpanded) { if(magicParticipant)setMagicExpanded(false);else restoreMagicView(); return true; }
        if (shellDialog) { setShellDialog(null); return true; }
        if (!sheet && lobbyGameDismiss.current) { lobbyGameDismiss.current(); return true; }
        if (!sheet && waitingGameOpen) { closeWaitingGame(); return true; }
        const dialog = document.querySelector('dialog[open]');
        if (!dialog) return false;
        dialog.close();
        return true;
      },
      sheet, closeSheet, screen, leaveBar: () => open(inSecret?'secret-leave':'leave'),
      exitOpen, cancelExit: () => {track('exit_cancel');setExitOpen(false);}, showExit: () => setExitOpen(true),
    });
  };
  useEffect(() => subscribeMiniappBack({
    window, graniteEvent, insideToss: insideToss(), onBack: () => backHandler.current(),
  }), []);
  useEffect(() => {
    if (!insideToss() || typeof NavigationBar?.setOptions !== 'function') return;
    NavigationBar.setOptions(navigationBarOptions(screen === 'bar')).catch(() => {});
  }, [screen === 'bar']);
  useEffect(() => { getConfig().then(setConfig).catch(() => setConfig({})); }, []);
  const refreshBarOperations = useCallback(async signal => {
    const settings = await getBarOperations(signal);
    if (!signal?.aborted && settings) setBarOperations({...BAR_OPERATIONS_DEFAULTS, ...settings});
  }, []);
  useEffect(() => {
    if (import.meta.env.VITE_QUICK_SEARCH_QA === '1' || !['lobby','bar'].includes(screen)) return;
    const controller = new AbortController();
    refreshBarOperations(controller.signal).catch(() => {});
    return () => controller.abort();
  }, [screen, room?.region, room?.number, refreshBarOperations]);
  useEffect(() => {
    if(screen==='bar' && !hasVoiceConsent) { setPendingEntry(null);setSheetState('voice-consent'); }
  },[screen,hasVoiceConsent]);
  useEffect(() => {
    if (screen !== 'loading') return;
    run('state').then(() => restorePendingOrders()).catch(e => { if (e.status === 401) fail(e); else { setToast(e.message); setScreen('onboarding'); } });
  }, []);
  useEffect(() => {
    if (!hasSession() || !member || !['lobby', 'bar'].includes(screen)) return undefined;
    let stopped = false; let timer;
    const loop = async () => {
      if (stopped) return;
      if (!document.hidden && !polling.current && !entering.current && !leaving.current) {
        polling.current = true;
        try { await run(screen === 'bar' ? 'heartbeat' : 'state', screen === 'bar' ? latestHeartbeat.current : undefined); } catch (e) { if (e.status === 401) fail(e); }
        polling.current = false;
      }
      timer = setTimeout(loop, screen === 'bar' ? 1000 : 6000);
    };
    timer = setTimeout(loop, screen === 'bar' ? 400 : 6000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [screen, speaker, micSending, visit?.id, visit?.seat,member?.id]);
  useEffect(() => { if (hasSession() && ['lobby', 'bar'].includes(screen)) run('state').catch(() => {}); }, [historyLimit]);

  const faceModel = useRef(null);
  const faceModelLoading = useRef(null);
  async function loadFaceModel() {
    if (faceModel.current) return faceModel.current;
    if (!faceModelLoading.current) faceModelLoading.current = (async () => {
      await import('@tensorflow/tfjs');
      const blazeface = await import('@tensorflow-models/blazeface');
      const model = await blazeface.load({scoreThreshold:0.75,maxFaces:3,modelUrl:'/face-screening-v1/model.json'});
      const warmup = document.createElement('canvas');warmup.width=128;warmup.height=128;
      await model.estimateFaces(warmup,false);
      return model;
    })().catch(error => { faceModelLoading.current = null; throw error; });
    faceModel.current = await faceModelLoading.current;
    return faceModel.current;
  }
  useEffect(() => {
    if (!SCREEN_PROFILE_PHOTO_ONLY && sheet === 'verify-profile') loadFaceModel().catch(() => {});
    if (sheet === 'profile' || (!SCREEN_PROFILE_PHOTO_ONLY && sheet === 'verify-profile')) call('photo-prepare').catch(() => {});
  }, [sheet]);

  const playCue = useCallback((kind, speed = 1) => {
    const context = prepareCueAudio();
    if (!context) return;
    if (kind === 'step' || kind === 'sit') {
      if (context.state !== 'running') return;
      const sitting = kind === 'sit';
      const length = (sitting ? .17 : .09) / speed;
      const start = context.currentTime;
      const noise = context.createBuffer(1, Math.ceil(context.sampleRate * length), context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      const surface = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      const impact = context.createOscillator();
      surface.buffer = noise;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(sitting ? 440 : 1050, start);
      impact.frequency.setValueAtTime(sitting ? 126 : 148, start);
      impact.frequency.exponentialRampToValueAtTime(sitting ? 52 : 75, start + length);
      gain.gain.setValueAtTime(sitting ? .10 : .055, start);
      gain.gain.exponentialRampToValueAtTime(.0001, start + length);
      surface.connect(filter); filter.connect(gain); impact.connect(gain); gain.connect(context.destination);
      surface.start(start); impact.start(start); impact.stop(start + length);
      return;
    }
    const declined = kind === 'declined';
    const arrival = kind === 'arrival';
    const tones = arrival ? [659.25, 880] : declined ? [440, 392] : kind === 'request' ? [392, 523] : [523, 659, 784];
    tones.forEach((frequency, index) => {
      const start = context.currentTime + index * (arrival ? .11 : declined ? .07 : .09);
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine'; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(arrival ? (index === 0 ? .056 : .035) : declined ? .028 : .08, start + .015);
      gain.gain.exponentialRampToValueAtTime(.0001, start + (arrival ? .26 : .16));
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(start); oscillator.stop(start + (arrival ? .28 : .18));
    });
  }, [prepareCueAudio]);

  const {start:startAmbience,pause:pauseAmbience} = useBarAmbience({ level:bgmLevel, tracks:barOperations.tracks,theme:inSecret?'secret':barTheme.id,
    active:screen === 'bar' && inside, soundOn:soundOn && bgmLevel > 0, prepareAudio:prepareCueAudio,
  });
  const observedGuests = useRef(null);
  useEffect(() => {
    if (screen !== 'bar' || !inside) { observedGuests.current = null; return; }
    const ids = new Set(guests.filter(person => !reportedIds.has(person.id)).map(person => person.id));
    const previous = observedGuests.current;
    observedGuests.current = {visitId:visit.id,ids};
    if (!document.hidden && previous?.visitId === visit.id && [...ids].some(id => !previous.ids.has(id))) playCue('arrival');
  }, [screen, inside, visit?.id, guests, reportedIds, playCue]);

  useEffect(() => {
    const timer = setTimeout(() => setAudioFacing(facing), 150);
    return () => clearTimeout(timer);
  }, [facing]);
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [screen]);
  useEffect(() => {
    let id = 0;
    const pulse = () => { setNow(Date.now()); id = window.setTimeout(pulse, 1000); };
    pulse();
    return () => clearTimeout(id);
  }, []);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 3500); return () => clearTimeout(timer); }, [toast]);
  const clockDeadline = visitClock?.deadline;
  useEffect(() => {
    if (!Number.isFinite(clockDeadline)) return;
    let timer;
    const pulse = () => {
      clearTimeout(timer);
      const now = performance.now();
      setClockNow(now);
      const delay = nextVisitTick(clockDeadline, now);
      if (delay !== null && !document.hidden) timer = setTimeout(pulse, Math.ceil(delay));
    };
    pulse();
    document.addEventListener('visibilitychange', pulse);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', pulse); };
  }, [clockDeadline]);
  useEffect(() => {
    if (screen !== 'bar') return;
    const scroller = document.querySelector('.app');
    if (!scroller) return;
    scroller.style.overflow = '';
    scroller.scrollTop = 0;
  }, [screen]);
  useEffect(() => {
    if (sheet !== 'shop' || !focusSubscription) return;
    const timer = setTimeout(() => {
      subscriptionSection.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setFocusSubscription(false);
    }, 80);
    return () => clearTimeout(timer);
  }, [sheet, focusSubscription]);
  useEffect(() => {
    const stopPreview = () => {
      cancelAnimationFrame(cameraDraw.current);
      cameraDraw.current = 0;
      cameraStream.current?.getTracks().forEach(track => track.stop());
      cameraStream.current = null;
      const video = cameraVideo.current;
      if (video) { video.srcObject = null; video.removeAttribute('src'); }
    };
    if (SCREEN_PROFILE_PHOTO_ONLY || sheet !== 'verify-profile') {
      stopPreview();
      const context = cameraCanvas.current?.getContext('2d');
      if (context && cameraCanvas.current) context.clearRect(0, 0, cameraCanvas.current.width, cameraCanvas.current.height);
      const view = cameraView.current?.getContext('2d');
      if (view && cameraView.current) view.clearRect(0, 0, cameraView.current.width, cameraView.current.height);
      return;
    }
    let cancelled = false;
    verificationFailures.current = 0;
    setPhotoRetryHint('');
    setVerificationState('starting');
    setVerificationGuide({stage:'prepare',progress:0});
    setVerificationStartedAt(Date.now());
    setVerificationMessage('카메라를 준비하고 있어요.');
    if (!navigator.mediaDevices?.getUserMedia) {
      setVerificationState('unavailable');
      setVerificationMessage('카메라를 지원하는 기기에서 확인해 주세요.');
      return undefined;
    }
    const paintPreview = () => {
      if (cancelled) return;
      const video = cameraVideo.current;
      const view = cameraView.current;
      if (video && view && video.readyState >= 2 && video.videoWidth) {
        if (view.width !== video.videoWidth || view.height !== video.videoHeight) {
          view.width = video.videoWidth;
          view.height = video.videoHeight;
        }
        view.getContext('2d')?.drawImage(video, 0, 0, view.width, view.height);
      }
      cameraDraw.current = requestAnimationFrame(paintPreview);
    };
    const prepareVideo = video => {
      if (!video) return;
      video.muted = true;
      video.defaultMuted = true;
      video.autoplay = true;
      video.controls = false;
      video.playsInline = true;
      video.disablePictureInPicture = true;
      video.setAttribute('muted', '');
      video.setAttribute('autoplay', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', 'true');
      video.setAttribute('disablepictureinpicture', '');
      video.setAttribute('controlslist', 'nodownload nofullscreen noremoteplayback');
      video.removeAttribute('controls');
    };
    const attachStream = stream => {
      if (cancelled) { stream.getTracks().forEach(track => track.stop()); return; }
      cameraStream.current?.getTracks().forEach(track => track.stop());
      cameraStream.current = stream;
      stream.getVideoTracks().forEach(track => {
        track.onended = () => { if (!cancelled) startCamera(); };
      });
      const video = cameraVideo.current;
      prepareVideo(video);
      if (video) {
        video.srcObject = stream;
        const playInline = () => {
          const run = video.play();
          if (run?.catch) run.catch(() => {});
          if (video.webkitDisplayingFullscreen) video.webkitExitFullScreen?.();
        };
        video.onloadedmetadata = playInline;
        playInline();
        video.addEventListener('webkitbeginfullscreen', event => {
          event.preventDefault();
          video.webkitExitFullScreen?.();
        });
      }
      cancelAnimationFrame(cameraDraw.current);
      cameraDraw.current = requestAnimationFrame(paintPreview);
      loadFaceModel().then(() => {
        if (!cancelled) { setVerificationState('ready'); setVerificationGuide({stage:'ready',progress:0}); setVerificationMessage('얼굴을 원 안에 맞춰 주세요.'); }
      }).catch(() => {
        if (!cancelled) { setVerificationState('unavailable'); setVerificationMessage('준비하지 못했어요. 다시 열어 주세요.'); }
      });
    };
    const startCamera = () => navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 }, resizeMode: { ideal: 'none' } },
      audio: false,
    }).then(attachStream).catch(() => {
      if (!cancelled) {
        setVerificationState('unavailable');
        setVerificationMessage('카메라 권한을 허용해 주세요.');
      }
    });
    startCamera();
    return () => { cancelled = true; verificationAttempt.current++; verificationController.current?.abort(); captureLock.current=false; stopPreview(); };
  }, [sheet]);
  const timeWarningKey = inSecret ? `secret:${secret.id}` : visit?.id;
  const warningClockActive = !secret || secret.phase === 'invited' || secret.phase === 'active';
  const showTimeWarning = timeWarningOpen === timeWarningKey && warningClockActive && screen === 'bar' && !soloPaused &&
    !unlimitedSeat && !server?.safetyPaused && seconds > 0;
  const canShowViewGuide = screen === 'bar' && inside && !!config && !sheet && hasVoiceConsent &&
    !showTimeWarning && !exitOpen && !server?.safetyPaused;
  const showViewGuide = canShowViewGuide && !!me && viewGuideMember === me;
  function dismissViewGuide() {
    setViewGuideMember(null);
    viewTrigger.current?.focus({preventScroll:true});
  }
  useEffect(() => {
    if (screen !== 'bar' || !inside) {
      setViewGuideMember(null);
      return;
    }
    if (!canShowViewGuide || !me || seenViewGuide.current.has(me)) return;
    const key = `honsulbar:bar-view-guide:v1:${me}`;
    const qa = import.meta.env.VITE_QUICK_SEARCH_QA === '1';
    if (qa ? !qaViewGuide : storageFlag(key)) return;
    seenViewGuide.current.add(me);
    if (!qa) setStorageFlag(key, true);
    setViewGuideMember(me);
  }, [screen, inside, canShowViewGuide, me, qaViewGuide]);
  useEffect(() => {
    if (screen !== 'bar' || !inside || !warningClockActive || soloPaused || unlimitedSeat || server?.safetyPaused ||
        seconds < 1 || seconds > 60 || warnedVisit.current === timeWarningKey) return;
    warnedVisit.current = timeWarningKey;
    if (sheet !== 'menu') setTimeWarningOpen(timeWarningKey);
  }, [screen, inside, warningClockActive, soloPaused, unlimitedSeat, server?.safetyPaused, seconds, timeWarningKey, sheet]);
  useEffect(() => {
    if (!inside || visit.seconds !== 0 || unlimitedSeat || soloPaused || server?.safetyPaused ||
        busy || orderLock.current || leaving.current) return;
    leave({ expired: true });
  }, [inside, visit?.seconds, unlimitedSeat, soloPaused, server?.safetyPaused, busy]);
  useEffect(() => {
    if (!inside) {
      warnedVisit.current = null;
      setTimeWarningOpen(false);
    }
  }, [inside]);

  useEffect(() => {
    const ids = guests.filter(g => reportedIds.has(g.id)).map(g => g.id);
    if (!ids.length) return;
    setMutedGuests(v => ids.some(id => !v.includes(id)) ? [...new Set([...v, ...ids])] : v);
  }, [guests, reportedIds]);

  function formatHistoryDate(timestamp) { return new Intl.DateTimeFormat('ko-KR',{month:'numeric',day:'numeric'}).format(new Date(timestamp)); }
  async function restorePendingOrders() {
    if (!insideToss() || typeof IAP?.getPendingOrders !== 'function') return;
    try {
      const { orders = [] } = await IAP.getPendingOrders() || {};
      for (const order of orders) {
        try { await run('purchase', undefined, { orderId: order.orderId }); await IAP.completeProductGrant({ params: { orderId: order.orderId } }); } catch {}
      }
    } catch {}
  }
  async function createAccountTransfer(){
    if(busy)return;setBusy(true);setAccountTransfer(null);
    try {
      const state=await login(config||await getConfig());
      appliedSequence.current=++sequence.current;stateHandler.current(state,true);
      const {result}=await call('account-transfer-create');
      setAccountTransfer(result);open('account-transfer');
    }catch(error){setToast(error.message);}finally{setBusy(false);}
  }
  async function copyAccountTransfer(){
    try {await navigator.clipboard.writeText(accountTransfer.code);setToast('연결 코드를 복사했어요.');}
    catch {setToast('연결 코드를 길게 눌러 복사해 주세요.');}
  }
  async function completeLogin() {
    if(busy)return;track('login_start');setBusy(true);setError('');
    try{
      const state=await login(config||(insideToss()?{}:await getConfig()),connectAndroid?transferCode.trim():undefined);
      appliedSequence.current=++sequence.current;stateHandler.current(state,true);
      setSheet(null);restorePendingOrders();
    }catch(e){track('login_error');const message=e.message||'로그인하지 못했어요. 다시 시도해 주세요.';if(insideToss()||!import.meta.env.DEV)setToast(message);else setError(message);}
    finally{setBusy(false);}
  }
  useEffect(()=>{
    if(!member||!loginIntent||busy)return;
    const intent=loginIntent;setLoginIntent(null);
    if(intent.kind==='entry')proceedEntry(intent.target,intent.options);
    else if(intent.kind==='search')startQuickSearch();
    else if(intent.kind==='profile')openProfileEditor();
    else if(intent.kind==='preview')requestPreview(intent.target);
    else if(intent.kind==='waitlist')requestWaitlist(intent.target);
    else if(intent.kind==='alerts')setWaitlistAlertEnabled(intent.on);
    else if(intent.kind==='action')run(intent.action,intent.data,intent.extra).then(()=>{if(intent.action==='coupon-claim'){open('shop');setToast('쿠폰을 등록했어요.');}}).catch(fail);
    else if(intent.kind==='sheet')open(intent.sheet);
  },[member?.id,loginIntent,busy]);
  async function submitInquiry() {
    if (busy) return;
    setBusy(true);
    try {
      await run('ticket', { kind: inquiryType === '서비스 신고' ? 'report' : 'inquiry', category: inquiryType, message: inquiryMessage.trim() });
      setSheet(null); setInquiryMessage(''); setToast(inquiryType==='건의'?'건의를 접수했어요.':'문의 접수했고 답 오면 알려드릴게요.');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function submitReport() {
    if (busy || !selectedGuest) return;
    setBusy(true);
    try {
      await run('ticket', { kind: 'report', category: reportReason, message: reportMessage.trim() || reportReason, targetId: selectedGuest.id, ...(config?.fullVoiceReady && attachVoice ? {includeRecording:true} : attachVoice && reportAudio ? {audioEvidence:reportAudio} : {}) });
      setReportAudio(null);
      if (activeFocus === selectedGuest.id) endFocus();
      setMutedGuests(v => [...new Set([...v, selectedGuest.id])]);
      setSheet(null); setToast('접수했어요. 상대와 다시 연결되지 않아요.'); setReportReason(''); setReportMessage('');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function submitRegion() {
    const requested = (showCustomRegion ? customRegion : requestedRegion).trim();
    if (!requested) return;
    try {
      await run('region', { region: requested });
      setRequestedRegion(''); setCustomRegion(''); setShowCustomRegion(false); setSheet(null); setToast(`${requested} 추가 요청을 접수했어요.`);
    } catch (e) { setError(e.message); }
  }
  function openNotifications() {
    open('notifications');
    if (notifications.some(item => item.unread)) run('read').catch(() => {});
  }
  function openNotification(item) {
    if (item.type === 'inquiry') { setSelectedInquiry(inquiries.find(entry => entry.id === item.inquiryId) || null); open('inquiry-detail'); return; }
    if (item.region) {
      const target = rooms[item.region]?.find(room => room.number === item.number);
      if (target && !target.hasReportedGuest) {
        setQuickOffer(null);
        setRegion(item.region);
        setNotifiedRoom({ region: item.region, number: item.number });
        setQuickSearchStarted(Date.now());
      }
    }
    setSheet(null);
  }
  function resetConversation() { setFacing(0); setAudioFacing(0); }
  async function requestFocus(target) {
    if (!target || !adjacent(seat, target.seat) || partners[target.id] || mutedGuests.includes(target.id) || seconds === 0 || focusRequest || activeFocus) return;
    try { await run('request', { targetId: target.id, kind: 'focus' }); setSheet(null); setToast('옆자리와 대화를 요청했어요.'); }
    catch (e) { setError(e.message); }
  }
  function cancelFocus() { if (focusRequest) run('cancel', { id: focusRequest.id }).catch(fail); }
  function endFocus() { run('focus-end').catch(fail); }
  async function respondFocus(accept) {
    if (!incomingFocus) return;
    try { await run('respond', { id: incomingFocus.id, accept }); if (!accept) setToast('대화 요청을 거절했어요.'); }
    catch (e) { setToast(e.message); }
  }
  async function sendWave(target) {
    try { await run('request', { targetId: target.id, kind: 'wave' }); setWaveSent(v => [...v, target.id]); setToast('인사를 남겼어요.'); }
    catch (e) { setError(e.message); }
  }
  function pushTemplate() {
    return config?.pushAvailableTemplate || 'honsulbar-seat-open';
  }
  function agreementType(result) {
    return result?.type || result?.agreementResult || result;
  }
  function rememberPushAgreed() {
    setPushAgreed(true);
    setStorageFlag(PUSH_AGREED_KEY, true);
  }
  function rememberWaitlistAlerts(on) {
    setWaitlistAlerts(on);
    setStorageFlag(WAITLIST_ALERT_KEY, on);
  }
  function askPushAgreement() {
    return new Promise(resolve => {
      if (!insideToss()) { resolve('agreed'); return; }
      let settled = false;
      let cleanup = () => {};
      const done = value => { if (settled) return; settled = true; cleanup(); resolve(value); };
      const timer = setTimeout(() => done('skipped'), 20000);
      try {
        cleanup = requestPushAgreement(pushTemplate(), {
          onEvent: result => {
            clearTimeout(timer);
            const type = agreementType(result);
            done(type === 'newAgreement' || type === 'alreadyAgreed' ? 'agreed' : type === 'agreementRejected' ? 'rejected' : 'skipped');
          },
          onError: () => { clearTimeout(timer); done('skipped'); },
        });
      } catch { clearTimeout(timer); done('skipped'); }
    });
  }
  async function ensureWaitlistConsent() {
    if (pushAgreed) return 'agreed';
    const consent = await askPushAgreement();
    if (consent === 'agreed') rememberPushAgreed();
    return consent;
  }
  async function requestWaitlist(target) {
    if(!member){requestLogin({kind:'waitlist',target});return;}
    if (waitlistAction.current) return;
    const targetRegion = target.region || region;
    const current = rooms[targetRegion]?.find(room => room.number === target.number);
    if (!current || current.hasReportedGuest || current.count < CAPACITY) return;
    const data = { region: targetRegion, number: target.number };
    const subscribed = waitlist.includes(`${targetRegion}:${target.number}`);
    waitlistAction.current = true;
    try {
      if (subscribed) {
        await run('waitlist-off', data);
        setToast('빈자리 알림을 껐어요.');
      } else {
        if (await ensureWaitlistConsent() !== 'agreed') {
          setToast('알림에 동의해야 빈자리를 알려드려요.');
          return;
        }
        await run('waitlist', data);
        rememberWaitlistAlerts(true);
        setToast('빈자리가 생기면 알려드릴게요.');
      }
    } catch (e) { setToast(e.message); }
    finally { waitlistAction.current = false; }
  }
  async function setWaitlistAlertEnabled(on) {
    if(!member){requestLogin({kind:'alerts',on});return;}
    if (waitlistAction.current) return;
    waitlistAction.current = true;
    try {
      if (on && await ensureWaitlistConsent() !== 'agreed') {
        setToast('알림에 동의해야 빈자리를 알려드려요.');
        return;
      }
      if (!on) await run('waitlist-off');
      rememberWaitlistAlerts(on);
      setToast(on ? '빈자리 알림을 켰어요.' : '빈자리 알림을 껐어요.');
    } catch (e) { setToast(e.message); }
    finally { waitlistAction.current = false; }
  }
  function waitlistLabel(target) {
    return waitlist.includes(`${target.region || region}:${target.number}`) ? '알림 신청됨' : '빈자리 알림 받기';
  }
  async function attendance() {
    if(!member){requestLogin({kind:'sheet',sheet:'shop'});return;}
    if (wallet.attendanceDate === today || adInProgress) return;
    setAdInProgress(true);
    let claim;
    try { claim = await run('ad-start'); } catch (e) { setAdInProgress(false); setToast(e.message); return; }
    let finished = false;
    const finish = async () => {
      if (finished) return; finished = true;
      try { await run('ad-claim', { id: claim.id }); setSheet('shop'); setToast('출석 포인트 1,000P를 받았어요.'); }
      catch (e) { setToast(e.message); }
      finally { setAdInProgress(false); }
    };
    const stop = message => { if (finished) return; finished = true; setAdInProgress(false); setToast(message); };
    const adGroupId = config?.adGroupId;
    if (adGroupId && loadFullScreenAd.isSupported?.() && showFullScreenAd.isSupported?.()) {
      setToast('광고를 불러오고 있어요.');
      let rewarded = false;
      loadFullScreenAd({
        options: { adGroupId },
        onEvent: event => {
          if (event.type !== 'loaded') return;
          showFullScreenAd({
            options: { adGroupId },
            onEvent: shown => {
              if (shown.type === 'userEarnedReward') { rewarded = true; finish(); }
              else if (shown.type === 'dismissed' && !rewarded) stop('광고를 끝까지 봐야 포인트를 받아요.');
              else if (shown.type === 'failedToShow') stop('광고를 불러오지 못했어요.');
            },
            onError: () => stop('광고를 불러오지 못했어요.'),
          });
        },
        onError: () => stop('광고를 불러오지 못했어요.'),
      });
    } else if (config?.devLogin) {
      setToast('테스트라 6초 뒤 출석 포인트가 들어와요.');
      setTimeout(finish, 6000);
    } else stop('광고를 준비하고 있어요.');
  }
  async function catalogSku(preferred, { points, subscription } = {}) {
    if (!preferred) return preferred;
    if (typeof IAP?.getProductItemList !== 'function') return preferred;
    try {
      const { products = [] } = await IAP.getProductItemList() || {};
      const exact = products.find(item => item.sku === preferred || item.productId === preferred);
      if (exact?.sku) return exact.sku;
      if (subscription) {
        const sub = products.find(item => item.type === 'SUBSCRIPTION' || String(item.sku || '').startsWith('sub.'));
        if (sub?.sku) return sub.sku;
      }
      if (points) {
        const digits = String(points);
        const won = String(POINT_PACKS.find(pack => pack.points === points)?.won || '');
        const named = products.find(item => {
          const name = String(item.displayName || '').replace(/[^\d]/g, '');
          const amount = String(item.displayAmount || '').replace(/[^\d]/g, '');
          return name === digits || (won && amount === won);
        });
        if (named?.sku) return named.sku;
      }
      return preferred;
    } catch { return preferred; }
  }
  function canceledPurchase(err) {
    const code = String(err?.code || '');
    const message = String(err?.message || err || '');
    return code === 'USER_CANCELED' || /cancel|canceled|CANCELED|USER_DECLINED|취소/i.test(message);
  }
  async function buyPoints() {
    if (server?.safetyPaused) { setToast('안전 점검 중에는 새 결제를 진행할 수 없어요.'); return; }
    const preferred = IAP_PACK_SKU[shopPack.points] || Object.entries(config?.products || {}).find(([, item]) => item.points === shopPack.points)?.[0];
    if (!preferred || !insideToss() || typeof IAP?.createOneTimePurchaseOrder !== 'function') { setToast('결제 상품을 준비하고 있어요.'); return; }
    if (busy) return;
    setBusy(true);
    setSheet(null);
    let cleanup;
    const done = () => { try { cleanup?.(); } catch {} setBusy(false); };
    try {
      await new Promise(resolve => setTimeout(resolve, 80));
      const sku = await catalogSku(preferred, { points: shopPack.points });
      cleanup = IAP.createOneTimePurchaseOrder({
        options: {
          sku,
          processProductGrant: async ({ orderId }) => { try { await run('purchase', undefined, { orderId }); return true; } catch { return false; } },
        },
        onEvent: event => {
          if (event.type === 'success' || event.type === 'purchased') {
            done();
            setSheet('shop');
            setToast(`${shopPack.points.toLocaleString()}P를 충전했어요.`);
          }
        },
        onError: err => { done(); if (!canceledPurchase(err)) setToast('결제를 시작하지 못했어요. 잠시 후 다시 시도해 주세요.'); },
      });
    } catch { done(); setToast('결제를 시작하지 못했어요.'); }
  }
  function requestPreview(target) {
    if(!member){requestLogin({kind:'preview',target});return;}
    if(member.contactPhoneRequired){clearSession();setServer(null);previousState.current=null;setScreen('lobby');requestLogin({kind:'preview',target});return;}
    if (target.quickOfferId) { setPreviewRoom(target); open('preview'); return; }
    if (rooms[target.region || region]?.find(r => r.number === target.number)?.hasReportedGuest) { setToast('이용자 보호를 위해 현재 이용할 수 없는 바예요.'); return; }
    const current = rooms[target.region || region]?.find(room => room.number === target.number) || target;
    if (!(current.count > 0)) return;
    setPreviewRoom({ ...target, region: target.region || region }); previewLock.current = false; open('preview');
  }
  async function buyPreview() {
    if (previewLock.current || previews[previewKey]) return;
    const current = rooms[previewRoom.region].find(r => r.number === previewRoom.number);
    if (!current?.count) { setError('손님이 없어 포인트를 사용하지 않았어요.'); return; }
    if (!subscription && wallet.balance < 500) { setError('500P가 필요해요. 자리 양보로 모아보세요.'); return; }
    previewLock.current = true;
    try {
      const list = await run('preview', { region: previewRoom.region, number: previewRoom.number });
      setPreviews(v => ({ ...v, [previewKey]: { guests: (list || []).map(g => ({ ...g, photo: assetUrl(g.photo) })), at: Date.now() } }));
      if (!subscription) setToast('500P로 손님을 확인해요.');
    } catch (e) { setError(e.message); }
    finally { previewLock.current = false; }
  }
  async function respondSwap(accept, autoDecline = false) {
    if (!incoming || busy) return;
    setBusy(true);
    prepareCueAudio();
    try {
      const result = await run('respond', { id: incoming.id, accept, ...(autoDecline ? { autoDecline:true } : {}) });
      setSheet(null);
      setToast(accept ? '자리를 양보하고 500P를 받았어요' : result?.autoDeclined ? '이 자리에 있는 동안 자동으로 거절해요.' : '요청을 거절했어요.');
      if (!accept) playCue('declined');
    } catch (e) { setSheet(null); fail(e); }
    finally { setBusy(false); }
  }
  async function sendSeatRequest() {
    if (outgoing || !selectedGuest || wallet.balance < 500) return;
    if (dailySwapRequests >= DAILY_SWAP_REQUEST_LIMIT) { setToast('오늘은 자리 양보 요청을 더 보낼 수 없어요.'); return; }
    if (seatRequestCounts[`${selectedGuest.id}:${selectedGuest.seat}`]) { setToast('같은 자리에는 한 번만 부탁할 수 있어요.'); return; }
    prepareCueAudio();
    try {
      const result = await run('request', { targetId: selectedGuest.id, kind: 'swap' });
      setSheet(null);
      setToast(result?.autoDeclined ? '요청이 거절돼 포인트는 그대로예요.' : '부탁했고 수락 시 500P가 사용돼요.');
      if (result?.autoDeclined) playCue('declined');
    }
    catch (e) { setError(e.message); }
  }
  async function sendDrinkGift() {
    if (busy || !selectedGuest || !chosen || outgoingGift || wallet.balance < chosen.price) return;
    setBusy(true);
    setError('');
    try {
      await run('request', { kind:'drink-gift', targetId:selectedGuest.id, drinkId:chosen.id, expectedMinutes:chosen.minutes });
      setSheet(null);
      setToast('한 잔 제안을 보냈어요.');
    } catch (error) {
      if (error.message === DRINK_TIME_CHANGED) await refreshBarOperations().catch(() => {});
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function respondToDrinkGift(accept) {
    if (busy || !reviewedGift || !offeredDrink) return;
    setBusy(true);
    setError('');
    try {
      await run('respond', { id:reviewedGift.id, accept });
      if (accept) {
        warnedVisit.current = null;
        setTimeWarningOpen(false);
      }
      setSheet(null);
      setToast(accept ? `${offeredDrink.name} 한 잔 받았어요. +${offeredDrink.minutes}분` : '한 잔 제안을 거절했어요.');
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function cancelOutgoing() { if (outgoing) run('cancel', { id: outgoing.id }).then(() => setToast('요청을 취소했어요.')).catch(fail); }
  async function openProfileEditor(source = member) {
    if(!member){requestLogin({kind:'profile'});return;}
    const requestId = ++photoInspect.current;
    setPhotoRetryHint('');
    setPhotoSelectionError('');
    setProfile({ nickname: source?.photo ? source.nickname : (source?.nickname && source.nickname !== '느긋한 구름' ? source.nickname : randomNickname()), gender: source?.gender || null, photo: assetUrl(source?.photo) || null });
    setPhotoDraft(null); setDraftVerified(false); setPhotoProof(null); changeFaceConsent(false); setPhotoCheck('idle');
    open('profile');
    if (source?.photo && !source.photoChecked) {
      setPhotoCheck('checking');
      if (!SCREEN_PROFILE_PHOTO_ONLY) setToast('등록한 사진의 얼굴 확인을 완료해 주세요.');
      try {
        const response = await fetch(assetUrl(source.photo));
        if (!response.ok) throw new Error('사진을 불러오지 못했어요.');
        const photo = await resizePhoto(await response.blob());
        if (requestId !== photoInspect.current) return;
        await call('photo-screen',{photo});
        if (requestId !== photoInspect.current) return;
        setProfile(value => ({...value,photo})); setPhotoDraft(photo); setPhotoCheck('ok');
      } catch (error) {
        if (requestId !== photoInspect.current) return;
        setPhotoCheck('idle'); setPhotoSelectionError(error.status === 400 ? error.message : '사진을 다시 선택해 주세요.');
      }
    }
  }
  async function saveProfile() {
    if (busy || photoCheck === 'checking' || !profile.photo || !profile.gender || nicknameError) return;
    if (SCREEN_PROFILE_PHOTO_ONLY ? !screenedProfileReady : !profileCanSave({changed:!!photoDraft,accountVerified:accountPhotoVerified,consent:faceConsentRef.current,verified:draftVerified,proof:photoProof})) return;
    setBusy(true);
    try {
      await run('profile', {
        nickname: profile.nickname.trim(), gender: profile.gender,
        ...(photoDraft ? {photo:photoDraft} : {}),
        ...(!SCREEN_PROFILE_PHOTO_ONLY && photoDraft && !accountPhotoVerified ? {photoProof,faceConsent:faceConsentRef.current} : {}),
      });
      setPhotoDraft(null); setDraftVerified(false); setPhotoProof(null);
      setSheet(null); setToast('프로필을 저장했어요.');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  const mustCancelSubscription = paidSubscription && (member?.subscribed ? member.subAutoRenew !== false : !subscriptionCancelAt);
  function openCancellationFaq() {
    setOpenFaq(FAQ_ITEMS.findIndex(([question]) => question === '정기 구독은 어떻게 해지하나요?'));
    open('faq');
  }
  function requestWithdrawal() {
    open(mustCancelSubscription ? 'withdraw-subscription' : 'withdraw');
  }
  async function withdraw() {
    if (busy) return;
    if (mustCancelSubscription) {
      requestWithdrawal();
      return;
    }
    setBusy(true);
    try {
      await run('withdraw');
      clearSession(); setServer(null); setVisitClock(null); previousState.current = null; setSheet(null);
      if (import.meta.env.VITE_QUICK_SEARCH_QA !== '1') {
        try { localStorage.removeItem('honsulbar:onboarding:v1'); } catch {}
      }
      setScreen('onboarding'); setToast('탈퇴가 완료됐어요.');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  function openSubscriptionManager() { setFocusSubscription(true); open('shop'); }
  function requestSubscriptionChange() { if(!paidSubscription){if(!subscriptionSeen.current){track('subscription_view');subscriptionSeen.current=true;}track('subscription_start');}open(paidSubscription ? 'subscription-cancel-guide' : 'subscription-confirm'); }
  function startSubscription() {
    track('subscription_confirm');
    if (server?.safetyPaused) { setToast('안전 점검 중에는 새 결제를 진행할 수 없어요.'); return; }
    const localPreview = !insideToss() && (config?.devLogin || /^(localhost|127\.0\.0\.1)$/.test(location.hostname));
    if (localPreview) {
      track('subscription_mock');
      setDevSubscription({ expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(), cancelAt: null });
      setSheet('shop');
      setToast('테스트로 정기 구독을 시작했어요.');
      return;
    }
    const preferred = (config?.subscriptionSku?.startsWith('sub.') ? config.subscriptionSku : IAP_SUB_SKU);
    if (!insideToss() || typeof IAP?.createSubscriptionPurchaseOrder !== 'function') { setToast('정기 구독을 준비하고 있어요.'); return; }
    if (busy) return;
    setBusy(true);
    setSheet(null);
    let cleanup;
    const done = () => { try { cleanup?.(); } catch {} setBusy(false); };
    (async () => {
      try {
        await new Promise(resolve => setTimeout(resolve, 80));
        const sku = await catalogSku(preferred, { subscription: true });
        cleanup = IAP.createSubscriptionPurchaseOrder({
          options: {
            sku,
            processProductGrant: async ({ orderId }) => { try { await run('purchase', undefined, { orderId }); return true; } catch { return false; } },
          },
          onEvent: event => { if (event.type === 'success' || event.type === 'purchased') { done(); setSheet('shop'); setToast('구독을 시작해 입장·연장이 무료예요.'); } },
          onError: err => { track(canceledPurchase(err)?'subscription_cancel':'subscription_error');done(); if (!canceledPurchase(err)) setToast('구독을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.'); },
        });
      } catch { track('subscription_error');done(); setToast('구독을 시작하지 못했어요.'); }
    })();
  }
  function confirmSubscriptionChange() {
    if (!paidSubscription) { startSubscription(); return; }
    setSheet('shop');
    setToast(subscriptionCancelAt ? '토스 결제 내역에서 다시 켤 수 있어요.' : '토스 결제 내역에서 해지하면 반영돼요.');
  }
  function subscriptionEndLabel() {
    const expiresAt = member?.subExpiresAt || devSubscription?.expiresAt;
    if (!expiresAt) return '이용 기간이 끝날 때';
    return new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric' }).format(new Date(expiresAt));
  }
  function leftoverFor(target) {
    return leftover && (server?.secretReturn || (leftover.region === (target.region || region) && leftover.number === target.number));
  }
  async function rejoinRoom(target) {
    if (orderLock.current || busy) return;
    if (!leftoverFor(target)) {
      setSheet(null);
      setToast('남은 이용시간이 끝났어요.');
      return;
    }
    orderLock.current=true;entering.current=true;setBusy(true);
    try { mesh.resume(); } catch {}
    try { startAmbience(); } catch {}
    try {
      await run('enter', {region:target.region || region,number:target.number});
      setSheet(null);resetConversation();setWaveSent([]);setSpeaker(false);setSoundOn(true);setMutedGuests([]);
      setToast('남은 시간으로 다시 들어왔어요.');
    } catch (e) {pauseAmbience();setError(e.message);setToast(e.message);}
    finally {orderLock.current=false;entering.current=false;setBusy(false);}
  }
  async function revokeVoiceConsent() {
    if(busy)return;
    setVoiceAgreed(null);setReportAudio(null);voice.stop();setBusy(true);
    try {await run('voice-consent-revoke');setSheet(null);setToast('동의를 철회했어요. 음성 대화를 종료했어요.');}
    catch(error){fail(error);}finally{setBusy(false);}
  }
  async function agreeVoice() {
    if (!voiceConsentChecked || busy) return;
    setBusy(true);
    try {
      await run(config?.fullVoiceReady ? 'signup-consent' : 'voice-consent', {agreed:true,version:voiceVersion});
      setVoiceAgreed(voiceVersion);setSheet(null);
      if(pendingEntry)proceedEntry(pendingEntry,{consented:true});
    } catch(error) { fail(error); } finally { setBusy(false); }
  }
  function proceedEntry(target, { confirm, consented } = {}) {
    if(!member){requestLogin({kind:'entry',target,options:{confirm}});return;}
    if(!hasVoiceConsent && !consented) { setPendingEntry(target); setVoiceConsentChecked(false); open('voice-consent'); return; }
    setEntryRoom({ region: target.region || region, number: target.number, count: target.count, firstGuest: target.firstGuest, quickOfferId: target.quickOfferId });
    const requirement = entryRequirement(member);
    if (requirement === 'adult' || requirement === 'phone') {
      clearSession();setServer(null);previousState.current=null;setScreen('lobby');requestLogin({kind:'entry',target,options:{confirm}});
      setToast('이용 정보 제공에 동의하려면 토스 로그인을 다시 진행해 주세요.');return;
    }
    if (requirement) { setPendingEntry(target);openProfileEditor(); return; }
    setPendingEntry(null);
    if (server?.secretReturn || (!target.firstGuest && !target.quickOfferId && leftoverFor(target))) {
      if (confirm) open('rejoin');
      else rejoinRoom(target);
      return;
    }
    setSelection('highball'); open('welcome');
  }
  useEffect(() => {
    if (pendingEntry && sheet == null && !entryRequirement(member)) proceedEntry(pendingEntry);
  }, [pendingEntry, sheet, member?.photoChecked, member?.adult]);

  function requestEntry(target, { confirm } = {}) {
    if (!target) return;
    if (target.quickOfferId) {
      if (quickOffer?.id === target.quickOfferId) proceedEntry(target, {confirm});
      return;
    }
    const regionKey = target.region || region;
    target = rooms[regionKey]?.find(r => r.number === target.number) || { ...target, region: regionKey };
    if ((target.count ?? 0) >= CAPACITY) return;
    if (target.hasReportedGuest) { setToast('이용자 보호로 입장이 제한된 바예요.'); return; }
    proceedEntry({ ...target, region: regionKey }, { confirm });
  }
  async function confirmOrder() {
    if (orderLock.current || busy || (!isWelcome && (leaving.current || (seconds === 0 && !unlimitedSeat)))) return;
    orderLock.current = true; setBusy(true); setError('');
    const welcome = isWelcome;
    if (welcome) {
      entering.current = true;
      // Unlock playback while the browser still sees the entry button press.
      try { mesh.resume(); } catch {}
      try { startAmbience(); } catch {}
    }
    try {
      if (welcome) {
        await run('enter', { region: room.region, number: room.number, drinkId: selection, durationVersion:DRINK_DURATION_VERSION, expectedMinutes:chosen.minutes, ...(room.firstGuest ? {firstGuest:true} : {}), ...(room.quickOfferId ? {quickOfferId:room.quickOfferId} : {}) });
        resetConversation();setWaveSent([]);setSpeaker(false);setSoundOn(true);setMutedGuests([]);
      } else if(inSecret){
        if(!secretOrderRequest.current)secretOrderRequest.current=crypto.randomUUID();
        await secretAction({op:'order',id:secret.id,drinkId:selection,expectedMinutes:chosen.minutes,expectedPrice:price,requestId:secretOrderRequest.current});
        secretOrderRequest.current=null;
        warnedVisit.current = null;
        setTimeWarningOpen(false);
      } else {
        await run('order', { drinkId: selection, durationVersion:DRINK_DURATION_VERSION, expectedMinutes:chosen.minutes });
        warnedVisit.current = null;
        setTimeWarningOpen(false);
      }
      setSheet(null);
      setToast(inSecret?`둘만의 시간이 ${chosen.minutes}분 늘어났어요.`:welcome ? `${chosen.name} ${chosen.minutes}분으로 시작했어요.` : `${chosen.minutes}분 연장했어요.`);
    } catch (e) {
      if (welcome) pauseAmbience();
      if (e.message === DRINK_TIME_CHANGED) await refreshBarOperations().catch(() => {});
      setError(e.message);setToast(e.message);
    } finally {
      orderLock.current = false;entering.current = false;setBusy(false);
    }
  }
  async function choosePhoto(event) {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) { setPhotoSelectionError('10MB 이하의 JPG, PNG, WebP 사진을 골라 주세요.'); return; }
    const requestId = ++photoInspect.current;
    setPhotoRetryHint('');
    setPhotoSelectionError('');
    setError('');
    setPhotoCheck('checking');
    try {
      const photo = await resizePhoto(file);
      if (requestId !== photoInspect.current) return;
      await call('photo-screen',{photo});
      if (requestId !== photoInspect.current) return;
      changeFaceConsent(false);
      setProfile(v => ({ ...v, photo }));
      setPhotoDraft(photo);
      setPhotoCheck('ok');
    } catch (e) {
      if (requestId !== photoInspect.current) return;
      setPhotoCheck(photoDraft ? 'ok' : 'idle');
      setPhotoSelectionError(e.message || '사진을 다시 선택해 주세요.');
    }
  }
  function seatsAreLocked() {
    return sceneMoving || pendingMove.current != null || Date.now() < moveLockUntil.current;
  }
  function freezeSeats() {
    const lockMs = barView === 'first' ? 1600 / FIRST_PERSON_WALK_SPEED : 1600;
    moveLockUntil.current = Date.now() + lockMs;
    setSeatFrozen(true);
    clearTimeout(freezeTimer.current);
    freezeTimer.current = window.setTimeout(() => {
      if (Date.now() >= moveLockUntil.current) setSeatFrozen(false);
    }, lockMs + 50);
  }
  async function commitMove(index) {
    if (index == null || index === seat || seatsAreLocked()) return;
    prepareCueAudio();
    const previous = seat;
    pendingMove.current = index;
    setServer(s => s?.visit ? { ...s, visit: { ...s.visit, seat: index } } : s);
    resetConversation();
    setSheet(null);
    freezeSeats();
    try { await run('move', { seat: index }); }
    catch (e) {
      pendingMove.current = null;
      moveLockUntil.current = 0;
      setSeatFrozen(false);
      setServer(s => s?.visit ? { ...s, visit: { ...s.visit, seat: previous } } : s);
      setToast(e.message);
      return;
    }
    window.setTimeout(() => {
      if (pendingMove.current === index) pendingMove.current = null;
    }, Math.max(0, moveLockUntil.current - Date.now()));
  }
  function requestMove(index) {
    if (seatsAreLocked()) return;
    if (seconds === 0 && (server?.seatNeutralClock || index !== 11)) { open('menu'); return; }
    if (neighbors.some(guest => !reportedIds.has(guest.id))) {
      setPendingSeat(index); open('move');
    } else commitMove(index);
  }
  function declineTimeWarning() {
    setTimeWarningOpen(false);
    setToast(inSecret?'둘만의 시간이 끝나면 바에 돌아가요.':'남은 시간이 끝나면 자동으로 바에서 나가요.');
  }
  function openTimeExtensionMenu() {
    setTimeWarningOpen(false);
    setSelection(wallet.drinkId || 'highball');
    open('menu');
  }
  async function leave({ expired = false } = {}) {
    if (leaving.current) return;
    leaving.current = true;
    const reviewCandidate = reviewPrompt.current.departure(member?.id);
    resetConversation();
    voice.stop(); setSpeaker(false); setSoundOn(true); setSheet(null);
    setTimeWarningOpen(false);
    setScreen('lobby');
    setEntryRoom(null);
    cancelQuickSearch();
    try {
      const result = await run('leave');
      if (reviewCandidate) setReviewPending(reviewCandidate);
      if (expired) setToast('이용시간이 끝나 바에서 나왔어요.');
      else if (result?.firstGuestCredit) setToast(`${result.firstGuestCredit.toLocaleString()}P를 돌려드렸어요.`);
    }
    catch (e) {
      if (e.status === 401) { fail(e); return; }
      if (expired) return;
      setScreen('bar');
      setToast(e.message);
    }
    finally { leaving.current = false; }
  }
  function requestMic() {
    mesh.resume();
    if (seconds === 0 && !unlimitedSeat) { open('menu'); return; }
    const micOn = voice.mic;
    voice.toggle();
    if (micOn) setSpeaker(false);
  }
  function toggleSpeaker() {
    mesh.resume();
    if (seconds === 0 && !unlimitedSeat) { open('menu'); return; }
    const next = !speaker;
    if (next && !voice.mic) voice.toggle();
    setSpeaker(next);
  }
  const time = `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}`;
  const returnRoom = getReturnRoom(rooms, leftover);
  const quickRooms = quickSearchStarted ? findAvailableBars(rooms, region, now - quickSearchStarted) : [];
  const alertedBranch = notifiedRoom && rooms[notifiedRoom.region]?.find(room => room.number === notifiedRoom.number);
  if (alertedBranch && !alertedBranch.hasReportedGuest &&
      !quickRooms.some(room => room.region === notifiedRoom.region && room.number === notifiedRoom.number)) {
    quickRooms.push({ ...alertedBranch, region: notifiedRoom.region });
  }
  const resultRooms = (quickOffer
    ? [{region:quickOffer.region, number:quickOffer.number, quickOfferId:quickOffer.id},
      ...quickRooms.filter(room => room.region !== quickOffer.region || room.number !== quickOffer.number)]
    : quickRooms).sort((a,b) => a.region === b.region ? a.number - b.number :
      Number(b.region === region) - Number(a.region === region) || a.region.localeCompare(b.region, 'ko'));
  const displayedRooms = returnRoom
    ? [returnRoom, ...resultRooms.filter(room => !leftoverFor(room))]
    : resultRooms;
  const quickWaiting = !!quickSearchStarted && !displayedRooms.length;
  const wasQuickWaiting = useRef(false);
  useEffect(() => {
    const waiting = screen === 'lobby' && quickWaiting;
    if (waiting && !wasQuickWaiting.current) track('lobby_wait_start');
    if (!waiting && wasQuickWaiting.current && screen === 'lobby' && quickSearchStarted) track('lobby_match_found');
    wasQuickWaiting.current = waiting;
  }, [screen, quickWaiting, quickSearchStarted]);
  const canAutoMatch = !!member && !entryRequirement(member);
  const searchingForMatch = screen === 'lobby' && !!quickSearchStarted &&
    (!quickRooms.some(room => room.count < CAPACITY) || !!quickOffer) && canAutoMatch && !server?.safetyPaused;

  useEffect(() => {
    if (!searchingForMatch) return;
    let stopped = false, timer, found = false, started = false;
    async function search() {
      if (stopped) return;
      if (!document.hidden) {
        const command = started ? 'poll' : 'start';
        started = true;
        const request = call('quick-search', { command, region });
        quickSearchRequest.current = request.catch(() => {});
        try {
          const { result } = await request;
          if (stopped) return;
          if (found && !result) {
            setQuickOffer(null);
            setQuickSearchStarted(Date.now());
            return;
          }
          if (result) {
            found = true;
            setQuickOffer(result);
          }
        } catch {
          if (command === 'start') started = false;
        }
      } else if (!found) {
        started = false;
      }
      if (!stopped) timer = setTimeout(search, 3000);
    }
    quickSearchRequest.current.then(search);
    return () => {
      stopped = true;
      clearTimeout(timer);
      if (started) quickSearchRequest.current = quickSearchRequest.current
        .then(() => call('quick-search', { command:'cancel', region })).catch(() => {});
    };
  }, [searchingForMatch, region, quickSearchStarted]);

  const quickOfferExpiresAt = quickOffer?.expiresAt;
  useEffect(() => {
    if (!quickOfferExpiresAt || screen !== 'lobby') return;
    const timer = setTimeout(() => {
      setQuickOffer(null);
      setQuickSearchStarted(Date.now());
    }, Math.max(0, Date.parse(quickOfferExpiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [quickOfferExpiresAt, screen]);

  useEffect(() => {
    if (quickOffer || screen !== 'lobby' || entering.current) return;
    if ((sheet === 'preview' && previewRoom?.quickOfferId) || (sheet === 'welcome' && entryRoom?.quickOfferId)) {
      setSheet(null);
    }
  }, [quickOffer, screen, sheet, previewRoom?.quickOfferId, entryRoom?.quickOfferId]);

  function startQuickSearch() {
    track('entry_intent');
    if (server?.safetyPaused) return;
    if (!member) {setLoginIntent({kind:'search'});open('welcome-intro');return;}
    if (!canAutoMatch) {
      if (['adult','phone'].includes(entryRequirement(member))) {clearSession();setServer(null);previousState.current=null;setScreen('lobby');requestLogin({kind:'search'});}
      else {setPendingSearch(true);openProfileEditor();}
      return;
    }
    setNotifiedRoom(null);
    setQuickOffer(null);
    setQuickSearchStarted(Date.now());
  }
  useEffect(()=>{if(pendingSearch&&member&&!entryRequirement(member)&&sheet===null&&!busy){setPendingSearch(false);startQuickSearch();}},[pendingSearch,member,sheet,busy]);
  function cancelQuickSearch() {
    setQuickSearchStarted(0);
    setQuickOffer(null);
    setNotifiedRoom(null);
  }
  const guestsTalking = !!guest;
  const audible = guest && gains[guest.id] > 0;
  const voiceRecovering = useSfu ? sfu.connecting : mesh.reconnecting.some(id => gains[id] > 0);
  const [tableOffer,dismissGameOffer]=useTableGameOffer({magicEnabled,cupsEnabled:shellEnabled,force:import.meta.env.VITE_QUICK_SEARCH_QA==='1'&&server?.qaMagicOffer===true?'magic':import.meta.env.VITE_QUICK_SEARCH_QA==='1'&&server?.qaShellOffer===true?'cups':import.meta.env.VITE_QUICK_SEARCH_QA==='1'&&server?.qaDiceOffer===true?'dice':null,visitId:inside?visit?.id:null,contextKey:`${seat}:${activeFocus||''}:${secret?.id||''}`,now,
    solo:guests.length===0,hasAvailableGuest:guests.some(g=>!partners[g.id]&&!reportedIds.has(g.id)),
    speaking:localSpeaking||mesh.talking.some(id=>gains[id]>0),
    blocked:!!secret||!!secretArrival||(!magicEnabled&&!shellEnabled)||!inside||!!activeFocus||!!sheet&&!['magic-start','shell-start','dice-start'].includes(sheet)||sceneMoving||voiceRecovering||server?.safetyPaused||magicRounds.length>0||shellGames.length>0||waitingGameOpen});
  const magicOffer=tableOffer==='magic';
  const magicOfferAnchor=magicAnchorSeats(seat);
  async function startMagic({personal=false}={}){
    if(magicStartBusy.current||!gameAvailability.canStartMagic)return;
    magicStartBusy.current=true;dismissGameOffer();
    try{const result=await run('table-magic',{op:'start',personal});setSheet(null);setMagicExpanded(true);if(result?.id)setMagicWatchedId(result.id);}catch(e){fail(e);}finally{magicStartBusy.current=false;}
  }
  async function startSoloShell(kind='cups'){
    if(magicStartBusy.current||!gameAvailability.personalCupEnabled)return;
    magicStartBusy.current=true;dismissGameOffer();
    try{await run('shell-game',{op:'start',personal:true,kind});setShellDialog(null);setSheet(null);}catch(e){fail(e);}finally{magicStartBusy.current=false;}
  }
  function inspectMagic(round){if(round.players.includes(me)){if(round.phase!=='invited')watchMagic();else setMagicExpanded(true);}else{setMagicInspectId(round.id);open('magic-info');track('magic_inspect');}}
  const magicTable=(magicEnabled||shellEnabled)&&gameAvailability.showMagic?<>{magicRounds.map(round=><TableMagic key={round.id} round={round} me={me} guests={guests}
    portalTarget={magicControls} scene3d expanded={round.id===magicRound?.id&&magicExpanded}
    onExpand={value=>{if(value)inspectMagic(round);else if(!magicParticipant){setMagicWatchedId(null);restoreMagicView();}else setMagicExpanded(false);}}
    onAction={data=>run('table-magic',data)}
    now={magicNow}/>) }{magicOffer&&<TableMagic me={me} guests={guests} scene3d
    onOpen={()=>open('magic-start')} now={magicNow} offer/>}{['cups','dice'].includes(tableOffer)&&<ShellOffer kind={tableOffer} onOpen={()=>open(tableOffer==='dice'?'dice-start':'shell-start')}/>}</>:null;

  const magicControlSlot=magicEnabled?<div className="magic-dock-slot is-in-scene" ref={setMagicControls}/>:null;
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date(now));
  const guestSeconds = person => tick(person.seconds, person.seat === 11 && !server?.seatNeutralClock);

  const selectBarView = useCallback(view => {
    view=normalizeBarView(view);
    if((shellFirstLocked||(magicWatching&&magicParticipant&&magicRound?.phase!=='revealed'))&&view!=='first')return;
    track(`bar_view_${view}`);
    shellPreviousView.current=null;
    if (view !== 'first' && !activeFocus) setFacing(angle => Math.max(-90, Math.min(90, angle)));
    setBarView(view);
  }, [activeFocus,shellFirstLocked,magicWatching,magicParticipant,magicRound?.phase]);

  const handleBarUnavailable=useCallback(()=>{magicUnavailable.current=true;setToast('바 화면을 불러오지 못했어요. 다시 입장해 주세요.');},[]);

  function handleBarSheetKeys(event) {
    if (event.key === 'Escape') { closeSheet(); return; }
    if (event.key !== 'Tab') return;
    const buttons = event.currentTarget.querySelectorAll('button:not(:disabled)');
    const first = buttons[0], last = buttons[buttons.length - 1];
    if (event.shiftKey && event.target === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && event.target === last) { event.preventDefault(); first.focus(); }
  }

  function selectBarSeat(index) {
    if (seat === index) { openProfileEditor(); return; }
    const person = guests.find(g => g.seat === index);
    if (person) { setSelectedGuest(person); open('guest'); }
    else requestMove(index);
  }

  function renderBarSeat(i, flat = false, moving = false) {
    const [x,y] = positions[i];
    const person = guests.find(g => g.seat === i);
    const mine = seat === i;
    const occupied = mine || !!person;
    const photo = mine ? myPhoto : person?.photo;
    const talking = mine ? localSpeaking : !!person && mesh.talking.includes(person.id);
    const personDrink = mine ? wallet.drinkId : person?.drinkId;
    const leftTime=mine?seconds:person?guestSeconds(person):0;
    const paired=partners[mine?'me':person?.id];
    const rotation = i === 11 ? flatFacingIndicator(i, facing) : Math.atan2(50-y,50-x) * 180 / Math.PI + 90 + facing;
    return <div key={i} className={`seat-wrap ${i === 11 ? 'host-wrap' : ''} ${talking ? 'is-speaking' : ''} ${mine ? 'my-wrap' : ''} ${paired?'paired-seat':''}`} style={{...(flat ? {left:`${x}%`,top:`${y}%`} : {}),'--voice':mine ? voice.level : .7,'--facing':mine ? `${rotation}deg` : undefined}}>
      {flat && renderReaction(mine ? me : person?.id)}
      {mine&&<span className="facing-indicator" aria-hidden="true"/>}
      <button className={`seat ${occupied ? `occupied ${mine ? profile.gender : person.gender}` : 'empty'} ${mine ? 'mine' : ''} ${talking ? 'speaking' : ''}`} aria-label={mine ? '내 자리' : person ? `${i+1}번 손님 프로필` : i === 11 ? '빈 사장 자리로 이동' : `${i+1}번 빈자리로 이동`} disabled={!occupied && (seatFrozen || moving)} onClick={() => selectBarSeat(i)}>{photo ? <img src={photo} alt={mine ? '내 얼굴' : '손님 얼굴'}/> : occupied ? <UserRound size={18} aria-hidden="true"/> : <Plus size={18}/>}</button>
      {occupied && <span className="seat-drink" title={DRINKS.find(d => d.id === personDrink)?.name}><Glass id={personDrink} minutes={drinkMinutes[personDrink] ?? defaultDrinkMinutes} seconds={leftTime} host={i===11&&!server?.seatNeutralClock}/><span className="sr-only">{DRINKS.find(d => d.id === personDrink)?.name}, {i===11&&!server?.seatNeutralClock?'시간 제한 없음':`${Math.ceil(leftTime/60)}분 남음`}</span></span>}
      {paired&&<span className="pair-marker" title="서로 속삭이는 중"><MessageCircleMore size={12} style={{transform:'scaleX(-1)'}}/><span className="sr-only">서로 속삭이는 중</span></span>}{!mine&&person&&mutedGuests.includes(person.id)?<span className="muted-marker" title={reportedIds.has(person.id)?'이용자 보호로 연결되지 않아요':'음소거됨'}><VolumeX size={12}/><span className="sr-only">{reportedIds.has(person.id)?'이용자 보호로 연결되지 않아요':'음소거됨'}</span></span>:(mine ? !micSending : person?.mic===false&&!mesh.talking.includes(person.id))?<span className="muted-marker mic-off-marker" title="마이크 꺼짐"><MicOff size={12}/><span className="sr-only">마이크 꺼짐</span></span>:null}{talking && <Waves/>}{mine && <span className="me-label">나</span>}{i === 11 && <span className="host-label">{occupied ? '사장' : '사장 자리'}</span>}
    </div>;
  }

  useEffect(()=>{if(exitOpen)track('exit_prompt');},[exitOpen]);
  const exitConfirm = <ExitConfirm open={exitOpen} onClose={() => {track('exit_cancel');setExitOpen(false);}} onConfirm={async () => {
    track('exit_confirm');
    try { await Screen.close(); } catch { setToast('종료하지 못했어요. 다시 시도해 주세요.'); }
  }}/>;

  async function captureVerification() {
    if (!faceConsentRef.current || verificationState !== 'ready' || captureLock.current) return;
    const video=cameraVideo.current,canvas=document.createElement('canvas');
    if (!video || !canvas || !cameraStream.current?.getVideoTracks().some(track=>track.readyState==='live')) { setVerificationMessage('카메라를 다시 열어 주세요.'); return; }
    const attempt=++verificationAttempt.current;
    const current=()=>attempt===verificationAttempt.current&&faceConsentRef.current;
    const photo=photoDraft;
    if (!photo) { setVerificationMessage('프로필 사진을 다시 선택해 주세요.'); return; }
    captureLock.current=attempt;setPhotoProof(null);setDraftVerified(false);
    const controller=new AbortController();verificationController.current=controller;
    setVerificationStartedAt(Date.now());setVerificationGuide({stage:'prepare',progress:0});
    setVerificationState('checking');setVerificationMessage('얼굴 검사를 준비하고 있어요.');
    let frames=[];
    let comparing=false;
    try {
      const result=await visibleCheck(async()=>{
        const [challenge,model]=await Promise.all([run('photo-challenge',undefined,{}, {signal:controller.signal}),loadFaceModel()]);
        if (!current()) return null;
        frames=await captureFacePair({video,canvas,model,motion:challenge.motion,current,
          framed:(face,w,h)=>isLikelyRealFace(face,w,h)&&faceIsWellFramed(face,w,h),
          onProgress:(message,guide)=>{if(current()){setVerificationMessage(message);setVerificationGuide(guide);}}});
        if (!current()) return null;
        setVerificationGuide({stage:'compare',progress:0});setVerificationStartedAt(Date.now());
        setVerificationMessage('등록 사진과 비교하고 있어요.');
        comparing=true;
        return run('photo-verify',{photo,frames,challengeId:challenge.id,consent:true},{},{signal:controller.signal});
      });
      if (!current()) return;
      if (!result?.proof) throw new Error('잘 안 보여요. 밝은 곳에서 찍어 주세요.');
      setPhotoProof(result.proof);setDraftVerified(true);setVerificationGuide({stage:'done',progress:100});setVerificationState('verified');setVerificationMessage('얼굴을 확인했어요.');
    } catch (error) {
      if (!current()) return;
      const captureFailed = error instanceof PhotoCaptureError || (comparing && error.status === 400);
      if (captureFailed && ++verificationFailures.current >= 3) {
        setPhotoRetryHint(error.message?.startsWith('등록 사진') ? PHOTO_RETRY_HINTS.photo : PHOTO_RETRY_HINTS.lighting);
        setSheet('profile');
        return;
      }
      setVerificationGuide({stage:'error',progress:0});
      setVerificationState('ready');
      setVerificationMessage(error.message||'검사를 마치지 못했어요. 다시 해주세요.');
    } finally { frames.fill(null);if(captureLock.current===attempt)captureLock.current=false;if(verificationController.current===controller)verificationController.current=null; }
  }

  function cancelVerification() {
    verificationAttempt.current++;verificationController.current?.abort();captureLock.current=false;
    setVerificationState('ready');setVerificationGuide({stage:'ready',progress:0});
    setVerificationMessage('중단했어요. 다시 촬영해 주세요.');
  }

  if (screen === 'onboarding') return <>{exitConfirm}<div className="ait-gnb-fill" aria-hidden="true"/><main className="app onboarding-screen">
    <div className="onboarding-scroll">
      <img className="onboarding-logo" src="/honsulbar-logo.png" alt="온라인 혼술바" />
      <p className="eyebrow">온라인 혼술바</p>
      <h1>혼술바의 분위기를<br/>온라인에 담았어요</h1>
      <p className="onboarding-lead">지역별 혼술바에서 내 목소리로 가볍게 대화해요.</p>
      <div className="onboarding-points">
        <div><span>01</span><p><strong>지역과 호점 고르기</strong><small>원하는 지역의 혼술바를 찾아요.</small></p></div>
        <div><span>02</span><p><strong>입장하고 자리 고르기</strong><small>바에 들어가 마음에 드는 자리에 앉아요.</small></p></div>
        <div><span>03</span><p><strong>듣고 싶은 쪽으로 돌리기</strong><small>방향을 조절해 그쪽 목소리에 집중해요.</small></p></div>
      </div>
      <div className="onboarding-notice">만 19세 이상만 이용할 수 있어요.</div>
      {member&&ANDROID_ACCOUNT_LINK_VISIBLE&&config?.accountTransferReady&&<AccountTransferEntry source="Android" connect={connectAndroid} code={transferCode} onChange={setTransferCode} onToggle={()=>{setConnectAndroid(value=>!value);setTransferCode('');}} busy={busy}/>}
      <Button size="xlarge" display="block" disabled={busy} onClick={()=>setScreen('lobby')}>둘러보기</Button>    </div>
    {toast && <div className="toast" role="status">{toast}</div>}
  </main></>;

  if (screen === 'loading') return <>{exitConfirm}<div className="ait-gnb-fill" aria-hidden="true"/><main className="app loading-screen"><div className="app-spinner" role="status" aria-label="불러오는 중"/></main></>;

  return <>
  {exitConfirm}
  <ExitConfirm open={showTimeWarning} onClose={declineTimeWarning} onConfirm={openTimeExtensionMenu}
    title="조금 더 머물까요?" description={inSecret?'둘만의 시간이 1분 남았어요. 주문하면 두 사람의 시간이 함께 늘어나요. 시간이 끝나면 바에 돌아가요.':'이용시간이 1분 남았어요. 괜찮아요를 누르면 남은 시간이 끝날 때 자동으로 홈으로 돌아가요.'}
    cancelLabel="괜찮아요" confirmLabel="한 잔 더" centered theme={inSecret?'secret':undefined}/>
  <div className="ait-gnb-fill" aria-hidden="true"/>
  <main className={`app${screen === 'bar' ? ' bar-active' : ' lobby-active'}`} data-bar-theme={screen === 'bar' ? barTheme.id : undefined} onPointerDownCapture={screen === 'bar' ? event => {
    startAmbience();
    if (reactionMenu && !event.target.closest('.bar-reaction-picker')) setReactionMenu(false);
  } : undefined}>
    <header>
      {screen !== 'bar' && <button className="point-entry" aria-label={`포인트 상점, ${wallet.balance.toLocaleString()}P`} onClick={()=>open('shop')}><Coins size={17}/><span>{wallet.balance.toLocaleString()}<small> P</small></span></button>}
      <div className="header-actions">{qaControls}<button className="header-icon-button" aria-label="설정" onClick={()=>open('settings')}><Settings size={18}/></button><button className="notification-button" aria-label={`알림 ${notifications.length}개`} onClick={openNotifications}><Bell size={18}/>{notifications.some(item=>item.unread)&&<i/>}</button><button className={`profile-button${screen === 'bar' && localSpeaking ? ' is-speaking' : ''}`} aria-label="내 프로필" onClick={()=>openProfileEditor()}>{myPhoto ? <img src={myPhoto} alt="내 프로필"/> : <UserRound size={18}/>}</button></div>
    </header>
    {screen === 'lobby' ? <section className="lobby quick-home-preview">
      {quickWaiting ? <>
        <div className="quick-home-hero quick-result-hero" role="status">
          <div className="quick-hero-visual" aria-hidden="true"><div className="app-spinner quick-wait-spinner"/></div>
          <h1>대화할 자리를 찾고 있어요</h1>
          <p>입장 가능한 혼술바가 생기면 알려드려요.</p>
          <p className="home-peak-time"><span>집중 시간</span><strong>오후 9시 – 새벽 1시</strong></p>
        </div>
        {now - quickSearchStarted >= 15000 && !server?.safetyPaused && !sheet && <LobbyWaitingGame key={quickSearchStarted} dismissRef={lobbyGameDismiss}/>}
        <div className="lobby-footer">
          <p className="entry-benefit">먼저 입장하면 혼자 있는 동안엔 이용 시간이 멈춰요.</p>
          <Button size="xlarge" display="block" disabled={server?.safetyPaused} onClick={()=>{track('lobby_first_guest');proceedEntry({region,firstGuest:true});}}>첫 손님으로 기다리기</Button>
          <Button size="large" variant="weak" display="block" onClick={()=>{track('lobby_wait_cancel');cancelQuickSearch();}}>대기 취소</Button>
        </div>
      </> : quickSearchStarted ? <>
        <div className="lobby-heading" role="status">
          <h1>{displayedRooms.every(room => room.count >= CAPACITY) ? '지금 열려 있는 혼술바' : displayedRooms.length > 1 ? '어느 혼술바에 갈까요?' : '대화할 자리를 찾았어요'}</h1>
        </div>
        <div className="quick-results-list">
          {displayedRooms.map(room => <section className={`room-row quick-result-card${room === returnRoom ? ' leftover-card' : ''}`} key={`${room.region}:${room.number}`}>
            <div className="room-select">
              <strong>{room.region} {room.number}호점</strong>
              <Badge size="small" variant="weak" color={room.count >= CAPACITY ? 'elephant' : 'blue'}>{room.count >= CAPACITY ? '만석' : '입장 가능'}</Badge>
              <span className="room-count">{room.quickOfferId ? '입장 대기 중' : <><b>{room.count}</b> / {CAPACITY}</>}</span>
            </div>
            {room === returnRoom && <small className="leftover-result-time"><Clock3 size={14} aria-hidden="true"/> 남은 시간 <b>{time}</b></small>}
            <div className="quick-result-actions">
              <Button size="small" variant="weak" disabled={server?.safetyPaused || room.count === 0} onClick={()=>requestPreview(room)}><Eye size={16}/>{room.quickOfferId?'미리보기':previews[`${room.region}:${room.number}`]?'구매한 미리보기':subscription?'미리보기·0P':'미리보기 · 500P'}</Button>
              {room.count >= CAPACITY
                ? <Button size="small" disabled={server?.safetyPaused} onClick={()=>requestWaitlist(room)}>{waitlistLabel(room)}</Button>
                : <Button size="small" disabled={server?.safetyPaused || busy}
                    onClick={() => requestEntry(room, { confirm: room === returnRoom })}>{room === returnRoom ? '다시 입장' : '입장하기'}</Button>}
            </div>
          </section>)}
        </div>
        <div className="lobby-footer">
          <Button variant="weak" display="block" disabled={server?.safetyPaused} onClick={()=>{track('lobby_first_guest');proceedEntry({region,firstGuest:true});}}>내가 만들고 기다리기</Button>
          <Button color="dark" variant="weak" display="block" onClick={cancelQuickSearch}>홈으로</Button>
        </div>
      </> : <>
        <div className="quick-home-hero"><div className="quick-hero-visual"><img src="/honsulbar-logo.png" alt=""/></div><h1>마음 가는 곳에서 잠시 머물러요</h1><p>선호 지역에서 대화할 자리를 먼저 찾아요.</p><p className="home-peak-time"><span>집중 시간</span><strong>오후 9시 – 새벽 1시</strong></p></div>
        {barOperations.lobbyNotice && <p className="quick-home-card" style={{overflowWrap:'anywhere'}}>{barOperations.lobbyNotice}</p>}
        <div className="quick-home-card"><strong>선호 지역</strong><Button size="small" variant="weak" onClick={()=>open('quick-region')}>{region}<ChevronDown size={16}/></Button></div>
        {returnRoom && <div className="quick-home-card leftover-card">
          <div>
            <div className="leftover-card-title">
              <strong>{returnRoom.region} {returnRoom.number}호점</strong>
              <span className="room-count"><b>{returnRoom.count}</b> / {CAPACITY}</span>
            </div>
            <small><Clock3 size={14} aria-hidden="true"/> 남은 시간 <b>{time}</b></small>
          </div>
          {returnRoom.count >= CAPACITY
            ? <Button size="small" variant="weak" disabled={server?.safetyPaused} onClick={() => requestWaitlist(returnRoom)}>{waitlistLabel(returnRoom)}</Button>
            : <Button size="small" variant="weak" disabled={server?.safetyPaused || busy}
                onClick={() => requestEntry(returnRoom, { confirm: true })}>다시 입장</Button>}
        </div>}
        <Button className="quick-guide" size="small" variant="weak" onClick={()=>open('quick-safety')}>안전한 대화 가이드</Button>
        <div className="lobby-footer">
          {(server?.safetyPaused||server?.secretReturn||!subscription)&&<p className="entry-benefit">{server?.safetyPaused ? '안전 점검 중이에요. 잠시 후 다시 이용해 주세요.' : server?.secretReturn?'남은 시간은 30분간 보관돼요. 자리 찾기 후 추가 결제 없이 입장해요.':'입장 시 포인트가 차감돼요.'}</p>}
          <Button size="xlarge" display="block" disabled={server?.safetyPaused} onClick={startQuickSearch}>{member?'혼술바 입장하기':'로그인하고 입장하기'}</Button>
        </div>
      </>}
    </section> : <section className="bar-screen" data-bar-view={barView}>
      <div className="room-heading"><div className="room-heading-title"><h1 className="room-title">{inSecret?'시크릿 룸':`${room.region} ${room.number}호점`}</h1><button type="button" className="icon-button room-leave-button" aria-label={inSecret?'바로 돌아가기':'혼술바 나가기'} onClick={()=>open(inSecret?'secret-leave':'leave')}><DoorOpen size={20}/></button></div><span className="occupancy"><i className="green-dot"/>{guests.length+1}<span> / {inSecret?2:12}</span></span></div>
      <div className={`time-strip ${seconds < 300 && !unlimitedSeat ? 'time-low' : ''}`}><Clock3 size={16}/><span>{inSecret?(secret.phase==='connecting'?'연결 준비 중':secret.paused?'재연결 중 · 시간 정지':'둘만의 시간'):unlimitedSeat ? '사장 자리' : soloPaused ? '혼자 대기 중 · 시간 일시정지' : '남은 시간'}</span><strong>{unlimitedSeat ? '시간 제한 없음' : time}</strong><button aria-label="메뉴판 열고 시간 연장" disabled={busy||!!secret&&secret.phase!=='active'||!!secretArrival} onClick={() => {setSelection(wallet.drinkId || 'highball'); open('menu');}}><Plus size={18}/></button></div>
      <div ref={barStage} tabIndex={-1} role="region" aria-label="혼술바 공간" className={`bar-stage${showViewGuide ? ' has-view-guide' : ''}`}>
        {!inSecret&&<button ref={viewTrigger} type="button" className={`bar-view-trigger${showViewGuide ? ' is-guided' : ''}`}
          aria-label="View · 바 시점 변경" aria-describedby={showViewGuide ? 'bar-view-guide' : undefined}
          aria-haspopup="dialog" aria-expanded={sheet === 'bar-view'} onClick={() => {setViewGuideMember(null); open('bar-view');}}>
          <span>View</span>
        </button>}
        {showViewGuide&&!inSecret && <>
          <button type="button" className="bar-view-guide-backdrop" aria-label="시점 안내 건너뛰기" tabIndex={-1} onClick={dismissViewGuide}/>
          <div className="bar-view-guide">
            <button type="button" aria-label="시점 안내 닫기" onClick={dismissViewGuide}>
              <X size={15} aria-hidden="true"/>
            </button>
            <span id="bar-view-guide" role="status">시점을 바꿀 수 있어요</span>
          </div>
        </>}
        {inSecret?<SecretRoom secret={secret} me={me} profile={{...member,photo:myPhoto,drinkId:wallet.drinkId}} guests={guests} seconds={seconds}
          onGuest={person=>{setSelectedGuest(person);open('guest');}} shellGames={shellGames} magicRound={magicRound} magicRounds={magicRounds} magicWatching={magicWatching} renderShellGame={(game,messageTarget)=><ShellTablePlay messageTarget={messageTarget} canPlay game={game} me={me} serverNow={server?.clockSampleMs} onAction={data=>run('shell-game',data)} onInspect={inspectShell}/>}>
          {reactionPicker}{magicControlSlot}
        </SecretRoom>:<BarScene key={visit?.id} view={barView} seat={seat} memberId={member?.id} gender={member?.gender} facing={facing}
          partners={partners} drinkId={ wallet.drinkId } seconds={seconds} elapsed={elapsed} seatNeutralClock={server?.seatNeutralClock}
          guests={guests} renderSeat={renderBarSeat}
          renderSeatReaction={i => i === seat ? (firstPerson ? null : renderReaction(me)) : renderReaction(guests.find(guest => guest.seat === i)?.id)}
          onUnavailable={handleBarUnavailable}
          onOpenSeats={() => open('bar-seats')} onFacingChange={setFacing} moving={sceneMoving}
          secretDoor secretDepartures={server?.secretDepartures||[]} secretArrivals={server?.secretArrivals||[]}
          magicRound={magicRound} magicRounds={magicRounds} magicWatching={magicWatching} magicLookRequest={magicLookRequest} magicOfferAnchor={tableOffer?magicOfferAnchor:null}
          onMotionChange={setSceneMoving} seatPickerRef={seatPickerTrigger} onCue={playCue} micOff={!micSending} theme={barTheme} drinks={drinks} shellGames={shellGames} gameClock={server?.clockSampleMs} shellLookRequest={shellLookRequest} renderShellGame={game=><ShellTablePlay canPlay={barView==='first'||game.players.includes(me)&&game.phase==='revealed'} game={game} me={me} serverNow={server?.clockSampleMs} onAction={data=>run('shell-game',data)} onInspect={inspectShell}/>}>
          {reactionPicker}{magicControlSlot}
          {firstPerson && reactions[me]?.expiresAt>now && <div className="bar-reaction-self">{renderReaction(me)}</div>}
        </BarScene>}
        {magicTable}
        {secretArrival&&<div key={secretArrival.id} className="secret-return-fade" aria-hidden="true"/>}
        {secret?.phase==='departing'&&<SecretTravelFade key={secret.id} deadline={secret.deadline} now={magicNow}/>}
      </div>
      <SecretStatus secret={secret} me={me} now={magicNow} onAction={data=>secretAction(data).catch(fail)} openSheet={open}/>


      {shellDialog&&<TableGameDialog kind={shellGames.find(game=>game.id===shellDialog)?.kind||'cups'} onClose={()=>setShellDialog(null)} onWatch={()=>setShellDialog(null)} canTry={gameAvailability.personalCupEnabled} onTry={()=>startSoloShell(shellGames.find(game=>game.id===shellDialog)?.kind||'cups')}/>}
      {waitingGameOpen && <BarWaitingGame key={`${visit.id}:${waitingGameType}`} initialGame={waitingGameType} canPlay={canPlayWaitingGame} safetyPaused={server?.safetyPaused}
        arrivingGuest={guests.find(guest => !reportedIds.has(guest.id))?.nickname} onClose={closeWaitingGame}/>}
      <div className="conversation-status" role={voiceRecovering ? 'status' : undefined}>{inSecret?(secret.phase==='connecting'?'둘만의 음성을 연결하고 있어요':'시크릿 룸 · 둘에게만 목소리가 들려요'):voiceRecovering?'음성 연결을 다시 확인하고 있어요':activeFocus?'1:1 대화 중 · 다른 사람에게는 들리지 않아요':localSpeaking?'지금 이야기하고 있어요':guestsTalking&&partners[guest?.id]?'두 손님이 1:1로 대화하고 있어요':guestsTalking?(audible?'가까운 자리에서 이야기하고 있어요':'저쪽 자리에서 이야기하고 있어요'):guests.length + 1 >= CAPACITY ? '원하는 자리로 변경을 요청할 수 있어요' : '빈자리를 누르면 옮길 수 있어요'}</div>
      <div className="direction-control">
        {QaDirectionAudio && <QaDirectionAudio guests={guests} seat={seat} gains={gains} pans={pans} prepareAudio={prepareCueAudio}/>}
        {inSecret?null:activeFocus?<div className="focus-active"><MessageCircleMore size={17}/><span>1:1 대화 중 · 다른 사람에게는 들리지 않아요</span><button onClick={endFocus}>전체 대화로</button></div>:focusRequest?<div className="focus-active"><span>대화 요청에 답을 기다려요</span><button onClick={cancelFocus}>취소</button></div>:incomingFocus?<div className="focus-active"><MessageCircleMore size={17}/><span>옆자리 손님이 둘만의 대화를 요청했어요</span><button onClick={()=>respondFocus(false)}>거절</button><button onClick={()=>respondFocus(true)}>수락</button></div>:<>
          <div className="direction-label"><span>소리 집중 방향</span><output>{Math.round(facing)===0?'양쪽 고르게':`${facing<0?'왼쪽':'오른쪽'}으로 ${Math.round(Math.abs(facing))}°`}</output></div>
          <div className="direction-presets"><button className={facing < -15 ? 'active' : ''} onClick={()=>setFacing(-60)}>왼쪽</button><button className={Math.abs(facing) <= 15 ? 'active' : ''} onClick={()=>setFacing(0)}>양쪽</button><button className={facing > 15 ? 'active' : ''} onClick={()=>setFacing(60)}>오른쪽</button></div><div className="direction-slider"><span aria-hidden="true">왼쪽</span><input type="range" aria-label="대화 방향 각도" min={-facingLimit} max={facingLimit} step={firstPerson ? 1 : 15} value={Math.round(facing)} style={{'--range-progress':`${((facing + facingLimit) / (2 * facingLimit)) * 100}%`}} onChange={e=>setFacing(Number(e.target.value))}/><span aria-hidden="true">오른쪽</span></div>
          {neighbors.length>0&&<div className="neighbor-actions">{neighbors.map(g=><button key={g.id} onClick={()=>{setSelectedGuest(g);open('guest');}}><ArrowLeftRight size={13}/>{g.seat<seat?'왼쪽':'오른쪽'} 옆자리{partners[g.id]?' · 대화 중':'와만 대화'}</button>)}</div>}
        </>}
        <div className="bar-volume-control">
          <label className="direction-label" htmlFor="bar-voice-volume"><span>대화 음량</span><output>{voiceVolume}%</output></label>
          <div className="direction-slider"><Volume2 size={14} aria-hidden="true"/><input id="bar-voice-volume" type="range" min={0} max={100} step={5}
            value={voiceVolume} style={{'--range-progress':`${voiceVolume}%`}} onChange={event=>setVoiceVolume(Number(event.target.value))}/></div>
        </div>
      </div>
      {incomingGift && <button type="button" className="seat-offer incoming-offer drink-gift-offer"
          onClick={() => {setGiftToReview(incomingGift.id); open('gift-receive');}}>
        <Wine size={18} aria-hidden="true"/>
        <span>저쪽에서 한 잔 보내셨어요<small>누가 사는지 확인해 보세요</small></span>
      </button>}
      {outgoingGift && <div className="seat-offer drink-gift-offer"><Wine size={18} aria-hidden="true"/>
        <span>한 잔 제안을 보냈어요<small>상대가 수락하면 포인트가 차감돼요</small></span>
        <button type="button" onClick={() => run('cancel', { id:outgoingGift.id }).catch(fail)}>취소</button>
      </div>}
      {incoming && <button className="seat-offer incoming-offer" onClick={() => open('incoming')}><ArrowLeftRight size={18}/><span>자리 양보를 부탁받았어요<small>{incomingSeconds}초 안에 수락할 수 있어요</small></span><b>+500 P</b></button>}
      {outgoing && <div className="seat-offer"><Clock3 size={18}/><span>자리 양보 답변을 기다려요<small>수락 전에는 포인트가 차감되지 않아요</small></span><button onClick={cancelOutgoing}>취소</button></div>}
      <div className="current-drink"><Glass id={wallet.drinkId} seconds={seconds} host={unlimitedSeat}/><span className="current-drink-name"><b>{currentDrink?.name}</b><small>{unlimitedSeat?'시간 제한 없음':`${Math.ceil(seconds/60)}분 남음`}</small></span><button aria-label="포인트 상점" onClick={() => open('shop')}><Wallet size={13}/>{wallet.balance.toLocaleString()} P</button></div>
      <div className="controls"><button className={voice.mic ? 'mic-active' : ''} aria-pressed={voice.mic} onClick={requestMic}>{voice.mic ? <Mic size={21}/> : <MicOff size={21}/>}<span>{voice.pending ? '연결 중' : voice.interrupted ? '마이크 일시 중단' : voice.mic ? '마이크 켜짐' : '마이크 꺼짐'}</span></button><button className={speaker ? 'speaker-active' : ''} aria-pressed={speaker} onClick={toggleSpeaker}><Speaker size={21}/><span>{speaker ? '스피커 켜짐' : '스피커 꺼짐'}</span></button><button className={soundOn ? 'sound-active' : ''} aria-pressed={soundOn} onClick={() => {mesh.resume();setSoundOn(v=>!v);}}>{soundOn ? <Volume2 size={21}/> : <VolumeX size={21}/>}<span>{soundOn ? '소리 켜짐' : '소리 꺼짐'}</span></button><button className="order-control" disabled={busy||!!secret&&secret.phase!=='active'||!!secretArrival} onClick={() => {setSelection(wallet.drinkId || 'highball'); open('menu');}}><Wine size={21}/><span>한 잔 더</span></button></div>
    </section>}
  </main>
      {screen === 'bar' && voiceVersion && hasVoiceConsent && <p className="voice-safety-notice">{config?.fullVoiceReady ? '신고 보호 · 들리는 대화 음성 보관 중' : '신고 보호 · 최근 20초 기기 임시 보관 · 신고 시 선택 제출'}</p>}
      {sheet==='couple-games'&&<CoupleGamePicker onClose={closeSheet} games={[
        {id:'cups',title:ownShellGame?.kind==='dice'?'야바위':ownShellGame?(ownShellGame.phase==='revealed'?'야바위 결과 닫기':'야바위 그만하기'):'야바위',description:ownShellGame?'게임을 마치고 이야기 이어가요.':'공이 든 컵을 함께 찾아요.',disabled:!shellEnabled||ownShellGame?.kind==='dice'||!ownShellGame&&!gameAvailability.cupEnabled},
        {id:'dice',title:ownShellGame?.kind==='dice'?(ownShellGame.phase==='revealed'?'주사위 결과 닫기':'주사위 그만하기'):'럭키 주사위',description:ownShellGame?.kind==='dice'?'게임을 마치고 이야기 이어가요.':'각자 홀짝을 고르고 승부해요.',disabled:!shellEnabled||!!ownShellGame&&ownShellGame.kind!=='dice'||!ownShellGame&&!gameAvailability.cupEnabled},
        {id:'magic',title:magicRound?.players.includes(me)?'카드 마술 그만하기':'카드 마술',description:magicRound?.players.includes(me)?'마술을 마치고 이야기 이어가요.':'마음속으로 고른 카드를 맞혀봐요.',disabled:!magicEnabled||!magicRound?.players.includes(me)&&!gameAvailability.canStartMagic}
      ]} onChoose={async id=>{if(id==='magic'){if(magicRound?.players.includes(me)){try{await run('table-magic',{op:'cancel',roundId:magicRound.id,version:magicRound.version});setSheet(null);}catch(e){fail(e);}}else await startMagic();}else{try{await run('shell-game',ownShellGame?{op:ownShellGame.phase==='revealed'?'dismiss':'cancel',roundId:ownShellGame.id,personal:!!ownShellGame.personal,kind:ownShellGame.kind||'cups'}:{op:'start',kind:id==='dice'?'dice':'cups'});setSheet(null);}catch(e){fail(e);}}}}/>}
      {['magic-start','magic-info','shell-start','dice-start'].includes(sheet)&&<TableGameDialog kind={sheet==='dice-start'?'dice':sheet==='shell-start'?'cups':'magic'} offer={sheet!=='magic-info'} onClose={closeSheet} canTry={['shell-start','dice-start'].includes(sheet)?gameAvailability.personalCupEnabled:gameAvailability.canStartMagic} onTry={()=>['shell-start','dice-start'].includes(sheet)?startSoloShell(sheet==='dice-start'?'dice':'cups'):startMagic({personal:true})} onWatch={closeSheet}/>}
      <BottomSheet open={!!sheet&&!['couple-games','magic-start','magic-info','shell-start','dice-start'].includes(sheet)} onClose={closeSheet} ariaLabelledBy="sheet-title" className={`app-bottom-sheet${sheet === 'profile' ? ' profile-bottom-sheet' : ''}${sheet === 'welcome-intro' ? ' welcome-bottom-sheet' : ''}${screen === 'bar' && BAR_SHEETS.has(sheet) ? ' bar-bottom-sheet' : ''}`}>
      <div key={sheet} className={`sheet sheet-compact ${sheet === 'welcome-intro' ? 'sheet-welcome' : ''} ${sheet === 'guest' ? 'sheet-guest' : ''} ${sheet === 'profile' ? 'sheet-profile' : ''} ${!SCREEN_PROFILE_PHOTO_ONLY && sheet === 'verify-profile' ? 'sheet-camera' : ''} ${sheet === 'region-request' ? 'sheet-region-request' : ''}`} onKeyDown={sheet === 'bar-view' || sheet === 'bar-seats' ? handleBarSheetKeys : undefined}>
      {sheet==='welcome-intro'&&<WelcomeLanding drinks={drinks} busy={busy} paused={server?.safetyPaused} onEnter={()=>{const intent=loginIntent||{kind:'search'};requestLogin(intent);}}/>}
      {import.meta.env.DEV&&sheet==='login'&&!insideToss()&&config?.devLogin&&<LoginPrompt phoneRequired={!!config?.contactBlockingReady} local={!!config?.devLogin&&!insideToss()} intent={loginIntent} busy={busy} onContinue={completeLogin} onCancel={closeSheet}/>}
      {sheet==='secret-invite'&&selectedGuest&&<SecretInviteFields target={selectedGuest} balance={wallet.balance} busy={busy} onSend={async()=>{try{await secretAction({op:'invite',targetId:selectedGuest.id});setSheet(null);}catch(e){fail(e);}}}/>}
      {sheet==='secret-receive'&&secret?.phase==='invited'&&<SecretInviteFields receiving secret={secret} busy={busy} onAccept={async()=>{try{await secretAction({op:'accept',id:secret.id});setSheet(null);}catch(e){fail(e);}}} onDecline={async permanent=>{try{await secretAction({op:'decline',id:secret.id,permanent});setSheet(null);}catch(e){fail(e);}}}/>}
      {sheet==='secret-leave'&&<><SheetTitle>바로 돌아갈까요?</SheetTitle><p className="sheet-description">한 명이 나가면 둘만의 시간이 끝나요. 이용 중인 룸의 남은 시간은 환급되지 않아요. 돌아올 때는 빈자리에 앉고, 만석이면 로비에서 기다려요.</p><div className="secret-sheet-actions"><button onClick={closeSheet}>머무르기</button><button onClick={async()=>{try{await secretAction({op:'leave',id:secret.id});setSheet(null);}catch(e){fail(e);}}}>바로 돌아가기</button></div></>}

      {sheet==='table-games'&&<><SheetTitle>혼자 기다리는 동안</SheetTitle><p className="sheet-description">손님을 기다리며 가볍게 즐겨보세요.</p><div className="settings-list table-game-list">
        {shellEnabled&&<button disabled={!gameAvailability.personalCupEnabled} onClick={()=>open('dice-start')}>럭키 주사위 · 내가 해보기<ArrowRight size={16}/></button>}
        {shellEnabled&&<button disabled={!gameAvailability.personalCupEnabled} onClick={()=>open('shell-start')}>야바위 · 내가 해보기<ArrowRight size={16}/></button>}
        {magicEnabled&&<button disabled={!gameAvailability.canStartMagic} onClick={()=>startMagic()}>카드 마술 · 내가 해보기<ArrowRight size={16}/></button>}
        {[['coaster','잔 놓기'],['memory','코스터 기억하기'],['count','잔 수 맞히기']].map(([id,label])=><button key={id} disabled={!gameAvailability.soloEnabled} onClick={()=>{setWaitingGameType(id);closeSheet();setGameVisitId(visit.id);}}>{label}<ArrowRight size={16}/></button>)}
      </div></>}
      {sheet === 'bar-view'  && <><SheetTitle>바 시점</SheetTitle><BarViewOptions lockedFirst={shellFirstLocked||(magicWatching&&magicParticipant&&magicRound?.phase!=='revealed')} view={barView} onChange={view => {selectBarView(view); closeSheet();}}/></>}
      {sheet === 'bar-seats' && <><SheetTitle>자리 선택</SheetTitle><div className="bar-seat-options">
        {positions.map((_, index) => {
          const person = guests.find(guest => guest.seat === index);
          const mine = index === seat;
          const name = mine ? '내 자리' : person?.nickname || '빈자리';
          return <button key={index} type="button" autoFocus={mine} disabled={!mine && !person && (seatFrozen || sceneMoving)}
            onClick={() => {setSheet(null);selectBarSeat(index);}}>
            <span>{index === 11 ? '사장 자리' : `${index + 1}번`}</span><strong>{name}</strong>
            {mine ? <Check size={16} aria-hidden="true"/> : person ? <UserRound size={16} aria-hidden="true"/> : <Plus size={16} aria-hidden="true"/>}
          </button>;
        })}
      </div></>}
      {sheet === 'quick-region' && <>
        <SheetTitle>선호 지역</SheetTitle>
        <div className="quick-region-options" role="group" aria-label="지역 선택">
          {REGIONS.map(name => <button key={name} type="button" aria-pressed={name === region}
            onClick={() => { setRegion(name); cancelQuickSearch(); closeSheet(); }}>
            <span>{name}</span>{name === region && <Check size={20} aria-hidden="true"/>}
          </button>)}
          <button type="button" onClick={() => {
            setRequestedRegion(''); setCustomRegion(''); setShowCustomRegion(false); open('region-request');
          }}>+ 지역 추가 요청</button>
        </div>
      </>}
      {sheet==='quick-safety'&&<>
        <SheetTitle>안전한 대화 가이드</SheetTitle>
        <div className="quick-safety-rules">
          <p className="sheet-description"><strong>위험한 행동</strong><br/>성희롱, 욕설·협박, 금전 요구</p>
          <p className="sheet-description"><strong>상대를 존중해 주세요</strong><br/>혐오·차별, 연락처 강요, 거절 후 반복되는 요구</p>
        </div>
        <p className="sheet-description">불편하면 바로 신고해 주세요. 신고 사유는 상대에게 공개되지 않으며, 운영자가 검토해 조치해요.</p>
        <div className="settings-list"><button onClick={()=>{setLegalSrc(COMMUNITY_POLICY_URL);open('legal-doc');}}>커뮤니티 가이드라인 보기<ArrowRight size={16}/></button></div>
        <div className="sheet-inline-cta"><Button display="block" onClick={closeSheet}>확인</Button></div>
      </>}
      {(sheet === 'welcome' || sheet === 'menu') && <><p className="eyebrow">{isWelcome ? (room?.firstGuest ? `${room.region} · 첫 손님으로 입장` : `${room?.region} ${room?.number}호점 입장`) : '메뉴판'}</p><SheetTitle>{isWelcome ? '어떤 음료로 시작할까요?' : inSecret?'둘이 조금 더 함께할까요?':'한 잔 더 하고 갈까요?'}</SheetTitle>{!(isWelcome&&(room?.firstGuest||menuFree))&&<p className="sheet-description">{isWelcome ? (menuFree ? (couponActive?'무료 이용 기간에는 입장 포인트가 차감되지 않아요.':'구독 중이면 입장에 포인트가 차감되지 않아요.') : '입장 시 포인트가 차감돼요.') : inSecret?'내 포인트로 주문하고, 두 사람의 시간이 함께 늘어나요.':'주문한 잔은 내 사진 옆에 놓여요.'}</p>}<div className="menu">{drinks.filter(item => !isWelcome || item.id !== 'wine-hour').map(item => <button className={selection === item.id ? 'chosen' : ''} key={item.id} aria-pressed={selection === item.id} onClick={() => {setSelection(item.id);secretOrderRequest.current=null;setError('');}}><div className="drink-illustration"><Glass id={item.id}/></div><span><strong>{item.name}</strong><small>{item.note}</small><em>{`${inSecret?'둘이 함께 ':'+'}${item.minutes}분`}</em></span><span className="menu-price">{isWelcome ? (room?.firstGuest&&menuFree?'0 P':`입장 ${item.price.toLocaleString()}P`) : `${(inSecret?secretDrinkPrice(item):item.price).toLocaleString()} P`}{selection === item.id && <Check size={16}/>}</span></button>)}</div><div className="order-summary"><span>보유 포인트<b>{wallet.balance.toLocaleString()} P</b></span><span>{menuFree ? (couponActive?'쿠폰 이용':'구독 이용') : (isWelcome ? '입장 후 남는 포인트' : '주문 후 남는 포인트')}<strong>{menuFree ? '0 P' : `${Math.max(0,wallet.balance-price).toLocaleString()} P`}</strong></span></div><p className="digital-note">음료는 취향을 표현하는 아이템이에요.</p>{!menuFree && wallet.balance<price?<><div className="insufficient-state"><strong>{(price-wallet.balance).toLocaleString()}P가 더 필요해요</strong><span>충전 후 {isWelcome ? '입장' : '주문'}할 수 있어요.</span></div><Button className="sheet-recharge-cta" size="xlarge" display="block" onClick={()=>open('shop')}>포인트 충전하기</Button><p className="footnote">충전 후 선택한 음료로 이용해요.</p></>:<div className="sheet-inline-cta"><Button size="xlarge" display="block" disabled={busy} onClick={confirmOrder}>{menuFree ? (isWelcome ? `${chosen.minutes}분 입장하기` : `주문 · ${chosen.minutes}분 연장`) : (isWelcome ? `${price.toLocaleString()} 포인트로 ${chosen.minutes}분 입장하기` : `${price.toLocaleString()}P로 주문 · ${inSecret?'둘이 ':''}${chosen.minutes}분 연장`)}</Button>{!menuFree&&!(isWelcome&&room?.firstGuest)&&(isWelcome||inSecret)&&<p className="footnote">{isWelcome?(leftover?'다른 호점에 입장하면 남은 이용시간은 끝나요.':'바를 나가도 이 호점 이용시간은 이어져요.'):'주문한 잔은 내 자리에 놓여요.'}</p>}</div>}</>}
      {sheet === 'preview' && previewRoom && <><p className="eyebrow">{previewRoom.region} {previewRoom.number}호점</p><SheetTitle>{previewGuests ? '지금 이 바의 손님들' : previewRoom.quickOfferId ? '입장 가능한 자리가 없어졌어요' : '들어가기 전에 살짝 볼까요?'}</SheetTitle>{previewGuests ? <><p className="sheet-description">미리보기 시점에 확인된 손님들이에요. 입장할 때는 달라질 수 있어요.</p><div className="preview-portraits">{previewGuests.map(g => <div key={g.id} className={g.gender}><img src={g.photo} alt={previewOffer ? g.nickname : '미리보기 손님'}/></div>)}</div>{previewOffer && <p className="sheet-description">{previewOffer.guest.nickname}</p>}{rooms[previewRoom.region].find(r => r.number === previewRoom.number)?.count === CAPACITY ? <Button size="xlarge" display="block" disabled={server?.safetyPaused} onClick={()=>requestWaitlist(previewRoom)}>{waitlistLabel(previewRoom)}</Button> : <Button size="xlarge" display="block" onClick={() => requestEntry(previewRoom)}>이 바에 입장하기</Button>}</> : previewRoom.quickOfferId ? <Button display="block" onClick={closeSheet}>닫기</Button> : <><div className="locked-preview"><LockKeyhole size={29}/><span>미리보기로 손님 사진을 확인해요.</span></div><p className="sheet-description">입장·자리 예약은 포함되지 않아요.</p><div className="order-summary"><span>보유 포인트<b>{wallet.balance.toLocaleString()} P</b></span><span>{subscription ? (couponActive?'쿠폰 이용':'구독 이용') : '구매 후 남는 포인트'}<strong>{subscription ? '0 P' : `${Math.max(0,wallet.balance-500).toLocaleString()} P`}</strong></span></div><Button size="xlarge" display="block" disabled={!subscription && wallet.balance < 500} onClick={buyPreview}>{subscription ? '미리보기' : '500P로 미리보기'}</Button></>}</>}
      {sheet === 'incoming' && incoming && <><p className="eyebrow">자리 양보 요청</p><SheetTitle>자리 바꿔주실래요?</SheetTitle><p className="sheet-description">다른 손님이 지금 내 자리를 부탁했어요.<br/>{incomingSeconds}초 안에 수락하면 500P를 받아요.<br/>오늘 남은 보상 {Math.max(0,DAILY_SWAP_REWARD_LIMIT-dailySwapRewards)}회</p><div className="swap-reward"><ArrowLeftRight size={24}/><strong>+500 P</strong><span>수락과 동시에 적립</span></div><div className="actions"><Button color="dark" variant="weak" disabled={busy} onClick={() => respondSwap(false)}>거절하기</Button><Button size="xlarge" disabled={busy || dailySwapRewards >= DAILY_SWAP_REWARD_LIMIT} onClick={() => respondSwap(true)}>{dailySwapRewards >= DAILY_SWAP_REWARD_LIMIT ? '오늘 보상 한도에 도달했어요' : '양보하고 500P 받기'}</Button></div><div className="sheet-inline-cta"><Button display="block" color="dark" variant="weak" disabled={busy} onClick={() => respondSwap(false,true)}>이 자리에서는 자동 거절</Button></div></>}
      {sheet === 'gift-send' && selectedGuest && chosen && <>
        <p className="eyebrow">한 잔 보내기</p>
        <SheetTitle>{selectedGuest.nickname || '손님'}님께 어떤 한 잔을 보낼까요?</SheetTitle>
        <p className="sheet-description">상대가 받으면 내 포인트가 차감되고, 상대에게 음료와 이용시간이 추가돼요.</p>
        <div className="menu">
          {drinks.map(drink => <button key={drink.id} type="button" className={selection === drink.id ? 'chosen' : ''}
            aria-pressed={selection === drink.id} onClick={() => {setSelection(drink.id); setError('');}}>
            <div className="drink-illustration"><Glass id={drink.id}/></div>
            <span><strong>{drink.name}</strong><em>+{drink.minutes}분</em></span>
            <span className="menu-price">{drink.price.toLocaleString()}P</span>
          </button>)}
        </div>
        <Button size="xlarge" display="block" disabled={busy || !!outgoingGift || wallet.balance < chosen.price} onClick={sendDrinkGift}>
          {wallet.balance < chosen.price ? '포인트가 부족해요' : `${chosen.price.toLocaleString()}P로 한 잔 보내기`}
        </Button>
      </>}
      {sheet === 'gift-receive' && reviewedGift && offeredDrink && <>
        <p className="eyebrow">도착한 한 잔</p>
        <SheetTitle>저쪽 {giftSender?.nickname ? `${giftSender.nickname}님` : '손님'}이 사는 겁니다.</SheetTitle>
        <div className="order-summary">
          <span>{offeredDrink.name}<b>이용시간 +{offeredDrink.minutes}분</b></span>
          <Glass id={offeredDrink.id} minutes={offeredDrink.minutes}/>
        </div>
        <div className="actions">
          <Button variant="weak" disabled={busy} onClick={() => respondToDrinkGift(false)}>괜찮아요</Button>
          <Button size="xlarge" disabled={busy} onClick={() => respondToDrinkGift(true)}>감사히 받을게요</Button>
        </div>
      </>}
      {sheet === 'seat-request' && selectedGuest && <><p className="eyebrow">자리 양보 부탁</p><SheetTitle>자리 양보를 부탁할까요?</SheetTitle><p className="sheet-description">상대가 수락하면 500P를 보내고 서로 자리를 바꿔요.<br/>거절하거나 취소하면 포인트는 사용되지 않아요.<br/>같은 자리에는 한 번만 부탁할 수 있어요.<br/>오늘 남은 요청 {Math.max(0,DAILY_SWAP_REQUEST_LIMIT-dailySwapRequests)}회</p><div className="order-summary"><span>보유 포인트<b>{wallet.balance.toLocaleString()} P</b></span><span>수락 후 남는 포인트<strong>{Math.max(0,wallet.balance-500).toLocaleString()} P</strong></span></div><Button size="xlarge" display="block" disabled={wallet.balance < 500 || !!outgoing || dailySwapRequests >= DAILY_SWAP_REQUEST_LIMIT || (seatRequestCounts[`${selectedGuest.id}:${selectedGuest.seat}`] || 0) >= 1} onClick={sendSeatRequest}>{dailySwapRequests >= DAILY_SWAP_REQUEST_LIMIT ? '오늘 요청 한도에 도달했어요' : (seatRequestCounts[`${selectedGuest.id}:${selectedGuest.seat}`] || 0) >= 1 ? '이미 요청했어요' : '500 포인트로 자리 양보 부탁하기'}</Button></>}
      {sheet==='shop'&&<><SheetTitle>지갑</SheetTitle><h3 className="section-title wallet-balance-title">내 포인트</h3><div className="point-balance"><Coins size={24}/><strong>{wallet.balance.toLocaleString()}<small> P</small></strong></div>
        <h3 className="section-title">포인트 모으기</h3>
        <div className="shop-list">
          <div className="shop-row"><span><strong>매일 출석</strong><small>광고 보고 하루 한 번 1,000P</small></span><Button size="small" variant="weak" disabled={wallet.attendanceDate===today || adInProgress} onClick={attendance}>{wallet.attendanceDate===today?'완료':adInProgress?'시청 중…':'광고 보기'}</Button></div>
          <div className="shop-row"><span><strong>자리 양보</strong><small>요청을 수락하고 자리를 바꾸면</small></span><b>+500P</b></div>
        </div>
        <h3 className="section-title">포인트 충전</h3><p className="shop-note">많이 충전할수록 보너스를 받아요.</p><div className="point-packs">{POINT_PACKS.map(pack=><button key={pack.points} onClick={()=>{setShopPack(pack);open('charge');}}><span>{pack.points.toLocaleString()} P {pack.bonus>0&&<em>{pack.label}</em>}</span><strong>{pack.won.toLocaleString()}원 <ArrowRight size={15}/></strong></button>)}</div>
        <h3 ref={subscriptionSection} className="section-title">정기 구독</h3><div className={`subscription-card ${subscriptionCancelAt?'is-canceling':''}`}><div><strong>{paidSubscription?subscriptionCancelAt?'해지됨':'이용 중':`${SUBSCRIPTIONS[0].price.toLocaleString()}원`}</strong><small>{subscriptionCancelAt?`${subscriptionEndLabel()}까지 이용할 수 있어요.`:'입장·연장·미리보기 제한 없이 사용'}</small></div><Button size="small" variant="weak" onClick={requestSubscriptionChange}>{paidSubscription?'해지 방법':'시작하기'}</Button></div><p className="shop-note">매월 자동 결제돼요. 해지는 토스 결제 내역에서 할 수 있어요.</p><h3 className="section-title">이렇게 사용해요</h3><div className="shop-list point-uses"><span>입장<strong>500P</strong></span><span>시간 연장<strong>기본 {defaultDrinkMinutes}분 · 500P</strong></span><span>손님 미리보기<strong>500P</strong></span><span>자리 양보 부탁<strong>수락 시 500P</strong></span></div>
        <h3 className="section-title">최근 내역 <small className="history-limit">{historyLimit===10?'최근 10건':`${Math.min(historyLimit,ledgerCount)}건`}</small></h3><div className="point-history">{ledger.length===0&&<p className="shop-note point-history-empty">아직 포인트 내역이 없어요.</p>}{ledger.slice(0,historyLimit).map((item,index)=><div key={item.id}><span className="history-item-label"><strong>{item.label}</strong><small>{formatHistoryDate(item.date || Date.now() - index * 86400000)}</small></span><b className={item.amount>0?'earned':''}>{item.amount>0?'+':''}{item.amount.toLocaleString()} P</b></div>)}</div>{ledgerCount>10&&<div className="history-actions">{historyLimit===10?<Button size="small" variant="weak" display="block" onClick={()=>setHistoryLimit(Math.min(30,ledgerCount))}>전체 내역 보기</Button>:<>{historyLimit>=ledgerCount&&<p className="history-complete">모든 내역을 보고 있어요.</p>}<Button size="small" variant="weak" display="block" onClick={()=>setHistoryLimit(10)}>최근 10건만 보기</Button>{historyLimit<ledgerCount&&historyLimit<100&&<Button size="small" variant="weak" display="block" onClick={()=>setHistoryLimit(v=>Math.min(v+20,ledgerCount,100))}>더 불러오기</Button>}</>}</div>}
        <CouponRegistration history={couponHistory} loading={couponHistoryLoading} historyError={couponHistoryError} onClaim={code=>{track('coupon_submit');return run('coupon-claim',{code}).catch(error=>{track('coupon_error');throw error;});}}/></>}
      {sheet==='charge'&&<><SheetTitle>포인트 충전</SheetTitle><div className="point-balance"><Coins size={24}/><strong>{shopPack.points.toLocaleString()} P</strong></div><div className="order-summary"><span>상품 금액<strong>{shopPack.won.toLocaleString()}원</strong></span><span>충전 후 포인트<b>{(wallet.balance+shopPack.points).toLocaleString()} P</b></span></div><p className="sheet-description">토스에서 결제해요.</p><Button display="block" disabled={busy} onClick={buyPoints}>{busy ? '결제 진행 중…' : '결제하고 충전하기'}</Button><Button display="block" variant="weak" color="dark" onClick={()=>open('shop')}>다른 상품 보기</Button></>}
      {sheet==='subscription-confirm'&&<><p className="eyebrow">정기 구독</p><SheetTitle>정기 구독을 시작할까요?</SheetTitle><p className="sheet-description">{`매월 ${SUBSCRIPTIONS[0].price.toLocaleString()}원이 자동 결제되고, 입장·연장·미리보기를 제한 없이 이용할 수 있어요.`}</p><div className="actions"><Button color="dark" variant="weak" onClick={()=>setSheet('shop')}>취소</Button><Button size="xlarge" onClick={confirmSubscriptionChange}>구독 시작하기</Button></div></>}
      {sheet==='subscription-cancel-guide'&&<><p className="eyebrow">정기 구독</p><SheetTitle>해지는 토스에서 할 수 있어요</SheetTitle><p className="sheet-description">토스 결제 내역에서 구독을 해지해 주세요. 해지 후에도 남은 기간은 이용할 수 있어요. 같은 화면에서 자동 결제를 다시 켤 수 있어요.</p><Button size="xlarge" display="block" onClick={()=>setSheet('shop')}>확인</Button></>}
      {sheet==='notifications'&&<><SheetTitle>알림</SheetTitle>{notifications.length===0?<p className="sheet-description">새로운 알림이 없어요.</p>:<div className="notification-list">{notifications.map(item=><button key={item.id} onClick={()=>openNotification(item)}><Bell size={17}/><span><strong>{item.title}</strong><small>{item.body}</small></span><ArrowRight size={16}/></button>)}</div>}</>}
      {sheet === 'profile' && <><div className="profile-sheet-content"><div className="sheet-heading-row"><div><p className="eyebrow">내 프로필</p><SheetTitle>프로필을 설정해 주세요</SheetTitle></div></div><p className="sheet-description">사진과 닉네임은 다른 손님에게 보여요.</p><input ref={upload} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto}/><button className="upload" onClick={() => upload.current.click()}>{profile.photo ? <img src={profile.photo} alt="선택한 내 사진"/> : <Camera size={30}/>}<span>{profile.photo ? '사진 바꾸기' : '사진 등록하기'}</span></button>{photoSelectionError ? <p className="photo-note is-error" role="alert">{photoSelectionError}</p> : !SCREEN_PROFILE_PHOTO_ONLY && photoRetryHint ? <p className="photo-retry-note" role="status">{photoRetryHint}</p> : <p className={`photo-note${(SCREEN_PROFILE_PHOTO_ONLY ? screenedProfileReady && photoCheck!=='checking' : profileVerified && photoCheck!=='checking' && !photoDraft) ? ' is-ok' : ''}`}>{photoCheck==='checking' ? '사진을 확인하고 있어요.' : SCREEN_PROFILE_PHOTO_ONLY ? (screenedProfileReady ? '사진을 확인했어요.' : '본인 얼굴이 보이는 사진을 올려 주세요.') : accountPhotoVerified ? (photoDraft ? '얼굴이 보이는 사진을 올려 주세요.' : '얼굴 확인을 완료했어요.') : photoCheck==='ok' ? '촬영으로 얼굴을 확인해 주세요.' : '본인 얼굴 사진을 사용해 주세요.'}</p>}<label className="profile-field"><span>닉네임</span><input value={profile.nickname} maxLength={16} aria-invalid={!!nicknameError} onChange={e=>setProfile(v=>({...v,nickname:e.target.value}))} placeholder="닉네임을 입력해 주세요"/>{nicknameError&&<small className="field-error">{nicknameError}</small>}</label><div className="gender-choice">{[['male','남성'],['female','여성']].map(([value,label]) => <button key={value} aria-pressed={profile.gender === value} className={profile.gender === value ? `selected ${value}` : ''} onClick={() => setProfile(v => ({...v,gender:value}))}>{label}{profile.gender === value && <Check size={17}/>}</button>)}</div>{!SCREEN_PROFILE_PHOTO_ONLY && <p className="profile-save-note">{profileVerified ? '변경한 내용을 저장해 주세요.' : '사진을 저장하려면 얼굴 확인이 필요해요.'}</p>}</div><div className="profile-sheet-footer"><Button size="xlarge" display="block" disabled={busy || !profile.photo || !profile.gender || !!nicknameError || photoCheck==='checking' || (SCREEN_PROFILE_PHOTO_ONLY ? !canSaveProfile : (!profileVerified && photoCheck!=='ok'))} onClick={() => canSaveProfile ? saveProfile() : open('verify-profile')}>{SCREEN_PROFILE_PHOTO_ONLY || profileVerified ? '프로필 저장하기' : '얼굴 확인하기'}</Button></div></>}
      {!SCREEN_PROFILE_PHOTO_ONLY && sheet === 'verify-profile' && <><p className="eyebrow">본인 얼굴 확인</p><SheetTitle>실제 얼굴을 촬영해 주세요</SheetTitle>{verificationState==='ready' && <FaceCaptureNotice/>}<div className={`camera-preview verification-camera is-${verificationGuide.stage}`}><video ref={cameraVideo} className="camera-video-hidden" muted playsInline disablePictureInPicture controls={false} webkit-playsinline="true" x-webkit-airplay="deny" tabIndex={-1} aria-hidden="true"/><canvas ref={cameraView} className="camera-view" aria-label="본인 얼굴 촬영 화면"/><i className={`camera-guide motion-${verificationGuide.motion || 'none'}`} aria-hidden="true"/><canvas ref={cameraCanvas} hidden/><CameraVerificationStatus guide={verificationGuide} message={verificationMessage} state={verificationState} elapsed={Math.max(0,Math.floor((now-verificationStartedAt)/1000))}/></div><div className="camera-actions">{verificationState==='verified'?<Button size="xlarge" display="block" disabled={!faceConsent||!photoProof||busy} onClick={saveProfile}>프로필 저장하기</Button>:verificationState==='unavailable'?<Button size="xlarge" display="block" onClick={() => { setSheetState(null); setTimeout(() => setSheetState('verify-profile'), 0); }}>권한 다시 요청하기</Button>:verificationState==='ready'?<FaceCaptureConsent retry={verificationGuide.stage==='error'} onCapture={() => {changeFaceConsent(true);captureVerification();}}/>:<Button size="xlarge" display="block" disabled>{verificationState==='checking'?'얼굴 확인 중…':'카메라 준비 중…'}</Button>}{verificationState==='checking'&&<button type="button" className="camera-cancel" onClick={cancelVerification}>검사 중단</button>}</div></>}
      {sheet === 'account-transfer'&&<AccountTransferCode info={accountTransfer} now={now} onCopy={copyAccountTransfer} onRenew={createAccountTransfer} busy={busy}/>}
      {sheet==='contact-blocks'&&<ContactBlocking ref={contactBlocking} run={run} onLogin={()=>{clearSession();setServer(null);previousState.current=null;setScreen('lobby');requestLogin({kind:'sheet',sheet:'contact-blocks'});}}/>}
      {sheet === 'settings' && <><p className="eyebrow">설정</p><SheetTitle>도움이 필요하신가요?</SheetTitle><p className="sheet-description">서비스 이용과 계정을 관리할 수 있어요.</p><div className="settings-group"><span>도움말</span><div className="settings-list"><button onClick={()=>open('support')}>고객센터<ArrowRight size={16}/></button><button onClick={()=>open('inquiry')}>신고·문의·건의<ArrowRight size={16}/></button><button onClick={()=>open('legal')}>약관 및 정책<ArrowRight size={16}/></button>{member&&voiceVersion&&<button disabled={busy} onClick={revokeVoiceConsent}>음성 안전 처리 동의 철회<ArrowRight size={16}/></button>}</div></div><div className="settings-group"><span>알림</span><div className="settings-list"><div className="settings-toggle"><span><strong>빈자리 알림</strong><small>신청한 곳에서 자리가 나면 알려드려요.</small></span><button type="button" role="switch" aria-label="빈자리 알림" aria-checked={waitlistAlerts||waitlist.length>0} className={`alert-switch${waitlistAlerts||waitlist.length>0?' is-on':''}`} onClick={()=>setWaitlistAlertEnabled(!(waitlistAlerts||waitlist.length>0))}><i/></button></div></div></div><div className="settings-group"><span>계정 및 결제</span><div className="settings-list">{ANDROID_ACCOUNT_LINK_VISIBLE&&config?.accountTransferReady&&insideToss()&&<button disabled={busy} onClick={createAccountTransfer}>Android 계정 연결<ArrowRight size={16}/></button>}{config?.contactBlockingReady&&<button onClick={()=>open('contact-blocks')}>지인 차단<ArrowRight size={16}/></button>}<button onClick={openSubscriptionManager}>결제·정기 구독 관리<ArrowRight size={16}/></button>{member&&<button onClick={requestWithdrawal} className="danger-link">회원탈퇴<ArrowRight size={16}/></button>}</div></div></>}
      {sheet === 'region-request' && <><p className="eyebrow">지역 추가 요청</p><SheetTitle>어디에서 만나고 싶나요?</SheetTitle><p className="sheet-description">원하는 지역을 골라 주세요.</p>{REGION_REQUEST_GROUPS.map(group=><div className="region-request-section" key={group.title}><span>{group.title}</span><div className="region-request-grid">{group.options.map(item=><button key={item} className={requestedRegion===item?'selected':''} onClick={()=>{setRequestedRegion(item);setShowCustomRegion(false);}}>{item}</button>)}{group.title==='주요 도시'&&<button style={{borderStyle:'dashed',borderWidth:'1.5px',borderColor:'#b7c0cb'}} className={`custom-region-toggle ${showCustomRegion?'selected':''}`} onClick={()=>{setShowCustomRegion(v=>!v);setRequestedRegion('');}}>직접 입력</button>}</div></div>)}{showCustomRegion&&<input className="custom-region-input" value={customRegion} onChange={e=>setCustomRegion(e.target.value)} placeholder="지역명을 입력해 주세요" maxLength={20}/>}<Button display="block" disabled={!requestedRegion && !(showCustomRegion&&customRegion.trim())} onClick={submitRegion}>이 지역 추가 요청하기</Button><p className="digital-note">요청 건수와 우선순위에 따라 지역을 추가해요.</p></>}
      {sheet === 'legal' && <><p className="eyebrow">약관 및 정책</p><SheetTitle>혼술바 정책</SheetTitle><p className="sheet-description">서비스 이용에 필요한 약관과 정책을 확인할 수 있어요.</p><div className="settings-list">{LEGAL_DOCS.map(([label,href])=><button key={href} onClick={()=>{setLegalSrc(href);open('legal-doc');}}>{label}<ArrowRight size={16}/></button>)}<button onClick={()=>open('music-credits')}>배경음악 출처<ArrowRight size={16}/></button></div></>}
      {sheet === 'legal-doc' && <><p className="eyebrow">약관 및 정책</p><SheetTitle>{LEGAL_DOCS.find(([_,href])=>href===legalSrc)?.[0]||'정책'}</SheetTitle><iframe className="legal-frame" src={legalSrc} title="약관 문서" referrerPolicy="no-referrer"/><Button display="block" variant="weak" color="dark" onClick={()=>open('legal')}>목록으로</Button></>}
      {sheet === 'music-credits' && <>
        <SheetTitle>배경음악 출처</SheetTitle>
        <p className="sheet-description">Kevin MacLeod (Incompetech) · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a><br/>음원 형식을 변환했어요.</p>
        <div className="settings-list">{allBarMusic.map(({title,isrc})=><a key={isrc} href={`https://incompetech.com/music/royalty-free/index.html?isrc=${isrc}`} target="_blank" rel="noreferrer">{title}<ArrowRight size={16}/></a>)}</div>
        <Button display="block" variant="weak" color="dark" onClick={()=>open('legal')}>목록으로</Button>
      </>}
      {sheet === 'support' && <><p className="eyebrow">고객센터</p><SheetTitle>무엇을 도와드릴까요?</SheetTitle><p className="sheet-description">혼술바 이용 중 궁금한 점을 확인하거나 문의를 남겨 주세요.</p><div className="settings-list"><button onClick={()=>{setOpenFaq(null);open('faq')}}>자주 묻는 질문<ArrowRight size={16}/></button><button onClick={()=>open('inquiry')}>문의 남기기<ArrowRight size={16}/></button></div></>}
      {sheet === 'faq' && <><p className="eyebrow">자주 묻는 질문</p><SheetTitle>혼술바 이용 안내</SheetTitle><p className="sheet-description">자주 궁금해하는 내용을 모아봤어요.</p><div className="faq-list">{FAQ_ITEMS.map(([question,answer],index)=><div className={`faq-item ${openFaq===index?'open':''}`} key={question}><button onClick={()=>setOpenFaq(openFaq===index?null:index)}><span>{question}</span>{openFaq===index?<ChevronDown size={17}/>:<ArrowRight size={17}/>}</button>{openFaq===index&&<p>{answer}</p>}</div>)}</div><Button display="block" variant="weak" color="dark" onClick={()=>open('inquiry')}>답을 찾지 못했어요 · 문의하기</Button></>}
      {sheet === 'inquiry' && <><p className="eyebrow">신고·문의·건의</p><SheetTitle>{inquiryType==='건의'?'건의 내용을 남겨 주세요':'문의 내용을 남겨 주세요'}</SheetTitle><p className="sheet-description">확인 후 운영팀이 순서대로 답변드릴게요.</p><div className="form-choice">{['결제·구독 문의','이용 방법 문의','서비스 신고','건의','기타 문의'].map(item=><button key={item} className={inquiryType===item?'selected':''} onClick={()=>setInquiryType(item)}>{item}</button>)}</div><textarea className="support-textarea" value={inquiryMessage} onChange={e=>setInquiryMessage(e.target.value)} placeholder={inquiryType==='건의'?'건의 내용을 입력해 주세요':inquiryType==='서비스 신고'?'신고할 내용을 자세히 입력해 주세요.':'문의 내용을 입력해 주세요.'} maxLength={500}/><div className="form-footer"><span>{inquiryMessage.length}/500</span><Button size="large" disabled={busy||!inquiryMessage.trim()} onClick={submitInquiry}>{inquiryType==='서비스 신고'?'신고 접수하기':inquiryType==='건의'?'건의 접수하기':'문의 접수하기'}</Button></div></>}
      {sheet === 'inquiry-detail' && selectedInquiry && <><p className="eyebrow">문의 답변</p><SheetTitle>운영팀 답변</SheetTitle><div className="inquiry-message"><small>{selectedInquiry.type}</small><p>{selectedInquiry.message}</p></div><div className="inquiry-answer"><strong>운영팀</strong><p>{selectedInquiry.answer || '확인 중이에요. 답변은 알림으로 알려드려요.'}</p></div><Button display="block" variant="weak" color="dark" onClick={()=>open('inquiry')}>문의 남기기</Button></>}
      {(sheet === 'withdraw-subscription' || (sheet === 'withdraw' && mustCancelSubscription)) && <>
        <p className="eyebrow">회원탈퇴</p>
        <SheetTitle>구독을 먼저 해지해 주세요</SheetTitle>
        <p className="sheet-description">해지한 뒤 혼술바 설정에서 다시 탈퇴할 수 있어요.</p>
        <Button size="xlarge" display="block" onClick={openCancellationFaq}>FAQ에서 해지 방법 보기</Button>
      </>}
      {sheet === 'withdraw' && !mustCancelSubscription && <>
        <p className="eyebrow">회원탈퇴</p>
        <SheetTitle>정말 탈퇴할까요?</SheetTitle>
        <p className="sheet-description">탈퇴하면 프로필·이용 기록을 복구할 수 없어요.</p>
        <div className="actions">
          <Button color="dark" variant="weak" onClick={closeSheet}>취소</Button>
          <Button size="xlarge" disabled={busy} onClick={withdraw}>탈퇴하기</Button>
        </div>
      </>}
      {sheet === 'move' && <><SheetTitle>옆자리 분께 인사하고 갈까요?</SheetTitle><div className="actions"><Button color="dark" variant="weak" onClick={() => setSheet(null)}>머무르기</Button><Button size="xlarge" onClick={() => commitMove(pendingSeat)}>자리 옮기기</Button></div></>}
      {sheet === 'guest' && selectedGuest && <><div className="guest-photo">{!reportedIds.has(selectedGuest.id) && selectedGuest.photo ? <>
          <button type="button" className="guest-photo-trigger" aria-label="프로필 사진 크게 보기"
            aria-haspopup="dialog" onClick={() => guestPhotoDialog.current.showModal()}>
            <img src={selectedGuest.photo} alt=""/>
            <span className="guest-photo-zoom"><ZoomIn size={14} aria-hidden="true"/></span>
          </button>
          <dialog ref={guestPhotoDialog} className="guest-photo-dialog" aria-label="손님 프로필 사진"
            onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
            <div className="guest-photo-full">
              <img src={selectedGuest.photo} alt="손님 프로필 사진" loading="lazy"/>
              <button type="button" aria-label="확대 사진 닫기" onClick={() => guestPhotoDialog.current.close()}>
                <X size={22} aria-hidden="true"/>
              </button>
            </div>
          </dialog>
        </> : <UserRound size={32} aria-hidden="true"/>}<Glass id={selectedGuest.drinkId}/></div><SheetTitle>{selectedGuest.nickname || '혼술 친구'}</SheetTitle><p className="guest-meta"><span>{DRINKS.find(d => d.id === selectedGuest.drinkId)?.name} 마시는 중</span><span aria-hidden="true">·</span><span>{partners[selectedGuest.id]&&partners[selectedGuest.id]!=='me'?'옆자리와 대화 중':mutedGuests.includes(selectedGuest.id)?(reportedIds.has(selectedGuest.id)?'이용자 보호로 연결되지 않아요':'음소거되어 들리지 않아요'):guests.find(guest=>guest.id===selectedGuest.id)?.mic===false&&!mesh.talking.includes(selectedGuest.id)?'마이크가 꺼져 있어요':`내 자리에서 ${Math.round((focusGains[selectedGuest.id] || 0)*100)}%로 들려요`}</span></p>
        {!inSecret&&<>{partners[selectedGuest.id]&&partners[selectedGuest.id]!=='me'?<div className="guest-focus-panel"><MessageCircleMore size={18}/><p>지금 1:1로 대화하고 있어요.<br/>다른 사람에게는 목소리가 들리지 않아요.</p><Button size="large" variant="weak" disabled={waveSent.includes(selectedGuest.id)} onClick={()=>sendWave(selectedGuest)}>{waveSent.includes(selectedGuest.id)?'인사를 남겼어요':'손 흔들기'}</Button></div>:activeFocus===selectedGuest.id?<Button display="block" variant="weak" onClick={()=>{endFocus();setSheet(null);}}>전체 대화로 돌아가기</Button>:<div className="guest-focus-panel"><Button size="large" display="block" disabled={!adjacent(seat,selectedGuest.seat)||!!activeFocus||!!focusRequest||mutedGuests.includes(selectedGuest.id)||seconds===0} onClick={()=>requestFocus(selectedGuest)}>이 옆자리와만 대화하기</Button><p>{!adjacent(seat,selectedGuest.seat)?'바로 옆에 앉아 있을 때 이용할 수 있어요.':'수락하면 둘만 들리고, 자리를 옮기면 전체 대화로 돌아가요.'}</p></div>}</>}
        {server?.secretRoomEnabled&&!inSecret&&!reportedIds.has(selectedGuest.id)&&<Button display="block" variant="weak" disabled={!!secret||!!ownMagic||shellGames.some(game=>game.players.includes(me)||game.players.includes(selectedGuest.id))} onClick={()=>open('secret-invite')}>시크릿 룸 초대 · 3,000P</Button>}
        {!inSecret&&!reportedIds.has(selectedGuest.id) && <Button className="guest-seat-request" size="large" display="block"
          disabled={!!outgoingGift} onClick={() => {setSelection('highball'); open('gift-send');}}>
          <Wine size={17} aria-hidden="true"/>한 잔 보내기
        </Button>}
        {!inSecret&&<><Button className="guest-seat-request" size="large" variant="weak" color="dark" display="block" disabled={!!outgoing || wallet.balance < 500 || reportedIds.has(selectedGuest.id)} onClick={() => open('seat-request')}><ArrowLeftRight size={17}/>이 자리 부탁하기 · 500P</Button></>}<div className="guest-actions"><button onClick={() => {if(reportedIds.has(selectedGuest.id)) return; if(!inSecret&&activeFocus===selectedGuest.id) endFocus();setMutedGuests(v => v.includes(selectedGuest.id) ? v.filter(id => id !== selectedGuest.id) : [...v,selectedGuest.id]);setSheet(null);}}><VolumeX size={15}/>{reportedIds.has(selectedGuest.id) ? '이용자 보호로 연결 제한됨' : mutedGuests.includes(selectedGuest.id) ? '음소거 해제' : selectedGuest.seat===11 ? '사장 음소거' : '음소거'}</button><button disabled={reportedIds.has(selectedGuest.id)} onClick={async()=>{try{await run('block',{targetId:selectedGuest.id});setMutedGuests(ids => [...new Set([...ids, selectedGuest.id])]);setSheet(null);setToast('차단했어요.');}catch(error){fail(error);}}}>차단</button><button onClick={() => open('report')}><Flag size={15}/>신고</button></div></>}
      {sheet === 'voice-consent' && <><SheetTitle>안전한 음성 대화를 위한 안내</SheetTitle><p className="sheet-description">{config?.fullVoiceReady ? '들리는 대화 음성을 신고 대응을 위해 암호화해 24시간 보관해요. 신고에 첨부하면 최대 7일간 보관해요.' : '대화 중 들리는 상대 음성을 최근 최대 20초까지 기기에 임시 보관해요. 퇴장하면 지워지고 신고할 때 선택해 제출할 수 있어요.'}</p><p className="sheet-description">제출된 음성은 암호화해 최대 7일 보관하고 권한 있는 운영자만 신고 조사에 사용해요. 광고·AI 학습에는 사용하지 않아요. 상대도 신고 시 내 음성을 제출할 수 있어요. 동의하지 않아도 로비·고객센터는 이용할 수 있어요.</p><label className="sheet-description"><input type="checkbox" checked={voiceConsentChecked} onChange={e=>setVoiceConsentChecked(e.target.checked)}/> 음성의 임시 보관과 신고 시 제출·운영자 검토에 동의해요. (음성 입장 필수)</label><Button display="block" disabled={!voiceConsentChecked||busy} onClick={agreeVoice}>동의하고 계속하기</Button><Button display="block" variant="weak" disabled={busy} onClick={()=>{setPendingEntry(null);setSheet(null);if(screen==='bar')run('leave').catch(fail);}}>나중에 할게요</Button></>}
      {sheet === 'report' && <><p className="eyebrow">신고하기</p><SheetTitle>어떤 일이 있었나요?</SheetTitle><p className="sheet-description">상황 설명과 이용 기록을 확인해요. 신고만으로 위반이 확정되지는 않아요.</p>{config?.fullVoiceReady ? <label className="sheet-description"><input type="checkbox" checked={attachVoice} onChange={e=>setAttachVoice(e.target.checked)}/> 보관 중인 이 방문의 음성을 신고에 첨부해요.</label> : reportAudio ? <label className="sheet-description"><input type="checkbox" checked={attachVoice} onChange={e=>setAttachVoice(e.target.checked)}/> 상대 음성 최근 {Math.ceil(reportAudio.seconds)}초를 증거로 제출해요. 운영자 검토용으로 최대 7일 보관해요.</label> : null}<div className="form-choice report-choice">{['미성년자 이용 의심','조건만남·성매매·성적 착취','성희롱·협박·스토킹','사진 도용·허위 프로필','욕설·불쾌한 발언','광고·금전 요구','기타'].map(reason=><button key={reason} className={reportReason===reason?'selected':''} onClick={()=>setReportReason(reason)}>{reason}</button>)}</div><textarea className="support-textarea" value={reportMessage} onChange={e=>setReportMessage(e.target.value)} placeholder="기억나는 말·상황을 적어 주세요. (선택)" maxLength={500}/><div className="form-footer"><span>{reportMessage.length}/500</span><Button size="large" disabled={!reportReason || busy} onClick={submitReport}>신고 접수하기</Button></div></>}
      {sheet === 'rejoin' && entryRoom && <><p className="eyebrow">{entryRoom.region} {entryRoom.number}호점</p><SheetTitle>남은 시간으로 다시 입장할까요?</SheetTitle><p className="sheet-description">음료를 다시 고르지 않아도 돼요.</p><div className="actions"><Button color="dark" variant="weak" onClick={() => setSheet(null)}>나중에</Button><Button size="xlarge" onClick={() => rejoinRoom(entryRoom)}>다시 입장하기</Button></div></>}
      {sheet === 'leave' && <><DoorOpen size={28}/><SheetTitle>오늘은 여기까지 할까요?</SheetTitle><p className="sheet-description">{visit?.departureCredit > 0
        ? `${visit.departureMetGuest === false ? '이번 방문에서는 다른 손님을 만나지 않았어요. ' : ''}지금 나가면 ${visit.departureOrderCredit > 0 ? '입장과 추가 주문에' : '입장에'} 쓴 ${visit.departureCredit.toLocaleString()}P를 돌려드리고, 남은 이용시간은 종료돼요.`
        : visit?.departureEndsVisit ? '다른 손님을 만나지 않아 이번 이용은 종료돼요. 차감된 포인트는 없어요.' : '바에서 나간 뒤에도 남은 이용시간은 계속 줄어들어요. 자리가 있으면 남은 시간 안에 같은 곳에 다시 들어갈 수 있어요.'}</p><div className="actions"><Button color="dark" variant="weak" onClick={() => setSheet(null)}>더 머무르기</Button><Button size="xlarge" onClick={leave}>바 나가기</Button></div></>}
      {error && <p className="error" role="alert">{error}</p>}
    </div></BottomSheet>
    {toast && <div className="toast" role="status">{toast}</div>}
  </>;
}
const root = createRoot(document.getElementById('root'));
if (import.meta.env.VITE_QUICK_SEARCH_QA === '1') {
  const QuickSearchQa = React.lazy(() => import('./qa/QuickSearchQa'));
  root.render(<React.Suspense fallback={null}><QuickSearchQa App={App}/></React.Suspense>);
} else {
  root.render(new URLSearchParams(location.search).has('admin') ? <AdminPage/> : <App/>);
}

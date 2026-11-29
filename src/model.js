export const REGIONS = ['서울', '경기', '인천', '부산', '대구'];
export const CAPACITY = 12;
export const BASE_DRINK_MINUTES = 20;
export const DRINK_DURATION_VERSION = '20-40';
export const DRINKS = [
  { id: 'highball', name: '하우스 하이볼', note: '위스키에 탄산, 레몬 한 조각', minutes: BASE_DRINK_MINUTES, price: 500, color: '#ddb76d' },
  { id: 'wine', name: '레드 와인', note: '천천히 마시기 좋은 한 잔', minutes: BASE_DRINK_MINUTES, price: 500, color: '#b75c6b' },
  { id: 'wine-hour', name: '싱글몰트 위스키', note: '깊은 향을 천천히 즐기는 잔', minutes: 40, price: 1000, color: '#9c642f' },
  { id: 'beer', name: '생맥주', note: '차갑게 따른 시원한 맥주', minutes: BASE_DRINK_MINUTES, price: 500, color: '#d99d38' },
  { id: 'whiskey', name: '버번 온더락', note: '진한 향을 천천히 즐기는 잔', minutes: BASE_DRINK_MINUTES, price: 500, color: '#b77a3c' },
  { id: 'cocktail', name: '진토닉', note: '허브 향이 산뜻한 칵테일', minutes: BASE_DRINK_MINUTES, price: 500, color: '#b7d6c2' },
  { id: 'citrus', name: '무알코올 시트러스', note: '술 없이도 산뜻하게', minutes: BASE_DRINK_MINUTES, price: 500, color: '#a4b97a' },
];
export function proximity(listener, speaker) {
  if (listener === 11 || speaker === 11) return 1;
  const distance = Math.abs(listener - speaker);
  return distance <= 1 ? 1 : distance === 2 ? .25 : distance === 3 ? .05 : 0;
}

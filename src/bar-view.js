export const BAR_VIEWS = [
 ['third','3D 3인칭','내 캐릭터와 바 전체를 함께 봐요.'],
 ['first','3D 1인칭','내 자리에 앉아 바라보는 시점이에요.'],
];
// Old QA links can still arrive with the removed 2D value.
export const normalizeBarView = view => view === 'first' ? 'first' : 'third';

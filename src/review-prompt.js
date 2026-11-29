export const REVIEW_SHARED_MS = 3 * 60_000;
export const REVIEW_COOLDOWN_MS = 30 * 24 * 60 * 60_000;

export function createReviewPrompt({isNative, isSupported, request, storage, track, now = Date.now}) {
  let experience = {memberId:null, visitId:null, sharedMs:0, lastAt:null};
  const requested = new Set();
  return {
    observe({memberId, visitId, active, hasGuests, visible, at}) {
      if (experience.memberId !== memberId || (active && experience.visitId !== visitId)) {
        experience = {memberId, visitId, sharedMs:0, lastAt:null};
      }
      if (!active || !visible || !hasGuests) {experience.lastAt = null; return;}
      // A suspended/background tab must never count its whole absence as use.
      if (experience.lastAt !== null) experience.sharedMs += Math.max(0, Math.min(2000, at - experience.lastAt));
      experience.lastAt = at;
    },
    departure(memberId) {
      return memberId && experience.memberId === memberId && experience.sharedMs >= REVIEW_SHARED_MS ? memberId : null;
    },
    async requestFor(memberId) {
      if (!memberId || requested.has(memberId)) return;
      let store, last;
      const key = `honsulbar:review-request:${memberId}`;
      try {
        if (!isNative() || !isSupported()) return;
        store = storage();
        last = Number(store.getItem(key));
      } catch { return; }
      if (last && now() - last < REVIEW_COOLDOWN_MS) return;
      requested.add(memberId);
      try {store.setItem(key, String(now()));} catch {return;}
      track('review_request');
      try {
        await request();
        // Resolution does not confirm that a modal was displayed or a review was written.
        track('review_request_resolved');
      } catch {track('review_request_error');}
    },
  };
}

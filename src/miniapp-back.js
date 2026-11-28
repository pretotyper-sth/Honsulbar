// Back always dismisses the topmost UI before leaving the current screen.
export function handleMiniappBack({ dismissDialog, sheet, closeSheet, screen, leaveBar, showExit, exitOpen, cancelExit }) {
  if (dismissDialog()) return;
  if (exitOpen) return cancelExit();
  if (sheet) return closeSheet();
  if (screen === 'bar') return leaveBar();
  showExit();
}

export function subscribeMiniappBack({ window, graniteEvent, onBack, insideToss }) {
  // Keep one native subscription at the root too; sheet navigation only changes onBack's ref.
  if (insideToss) {
    return graniteEvent.addEventListener('backEvent', { onEvent: onBack, onError: () => {} });
  }
  // Keep a browser entry behind this state-driven app, including after refresh.
  if (!window.history.state?.miniappBackGuard) {
    window.history.pushState({ ...window.history.state, miniappBackGuard: true }, '');
  }
  const onPop = () => {
    window.history.pushState({ ...window.history.state, miniappBackGuard: true }, '');
    onBack();
  };
  window.addEventListener('popstate', onPop);
  return () => window.removeEventListener('popstate', onPop);
}

export function navigationBarOptions(inBar = false) {
  // Switching transparency moves the WebView on iOS.
  return { transparentBackground: true, backgroundColor: null, theme: inBar ? 'dark' : 'light' };
}

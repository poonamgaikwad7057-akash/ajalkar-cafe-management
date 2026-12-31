/**
 * Per-tab session storage helper.
 * Reads from `sessionStorage` first (isolated per browser tab) and falls back to `localStorage`
 * so opening multiple accounts across different tabs never overwrites an existing tab's session.
 */
export function getTabItem(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const sess = window.sessionStorage.getItem(key);
    if (sess !== null) return sess;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function setTabItem(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, value);
  } catch {}
  try {
    window.localStorage.setItem(key, value);
  } catch {}
}

export function removeTabItem(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {}
  try {
    window.localStorage.removeItem(key);
  } catch {}
}

/**
 * Pins an initial value from localStorage into sessionStorage once for this tab
 * so subsequent logins in other tabs cannot mutate this tab's identity.
 */
export function pinTabItem(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const sess = window.sessionStorage.getItem(key);
    if (sess !== null) return sess;
    const local = window.localStorage.getItem(key);
    if (local !== null) {
      window.sessionStorage.setItem(key, local);
    }
    return local;
  } catch {
    return null;
  }
}

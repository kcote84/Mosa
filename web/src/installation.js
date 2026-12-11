const PENDING = 'mosa-pending-invitation';
const PROOF = 'mosa-installation-proof';
export function installationEnvironment(navigator, mediaStandalone = false) {
  const ua = navigator.userAgent || '';
  return { standalone: navigator.standalone === true || mediaStandalone,
    android: /Android/i.test(ua),
    ios: /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    embedded: /FBAN|FBAV|FB_IAB|Instagram|Messenger|\bwv\b|Line\/|TikTok|BytedanceWebview/i.test(ua) };
}
export function rememberInvitation(storage, token, expiresAt = Date.now() + 48 * 3600000) {
  try { token ? storage.setItem(PENDING, JSON.stringify({ token, expiresAt })) : storage.removeItem(PENDING); } catch { /* Cookie relay still works if session storage is unavailable. */ }
}
export function pendingInvitation(storage, now = Date.now()) {
  try {
    const value = JSON.parse(storage.getItem(PENDING));
    if (value?.expiresAt > now && /^[A-Za-z0-9_-]{40,80}$/.test(value.token)) return value.token;
    storage.removeItem(PENDING);
  } catch { /* Unavailable storage starts with a clean sign-in screen. */ }
  return null;
}
export function installationProof(storage, flowId, crypto, expiresAt = Date.now() + 30 * 60000) {
  try {
    const storageKey = `${PROOF}:${flowId}`;
    for (let i = storage.length - 1; i >= 0; i--) {
      const name = storage.key(i);
      if (name?.startsWith(`${PROOF}:`)) {
        let record; try { record = JSON.parse(storage.getItem(name)); } catch { /* Remove malformed local records. */ }
        if (!(record?.expiresAt > Date.now())) storage.removeItem(name);
      }
    }
    const old = JSON.parse(storage.getItem(storageKey));
    if (old?.expiresAt > Date.now() && /^[a-f0-9]{64}$/.test(old.key)) return old.key;
    const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('');
    storage.setItem(storageKey, JSON.stringify({ key, expiresAt }));
    if (JSON.parse(storage.getItem(storageKey))?.key !== key) throw new Error();
    return key;
  } catch { throw new Error('installation_storage'); }
}
export function clearInstallationProof(storage, flowId) { try { storage.removeItem(`${PROOF}:${flowId}`); } catch { /* Session already established. */ } }
export function canAutomaticallyConnect({ flow, userId, standalone, paused = false, invitation, now = Date.now() }) {
  // Only an approved browser-to-icon handoff can skip the name check.
  // Opening or pasting a personal invitation always leaves the choice to the person.
  return Boolean(flow?.installApproved && !userId && standalone && !paused && !invitation &&
    (flow.expiresAt == null || flow.expiresAt > now));
}

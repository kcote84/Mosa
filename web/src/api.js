import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, onIdTokenChanged, signInWithCustomToken, signOut, setPersistence, indexedDBLocalPersistence } from 'firebase/auth';
let auth;
export async function initializeSession(listener) {
  const response = await fetch('/api/config');
  if (!response.ok) throw new Error('server_error');
  const config = await response.json();
  if (!config.firebase.apiKey) throw new Error('not_configured');
  auth = getAuth(initializeApp(config.firebase));
  if (config.local) connectAuthEmulator(auth, config.authEmulator, { disableWarnings: true });
  await setPersistence(auth, indexedDBLocalPersistence);
  const unsubscribe = onIdTokenChanged(auth, user => listener(user, config));
  return unsubscribe;
}
export async function logout() { await signOut(auth); }
export async function installationRequest(action, body = {}) {
  return request(`/auth/installation/${action}`, { method: 'POST', body, anonymous: true, optionalAuth: true });
}
export async function signInInstallation(customToken, previousUid) {
  if ((auth.currentUser?.uid || null) !== previousUid) throw new Error('confirm_account_switch');
  await signInWithCustomToken(auth, customToken);
}
export async function request(path, { method = 'GET', body, anonymous = false, optionalAuth = false, blob = false, signal, expectedUid } = {}) {
  const headers = {};
  if (!anonymous) {
    const user = auth?.currentUser;
    if (!user || (expectedUid && user.uid !== expectedUid)) throw new Error('sign_in_required');
    const idToken = await user.getIdToken();
    if (auth.currentUser?.uid !== user.uid) throw new Error('sign_in_required');
    headers.Authorization = `Bearer ${idToken}`;
  } else if (optionalAuth && auth?.currentUser) {
    try { headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`; } catch { /* A fresh invitation can recover an expired local session. */ }
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', signal });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw Object.assign(new Error(error.error || 'server_error'), { status: response.status });
  }
  return blob ? response.blob() : response.json();
}

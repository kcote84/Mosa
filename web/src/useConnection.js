import { useEffect, useRef, useState } from 'react';
import { installationRequest, signInInstallation } from './api';
import { invitationFromInput } from './connection';
import { installationEnvironment, rememberInvitation, pendingInvitation, installationProof, clearInstallationProof, canAutomaticallyConnect } from './installation';

const pauseKey = 'mosa-installation-paused';
const terminalErrors = new Set(['invalid_invitation', 'replaced_invitation', 'expired_invitation', 'used_invitation', 'access_revoked']);
function storage(name) {
  try { return window[name]; } catch { return null; }
}
function pauseInstallation(paused) {
  try {
    if (paused) localStorage.setItem(pauseKey, '1');
    else localStorage.removeItem(pauseKey);
  } catch { /* Without persistent storage, sign-in must stay explicit. */ }
}
function installationPaused() {
  try { return localStorage.getItem(pauseKey) === '1'; } catch { return true; }
}

export function useConnection({ session, profile, initialInvitation, language, restoreLanguage }) {
  const tab = storage('sessionStorage');
  const environment = installationEnvironment(navigator, matchMedia('(display-mode: standalone)').matches);
  const [invitation, setInvitation] = useState(() => {
    if (initialInvitation) { rememberInvitation(tab, initialInvitation); pauseInstallation(false); }
    return initialInvitation || pendingInvitation(tab);
  });
  const [flow, setFlow] = useState(null), [step, setStep] = useState('loading'), [error, setError] = useState(null);
  const [revision, setRevision] = useState(0);
  const busy = useRef(false), auto = useRef(null), queued = useRef(null);
  const active = Boolean(invitation || flow || step === 'loading' || step === 'claiming' || step === 'error');
  function connect(input) {
    try {
      const token = invitationFromInput(input, location.origin);
      if (busy.current) { queued.current = token; return; }
      pauseInstallation(false);
      rememberInvitation(tab, token); setInvitation(token); setFlow(null); setStep('loading'); setError(null); setRevision(v => v + 1); auto.current = null;
    } catch (e) { setError(e); }
  }
  useEffect(() => {
    const changed = () => {
      const token = new URLSearchParams(location.hash.slice(1)).get('invitation');
      if (token) { history.replaceState(null, '', location.pathname + location.search); connect(token); }
    };
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  useEffect(() => {
    if (session === undefined) return;
    let cancelled = false;
    setStep('loading'); setError(null);
    installationRequest(invitation ? 'prepare' : 'status', invitation ? { token: invitation } : {}).then(result => {
      if (cancelled) return;
      if (!invitation && result?.installApproved && environment.standalone && !session) restoreLanguage(result.language);
      setFlow(result); setStep(result?.installApproved && !environment.standalone ? 'install' : result ? 'choice' : 'none');
    }).catch(e => {
      if (cancelled) return;
      if (!invitation && session) { setFlow(null); setStep('none'); return; }
      // Keep the account already open, but show an invitation error without replacing it.
      if (terminalErrors.has(e.message)) rememberInvitation(tab, null);
      setFlow(null); setError(e); setStep('error');
    });
    return () => { cancelled = true; };
  }, [session === undefined, revision]);

  function release() {
    busy.current = false;
    if (queued.current) { const token = queued.current; queued.current = null; connect(token); }
  }
  function failed(e, fallback) {
    // An old or replaced handoff must be prepared again before offering sign-in.
    if (terminalErrors.has(e.message) || e.message === 'installation_expired' || e.message === 'installation_changed') {
      if (terminalErrors.has(e.message)) rememberInvitation(tab, null);
      setFlow(null); setStep('error');
    } else setStep(fallback);
    setError(e);
  }
  const sameAccount = Boolean(profile && flow && profile.member.id === flow.memberId);
  const otherAccount = Boolean(session && flow && session.uid !== flow.memberId);
  async function claim(switchAccount = false) {
    if (busy.current || !flow) return;
    if (otherAccount && switchAccount !== true) { setError(new Error('confirm_account_switch')); return; }
    busy.current = true; setStep('claiming'); setError(null);
    try {
      const clientKey = installationProof(storage('localStorage'), flow.id, crypto, flow.expiresAt);
      const result = await installationRequest('claim', { flowId: flow.id, clientKey, switchAccount: otherAccount && switchAccount === true });
      await signInInstallation(result.customToken, session?.uid || null);
      // Auth persistence is established before closing the one-time handoff. Retry keeps the same proof.
      await installationRequest('complete', { flowId: flow.id, clientKey }).then(() => clearInstallationProof(storage('localStorage'), flow.id)).catch(() => {});
      rememberInvitation(tab, null); setInvitation(null); setFlow(null); setStep('none');
    } catch (e) { failed(e, 'choice'); }
    finally { release(); }
  }
  useEffect(() => {
    if (step === 'choice' && canAutomaticallyConnect({ flow, userId: session?.uid, standalone: environment.standalone, paused: installationPaused(), invitation }) && auto.current !== flow.id) {
      auto.current = flow.id; claim();
    }
  }, [step, flow, session, invitation]);
  async function install() {
    if (busy.current) return;
    busy.current = true; setError(null); setStep('loading');
    try {
      pauseInstallation(false);
      const fromLink = flow && !sameAccount;
      const next = await installationRequest(fromLink ? 'install' : 'from-session', { language, ...(fromLink && { flowId: flow.id }) });
      if (!fromLink) {
        // The old, already-used link must not replace this new transfer on reload.
        rememberInvitation(tab, null);
        setInvitation(null);
      }
      setFlow(next); setStep('install');
    } catch (e) { failed(e, flow ? 'choice' : 'error'); }
    finally { release(); }
  }
  async function dismiss() {
    if (busy.current) return;
    busy.current = true;
    pauseInstallation(true);
    // Forget this local flow, without revoking the personal invitation or signing anyone out.
    rememberInvitation(tab, null);
    if (active) setStep('loading');
    try {
      await installationRequest('cancel', flow ? { flowId: flow.id } : {}).catch(() => {});
      setInvitation(null); setFlow(null); setStep('none'); setError(null);
    } finally { release(); }
  }
  return { active, invitation, flow, step, error, environment, sameAccount, otherAccount,
    connect, claim, install, dismiss, retry: () => { setError(null); setRevision(v => v + 1); },
    browser: () => sameAccount ? dismiss() : claim() };
}

import { useEffect, useRef, useState } from 'react';
import { installationRequest, signInInstallation } from './api';
import { invitationFromInput } from './connection';
import { installationEnvironment, rememberInvitation, pendingInvitation, installationProof, clearInstallationProof, canAutomaticallyConnect } from './installation';

export function useConnection({ session, profile, initialInvitation, language, restoreLanguage }) {
  const pauseKey = 'mosa-installation-paused';
  const environment = installationEnvironment(navigator, matchMedia('(display-mode: standalone)').matches);
  const [invitation, setInvitation] = useState(() => {
    if (initialInvitation) { rememberInvitation(sessionStorage, initialInvitation); localStorage.removeItem(pauseKey); }
    return initialInvitation || pendingInvitation(sessionStorage);
  });
  const [flow, setFlow] = useState(null), [step, setStep] = useState('loading'), [error, setError] = useState(null);
  const [revision, setRevision] = useState(0);
  const busy = useRef(false), auto = useRef(null), queued = useRef(null);
  const active = Boolean(invitation || flow || step === 'loading' || step === 'claiming' || step === 'error');
  function connect(input) {
    try {
      const token = invitationFromInput(input, location.origin);
      if (busy.current) { queued.current = token; return; }
      localStorage.removeItem(pauseKey);
      rememberInvitation(sessionStorage, token); setInvitation(token); setFlow(null); setStep('loading'); setError(null); setRevision(v => v + 1); auto.current = null;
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
      setError(e); setStep('error');
    });
    return () => { cancelled = true; };
  }, [session === undefined, revision]);

  async function claim(switchAccount = false) {
    if (busy.current || !flow) return;
    busy.current = true; setStep('claiming'); setError(null);
    try {
      const clientKey = installationProof(localStorage, flow.id, crypto, flow.expiresAt);
      const result = await installationRequest('claim', { flowId: flow.id, clientKey, switchAccount });
      await signInInstallation(result.customToken, session?.uid || null);
      // Auth persistence is established before closing the one-time handoff. Retry keeps the same proof.
      await installationRequest('complete', { flowId: flow.id, clientKey }).then(() => clearInstallationProof(localStorage, flow.id)).catch(() => {});
      rememberInvitation(sessionStorage, null); setInvitation(null); setFlow(null); setStep('none');
    } catch (e) { setError(e); setStep('choice'); }
    finally { busy.current = false; if (queued.current) { const token = queued.current; queued.current = null; connect(token); } }
  }
  useEffect(() => {
    if (step === 'choice' && canAutomaticallyConnect({ flow, userId: session?.uid, standalone: environment.standalone, paused: localStorage.getItem(pauseKey) === '1' }) && auto.current !== flow.id) {
      auto.current = flow.id; claim();
    }
  }, [step, flow, session]);
  async function install() {
    if (busy.current) return;
    busy.current = true; setError(null); setStep('loading');
    try {
      localStorage.removeItem(pauseKey);
      const next = await installationRequest(flow ? 'install' : 'from-session', { language, ...(flow && { flowId: flow.id }) });
      setFlow(next); setStep('install');
    } catch (e) { setError(e); setStep(flow ? 'choice' : 'error'); }
    finally { busy.current = false; if (queued.current) { const token = queued.current; queued.current = null; connect(token); } }
  }
  async function dismiss() {
    if (busy.current) return;
    localStorage.setItem(pauseKey, '1');
    // Forget this local flow, without revoking the personal invitation or signing anyone out.
    await installationRequest('cancel', flow ? { flowId: flow.id } : {}).catch(() => {});
    rememberInvitation(sessionStorage, null); setInvitation(null); setFlow(null); setStep('none'); setError(null);
  }
  const sameAccount = Boolean(profile && flow && profile.member.id === flow.memberId);
  const otherAccount = Boolean(session && flow && session.uid !== flow.memberId);
  return { active, invitation, flow, step, error, environment, sameAccount, otherAccount,
    connect, claim, install, dismiss, retry: () => { setError(null); setRevision(v => v + 1); },
    browser: () => profile?.member.id === flow?.memberId ? dismiss() : claim(otherAccount) };
}

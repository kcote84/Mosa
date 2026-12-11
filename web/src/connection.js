const TOKEN = /^[A-Za-z0-9_-]{40,80}$/;
const MOSA_ORIGINS = ['https://mosa-506ef.web.app', 'https://mosa-506ef.firebaseapp.com'];

// A document navigation loads the current sign-in flow, instead of reusing an old tab via a hash change.
export function invitationUrl(origin, token) { return `${origin}/connexion/#invitation=${token}`; }

/** Extract the invitation without navigating away from the installed app. */
export function invitationFromInput(input, origin) {
  const value = String(input || '').trim();
  if (TOKEN.test(value)) return value;
  // A phone may copy the entire shared message. Never guess between links.
  const links = value.split(/\s+/).filter(word => /^https?:\/\//i.test(word));
  if (links.length !== 1 || value.match(/https?:\/\//ig)?.length !== 1) throw new Error('paste_invitation');
  try {
    const url = new URL(links[0].replace(/[.,!]+$/, ''));
    const allowed = url.origin === origin || (MOSA_ORIGINS.includes(origin) && MOSA_ORIGINS.includes(url.origin));
    const tokens = new URLSearchParams(url.hash.slice(1)).getAll('invitation');
    if (allowed && !url.username && !url.password && ['/', '/connexion/'].includes(url.pathname)
      && tokens.length === 1 && TOKEN.test(tokens[0])) return tokens[0];
  } catch { /* Show a friendly error for an incomplete or unrelated link. */ }
  throw new Error('paste_invitation');
}

export function needsIosInstallGuide({ userAgent = '', platform = '', maxTouchPoints = 0, standalone = false, displayStandalone = false }) {
  const ios = /iPhone|iPad|iPod/i.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
  return ios && !standalone && !displayStandalone;
}

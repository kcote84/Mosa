import './style.css';
import AdminOverview from './AdminOverview';
import { familyLabel } from './families';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Home, Images, Plus, Monitor, ShieldCheck, LogOut, ArrowRight, WifiOff, Heart } from 'lucide-react';
import '@fontsource/nunito-sans/400.css';
import '@fontsource/nunito-sans/600.css';
import '@fontsource/nunito-sans/700.css';
import '@fontsource/nunito-sans/800.css';
import '@fontsource/nunito-sans/900.css';
import '@fontsource/fredoka/600.css';
import { initializeSession, logout, request } from './api';
import { LanguageContext, useText, Button, Mascot, ErrorNotice, Modal } from './ui';
import Gallery, { PhotoGrid, PhotoDetail } from './Gallery';
import Upload from './Upload';
import Frames from './Frames';
import Admin from './Admin';
import PhoneUpdate from './PhoneUpdate';
import Welcome from './Welcome';
import { useConnection } from './useConnection';
import { sharedIntent, clearSharedUrl, clearSharedPhotos } from './share';
import './mobile.css';

const initialInvitation = new URLSearchParams(location.hash.slice(1)).get('invitation');
const initialShare = sharedIntent(location.href);
if (initialInvitation) history.replaceState(null, '', location.pathname + location.search);
function App() {
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem('mosa-language') === 'en' ? 'en' : 'fr'; }
    catch { return 'fr'; }
  });
  function chooseLanguage(value) {
    try { localStorage.setItem('mosa-language', value); } catch { /* Allow a session-only choice. */ }
    document.documentElement.lang = value;
    setLang(value);
  }
  return <LanguageContext.Provider value={lang}><Mosa lang={lang} setLang={chooseLanguage}/></LanguageContext.Provider>;
}
function Mosa({ lang, setLang }) {
  const [session, setSession] = useState(undefined); const [profile, setProfile] = useState(null); const [config, setConfig] = useState(null); const [error, setError] = useState(null); const [online, setOnline] = useState(navigator.onLine); const [installPrompt, setInstallPrompt] = useState(null);
  const [installedHere, setInstalledHere] = useState(false);
  const connection = useConnection({ session, profile, initialInvitation, language: lang, restoreLanguage: setLang });
  const [shared, setShared] = useState(initialShare);
  function shareHandled() { setShared(null); clearSharedUrl(); }
  async function disconnect() {
    await connection.dismiss();
    await clearSharedPhotos().catch(() => {});
    shareHandled();
    await logout();
  }
  useEffect(() => {
    let stop, generation = 0, previousUid;
    initializeSession((user, cfg) => {
      const current = ++generation;
      setConfig(cfg); setSession(user); setError(null);
      const sameUser = user && user.uid === previousUid;
      if (!sameUser) setProfile(null);
      previousUid = user?.uid;
      if (user) request('/me', { expectedUid: user.uid }).then(result => {
        if (current === generation) setProfile(result);
      }).catch(error => {
        if (current !== generation) return;
        // A token refresh during an outage must not discard an in-memory upload.
        if (!sameUser || error.status === 401 || error.status === 403 || error.message === 'sign_in_required') setProfile(null);
        setError(error);
      });
    }).then(unsubscribe => { stop = unsubscribe; }).catch(setError);
    const network = () => setOnline(navigator.onLine);
    const appDisplayMode = window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: fullscreen), (display-mode: window-controls-overlay)');
    const isInApp = () => appDisplayMode.matches || navigator.standalone === true;
    let installed = isInApp();
    const appInstalled = () => { installed = true; setInstalledHere(true); setInstallPrompt(null); };
    const displayModeChanged = () => { if (isInApp()) appInstalled(); };
    const install = e => { e.preventDefault(); if (!installed && !isInApp()) setInstallPrompt(e); };
    window.addEventListener('online', network); window.addEventListener('offline', network); window.addEventListener('beforeinstallprompt', install);
    window.addEventListener('appinstalled', appInstalled);
    appDisplayMode.addEventListener('change', displayModeChanged);
    document.documentElement.lang = lang;
    if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
    return () => { stop?.(); window.removeEventListener('online', network); window.removeEventListener('offline', network); window.removeEventListener('beforeinstallprompt', install); window.removeEventListener('appinstalled', appInstalled); appDisplayMode.removeEventListener('change', displayModeChanged); };
  }, []);
  const installApp = async () => {
    if (!installPrompt) return;
    // The browser prompt can only be used once, including when dismissed.
    setInstallPrompt(null);
    try { await installPrompt.prompt(); } catch (error) { setError(error); }
  };
  const langButton = <div className="language-toggle" aria-label="Langue / Language"><button className={lang === 'fr' ? 'selected' : ''} onClick={() => setLang('fr')} aria-label="Français" aria-pressed={lang === 'fr'}>FR</button><button className={lang === 'en' ? 'selected' : ''} onClick={() => setLang('en')} aria-label="English" aria-pressed={lang === 'en'}>EN</button></div>;
  if (!profile || connection.active) return <Welcome langButton={langButton} error={error} ready={session !== undefined && (!session || Boolean(profile) || Boolean(error))}
    connection={connection} profile={profile} installPrompt={installPrompt} onNativeInstall={installApp}
    hasSession={Boolean(session)} sharedPending={Boolean(shared?.id)} onLogout={() => { disconnect(); setError(null); }}/>;
  const { ios, android, embedded, standalone } = connection.environment;
  return <SignedIn key={profile.member.id} {...{ profile, config, langButton, shared, shareHandled, disconnect, online }}
    installPrompt={!installedHere && !standalone && !embedded && (installPrompt || ios || android)} onInstall={connection.install}/>;
}

function SignedIn({ profile, config, langButton, shared, shareHandled, disconnect, online, installPrompt, onInstall }) {
  const t = useText();
  const [tab, setTab] = useState(shared ? 'upload' : 'home');
  const [account, setAccount] = useState(false);
  const [draft, setDraft] = useState('');
  const [revision, setRevision] = useState(0);
  const [galleryScope, setGalleryScope] = useState('album');
  const admin = profile.member.role === 'admin';
  const navigation = [
    ['home', Home, t('Accueil', 'Home')], ['upload', Plus, t('Ajouter', 'Add')],
    ['gallery', Images, t('Notre album', 'Our album')], ['frames', Monitor, t('Notre cadre', 'Our frame')]
  ];
  if (admin) navigation.push(['admin', ShieldCheck, t('Administration', 'Administration')]);
  function navigate(id, scope = 'album') {
    if (tab === 'upload' && id !== tab && draft === 'done') setDraft('');
    if (id === 'gallery') setGalleryScope(scope);
    setTab(id);
    window.scrollTo(0, 0);
  }
  function progress(state) {
    setDraft(state);
    if (state === 'done') setRevision(n => n + 1);
  }
  function signOut() {
    if (draft && draft !== 'done' && !window.confirm(t('Quitter Mosa et perdre les photos en attente sur ce téléphone ?', 'Sign out and lose the pending photos on this phone?'))) return;
    disconnect();
  }
  const wordmark = <>Mosa<span className="brand-dot">.</span></>;
  const install = installPrompt && <Button className="secondary" onClick={onInstall}>{t('Ajouter Mosa à mon téléphone', 'Add Mosa to my phone')}</Button>;
  const canReload = !draft || draft === 'done';
  const nav = mobile => navigation.map(([id, Icon, label]) =>
    <button key={id} className={(mobile ? '' : 'nav-item ') + (tab === id ? 'active' : '')}
      onClick={() => navigate(id)} aria-current={tab === id ? 'page' : undefined}>
      <Icon size={mobile ? 20 : 22}/><span>{mobile && id === 'admin' ? 'Admin' : label}</span>
    </button>);
  return <div className={'app-shell' + (admin ? ' is-admin' : '') + (tab === 'upload' ? ' adding' : '')}>
    <aside className="sidebar">
      <a className="brand" href="#" onClick={e => { e.preventDefault(); navigate('home'); }}><Mascot/><span className="wordmark">{wordmark}</span></a>
      <div className="sidebar-household"><span className="tiny-label">{admin ? t('ADMINISTRATION', 'ADMINISTRATION') : t('CHEZ NOUS', 'OUR HOME')}</span>
        <strong>{profile.household.name}</strong><span className="family-label">{familyLabel(profile.household.branches, t)}</span></div>
      <nav aria-label={t('Navigation principale', 'Main navigation')}>{nav(false)}</nav>
      <div className="sidebar-bottom"><p><Heart size={16}/>{t('Un petit coucou fait du bien.', 'A little hello goes a long way.')}</p>
        <button className="text-button" onClick={signOut}><LogOut size={17}/>{t('Se déconnecter', 'Sign out')}</button></div>
    </aside>
    <div className="main-column">
      <header className="topbar">
        <span className="mobile-wordmark wordmark">{tab === 'upload' && (!draft || draft === 'editing') && <Mascot/>}{wordmark}</span>
        <div className="topbar-greeting">{admin ? t('Vue administrateur', 'Administrator view') : t('Bienvenue chez vous', 'Welcome home')} <span aria-hidden="true">✦</span></div>
        <div className="topbar-right">
          {config?.local && <span className="test-badge">{t('Version d’essai', 'Test version')}</span>}{langButton}
          <button className="avatar" onClick={() => setAccount(true)} aria-label={t('Mon compte', 'My account')}>{profile.member.name.slice(0, 1)}</button>
        </div>
      </header>
      {!online && <div className="offline-banner"><WifiOff size={19}/>{t('Tu es hors ligne. Le cadre garde les photos déjà reçues.', 'You’re offline. The frame keeps the photos it already received.')}</div>}
      {draft && tab !== 'upload' && <button className="draft-link" onClick={() => navigate('upload')}>
        {draft === 'done' ? t('Envoi terminé', 'Upload complete') : draft === 'editing' ? t('Revoir ma sélection', 'Review my selection') : t('Suivre mon envoi', 'Check my upload')}<ArrowRight size={18}/>
      </button>}
      <main className="main-content">
        {tab === 'home' && <>
          {admin ? <AdminOverview onTab={navigate} onManage={() => navigate('admin')}/>
            : <HomePage profile={profile} onTab={navigate} revision={revision} install={canReload && install}/>}
          {canReload && <>{admin && install}<PhoneUpdate/></>}
        </>}
        {(tab === 'upload' || draft) && <div className="upload-page" hidden={tab !== 'upload'}>
          <Upload profile={profile} shared={shared} onShareHandled={shareHandled} onProgress={progress} onDone={scope => navigate('gallery', scope)}/>
        </div>}
        {tab === 'gallery' && <Gallery initialScope={galleryScope} onAdd={() => navigate('upload')} refreshKey={revision}/>}
        {tab === 'frames' && <Frames/>}
        {tab === 'admin' && admin && <Admin/>}
      </main>
      {tab !== 'upload' && <footer className="app-footer">Mosa <span>·</span> {t('Nos moments, chez vous.', 'Our moments, in your home.')}</footer>}
    </div>
    <nav className="mobile-nav" aria-label={t('Navigation mobile', 'Mobile navigation')}>{nav(true)}</nav>
    {account && <Modal title={t('Mon compte', 'My account')} onClose={() => setAccount(false)}>
      <h3>{profile.member.name}</h3><p>{profile.household.name}{admin && t(' · Administrateur', ' · Administrator')}</p>
      <Button className="secondary" icon={LogOut} onClick={signOut}>{t('Se déconnecter', 'Sign out')}</Button>
    </Modal>}
  </div>;
}
function HomePage({ profile, onTab, revision, install }) {
  const t = useText(); const [data, setData] = useState(null); const [frames, setFrames] = useState([]); const [error, setError] = useState(null); const [photo, setPhoto] = useState(null);
  const load = () => Promise.all([request('/photos'), request('/frames')]).then(([p, f]) => { setData(p); setFrames(f); }).catch(setError);
  useEffect(() => { load(); }, [revision]);
  const activeFrames = frames.filter(f => f.active); const connected = activeFrames.some(f => f.lastSeen && f.lastSeen <= Date.now() && Date.now() - f.lastSeen < 25 * 60000);
  return <><section className="hero"><div className="hero-copy"><p className="eyebrow">{t('LE BONHEUR SE PARTAGE', 'HAPPINESS IS FOR SHARING')}</p><h1>{t(`Allô ${profile.member.name} !`, `Hello ${profile.member.name}!`)}<br/>{t('Un souvenir à partager ?', 'A memory to share?')}</h1><p>{t('Un sourire, une sortie, un petit moment ordinaire. Fais-en profiter la famille.', 'A smile, a day out, an ordinary little moment. Let the family enjoy it too.')}</p><Button icon={Plus} onClick={() => onTab('upload')}>{t('Ajouter des photos', 'Add photos')}</Button><span className="hero-note"><ShieldCheck size={16}/>{t('Seulement les foyers que tu choisis.', 'Only the households you choose.')}</span></div><div className="hero-art"><span className="doodle star-one">✦</span><Mascot/><span className="doodle star-two">✧</span><span className="hero-sticker">{t('Coucou, la famille !', 'Hey there, family!')}</span></div></section>{install && <div className="home-install">{install}</div>}<ErrorNotice error={error}/><div className="stats-grid"><button className="stat-card" onClick={() => onTab('gallery')}><span className="stat-icon peach"><Images/></span><div><strong>{data?.total ?? '—'}</strong><span>{t('souvenirs chez nous', 'memories at home')}</span></div><ArrowRight size={20}/></button><button className="stat-card" onClick={() => onTab('frames')}><span className="stat-icon sage"><Monitor/></span><div><strong>{connected ? t('Ton cadre', 'Your frame') : activeFrames.length ? t('En attente', 'Waiting') : t('Bientôt prêt', 'Ready soon')}</strong><span>{connected ? t('Contact récent', 'Recent contact') : t('Votre cadre familial', 'Your family frame')}</span></div><ArrowRight size={20}/></button></div><div className="section-heading"><div><p className="eyebrow">{t('LES DERNIERS PETITS BONHEURS', 'THE LATEST LITTLE JOYS')}</p><h2>{t('Tout juste arrivés', 'Fresh memories')}</h2></div><button className="text-button" onClick={() => onTab('gallery')}>{t('Tout voir', 'See all')}<ArrowRight size={18}/></button></div>{data?.photos.length ? <PhotoGrid photos={data.photos.slice(0, 6)} onOpen={setPhoto}/> : <div className="home-empty"><Images size={34}/><div><h3>{t('L’album attend vos premières photos.', 'Your album is waiting for its first photos.')}</h3><p>{t('Les dix photos de bienvenue seront choisies avec Kev.', 'Kev will choose the ten welcome photos.')}</p></div></div>}<section className="privacy-note"><Heart size={24}/><div><strong>{t('Chaque souvenir trouve sa place.', 'Every memory finds its home.')}</strong><p>{t('Tu choisis les foyers à chaque envoi. Seuls les destinataires choisis reçoivent tes photos.', 'Choose the households for each upload. Only the selected recipients receive your photos.')}</p></div></section>{photo && <PhotoDetail photo={photo} onClose={() => setPhoto(null)} onChanged={load}/>}</>;
}
const root = import.meta.hot?.data.root || createRoot(document.getElementById('root'));
if (import.meta.hot) import.meta.hot.data.root = root;
root.render(<App/>);

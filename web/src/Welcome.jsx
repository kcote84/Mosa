import React, { useEffect, useRef, useState } from 'react';
import { Check, CircleHelp, Clock, Copy, Download, House, LockKeyhole, LogIn } from 'lucide-react';
import { useText, Button, Mascot, Modal, ErrorNotice } from './ui';
import { invitationUrl } from './connection';
import './Welcome.css';

function Postcards() {
  return <div className="welcome-postcards" aria-hidden="true">
    <svg viewBox="0 0 360 320" preserveAspectRatio="xMidYMid slice">
      <rect width="360" height="320" fill="#accece"/>
      <circle cx="246" cy="96" r="57" fill="#fff1ab"/>
      <path fill="#eaf0da" d="M0 97q28-60 79-14q27-11 49 14Z"/>
      <path fill="#6c9d9a" d="M0 174L89 82l78 62 71-29 59 38 63-39v206H0"/>
      <path fill="#397a71" d="M0 152l101 22 126-29 133 32v143H0"/>
      <path fill="#82c7c4" d="M0 220H360V320H0z"/>
      <path fill="#285947" d="M0 191q154 0 320 38L0 252Z"/>
      <path transform="translate(44 24) scale(1.28)" fill="#154334" d="M0 0l-28 58h13l-24 35h23l-32 46h43v20H5v-20h43L16 93h22L15 58h13Z"/>
      <path transform="translate(105 85) scale(.82)" fill="#326350" d="M0 0l-28 58h13l-24 35h23l-32 46h43v20H5v-20h43L16 93h22L15 58h13Z"/>
      <path transform="translate(302 78) scale(.97)" fill="#255344" d="M0 0l-28 58h13l-24 35h23l-32 46h43v20H5v-20h43L16 93h22L15 58h13Z"/>
      <path fill="#a85136" d="M111 164h138v60H111Z"/>
      <path fill="#dc7948" d="M180 163l34-44 42 44v61h-76Z"/>
      <path fill="#56382c" d="M90 171l43-55h85l-42 55Zm75 0 47-58 56 58h-15l-39-41-36 41Z"/>
      <path fill="#ffe39c" d="M122 184h27v22h-27zm79-20h20v14h-20Z"/>
      <path fill="#583d2a" d="M203 191h20v33h-20Z"/>
      <path fill="#bde6d9" d="M45 266h99l-65 5Zm114 27h110l-68 4Zm80-43h93l-56 5Z"/>
      <path fill="#bd4828" d="M80 253q46 14 131-1l-20 20H97Z"/>
      <path stroke="#874729" strokeWidth="6" d="m181 227-52 59"/>
    </svg>
    <svg viewBox="0 0 360 320" preserveAspectRatio="xMidYMid slice">
      <rect width="360" height="320" fill="#ffe1ae"/>
      <circle cx="120" cy="117" r="69" fill="#ff9666"/>
      <path d="M57 68q11-2 17 8q7-11 17-8M105 47q7 0 11 6q4-7 10-6" fill="none" stroke="#214d51" strokeWidth="4" strokeLinecap="round"/>
      <path fill="#e99870" d="M0 160q87-25 154 5l68 15H0Z"/>
      <path fill="#4c9ca5" d="M0 175H360V320H0Z"/>
      <path fill="#ffe69d" d="M44 181h132l-64 6Zm11 19h113l-85 6Zm18 20h68l-36 7Z"/>
      <path fill="#306265" d="M0 308q112-60 173-121l81-27 106-5v165H0Z"/>
      <path fill="#163f41" d="M0 320l74-32 43 3 81-64 66-12 96-46v151Z"/>
      <path fill="#7c995d" d="M118 229q63-72 143-69l99-17v38Z"/>
      <path fill="#fff5d6" d="M211 74h42l16 111h-76Z"/>
      <path fill="#cb5136" d="M206 106h51l4 28h-60Z"/>
      <path fill="#253e3f" d="M201 71h61v9h-61Zm9-4V43l22-17 21 17v24Z"/>
      <path fill="#ffe497" d="M218 48h10v17h-10Zm16 0h11v17h-11Z"/>
      <path fill="#213d38" d="M223 184v-18q9-12 18 0v18Z"/>
      <path fill="#f5e8c6" d="m255 151 25-16 25 16v24h-50Z"/>
      <path fill="#bf4930" d="m246 153 34-26 38 26Z"/>
      <path fill="#e7f2e9" d="M0 256l61-5 31 5-49 4Zm10 25 52-6 25 6Z"/>
    </svg>
    <Mascot/>
  </div>;
}

function PersonalLink({ onConnect, ready }) {
  const t = useText(), [link, setLink] = useState('');
  return <form className="connection-form" onSubmit={e => { e.preventDefault(); onConnect(link); }}>
    <label htmlFor="personal-link">{t('Mon lien personnel', 'My personal link')}</label>
    <textarea id="personal-link" value={link} onChange={e => setLink(e.target.value)} rows={3} maxLength={2048}
      autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} inputMode="url"
      placeholder={t('Colle ton lien ou le message d’invitation ici', 'Paste your link or invitation message here')} required/>
    <Button icon={LogIn} className="full-width" disabled={!ready || !link.trim()}>{t('Me connecter', 'Sign in')}</Button>
  </form>;
}

function CopyLink({ invitation }) {
  const t = useText(), field = useRef();
  const [copied, setCopied] = useState(false), [manual, setManual] = useState(false);
  useEffect(() => {
    if (manual) { field.current?.focus(); field.current?.select(); }
  }, [manual]);
  if (!invitation) return <p>{t('Copie ton lien dans le message d’invitation. S’il a déjà servi, demande un nouveau lien.', 'Copy the link in your invitation message. If it was already used, ask for a new link.')}</p>;
  const link = invitationUrl(location.origin, invitation);
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); }
    catch { setManual(true); }
  }
  return manual ? <label>{t('Sélectionne le lien et touche « Copier ».', 'Select the link and tap “Copy”.')}
    <textarea ref={field} readOnly value={link} rows={3} autoCapitalize="none" spellCheck={false} onFocus={e => e.target.select()}/>
  </label> : <Button className="secondary full-width" icon={copied ? Check : Copy} onClick={copy}>
    {copied ? t('Lien copié !', 'Link copied!') : t('Copier mon lien', 'Copy my link')}
  </Button>;
}

function ExistingIcon({ invitation }) {
  const t = useText();
  return <div className="connection-guide">
    <p>{t('Ouvre l’icône Mosa sur ton téléphone. Si ton album apparaît, tu es déjà connecté.', 'Open the Mosa icon on your phone. If you see your album, you’re already signed in.')}</p>
    <p>{t('Si Mosa demande ton lien, copie-le ici. Retourne dans l’icône Mosa et colle-le dans « Mon lien personnel ».', 'If Mosa asks for your link, copy it here. Open the Mosa icon again and paste it under “My personal link”.')}</p>
    <CopyLink invitation={invitation}/>
  </div>;
}

function InstallSteps({ ios, installPrompt, onNativeInstall }) {
  const t = useText();
  if (ios) return <ol>
    <li>{t('Dans Safari, touche Partager.', 'In Safari, tap Share.')}</li>
    <li>{t('Choisis « Sur l’écran d’accueil », puis « Ajouter ».', 'Choose “Add to Home Screen”, then “Add”.')}</li>
    <li>{t('Ouvre la nouvelle icône Mosa.', 'Open the new Mosa icon.')}</li>
  </ol>;
  return <>
    {installPrompt ? <Button className="full-width" icon={Download} onClick={onNativeInstall}>{t('Installer sur mon téléphone', 'Install on my phone')}</Button>
      : <p>{t('Dans le menu de Chrome, choisis « Installer l’application » ou « Ajouter à l’écran d’accueil », si proposé.', 'In Chrome’s menu, choose “Install app” or “Add to Home Screen”, if available.')}</p>}
    <p>{t('Confirme dans le navigateur, puis ouvre l’icône Mosa.', 'Confirm in your browser, then open the Mosa icon.')}</p>
  </>;
}

function InstallGuide({ connection, installPrompt, onNativeInstall }) {
  const t = useText();
  return <section className="connection-guide">
    <h2>{t('Ajoute Mosa à ton téléphone', 'Add Mosa to your phone')}</h2>
    <InstallSteps ios={connection.environment.ios} installPrompt={installPrompt} onNativeInstall={onNativeInstall}/>
    <p className="guide-note">{t('Ouvre l’icône tout de suite. Si Mosa demande ton lien, suis les étapes ci-dessous.', 'Open the icon now. If Mosa asks for your link, follow the steps below.')}</p>
    <details>
      <summary>{t('Mosa est déjà installée, ou l’icône demande mon lien', 'Mosa is already installed, or the icon asks for my link')}</summary>
      <ExistingIcon invitation={connection.invitation}/>
    </details>
    <details>
      <summary>{t('Je reste dans le navigateur', 'I’ll stay in the browser')}</summary>
      <Button className="secondary full-width" onClick={connection.browser}>{t('Continuer ici', 'Continue here')}</Button>
    </details>
  </section>;
}

function InvitationActions({ connection, profile, installPrompt, onNativeInstall, onIcon, onReject }) {
  const t = useText(), { flow, step, invitation, environment, otherAccount, sameAccount } = connection;
  if (otherAccount) return <section className="connection-guide">
    <h2>{t('Changer de compte ?', 'Switch accounts?')}</h2>
    <p>{t(`Ce téléphone est connecté comme ${profile?.member.name || 'un autre membre'}. Le lien appartient à ${flow.memberName}.`, `This phone is signed in as ${profile?.member.name || 'another member'}. The link belongs to ${flow.memberName}.`)}</p>
    <Button className="full-width" onClick={() => connection.claim(true)}>{t(`Me connecter comme ${flow.memberName}`, `Sign in as ${flow.memberName}`)}</Button>
    <button className="text-button" onClick={connection.dismiss}>{t('Garder le compte actuel', 'Keep the current account')}</button>
  </section>;
  if (step === 'install') return <InstallGuide connection={connection} installPrompt={installPrompt} onNativeInstall={onNativeInstall}/>;
  if (sameAccount) return <>
    <p>{t('Tu es déjà connecté au bon compte.', 'You are already signed in to the right account.')}</p>
    <Button className="full-width" onClick={connection.dismiss}>{t('Ouvrir mon album', 'Open my album')}</Button>
    {!environment.standalone && !environment.embedded && (environment.ios || environment.android || installPrompt) &&
      <Button className="secondary full-width" onClick={connection.install}>{t('Ajouter Mosa à mon téléphone', 'Add Mosa to my phone')}</Button>}
  </>;
  if (environment.embedded) return <section className="connection-guide">
    <h2>{t('Ouvre Mosa dans ton navigateur', 'Open Mosa in your browser')}</h2>
    <p>{environment.ios
      ? t('Copie ton lien avec le bouton ci-dessous. Ouvre Safari, colle le lien dans la barre d’adresse et touche « Accéder ».', 'Copy your link below. Open Safari, paste it in the address bar and tap Go.')
      : t('Copie ton lien avec le bouton ci-dessous. Ouvre Chrome, colle le lien dans la barre d’adresse et touche la flèche.', 'Copy your link below. Open Chrome, paste it in the address bar and tap the arrow.')}</p>
    <CopyLink invitation={invitation}/>
    <details><summary>{t('Continuer sans installer', 'Continue without installing')}</summary>
      <Button className="secondary full-width" onClick={() => connection.claim()}>{t('Me connecter ici', 'Sign in here')}</Button>
    </details>
  </section>;
  if (environment.standalone || flow.claimed) return <Button className="full-width" onClick={() => connection.claim()}>{t('Ouvrir mon album', 'Open my album')}</Button>;
  return <>
    <p className="welcome-once"><Clock size={18}/>{t('Lien à usage unique, valide 48 h.', 'One use only. Valid for 48 hours from issue.')}</p>
    <div className="welcome-actions">
      <Button className="full-width" icon={Download} onClick={connection.install}>{t('Installer Mosa', 'Install Mosa')}</Button>
      <Button className="secondary full-width" onClick={() => connection.claim()}>{t('Continuer dans le navigateur', 'Continue in the browser')}</Button>
    </div>
    <div className="welcome-links">
      <button className="text-button" onClick={onIcon}>{t('J’ai déjà l’icône Mosa', 'I have the Mosa icon')}</button>
      <button className="text-button" onClick={onReject}>{t('Ce n’est pas moi', 'This isn’t me')}</button>
    </div>
  </>;
}

export default function Welcome({ langButton, error, ready, connection, profile, installPrompt, onNativeInstall, onLogout, hasSession, sharedPending }) {
  const t = useText(), { flow, step, environment, otherAccount, sameAccount } = connection;
  const [panel, setPanel] = useState(null), [rejected, setRejected] = useState(false);
  const busy = step === 'loading' || step === 'claiming' || !ready;
  const first = flow && !busy && !otherAccount && !sameAccount && step === 'choice' && !environment.embedded && !environment.standalone && !flow.claimed;
  const reject = () => { setRejected(true); connection.dismiss(); };
  useEffect(() => { setPanel(null); if (flow) setRejected(false); }, [flow]);
  return <main className={`mosa-welcome${first ? ' welcome-invited' : ''}`}>
    <header className="welcome-header">
      <span className="wordmark">Mosa<span className="brand-dot">.</span></span>
      {langButton}
      <button type="button" className="text-button" onClick={() => setPanel('help')}><CircleHelp size={20}/>{t('Aide', 'Help')}</button>
    </header>
    <Postcards/>
    <ErrorNotice error={connection.error || error}/>
    {sharedPending && <p className="guide-note" role="status">{t('Tes photos partagées attendent ici pendant une heure. Connecte-toi pour choisir les foyers et les envoyer.', 'Your shared photos are waiting here for one hour. Sign in to choose the households and send them.')}</p>}
    {busy ? <>
      {!error && <p role="status">{step === 'claiming' ? t('On ouvre ton album…', 'Opening your album…') : t('On prépare ton accès…', 'Getting your access ready…')}</p>}
      {!ready && error && connection.invitation && <div className="connection-guide">
        <p>{environment.ios ? t('Copie ton lien, puis colle-le dans Safari.', 'Copy your link and paste it in Safari.')
          : t('Copie ton lien, puis colle-le dans Chrome.', 'Copy your link and paste it in Chrome.')}</p>
        <CopyLink invitation={connection.invitation}/>
      </div>}
      {!ready && error && <Button className="secondary" onClick={() => location.reload()}>{t('Réessayer', 'Try again')}</Button>}
    </> : flow ? <>
      <p className="welcome-tag">{first ? t('INVITATION PERSONNELLE', 'PERSONAL INVITATION') : t('TON ACCÈS PERSONNEL', 'YOUR PERSONAL ACCESS')}</p>
      <h1>{t(`Bonjour, ${flow.memberName} !`, `Hello, ${flow.memberName}!`)}</h1>
      {first && <p className="welcome-sub">{t('C’est bien toi ? Vérifie le nom de ton foyer avant de continuer.', 'Is this you? Check your household name before continuing.')}</p>}
      <div className="welcome-household">
        <span><House size={25}/></span>
        <div>{t('Ton foyer', 'Your household')}<strong>{flow.householdName}</strong></div>
      </div>
      <InvitationActions connection={connection} profile={profile} installPrompt={installPrompt} onNativeInstall={onNativeInstall} onIcon={() => setPanel('icon')} onReject={reject}/>
      {!first && !otherAccount && !sameAccount && !profile && <button className="text-button" onClick={reject}>{t('Ce n’est pas moi', 'This isn’t me')}</button>}
      {connection.error && <>
        <Button className="secondary" onClick={connection.retry}>{t('Reprendre mon lien', 'Try my link again')}</Button>
        <details><summary>{t('Utiliser un autre lien', 'Use another link')}</summary><PersonalLink ready={ready} onConnect={connection.connect}/></details>
      </>}
    </> : <>
      <h1>{t('Bienvenue dans la famille', 'Welcome to the family')}</h1>
      {rejected ? <p role="status">{t('Invitation fermée. Demande ton propre lien à la personne qui t’a invité.', 'Invitation closed. Ask the person who invited you for your own link.')}</p>
        : <p className="welcome-sub">{t('Ouvre ton invitation ou colle ton lien ici. Aucun mot de passe à retenir.', 'Open your invitation or paste your link here. No password to remember.')}</p>}
      <PersonalLink ready={ready} onConnect={connection.connect}/>
      {connection.error && <Button className="secondary" onClick={connection.retry}>
        {connection.invitation ? t('Reprendre mon lien', 'Try my link again') : t('Réessayer', 'Try again')}
      </Button>}
      {!environment.standalone && !environment.embedded && <details>
        <summary>{t('Installer avant de recevoir mon lien', 'Install before receiving my link')}</summary>
        <InstallSteps ios={environment.ios} installPrompt={installPrompt} onNativeInstall={onNativeInstall}/>
        <p>{t('Ouvre ensuite l’icône Mosa et colle ton lien personnel quand tu le recevras.', 'Open the Mosa icon and paste your personal link when you get it.')}</p>
      </details>}
    </>}
    {profile && !busy && !otherAccount && (!sameAccount || step === 'install') && <button className="text-button" onClick={connection.dismiss}>{t('Retour à mon album', 'Back to my album')}</button>}
    {hasSession && error && !busy && <Button className="secondary" onClick={onLogout}>{t('Se déconnecter', 'Sign out')}</Button>}
    <p className="welcome-private"><LockKeyhole size={15}/>{t('Garde ton lien personnel privé.', 'Keep your personal link private.')}</p>
    {panel === 'icon' && flow && <Modal title={t('J’ai déjà l’icône Mosa', 'I have the Mosa icon')} onClose={() => setPanel(null)}>
      <ExistingIcon invitation={connection.invitation}/>
    </Modal>}
    {panel === 'help' && <Modal title={t('Comment ouvrir mon album ?', 'How do I open my album?')} onClose={() => setPanel(null)}>
      <p>{t('Vérifie ton prénom et ton foyer. Si le lien s’adresse à quelqu’un d’autre, ferme-le et demande ton propre lien.', 'Check your name and household. If the link is for someone else, close it and ask for your own link.')}</p>
      <p>{t('Ton lien sert pour une seule connexion. Tu peux l’ouvrir pour lire les instructions. Si tu te connectes dans le navigateur, tu pourrais avoir besoin d’un nouveau lien pour l’icône.', 'Your link signs you in once. Opening the instructions won’t use it. If you sign in through your browser, you may need a new link for the icon.')}</p>
      <p>{t('Le lien expire 48 heures après sa création. Utilise le plus récent, ou demande un nouveau lien à la personne qui t’a invité.', 'Links expire 48 hours after they are created. Use the most recent one or ask the person who invited you for a new link.')}</p>
      <Button className="full-width" onClick={() => setPanel(null)}>{t('J’ai compris', 'Got it')}</Button>
    </Modal>}
  </main>;
}

import React, { useRef, useState } from 'react';
import { Copy, Check, LogIn, ShieldCheck, Download } from 'lucide-react';
import { useText, Button, Mascot, ErrorNotice } from './ui';
import { invitationUrl } from './connection';

function PersonalLink({ onConnect, ready }) {
  const t = useText(), [link, setLink] = useState('');
  return <form className="connection-form" onSubmit={e => { e.preventDefault(); onConnect(link); }}>
    <label htmlFor="personal-link">{t('Mon lien personnel', 'My personal link')}</label>
    <textarea id="personal-link" value={link} onChange={e => setLink(e.target.value)} rows={3} maxLength={2048} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} inputMode="url" placeholder={t('Colle ton lien ici', 'Paste your link here')} required/>
    <Button icon={LogIn} className="full-width" disabled={!ready || !link.trim()}>{t('Me connecter', 'Sign in')}</Button>
  </form>;
}
function CopyLink({ invitation }) {
  const t = useText(), field = useRef(), [copied, setCopied] = useState(false);
  if (!invitation) return <p>{t('Ouvre le message de Kev et copie ton lien personnel. S’il a déjà servi à une connexion, demande-lui un nouveau lien pour cette icône.', 'Open Kev’s message and copy your personal link. If it has already been used to sign in, ask him for a new link for this icon.')}</p>;
  const link = invitationUrl(location.origin, invitation);
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); }
    catch { field.current?.focus(); field.current?.select(); }
  }
  return <><label>{t('Ton lien personnel', 'Your personal link')}<textarea ref={field} readOnly value={link} rows={2} autoCapitalize="none" spellCheck={false} onFocus={e => e.target.select()}/></label><Button className="secondary full-width" icon={copied ? Check : Copy} onClick={copy}>{copied ? t('Lien copié !', 'Link copied!') : t('Copier mon lien', 'Copy my link')}</Button></>;
}
function InstallGuide({ connection, installPrompt, onNativeInstall }) {
  const t = useText(); const { invitation, environment, flow } = connection;
  return <section className="connection-guide">
    <h2>{t('Ajoute Mosa à ton téléphone', 'Add Mosa to your phone')}</h2>
    {environment.ios ? <ol><li>{t('Dans Safari, touche Partager.', 'In Safari, tap Share.')}</li><li>{t('Choisis « Sur l’écran d’accueil », puis « Ajouter ».', 'Choose “Add to Home Screen”, then “Add”.')}</li><li>{t('Ouvre la nouvelle icône Mosa.', 'Open the new Mosa icon.')}</li></ol> : <>
      {installPrompt ? <Button className="full-width" icon={Download} onClick={onNativeInstall}>{t('Installer sur mon téléphone', 'Install on my phone')}</Button> : <p>{t('Dans le menu de Chrome, choisis « Installer l’application » ou « Ajouter à l’écran d’accueil », si proposé.', 'In Chrome’s menu, choose “Install app” or “Add to Home Screen”, if available.')}</p>}
      <p>{t('Confirme dans le navigateur, puis ouvre l’icône Mosa.', 'Confirm in your browser, then open the Mosa icon.')}</p>
    </>}
    <p className="notice">{t(`La nouvelle icône essaiera de te connecter comme ${flow.memberName}. Fais l’installation maintenant; cette préparation est temporaire.`, `The new icon will try to sign you in as ${flow.memberName}. Install now; this setup is temporary.`)}</p>
    <details><summary>{t('Mosa est déjà installée, ou l’icône demande mon lien', 'Mosa is already installed, or the icon asks for my link')}</summary>
      <p>{t('Copie le lien, ouvre ton icône Mosa et colle-le dans « Mon lien personnel ».', 'Copy the link, open your Mosa icon and paste it into “My personal link”.')}</p><CopyLink invitation={invitation}/>
    </details>
    <details><summary>{t('Je reste dans le navigateur', 'I’ll stay in the browser')}</summary><p>{t('Tu peux aussi utiliser Mosa ici, sans l’installer.', 'You can also use Mosa here, without installing it.')}</p><Button className="secondary full-width" onClick={connection.browser}>{t('Continuer ici', 'Continue here')}</Button></details>
  </section>;
}
export default function Welcome({ langButton, error, ready, connection, profile, installPrompt, onNativeInstall, onLogout, hasSession, sharedPending }) {
  const t = useText(); const { flow, step, invitation, environment, otherAccount, sameAccount } = connection;
  const busy = step === 'loading' || step === 'claiming' || !ready;
  return <div className={`welcome-screen ${flow ? 'connection-active' : ''}`}><div className="welcome-top"><span className="wordmark">Mosa<span className="brand-dot">.</span></span>{langButton}</div>
    <div className="welcome-card"><Mascot/><h1>Mosa</h1><p className="slogan">{t('Nos moments, chez vous.', 'Our moments, in your home.')}</p><div className="welcome-divider"/>
      <ErrorNotice error={connection.error || error}/>
      {sharedPending && <p className="notice" role="status">{t('Tes photos partagées attendent ici pendant une heure. Connecte-toi pour choisir les foyers et les envoyer.', 'Your shared photos are waiting here for one hour. Sign in to choose the households and send them.')}</p>}
      {busy && !(connection.error || error) ? <p role="status">{t('On prépare ton accès…', 'Getting your access ready…')}</p> : flow ? <>
        <div className="connection-identity"><span>{t('TON ACCÈS PERSONNEL', 'YOUR PERSONAL ACCESS')}</span><strong>{flow.memberName}</strong><p>{flow.householdName}</p></div>
        {otherAccount ? <section className="connection-guide"><h2>{t('Changer de compte ?', 'Switch accounts?')}</h2><p>{t(`Ce téléphone est connecté comme ${profile?.member.name || 'un autre membre'}. Le lien appartient à ${flow.memberName}.`, `This phone is signed in as ${profile?.member.name || 'another member'}. This link belongs to ${flow.memberName}.`)}</p>
          <Button className="full-width" busy={busy} onClick={() => connection.claim(true)}>{t(`Me connecter comme ${flow.memberName}`, `Sign in as ${flow.memberName}`)}</Button><button className="text-button" onClick={connection.dismiss}>{t('Garder le compte actuel', 'Keep the current account')}</button></section>
        : step === 'install' ? <InstallGuide connection={connection} installPrompt={installPrompt} onNativeInstall={onNativeInstall}/>
        : sameAccount ? <><p>{t('Tu es déjà connecté au bon compte.', 'You are already signed in to the right account.')}</p><Button className="full-width" onClick={connection.dismiss}>{t('Ouvrir mon album', 'Open my album')}</Button></>
        : environment.embedded ? <section className="connection-guide"><h2>{t('Ouvre Mosa dans ton navigateur', 'Open Mosa in your browser')}</h2><p>{t('Pour installer Mosa, utilise le menu de cette messagerie pour ouvrir ce lien dans Safari ou Chrome. Si l’option manque, copie le lien et colle-le dans ton navigateur.', 'To install Mosa, use this messaging app’s menu to open this link in Safari or Chrome. If that option is missing, copy the link and paste it into your browser.')}</p><CopyLink invitation={invitation}/><details><summary>{t('Continuer sans installer', 'Continue without installing')}</summary><Button className="secondary" onClick={() => connection.claim()}>{t('Me connecter ici', 'Sign in here')}</Button></details></section>
        : environment.standalone || flow.claimed ? <Button className="full-width" busy={busy} onClick={() => connection.claim()}>{t('Ouvrir mon album', 'Open my album')}</Button>
        : <section className="connection-guide"><h2>{t('Bienvenue chez vous !', 'Welcome home!')}</h2><p>{t('Installe Mosa pour retrouver facilement tes photos depuis son icône.', 'Install Mosa to easily find your photos from its icon.')}</p><Button className="full-width" icon={Download} onClick={connection.install}>{t('Installer Mosa', 'Install Mosa')}</Button>
          <button className="text-button" onClick={() => connection.claim()}>{t('Continuer dans le navigateur', 'Continue in the browser')}</button>
          <details><summary>{t('J’ai déjà l’icône Mosa', 'I already have the Mosa icon')}</summary><p>{t('Ouvre ton icône. Si elle demande ton lien, colle-le dans « Mon lien personnel ».', 'Open your icon. If it asks for your link, paste it into “My personal link”.')}</p><CopyLink invitation={invitation}/></details>
        </section>}
        {connection.error && <><Button className="secondary" onClick={connection.retry}>{t('Reprendre mon lien', 'Try my link again')}</Button><details><summary>{t('Utiliser un autre lien', 'Use another link')}</summary><PersonalLink ready={ready} onConnect={connection.connect}/></details></>}
      </> : <>
        <h2>{t('Bienvenue dans la famille', 'Welcome to the family')}</h2><p>{t('Ouvre le lien personnel envoyé par Kev, ou colle-le ici. Aucun mot de passe à retenir.', 'Open the personal link Kev sent you, or paste it here. No password to remember.')}</p>
        <PersonalLink ready={ready} onConnect={connection.connect}/>
        {connection.error && <Button className="secondary" onClick={connection.retry}>{t('Réessayer', 'Try again')}</Button>}
        {!environment.standalone && <details className="connection-install"><summary>{t('Installer avant de recevoir mon lien', 'Install before receiving my link')}</summary><p>{environment.ios ? t('Dans Safari : Partager → Sur l’écran d’accueil → Ajouter.', 'In Safari: Share → Add to Home Screen → Add.') : t('Dans Chrome : menu → Installer l’application, si proposé.', 'In Chrome: menu → Install app, if available.')}</p><p>{t('Ouvre ensuite l’icône Mosa. Tu pourras y coller ton lien personnel quand Kev te l’enverra.', 'Then open the Mosa icon. You can paste your personal link there when Kev sends it.')}</p></details>}
      </>}
      {profile && <button className="text-button" onClick={connection.dismiss}>{t('Retour à mon album', 'Back to my album')}</button>}
      {hasSession && error && <Button className="secondary" onClick={onLogout}>{t('Se déconnecter', 'Sign out')}</Button>}
      {!ready && error && <Button className="secondary" onClick={() => location.reload()}>{t('Réessayer', 'Try again')}</Button>}
    </div><p className="welcome-foot"><ShieldCheck size={17}/>{t('Vos souvenirs restent entre vous.', 'Your memories stay between you.')}</p></div>;
}

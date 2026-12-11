import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, Home, Images, Link, Monitor,
  Plus, RefreshCw, Settings, Users } from 'lucide-react';
import { Button, DateLabel, ErrorNotice, Mascot, useText } from './ui';
import { Invite, useAdminData } from './Admin';
import { CONTACT_MINUTES, summarizeHomes } from './adminStatus';
import './AdminOverview.css';

const updates = {
  queued: ['En attente du cadre', 'Waiting for the frame'],
  received: ['Demande reçue', 'Request received'],
  checking: ['Vérification en cours', 'Checking'],
  downloading: ['Téléchargement en cours', 'Downloading'],
  installing: ['Installation en cours', 'Installing'],
  installed: ['Version installée', 'Version installed'],
  expired: ['Demande expirée', 'Request expired'],
  manual_required: ['À confirmer sur le cadre', 'Confirm on the frame'],
  retry_required: ['À relancer', 'Retry needed'],
  error: ['Échec de la mise à jour', 'Update failed']
};

function FrameReport({ device }) {
  const t = useText();
  const { frame, active, update, contact } = device;
  const contacts = {
    recent: t('Contact récent', 'Recent contact'),
    never: t('Aucun contact', 'No contact yet'),
    old: t('Dernier contact ancien', 'No recent contact'),
    unknown: t('Heure à vérifier', 'Check the time')
  };
  return <div className="ao-frame">
    <Monitor size={21} aria-hidden="true"/>
    <div>
      <strong>{frame.label}</strong>
      <span>{active ? contacts[contact] : t('Désactivé', 'Disabled')}
        {!!frame.lastSeen && <> · <DateLabel value={frame.lastSeen}/></>}</span>
      {active && <>
        <span>{frame.lastSync
          ? <>{t('Dernière synchro', 'Last sync')} · <DateLabel value={frame.lastSync}/></>
          : t('Aucune synchro signalée', 'No sync reported yet')}</span>
        {frame.syncError && <strong className="ao-notice">{t('Erreur de synchronisation signalée', 'Sync error reported')}</strong>}
        {frame.appVersion && <span>Mosa {frame.appVersion}</span>}
        {update && <span>{t(...(updates[update] || ['État de mise à jour inconnu', 'Update status unknown']))}
          {frame.remoteUpdate.targetName && <> · {frame.remoteUpdate.targetName}</>}</span>}
      </>}
    </div>
  </div>;
}

function HouseholdReport({ item, onInvite }) {
  const t = useText();
  const { home, devices, people, activeFrames, activePeople, needsReview } = item;
  const hint = !home.active ? t('Foyer désactivé', 'Household disabled')
    : !activeFrames.length ? t('Aucun cadre actif', 'No active frame')
    : !activePeople.length ? t('Aucun membre actif', 'No active member')
    : activeFrames.some(d => d.frame.syncError) ? t('Erreur de synchro', 'Sync error')
    : activeFrames.some(d => d.contact === 'never') ? t('Premier contact en attente', 'Waiting for first contact')
    : activeFrames.some(d => d.contact !== 'recent') ? t('Contact à vérifier', 'Check contact')
    : activeFrames.some(d => !d.frame.lastSync) ? t('Synchro à vérifier', 'Check sync')
    : needsReview ? t('Mise à jour à vérifier', 'Check update')
    : t('Contact récent', 'Recent contact');
  const StatusIcon = !home.active ? Home : needsReview ? AlertCircle : CheckCircle2;
  return <details className="ao-home">
    <summary>
      <span className={`ao-dot ${!home.active ? 'paused' : needsReview ? 'review' : ''}`}><StatusIcon size={22}/></span>
      <span className="ao-title"><strong>{home.name}</strong><span>{hint}</span></span>
      <span className="ao-device-count"><Monitor size={17}/>{activeFrames.length}
        <span className="ao-alt">{t('cadres actifs', 'active frames')}</span></span>
      <ChevronDown size={20} className="ao-arrow"/>
    </summary>
    <div className="ao-info">
      {devices.map(device => <FrameReport key={device.frame.id} device={device}/>)}
      {!devices.length && <p>{t('Aucun cadre associé.', 'No frame assigned.')}</p>}
      <h3>{t('Membres', 'Members')}</h3>
      {!people.length && <p>{t('Aucun membre.', 'No members yet.')}</p>}
      {people.map(member => <div key={member.id} className="ao-person">
        <span>{member.name}{member.role === 'admin' && ' · Admin'}</span>
        {home.active && member.active
          ? <button className="text-button" aria-label={t(`Lien pour ${member.name}, ${home.name}`, `Link for ${member.name}, ${home.name}`)}
            onClick={() => onInvite(member)}><Link size={17}/>{t('Inviter', 'Invite')}</button>
          : <span>{t('Accès désactivé', 'Disabled')}</span>}
      </div>)}
    </div>
  </details>;
}

export default function AdminOverview({ onManage, onTab }) {
  const t = useText();
  const { data, error, load, loading, checkedAt } = useAdminData();
  const [reviewOnly, setReviewOnly] = useState(false);
  const [invite, setInvite] = useState(null);
  const portrait = data && summarizeHomes(data, checkedAt);
  const visible = portrait && (reviewOnly ? portrait.review : portrait.homes);
  return <section className="admin-overview">
    <div className="ao-heading">
      <div><p className="eyebrow">{t('ADMINISTRATION', 'ADMINISTRATION')}</p>
        <h1>{t('Portrait général', 'Family overview')}</h1></div>
      <Mascot/>
    </div>
    <div className="ao-refresh">
      <span role="status">{loading ? t('Actualisation…', 'Refreshing…')
        : data ? <>{t('Relevé du', 'As of')} <DateLabel value={checkedAt}/></>
          : t('Relevé indisponible', 'Overview unavailable')}</span>
      <button className="text-button" onClick={load} disabled={loading}><RefreshCw size={17}/>{t('Actualiser', 'Refresh')}</button>
    </div>
    <ErrorNotice error={error}/>
    {portrait && <>
      <div className="ao-counts">
        {[
          [Home, t('Foyers', 'Homes'), portrait.enabledHomes, data.households.length],
          [Users, t('Membres', 'Members'), portrait.enabledPeople, data.members.length],
          [Monitor, t('Cadres', 'Frames'), portrait.enabledFrames, data.frames.length]
        ].map(([Icon, title, count, total]) => <div key={title}>
          <Icon size={22}/><span>{title}</span><strong>{count}<small> / {total}</small></strong>
        </div>)}
      </div>
      <p className="ao-key">{t('Actifs sur le total', 'Active out of total')}</p>
      <div className="ao-actions">
        <Button icon={Link} disabled={!portrait.enabledPeople} onClick={() => setInvite({})}>{t('Inviter', 'Invite')}</Button>
        <Button icon={Settings} className="secondary" onClick={onManage}>{t('Gérer les foyers', 'Manage homes')}</Button>
      </div>
      <div className="ao-overline">
        <h2>{t('Suivi des foyers', 'Household status')}</h2>
        <p>{portrait.enabledFrames
          ? t(`Contact dans les ${CONTACT_MINUTES} dernières minutes · ${portrait.recent} sur ${portrait.enabledFrames}`,
            `Contact in the last ${CONTACT_MINUTES} minutes · ${portrait.recent} of ${portrait.enabledFrames}`)
          : t('Aucun cadre actif.', 'No active frames.')}</p>
      </div>
      <div className="ao-filter" role="group" aria-label={t('Filtrer les foyers', 'Filter homes')}>
        <button aria-pressed={!reviewOnly} onClick={() => setReviewOnly(false)}>{t('Tous', 'All')} ({portrait.homes.length})</button>
        <button aria-pressed={reviewOnly} onClick={() => setReviewOnly(true)}>{t('À vérifier', 'Review')} ({portrait.review.length})</button>
      </div>
      <div className="ao-homes">
        {visible.map(item => <HouseholdReport key={item.home.id} item={item} onInvite={member => setInvite({ member })}/>)}
        {visible.length === 0 && <p>{reviewOnly ? t('Aucun foyer à vérifier.', 'No homes to review.')
          : t('Ajoute un premier foyer dans « Gérer les foyers ».', 'Add your first home in “Manage homes”.')}</p>}
      </div>
      <p className="ao-help">{t('Le dernier contact ne confirme pas la réception d’une photo précise.',
        'A recent contact does not confirm receipt of a specific photo.')}</p>
      {invite && <Invite member={invite.member} data={data} onClose={() => setInvite(null)}/>}
    </>}
    <div className="ao-shortcuts">
      <button className="text-button" onClick={() => onTab('upload')}><Plus size={18}/>{t('Ajouter des photos', 'Add photos')}</button>
      <button className="text-button" onClick={() => onTab('gallery')}><Images size={18}/>{t('Notre album', 'Our album')}</button>
      <button className="text-button" onClick={() => onTab('frames')}><Monitor size={18}/>{t('Notre cadre', 'Our frame')}</button>
    </div>
  </section>;
}

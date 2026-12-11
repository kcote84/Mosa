import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, Home, UserPlus, Link, Copy, Check, ShieldCheck, Monitor, RefreshCw, Trash2, Share2, Images, Settings, Download, Ban } from 'lucide-react';
import QRCode from 'qrcode';
import { request } from './api';
import { useText, Button, Modal, ErrorNotice, DateLabel } from './ui';
import { FrameCard } from './Frames';
import Gallery from './Gallery';
import FrameUpdates from './FrameUpdates';
import { invitationUrl } from './connection';
import HouseholdPhotos from './HouseholdPhotos';
import { BRANCHES, branchName } from './families';
export function useAdminData() {
  const current = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checkedAt, setCheckedAt] = useState(null);
  const load = useCallback(async () => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setLoading(true);
    setError(null);
    try {
      const result = await request('/admin/overview', { signal: controller.signal });
      if (controller.signal.aborted) return;
      // Keep only the member fields used in the UI, excluding invitation hashes.
      const members = result.members.map(({ id, name, householdId, active, role }) =>
        ({ id, name, householdId, active, role }));
      setData({ households: result.households, frames: result.frames, members });
      setCheckedAt(Date.now());
    } catch (e) {
      if (controller.signal.aborted) return;
      setData(null);
      setError(e);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
    return () => current.current?.abort();
  }, [load]);
  return { data, error, setError, loading, checkedAt, load };
}

function InviteQr({ url }) {
  const t = useText();
  const [qr, setQr] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, { width: 320, margin: 4, color: { dark: '#173E31', light: '#FFFFFF' } })
      .then(result => { if (active) setQr(result); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [url]);
  if (failed) return <p>{t('Code QR indisponible. Copie le lien.', 'QR unavailable. Copy the link instead.')}</p>;
  return qr && <img className="invite-qr" src={qr} alt={t('Code QR personnel', 'Personal QR code')}/>;
}

export function Invite({ member: initial, data, onClose }) {
  const t = useText();
  const [id, setId] = useState(initial?.id || '');
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState('');
  const [showQr, setShowQr] = useState(false);
  const pending = useRef(null);
  const member = data.members.find(m => m.id === id && m.active);
  const household = member && data.households.find(h => h.id === member.householdId && h.active);
  const admin = member?.role === 'admin';
  const isCurrent = invite && household && invite.id === id && invite.name === member.name &&
    invite.homeId === household.id && invite.role === member.role;
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (!invite) return;
    const timer = setTimeout(() => { setInvite(null); setStatus('expired'); }, Math.max(0, invite.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [invite]);

  // Opening the dialog or changing the selection must never replace a live link.
  async function generate() {
    if (!household || pending.current || invite) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); setError(null); setStatus(''); setShowQr(false);
    try {
      const result = await request('/admin/invitations', {
        method: 'POST', body: { memberId: member.id }, signal: controller.signal
      });
      if (controller.signal.aborted) return;
      if (result.memberName !== member.name || !result.token || !Number.isFinite(result.expiresAt)) {
        setStatus('changed');
        return;
      }
      setInvite({ id, homeId: household.id, name: member.name, role: member.role,
        url: invitationUrl(location.origin, result.token), expiresAt: result.expiresAt });
    } catch (err) {
      if (!controller.signal.aborted) setError(err);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  async function send(copy) {
    if (!isCurrent) return;
    if (Date.now() >= invite.expiresAt) { setInvite(null); setStatus('expired'); return; }
    setStatus('');
    try {
      if (copy) {
        await navigator.clipboard.writeText(invite.url);
        setStatus('copied');
      } else {
        const text = t(`Allô ${member.name} ! Ouvre ton lien Mosa pour rejoindre « ${household.name} ». Vérifie ton prénom et garde ce lien pour toi.`,
          `Hi ${member.name}! Open your Mosa link to join “${household.name}”. Check your name and keep this link private.`);
        await navigator.share({ title: 'Mosa', text, url: invite.url });
      }
    } catch (err) {
      if (err.name !== 'AbortError') setStatus(copy ? 'manual' : 'shareFailed');
    }
  }
  const changed = (id && !household) || (invite && !isCurrent) || status === 'changed';
  return <Modal title={t('Lien personnel', 'Personal link')} onClose={onClose}>
    <div className="invite-flow">
      {!initial && !invite && <label>{t('Pour qui ?', 'Who is it for?')}
        <select value={id} disabled={busy} onChange={e => { setId(e.target.value); setStatus(''); setError(null); }}>
          <option value="">{t('Choisir une personne', 'Choose a person')}</option>
          {data.households.filter(h => h.active).map(h => {
            const people = data.members.filter(m => m.active && m.householdId === h.id);
            return people.length > 0 && <optgroup key={h.id} label={h.name}>{people.map(m =>
              <option key={m.id} value={m.id}>{m.name} · {h.name}{m.role === 'admin' && ' · Admin'}</option>)}</optgroup>;
          })}
        </select>
      </label>}
      {household && <div className="invite-identity"><Home aria-hidden="true"/><div>
        <strong>{member.name}</strong><span>{household.name}{admin && ' · Admin'}</span></div></div>}
      <ErrorNotice error={error}/>
      {changed ? <p role="alert">{t('Le profil a changé. Ferme cette fenêtre, actualise et vérifie le compte.',
        'This profile changed. Close this window, refresh and check the account.')}</p> : household && <>
        {admin && <p className="ao-notice"><strong>{t('Ce lien donne accès à toute l’administration. Garde-le pour tes propres appareils.',
          'This link gives full administrator access. Keep it for your own devices.')}</strong></p>}
        {status === 'expired' && <p role="status">{t('Ce lien a expiré.', 'This link expired.')}</p>}
        {!invite ? <>
          <p>{t('Ce lien servira une seule fois, pendant 48 heures. Il remplacera tout lien inutilisé pour ce compte. Les appareils déjà connectés le resteront.',
            'This one-time link lasts 48 hours. It replaces any unused link for this account. Signed-in devices stay connected.')}</p>
          <Button icon={Link} busy={busy} onClick={generate}>{t('Créer le lien personnel', 'Create personal link')}</Button>
        </> : <>
          <p role="status">{t('Lien à usage unique. Expiration le ', 'One-time link. Expires ')}<DateLabel value={invite.expiresAt}/>.</p>
          {!admin && <p>{t(`Envoie-le seulement à ${member.name}, en privé. La personne ouvre le lien sur son téléphone et confirme son prénom.`,
            `Send it privately to ${member.name} only. They open it on their phone and confirm their name.`)}</p>}
          {!admin && typeof navigator.share === 'function' && <Button icon={Share2} onClick={() => send(false)}>
            {t('Partager le lien', 'Share link')}</Button>}
          <Button className={!admin && typeof navigator.share === 'function' ? 'secondary' : ''}
            icon={status === 'copied' ? Check : Copy} onClick={() => send(true)}>
            {status === 'copied' ? t('Lien copié', 'Link copied') : t('Copier le lien', 'Copy link')}</Button>
          {status === 'shareFailed' && <p role="alert">{t('Partage indisponible. Copie le lien.', 'Sharing unavailable. Copy the link.')}</p>}
          {status === 'manual' && <p role="alert">{t('Touche le lien puis choisis Copier.', 'Tap the link, then choose Copy.')}</p>}
          <details open={status === 'manual'} onToggle={e => setShowQr(e.currentTarget.open)}>
            <summary>{t('Afficher le lien et le code QR', 'Show link and QR code')}</summary>
            {showQr && <>
              <label>{t('Lien privé', 'Private link')}<input className="invite-url" readOnly autoComplete="off"
                value={invite.url} onFocus={e => e.target.select()}/></label>
              <InviteQr url={invite.url}/>
            </>}
          </details>
        </>}
      </>}
      <button className="text-button" onClick={onClose}>{invite ? t('Fermer', 'Close') : t('Annuler', 'Cancel')}</button>
    </div>
  </Modal>;
}

function HouseholdForm({ household, onClose, onSaved }) {
  const t = useText(); const [name, setName] = useState(household?.name || ''); const [branches, setBranches] = useState(household?.branches || ['viel']); const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  const toggle = b => setBranches(old => old.includes(b) ? old.filter(x => x !== b) : [...old, b]);
  async function submit(e) { e.preventDefault(); setBusy(true); try { await request(`/admin/households${household ? `/${household.id}` : ''}`, { method: household ? 'PATCH' : 'POST', body: { name, branches } }); onSaved(); onClose(); } catch (err) { setError(err); } finally { setBusy(false); } }
  return <Modal title={household ? t('Modifier le foyer', 'Edit household') : t('Un nouveau foyer', 'A new household')} onClose={onClose}><form onSubmit={submit}><ErrorNotice error={error}/><label>{t('Nom du foyer', 'Household name')}<input autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={80} required placeholder={t('Ex. : Yves et Martine', 'E.g. Yves and Martine')}/></label><fieldset><legend>{t('Famille', 'Family')}</legend>{BRANCHES.map(b => <label className="checkbox-label" key={b}><input type="checkbox" checked={branches.includes(b)} onChange={() => toggle(b)}/>{branchName(b)}</label>)}</fieldset><Button className="full-width" busy={busy} disabled={!branches.length}>{t('Enregistrer le foyer', 'Save household')}</Button></form></Modal>;
}
function MemberForm({ household, onClose, onSaved }) {
  const t = useText(); const [name, setName] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  return <Modal title={t('Ajouter une personne', 'Add a person')} onClose={onClose}><form onSubmit={async e => { e.preventDefault(); setBusy(true); try { await request('/admin/members', { method: 'POST', body: { name, householdId: household.id } }); onSaved(); onClose(); } catch (err) { setError(err); } finally { setBusy(false); } }}><p>{household.name}</p><ErrorNotice error={error}/><label>{t('Prénom', 'First name')}<input autoFocus required maxLength={80} value={name} onChange={e => setName(e.target.value)}/></label><Button className="full-width" busy={busy}>{t('Ajouter', 'Add')}</Button></form></Modal>;
}
function ProvisionFrame({ frame, household, onClose }) {
  const t = useText(); const [error, setError] = useState(null); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false);
  async function download() { setBusy(true); try { const result = await request(`/admin/frames/${frame.id}/enrollment`, { method: 'POST' }); const config = { apiBase: location.origin, enrollmentToken: result.token, householdName: household.name, appUrl: location.origin }; const url = URL.createObjectURL(new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = `provisioning-${frame.id}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); setDone(true); } catch (e) { setError(e); } finally { setBusy(false); } }
  return <Modal title={t('Préparer ce cadre', 'Prepare this frame')} onClose={onClose}><p><strong>{household.name}</strong></p><p>{t('Le fichier de préparation associe ce cadre au bon foyer. Il doit être installé sur le cadre dans les 24 heures.', 'The setup file assigns this frame to the right household. It must be installed on the frame within 24 hours.')}</p><ErrorNotice error={error}/><Button icon={Download} busy={busy} onClick={download}>{done ? t('Générer un nouveau fichier', 'Generate a new file') : t('Télécharger la préparation', 'Download setup file')}</Button>{done && <p className="notice success">{t('Fichier prêt. Garde-le privé : il permet d’activer ce cadre.', 'File ready. Keep it private: it can activate this frame.')}</p>}</Modal>;
}
export default function Admin() {
  const [photoHouseholdId, setPhotoHouseholdId] = useState('');
  const t = useText(); const { data, error, load, setError } = useAdminData(); const [section, setSection] = useState('homes'); const [modal, setModal] = useState(null); const [working, setWorking] = useState(false);
  async function action(fn) { setWorking(true); setError(null); try { await fn(); await load(); } catch (e) { setError(e); } finally { setWorking(false); } }
  async function addFrame(household) { await action(async () => { const frame = await request('/admin/frames', { method: 'POST', body: { householdId: household.id, label: household.name } }); setModal({ type: 'provision', frame, household }); }); }
  if (section === 'photos') {
    const frames = (data?.frames || []).filter(f => f.active);
    const household = data?.households.find(h => h.id === photoHouseholdId);
    return <><button className="text-button back-link" onClick={() => setSection('homes')}>← {t('Retour à l’administration', 'Back to administration')}</button>
      <label className="admin-photo-filter">{t('Voir les photos de', 'View photos from')}<select value={photoHouseholdId} onChange={e => setPhotoHouseholdId(e.target.value)}>
        <option value="">{t('Tous les foyers', 'All households')}</option>{data?.households.map(h => <option key={h.id} value={h.id}>{h.name}{!h.active ? t(' (désactivé)', ' (disabled)') : ''}</option>)}</select></label>
      {household ? <HouseholdPhotos key={household.id} household={household} frameCount={frames.filter(f => f.householdId === household.id).length}/> : <Gallery key="all" moderation/>}</>;
  }
  return <><div className="page-heading"><div><p className="eyebrow">{t('LE COIN DE KEV', 'KEV’S CORNER')}</p><h1>{t('Toute la petite famille', 'The whole family')}</h1><p>{t('Les foyers, les accès et les cadres, au même endroit.', 'Households, access and frames, all in one place.')}</p></div><Button icon={Plus} onClick={() => setModal({ type: 'household' })}>{t('Ajouter un foyer', 'Add household')}</Button></div><ErrorNotice error={error}/><div className="admin-toolbar"><span className="status-pill"><ShieldCheck size={16}/>{t('Administrateur', 'Administrator')}</span><Button className="secondary" icon={Images} onClick={() => { setPhotoHouseholdId(''); setSection('photos'); }}>{t('Gérer les photos', 'Manage photos')}</Button><button className="icon-button" onClick={load} aria-label={t('Actualiser', 'Refresh')}><RefreshCw size={20}/></button></div><FrameUpdates frames={data?.frames || []} onRefresh={load}/><div className="household-grid">{data?.households.map(h => { const members = data.members.filter(m => m.householdId === h.id); const frames = data.frames.filter(f => f.householdId === h.id && f.active); return <section className={`panel household-card ${!h.active ? 'inactive' : ''}`} key={h.id}><div className="household-title"><span className="household-icon"><Home/></span><div><h2>{h.name}</h2><div className="branch-tags">{h.branches.map(b => <span key={b}>{branchName(b)}</span>)}{!h.active && <span>{t('Désactivé', 'Disabled')}</span>}</div></div><button className="icon-button" onClick={() => setModal({ type: 'household', household: h })} aria-label={t('Modifier le foyer', 'Edit household')}><Settings size={18}/></button></div><div className="member-list">{members.map(m => <div className={`member-row ${!m.active ? 'inactive' : ''}`} key={m.id}><span className="member-avatar">{m.name.slice(0, 1)}</span><div className="member-name"><strong>{m.name}</strong><small>{m.role === 'admin' ? 'Admin' : m.active ? t('Accès personnel', 'Personal access') : t('Accès désactivé', 'Access disabled')}</small></div>{m.active && h.active && <button className="icon-button" title={t('Créer un lien de connexion', 'Create sign-in link')} aria-label={t(`Lien pour ${m.name}`, `Link for ${m.name}`)} onClick={() => setModal({ type: 'invite', member: m })}><Link size={20}/></button>}{m.role !== 'admin' && <button className="icon-button danger-text" disabled={working} title={m.active ? t('Désactiver cet accès', 'Disable this access') : t('Réactiver cet accès', 'Enable this access')} aria-label={m.active ? t(`Désactiver ${m.name}`, `Disable ${m.name}`) : t(`Réactiver ${m.name}`, `Enable ${m.name}`)} onClick={() => { if (window.confirm(m.active ? t(`Désactiver l’accès de ${m.name} sur ses téléphones ?`, `Disable ${m.name}’s access on their phones?`) : t(`Réactiver ${m.name} ?`, `Enable ${m.name}?`))) action(() => request(`/admin/members/${m.id}`, { method: 'PATCH', body: { active: !m.active } })); }}>{m.active ? <Ban size={18}/> : <Check size={18}/>}</button>}</div>)}</div>{h.active && <button className="text-button add-member" onClick={() => setModal({ type: 'member', household: h })}><UserPlus size={17}/>{t('Ajouter une personne', 'Add a person')}</button>}<Button className="secondary full-width" icon={Images} onClick={() => { setPhotoHouseholdId(h.id); setSection('photos'); }}>{t('Photos du foyer', 'Household photos')}</Button><div className="household-frame-section">{frames.length ? frames.map(f => <div className="admin-frame" key={f.id}><Monitor size={22}/><div><strong>{f.label}</strong><small>{f.lastSeen ? <><DateLabel value={f.lastSeen}/><br/>{f.lastSync && Number.isInteger(f.cachedPhotos) ? t(`${f.cachedPhotos} photos signalées par le cadre`, `${f.cachedPhotos} photos reported by the frame`) : t('Aucune synchro signalée', 'No sync reported yet')}</> : t('Aucun contact signalé', 'No contact reported yet')}</small><button className="text-button frame-photos-button" onClick={() => { setPhotoHouseholdId(f.householdId); setSection('photos'); }}><Images size={17}/>{t('Photos du cadre', 'Frame photos')}</button></div><button className="icon-button" title={t('Réglages du cadre', 'Frame settings')} aria-label={t('Réglages du cadre', 'Frame settings')} onClick={() => setModal({ type: 'frame', frame: f })}><Settings size={18}/></button><button className="icon-button" title={t('Préparer le cadre', 'Prepare frame')} aria-label={t('Préparer le cadre', 'Prepare frame')} onClick={() => setModal({ type: 'provision', frame: f, household: h })}><Download size={18}/></button><button className="icon-button danger-text" title={t('Révoquer ce cadre', 'Revoke this frame')} aria-label={t('Révoquer ce cadre', 'Revoke this frame')} onClick={() => { if (window.confirm(t('Désactiver définitivement l’accès de ce cadre ?', 'Permanently disable this frame’s access?'))) action(() => request(`/admin/frames/${f.id}`, { method: 'DELETE' })); }}><Trash2 size={17}/></button></div>) : <p className="muted"><Monitor size={18}/>{t('Aucun cadre associé', 'No frame assigned')}</p>}{h.active && <button className="text-button" disabled={working} onClick={() => addFrame(h)}><Plus size={17}/>{t('Associer un cadre', 'Assign a frame')}</button>}</div><div className="household-bottom">{h.active ? <button className="text-button danger-text" disabled={working} onClick={() => { if (window.confirm(t(`Désactiver le foyer ${h.name} et ses accès ?`, `Disable ${h.name} and their access?`))) action(() => request(`/admin/households/${h.id}`, { method: 'DELETE' })); }}>{t('Désactiver le foyer', 'Disable household')}</button> : <button className="text-button" disabled={working} onClick={() => action(() => request(`/admin/households/${h.id}`, { method: 'PATCH', body: { active: true } }))}>{t('Réactiver le foyer', 'Enable household')}</button>}</div></section>; })}</div>{modal?.type === 'invite' && data && <Invite data={data} member={modal.member} onClose={() => setModal(null)}/>} {modal?.type === 'household' && <HouseholdForm household={modal.household} onClose={() => setModal(null)} onSaved={load}/>} {modal?.type === 'member' && <MemberForm household={modal.household} onClose={() => setModal(null)} onSaved={load}/>} {modal?.type === 'provision' && <ProvisionFrame frame={modal.frame} household={modal.household} onClose={() => setModal(null)}/>} {modal?.type === 'frame' && <Modal title={t('Réglages du cadre', 'Frame settings')} onClose={() => setModal(null)}><FrameCard frame={modal.frame} onSaved={load}/></Modal>}</>;
}

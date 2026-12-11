import React, { useEffect, useRef, useState } from 'react';
import { Plus, House, Check, Crop, X, Send, ChevronRight, UserRound, LockKeyhole, ImagePlus, RotateCcw, RotateCw } from 'lucide-react';
import { request } from './api';
import { readSharedPhotos, removeSharedPhotos } from './share';
import { decodePhoto, renderCrop } from './photos';
import { branchName, familyLabel } from './families';
import { useText, Button, Modal, ErrorNotice } from './ui';
import UploadStatus, { PendingPhotos } from './UploadStatus';
import { sendPhotos } from './sendPhotos';
const MAX_PHOTOS_PER_UPLOAD = 50;
function CropEditor({ photo, onSave, onClose }) {
  const t = useText();
  const [settings, setSettings] = useState({ mode: 'contain', zoom: 1, x: 50, y: 50, rotation: 0, ...photo.crop });
  const [preview, setPreview] = useState(photo.data || photo.base);
  const [busy, setBusy] = useState(false), [error, setError] = useState(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let active = true; setError(null);
    renderCrop(photo.base, settings, 720).then(data => { if (active) setPreview(data); })
      .catch(() => { if (active) setError(new Error('invalid_image')); });
    return () => { active = false; };
  }, [photo.base, settings]);
  const update = (key, value) => setSettings(old => ({ ...old, [key]: value }));
  const rotateBy = degrees => setSettings(old => ({ ...old, rotation: ((old.rotation + degrees + 180) % 360 + 360) % 360 - 180 }));
  async function save() {
    setBusy(true); setError(null);
    try {
      const data = await renderCrop(photo.base, settings);
      if (mounted.current) onSave({ ...photo, data, crop: settings });
    } catch { if (mounted.current) setError(new Error('invalid_image')); }
    finally { if (mounted.current) setBusy(false); }
  }
  return <Modal title={t('Juste le bon cadrage', 'Just the right framing')} onClose={onClose} wide>
    <p>{t('Voici l’aperçu sur un cadre horizontal.', 'Here is the preview on a landscape frame.')}</p>
    <ErrorNotice error={error}/>
    <div className="crop-preview"><img src={preview} alt={t('Aperçu du cadrage', 'Crop preview')}/></div>
    <div className="segmented">
      <button className={settings.mode === 'contain' ? 'active' : ''} aria-pressed={settings.mode === 'contain'} disabled={busy} onClick={() => update('mode', 'contain')}>{t('Format original', 'Original format')}</button>
      <button className={settings.mode === 'cover' ? 'active' : ''} aria-pressed={settings.mode === 'cover'} disabled={busy} onClick={() => update('mode', 'cover')}>{t('Remplir le cadre', 'Fill the frame')}</button>
    </div>
    {settings.mode === 'contain' && <p className="hint">{t('La photo grandit dans le cadre sans se déformer. Déplace-la pour ajuster les marges ou choisir la partie visible.', 'The photo grows within the frame without stretching. Move it to adjust the margins or choose the visible area.')}</p>}
    <div className="crop-orientation">
      <label>{t('Orientation', 'Rotation')} <span aria-hidden="true">{settings.rotation}°</span><input type="range" min="-180" max="180" step="1" value={settings.rotation} disabled={busy} onChange={e => update('rotation', Number(e.target.value))}/></label>
      <div className="crop-rotate-buttons">
        <Button className="secondary" icon={RotateCcw} disabled={busy} aria-label={t('Tourner de 90° à gauche', 'Rotate 90° left')} onClick={() => rotateBy(-90)}>−90°</Button>
        <Button className="secondary" disabled={busy || settings.rotation === 0} aria-label={t('Remettre l’orientation à zéro', 'Reset rotation')} onClick={() => update('rotation', 0)}>0°</Button>
        <Button className="secondary" icon={RotateCw} disabled={busy} aria-label={t('Tourner de 90° à droite', 'Rotate 90° right')} onClick={() => rotateBy(90)}>+90°</Button>
      </div>
    </div>
    <div className="crop-controls">
      <label>Zoom <span aria-hidden="true">{settings.zoom.toFixed(2)}×</span><input type="range" min="1" max="3" step="0.05" value={settings.zoom} disabled={busy} onChange={e => update('zoom', Number(e.target.value))}/></label>
      <label>{t('Gauche / droite', 'Left / right')}<input type="range" min="0" max="100" value={settings.x} disabled={busy} onChange={e => update('x', Number(e.target.value))}/></label>
      <label>{t('Haut / bas', 'Up / down')}<input type="range" min="0" max="100" value={settings.y} disabled={busy} onChange={e => update('y', Number(e.target.value))}/></label>
    </div>
    <Button className="full-width" busy={busy} icon={Check} onClick={save}>{t('Garder ce cadrage', 'Keep this framing')}</Button>
  </Modal>;
}
function Recipients({ households, branches, selected, onChoose, onClose }) {
  const t = useText();
  const [group, setGroup] = useState('all');
  const [ids, setIds] = useState(selected);
  const visible = households.filter(h => group === 'all' || h.branches.includes(group));
  function filter(branch) {
    setGroup(branch);
    setIds(old => old.filter(id => households.some(h => h.id === id && (branch === 'all' || h.branches.includes(branch)))));
  }
  function toggle(id) {
    setIds(old => old.includes(id) ? old.filter(value => value !== id) : [...old, id]);
  }
  return <Modal title={t('Choisir les foyers', 'Choose households')} onClose={onClose}>
    {branches.length > 1 && <>
      <p className="hint">{t('Changer de famille décoche les foyers qui ne sont plus affichés.', 'Changing families clears households no longer shown.')}</p>
      <div className="segmented small family-filter">
        {['all', ...branches].map(branch => <button key={branch} className={group === branch ? 'active' : ''}
          aria-pressed={group === branch} onClick={() => filter(branch)}>{branch === 'all' ? t('Toutes', 'All') : branchName(branch)}</button>)}
      </div>
    </>}
    <div className="recipient-list">{visible.map(h => {
      const checked = ids.includes(h.id);
      return <label key={h.id} className={checked ? 'recipient checked' : 'recipient'}>
        <input type="checkbox" checked={checked} onChange={() => toggle(h.id)} disabled={!checked && ids.length >= 30}/>
        <span className="recipient-avatar" aria-hidden="true">{h.name.slice(0, 1)}</span>
        <span><strong>{h.name}</strong><small>{familyLabel(h.branches, t)}</small></span>
      </label>;
    })}</div>
    {households.length > 30 && <p>{t('Maximum de 30 foyers par envoi.', 'Up to 30 households per upload.')}</p>}
    <div className="recipient-save"><Button icon={Check} className="full-width" onClick={() => onChoose(ids)}>
      {t('Garder mon choix', 'Keep my selection')} ({ids.length})
    </Button></div>
  </Modal>;
}

export default function Upload({ profile, onDone, shared, onShareHandled, onProgress }) {
  const t = useText();
  const input = useRef(), processing = useRef(false), active = useRef(null);
  const [households, setHouseholds] = useState(null), [selected, setSelected] = useState([]);
  const [photos, setPhotos] = useState([]), [editor, setEditor] = useState(null);
  const [reading, setReading] = useState(Boolean(shared?.id)), [error, setError] = useState(null);
  const [phase, setPhase] = useState('editing'), [confirmed, setConfirmed] = useState(0);
  const [dialog, setDialog] = useState(null), [reload, setReload] = useState(0);
  const [householdError, setHouseholdError] = useState(null);
  const [sharedCount, setSharedCount] = useState(0);
  const [skipped, setSkipped] = useState(0);
  const recipients = (households || []).filter(h => selected.includes(h.id));
  const uid = profile.member.id;
  const count = photos.length;
  const hasWork = reading || count > 0;
  useEffect(() => {
    const controller = new AbortController();
    setHouseholdError(null);
    request('/households', { signal: controller.signal, expectedUid: uid }).then(list => {
      if (!controller.signal.aborted) {
        setHouseholds(list);
        setSelected(old => old.filter(id => list.some(h => h.id === id)));
      }
    }).catch(e => { if (!controller.signal.aborted) setHouseholdError(e); });
    return () => controller.abort();
  }, [uid, reload]);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    onProgress(hasWork || selected.length ? phase : '');
    if (!hasWork || phase === 'done') return;
    const prevent = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', prevent);
    return () => window.removeEventListener('beforeunload', prevent);
  }, [hasWork, phase, selected.length]);
  async function prepareFiles(list, available, cancelled = () => false) {
    const all = [...list], files = all.slice(0, available), added = [];
    let rejected = all.length - files.length;
    for (const file of files) {
      if (cancelled()) return { added: [], rejected: 0 };
      try {
        if (file.size > 40 * 1024 * 1024) throw new Error('image_too_large');
        const photo = await decodePhoto(file);
        added.push({ id: crypto.randomUUID(), name: file.name || 'Photo', base: photo.data, data: photo.data, crop: { mode: 'contain', zoom: 1, x: 50, y: 50, rotation: 0 } });
      } catch { rejected++; }
    }
    return { added, rejected };
  }
  useEffect(() => {
    if (!shared) return;
    if (shared.error) { setError(new Error(shared.error)); onShareHandled(); return; }
    let cancelled = false;
    processing.current = true; setReading(true); setError(null);
    (async () => {
      try {
        const files = await readSharedPhotos(shared.id);
        const { added, rejected } = await prepareFiles(files, MAX_PHOTOS_PER_UPLOAD, () => cancelled);
        if (cancelled) return;
        setPhotos(added); setSelected([]); setSkipped(rejected); setSharedCount(added.length);
        if (!added.length) setError(new Error('invalid_image'));
        // Acknowledge only after decoding; navigation/sign-in must not consume the inbox.
        await removeSharedPhotos(shared.id).catch(() => {});
      } catch (error) { if (!cancelled) setError(error); }
      finally { if (!cancelled) { processing.current = false; setReading(false); onShareHandled(); } }
    })();
    return () => { cancelled = true; };
  }, [shared?.id, shared?.error]);
  async function addFiles(list) {
    if (processing.current) return;
    processing.current = true;
    setReading(true); setError(null);
    try {
      const { added, rejected } = await prepareFiles(list, Math.max(0, MAX_PHOTOS_PER_UPLOAD - photos.length));
      setPhotos(old => [...old, ...added]); setSkipped(rejected);
    } catch (e) { setError(e); } finally { processing.current = false; setReading(false); if (input.current) input.current.value = ''; }
  }
  async function upload(verify = false) {
    if (active.current || !selected.length || reading || !count) return;
    const controller = new AbortController();
    active.current = controller;
    setDialog(null); setPhase(verify ? 'checking' : 'sending'); setError(null);
    window.scrollTo(0, 0);
    const result = await sendPhotos({
      request, uid, photos, recipientIds: selected, confirmed, verify, signal: controller.signal,
      onConfirmed: setConfirmed, onSending: () => setPhase('sending')
    });
    if (controller.signal.aborted) return;
    active.current = null;
    setError(result.error); setPhase(result.phase);
  }
  function editPending() {
    const skip = ['photo_not_found', 'upload_conflict'].includes(error?.message);
    const pending = photos.slice(confirmed + (skip ? 1 : 0));
    setPhotos(pending); setConfirmed(0);
    if (!pending.length || error?.message === 'invalid_recipients') {
      setSelected([]); setHouseholds(null); setReload(n => n + 1);
    }
    setError(null); setSharedCount(0); setSkipped(0); setPhase('editing'); setDialog(null);
    window.scrollTo(0, 0);
  }
  if (phase !== 'editing') return <>
    <UploadStatus photos={photos} households={recipients} confirmed={confirmed} phase={phase} error={error}
      onVerify={() => upload(true)} onPending={() => phase === 'failed' ? editPending() : setDialog('pending')}
      onSent={() => onDone('sent')} onAlbum={() => onDone('album')} onNew={editPending}/>
    {dialog === 'pending' && <PendingPhotos photos={photos.slice(confirmed)} onClose={() => setDialog(null)}/>}
  </>;

  const numberOfPhotos = count + (count === 1 ? ' photo' : ' photos');
  const numberOfHomes = selected.length + (selected.length === 1 ? t(' foyer', ' household') : t(' foyers', ' households'));
  const canSend = count > 0 && recipients.length > 0 && selected.length === recipients.length && !reading;
  const sendLabel = canSend ? t('Envoyer ' + numberOfPhotos + ' à ' + numberOfHomes, 'Send ' + numberOfPhotos + ' to ' + numberOfHomes)
    : !count ? t('Choisir des photos', 'Choose photos') : t('Choisir les destinataires', 'Choose recipients');
  const choose = () => setDialog('recipients');
  const choosePhotos = () => input.current.click();
  const close = () => setDialog(null);
  return <div className="compose">
    <div className="compose-title">
      <p>{profile.household.name}</p>
      <h1>{t('Ajouter des photos', 'Add photos')}</h1>
    </div>
    <ErrorNotice error={error}/>
    {sharedCount > 0 && <div className="notice success" role="status"><Check size={20}/><span>
      {sharedCount === 1 ? t('1 photo reçue depuis ta galerie.', '1 photo received from your gallery.')
        : t(sharedCount + ' photos reçues depuis ta galerie.', sharedCount + ' photos received from your gallery.')}
      {' '}{t('Choisis les foyers, puis envoie tes souvenirs.', 'Choose the households, then send your memories.')}
    </span></div>}
    {skipped > 0 && <div className="notice error" role="alert"><span>
      {skipped === 1 ? t('1 photo non ajoutée.', '1 photo skipped.') : t(skipped + ' photos non ajoutées.', skipped + ' photos skipped.')}
      {' '}{t('Vérifie le format, la taille (40 Mo maximum) et la limite de 50 photos.', 'Check the format, size (40 MB maximum) and 50 photo limit.')}
    </span></div>}
    <section className="compose-pictures" onDragOver={e => e.preventDefault()} onDrop={e => {
      e.preventDefault(); if (!reading && count < MAX_PHOTOS_PER_UPLOAD) addFiles(e.dataTransfer.files);
    }}>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" multiple hidden
        onChange={e => addFiles(e.target.files)} disabled={reading}/>
      {count ? <>
        <div className="compose-summary">
          <h2 aria-live="polite">{numberOfPhotos} <small>/ {MAX_PHOTOS_PER_UPLOAD}</small></h2>
          <button className="compose-more" onClick={choosePhotos} disabled={reading || count >= MAX_PHOTOS_PER_UPLOAD}>
            <Plus size={22}/>{reading ? t('Préparation…', 'Preparing…') : t('En ajouter', 'Add more')}
          </button>
        </div>
        <div className="compose-grid">{photos.map((photo, i) =>
          <div className="compose-item" key={photo.id}>
            <img src={photo.data} alt={photo.name} decoding="async" loading="lazy"/>
            <button className="compose-remove" disabled={reading} aria-label={t('Retirer la photo ', 'Remove photo ') + (i + 1)}
              onClick={() => setPhotos(old => old.filter(p => p.id !== photo.id))}><X size={17}/></button>
            <button className="compose-crop" disabled={reading} onClick={() => setEditor(photo)}
              aria-label={t('Recadrer la photo ', 'Crop photo ') + (i + 1)}><Crop size={19}/>{t('Recadrer', 'Crop')}</button>
          </div>)}</div>
      </> : <button className="dropzone" disabled={reading} onClick={choosePhotos}>
        <span className="dropzone-icon"><ImagePlus size={32}/></span>
        <strong>{reading ? t('On prépare les photos…', 'Preparing your photos…') : t('Ouvrir ma galerie', 'Open my gallery')}</strong>
        <span>{t('Jusqu’à 50 photos à la fois', 'Up to 50 photos at a time')}</span>
      </button>}
    </section>
    <section className="compose-recipients">
      <h2>{t('Qui va les recevoir ?', 'Who will receive them?')}</h2>
      {householdError ? <><ErrorNotice error={householdError}/><Button className="secondary" onClick={() => setReload(n => n + 1)}>
        {t('Recharger les foyers', 'Reload households')}</Button></> :
        <button className="compose-choose" onClick={choose} disabled={!households?.length}>
          <span><House size={21}/></span><span>
            <strong>{recipients.length === 1 ? recipients[0].name : recipients.length ? numberOfHomes
              : !households ? t('Recherche des foyers…', 'Loading households…') : households.length ? t('Choisir les foyers', 'Choose households') : t('Aucun foyer disponible', 'No households available')}</strong>
            <small>{recipients.length > 1 ? recipients.map(h => h.name).join(', ') : recipients.length ? t('Modifier les destinataires', 'Change recipients') : t('Aucun foyer sélectionné', 'No households selected')}</small>
          </span><ChevronRight size={22}/>
        </button>}
      <div className="compose-actions">
        <button disabled={!households?.length || households.length > 30} onClick={() => setDialog('all')}><UserRound size={21}/>{t('Tout le monde', 'Everyone')}</button>
        <button disabled={!selected.length} onClick={() => setSelected([])}>{t('Tout décocher', 'Clear selection')}</button>
      </div>
      <div className="compose-note"><LockKeyhole size={16}/>{t('Les photos seront dans l’album et sur les cadres des foyers choisis.', 'Photos will appear in the albums and on the frames of the selected households.')}</div>
    </section>
    <div className="compose-send">
      <Button icon={canSend ? Send : !count ? ImagePlus : UserRound} className="full-width" busy={reading}
        disabled={!!count && !households?.length} onClick={!count ? choosePhotos : canSend ? () => setDialog('confirm') : choose}>
        {reading ? t('Préparation des photos…', 'Preparing photos…') : sendLabel}
      </Button>
    </div>
    {editor && <CropEditor photo={editor} onClose={() => setEditor(null)} onSave={updated => {
      setPhotos(old => old.map(p => p.id === updated.id ? updated : p)); setEditor(null);
    }}/>}
    {dialog === 'recipients' && <Recipients households={households} branches={profile.household.branches} selected={selected}
      onClose={close} onChoose={ids => { setSelected(ids); close(); }}/>}
    {(dialog === 'confirm' || dialog === 'all') && <Modal title={dialog === 'all' ? t('Choisir tous les foyers ?', 'Select all households?') : t('Tout est prêt ?', 'Ready to send?')} onClose={close}>
      <p>{dialog === 'all' ? t('Tous ces foyers seront cochés.', 'These households will all be selected.') :
        t('Tu vas partager ' + numberOfPhotos + ' avec ces foyers.', 'You will share ' + numberOfPhotos + ' with these households.')}</p>
      <ul className="compose-names">{(dialog === 'all' ? households : recipients).map(h => <li key={h.id}>{h.name}</li>)}</ul>
      {dialog === 'all'
        ? <Button className="full-width" icon={Check} onClick={() => { setSelected(households.map(h => h.id)); close(); }}>{t('Tout cocher', 'Select all')}</Button>
        : <Button className="full-width" icon={Send} disabled={!canSend} onClick={() => upload()}>{t('Confirmer l’envoi', 'Confirm and send')}</Button>}
      <button className="compose-cancel" onClick={close}>{t('Revenir à ma sélection', 'Back to my selection')}</button>
    </Modal>}
  </div>;
}

import React from 'react';
import { Check, CircleAlert, Clock, House, Image, Plus, RotateCcw, Search, Send, WifiOff } from 'lucide-react';
import { Button, ErrorNotice, Mascot, Modal, useText } from './ui';
import './UploadStatus.css';

export function PendingPhotos({ photos, onClose }) {
  const t = useText();
  const title = photos.length === 1 ? t('Photo en attente', 'Pending photo') : t('Photos en attente', 'Pending photos');
  return (
    <Modal title={title} onClose={onClose}>
      <p>{t('La réception reste à confirmer pour cette sélection.', 'Mosa hasn’t confirmed this selection yet.')}</p>
      <div className="pending-photos">
        {photos.map((photo, index) => (
          <img key={photo.id} src={photo.data} alt={t(`Photo en attente ${index + 1}`, `Pending photo ${index + 1}`)}
            loading="lazy" decoding="async" />
        ))}
      </div>
      <Button type="button" className="full-width" onClick={onClose}>{t('Retour à l’envoi', 'Back to upload')}</Button>
    </Modal>
  );
}

function UploadProgress({ photos, confirmed, paused }) {
  const t = useText();
  const total = photos.length;
  const label = t(`${confirmed} ${confirmed > 1 ? 'photos' : 'photo'} sur ${total}`,
    `${confirmed} ${confirmed === 1 ? 'photo' : 'photos'} of ${total}`);
  // Keep the first unconfirmed photo visible without pushing recovery actions below a large batch.
  const first = Math.max(0, Math.min(confirmed - 1, total - 3));
  return (
    <div className="upload-status__summary">
      <div className="upload-status__count">
        <strong role="status" aria-atomic="true">{label}</strong>
        <span>{paused ? t('En pause', 'Paused') : confirmed === total ? t('Terminé', 'Done') : t('En cours', 'In progress')}</span>
      </div>
      <div className="upload-status__meter" role="progressbar" aria-label={t('Photos confirmées', 'Confirmed photos')}
        aria-valuemin={0} aria-valuemax={total} aria-valuenow={confirmed} aria-valuetext={label}
        style={{ gap: total > 20 ? 1 : total > 8 ? 3 : 6 }}>
        {photos.map((photo, index) => <span key={photo.id} className={index < confirmed ? 'confirmed' : ''} />)}
      </div>
      <div className="upload-status__preview">
        {photos.slice(first, first + 3).map((photo, offset) => {
          const position = first + offset + 1;
          const saved = position <= confirmed;
          const Icon = saved ? Check : Clock;
          const status = saved ? t('confirmée', 'confirmed') : t('en attente', 'pending');
          return (
            <div key={photo.id} className="upload-status__thumb">
              <img src={photo.data} alt={t(`Photo ${position} · ${status}`, `Photo ${position} · ${status}`)} decoding="async" />
              <span className={saved ? 'confirmed' : ''}><Icon aria-hidden="true" size={17} /></span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function UploadStatus({ photos, households, confirmed, phase, error, onVerify, onPending, onSent, onAlbum, onNew }) {
  const t = useText();
  const total = photos.length;
  const remaining = total - confirmed;
  const done = phase === 'done';
  const uncertain = phase === 'uncertain';
  const failed = phase === 'failed';
  const failure = failed && {
    photo_not_found: t('Cette photo a été supprimée. Retire-la de la sélection pour continuer.', 'This photo was deleted. Remove it from your selection to continue.'),
    upload_conflict: t('Cette photo ne correspond plus à l’envoi initial. Vérifie tes envois et retire-la de ta sélection.', 'This photo no longer matches the original upload. Check your sent photos and remove it from the selection.'),
    not_found: t('Une mise à jour de Mosa est nécessaire pour vérifier cet envoi. Consulte tes envois avant de réessayer.', 'Mosa needs an update to check this upload. Review your sent photos before trying again.')
  }[error?.message || error];
  const unverified = phase === 'unverified';
  const paused = uncertain || failed || unverified;
  const [title, Stamp] = {
    sending: [t('Envoi en cours', 'Sending photos'), Send],
    checking: [t('Vérification…', 'Checking…'), Search],
    done: [t('Envoi terminé !', 'Sent!'), Check],
    uncertain: [t('Connexion perdue', 'Connection lost'), WifiOff],
    failed: [t('Envoi interrompu', 'Upload stopped'), CircleAlert],
    unverified: [t('Envoi à vérifier', 'Upload not confirmed'), Search]
  }[phase];
  const NoteIcon = done ? Check : Clock;
  const pendingLabel = remaining === 1 ? t('Photo en attente', 'Pending photo') : t('Photos en attente', 'Pending photos');
  const sentLabel = t('Mes envois', 'Sent photos');
  return (
    <section className={`upload-status${paused ? ' upload-status--paused' : ''}`}>
      <div className="upload-status__hero">
        <Mascot />
        <span><Stamp aria-hidden="true" size={23} strokeWidth={2.5} /></span>
      </div>
      <h1 aria-live="polite" aria-atomic="true">{title}</h1>
      <p className="upload-status__destination">
        <House aria-hidden="true" size={19} />
        <span><span className="sr-only">{t('Pour ', 'To ')}</span>{households.map(h => h.name).join(' · ')}</span>
      </p>
      <UploadProgress photos={photos} confirmed={confirmed} paused={paused} />
      {failure ? <div className="notice error" role="alert"><CircleAlert aria-hidden="true" size={20} />{failure}</div>
        : failed ? <ErrorNotice error={error} /> : (
        <div className="upload-status__note">
          <NoteIcon aria-hidden="true" size={23} />
          <div>
            {done ? <>
              <strong>{total === 1 ? t('Mosa a enregistré ta photo.', 'Mosa saved your photo.')
                : t(`Mosa a enregistré tes ${total} photos.`, `Mosa saved your ${total} photos.`)}</strong>
              {t('Chaque cadre pourra récupérer l’envoi à sa prochaine connexion.', total === 1 ? 'Each frame can download the photo when it reconnects.' : 'Each frame can download the photos when it reconnects.')}
            </> : uncertain ? <>
              <strong>{remaining === 1
                ? total === 1 ? t('Ta photo est à vérifier.', 'Your photo needs checking.') : t('La dernière photo est à vérifier.', 'Check the last photo.')
                : t(`${remaining} photos restent à confirmer.`, `${remaining} photos still need confirmation.`)}</strong>
              {t('Garde cette page ouverte. Reprends l’envoi quand Internet revient.', 'Keep this page open. Resume when you’re back online.')}
            </> : unverified ? <>
              <strong>{t('Mosa n’a pas pu confirmer la réception.', 'Mosa couldn’t confirm receipt.')}</strong>
              {t('Vérifie « Mes envois » avant de renvoyer une photo. Elle est peut-être déjà arrivée.',
                'Check “Sent photos” before sending a photo again. It may already be there.')}
            </> : t('Garde cette page ouverte.', 'Keep this page open.')}
          </div>
        </div>
      )}
      {uncertain && <p className="upload-status__detail">{t('Le cadre continue d’afficher les photos déjà reçues.',
        'Your frame still displays photos it already has.')}</p>}
      {(done || paused) && (
        <div className="upload-status__actions">
          {done ? <>
            <Button type="button" icon={Image} onClick={onSent}>{t('Voir mes envois', 'View sent photos')}</Button>
            <Button type="button" className="secondary" onClick={onAlbum}>{t('Retour à l’album', 'Back to album')}</Button>
            <button type="button" className="text-button" onClick={onNew}>
              <Plus aria-hidden="true" size={23} />{t('Ajouter d’autres photos', 'Add more photos')}
            </button>
          </> : <>
            {failure ? <Button type="button" onClick={onPending}>{error?.message === 'not_found'
              ? t('Modifier la sélection', 'Edit selection') : t('Retirer cette photo de la sélection', 'Remove this photo from the selection')}</Button>
            : <Button type="button" icon={RotateCcw} onClick={onVerify}>
              {unverified ? t('Vérifier à nouveau', 'Check again') : failed ? t('Réessayer', 'Try again') : t('Vérifier et reprendre', 'Check and resume')}
            </Button>}
            <div className="upload-status__links">
              {!failure && <button type="button" className="text-button" onClick={onPending}>
                {failed ? t('Modifier la sélection', 'Edit selection') : pendingLabel}
              </button>}
              <button type="button" className="text-button" onClick={onSent}>{sentLabel}</button>
            </div>
          </>}
        </div>
      )}
    </section>
  );
}

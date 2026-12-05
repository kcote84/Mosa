import { randomBytes, createHash } from 'node:crypto';
import express from 'express';
import { Timestamp } from 'firebase-admin/firestore';
import { db, auth, local } from './firebase.js';

const hash = value => createHash('sha256').update(value).digest('hex');
const valid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{40,80}$/.test(value);
const fail = (code, status = 401) => Object.assign(new Error(code), { code, status });
const wrap = action => async (req, res, next) => { try { await action(req, res); } catch (error) { next(error); } };
// Firebase Hosting forwards ONLY __session to Functions. No invitation is stored in the cookie.
const cookieOptions = { httpOnly: true, secure: !local, sameSite: 'lax', path: '/' };
const cookie = req => /(?:^|;\s*)__session=([A-Za-z0-9_-]{43})(?:;|$)/.exec(req.get('cookie') || '')?.[1];
const relayRef = req => { const value = cookie(req); return value ? db.collection('invitationRelays').doc(hash(value)) : null; };
const expectedFlow = (req, ref) => { if (!ref || req.body.flowId !== ref.id) throw fail('installation_changed', 409); };
const language = value => value === 'en' ? 'en' : 'fr';
const data = snapshot => snapshot.exists ? { id: snapshot.id, ...snapshot.data() } : null;

function active(invitation, member, home, invitationId, relay) {
  if (!invitation) throw fail('invalid_invitation');
  if (invitation.expiresAt.toMillis() <= Date.now()) throw fail('expired_invitation');
  if (!member?.active || !home?.active) throw fail('access_revoked', 403);
  if (relay && (relay.expiresAt.toMillis() <= Date.now() || relay.completedAt)) throw fail('installation_expired');
  if (relay && relay.accessVersion !== (member.accessVersion || 0)) throw fail('access_revoked', 403);
  if (relay && relay.invitationGeneration !== (member.invitationGeneration || 0)) throw fail('replaced_invitation');
  if (invitation.usedAt) {
    if (!relay?.claimantHash || invitation.claimRelay !== relay.id) throw fail('used_invitation');
    // A newer invitation invalidates retries too, even though the original has been consumed.
    if (member.activeInvitationHash) throw fail('replaced_invitation');
  } else if (member.activeInvitationHash !== invitationId) throw fail('replaced_invitation');
}

async function readRelay(ref, tx) {
  if (!ref) return null;
  const read = r => tx ? tx.get(r) : r.get();
  const relay = data(await read(ref));
  if (!relay) return null;
  const invitationRef = relay.invitationId ? db.collection('invitations').doc(relay.invitationId) : null;
  const invitation = invitationRef ? data(await read(invitationRef)) : null;
  const memberRef = db.collection('members').doc(relay.memberId);
  const member = data(await read(memberRef));
  const home = member && data(await read(db.collection('households').doc(member.householdId)));
  if (relay.kind === 'session') {
    if (!member?.active || !home?.active || relay.accessVersion !== (member.accessVersion || 0)) throw fail('access_revoked', 403);
    if (relay.expiresAt.toMillis() <= Date.now() || relay.completedAt) throw fail('installation_expired');
  } else active(invitation, member, home, relay.invitationId, relay);
  return { relay, invitation, member, home, invitationRef, memberRef };
}
const view = ({ relay, member, home }) => ({ id: relay.id, source: relay.kind || 'invitation', memberId: member.id, memberName: member.name,
  language: language(relay.language),
  householdName: home.name, expiresAt: relay.expiresAt.toMillis(), installApproved: Boolean(relay.installApproved), claimed: Boolean(relay.claimantHash) });

export function invitationFlow(throttle) {
  const router = express.Router();
  router.use((req, res, next) => {
    const origin = req.get('origin') || '';
    const allowed = ['https://mosa-506ef.web.app', 'https://mosa-506ef.firebaseapp.com'].includes(origin)
      || (local && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin));
    // All routes are JSON POSTs; navigations, previews and cross-site forms cannot claim an account.
    if (!allowed || req.get('sec-fetch-site') === 'cross-site' || !req.is('application/json')) return next(fail('invalid_origin', 403));
    res.vary('Cookie'); next();
  });
  router.post('/prepare', wrap(async (req, res) => {
    await throttle(req, 'installation-prepare', 80);
    const token = req.body.token;
    if (!valid(token)) throw fail('invalid_invitation');
    const invitationId = hash(token), previousRef = relayRef(req);
    const bearer = /^Bearer (.+)$/.exec(req.get('authorization') || '')?.[1];
    if (bearer) {
      let session; try { session = await auth.verifyIdToken(bearer, true); } catch { /* Continue with the normal invitation checks. */ }
      if (session) {
        const invitation = data(await db.collection('invitations').doc(invitationId).get());
        if (invitation?.memberId === session.uid) {
          const member = data(await db.collection('members').doc(session.uid).get());
          const home = member && data(await db.collection('households').doc(member.householdId).get());
          if (member?.active && home?.active && (session.accessVersion || 0) === (member.accessVersion || 0)) {
            // An existing valid session needs no new credential, even if its old link has expired.
            return res.json({ id: invitationId, source: 'existing', memberId: member.id, memberName: member.name,
              householdName: home.name, alreadyConnected: true, installApproved: false, claimed: false });
          }
        }
      }
    }
    // Reloading the same link preserves its cookie and any interrupted claim.
    if (previousRef) {
      const previous = await readRelay(previousRef).catch(() => null);
      if (previous?.relay.invitationId === invitationId) return res.json(view(previous));
    }
    const receipt = randomBytes(32).toString('base64url');
    const ref = db.collection('invitationRelays').doc(hash(receipt));
    const result = await db.runTransaction(async tx => {
      const invitation = data(await tx.get(db.collection('invitations').doc(invitationId)));
      if (!invitation) throw fail('invalid_invitation');
      const member = data(await tx.get(db.collection('members').doc(invitation.memberId)));
      const home = member && data(await tx.get(db.collection('households').doc(member.householdId)));
      active(invitation, member, home, invitationId);
      const relay = { id: ref.id, invitationId, memberId: member.id, accessVersion: member.accessVersion || 0, invitationGeneration: member.invitationGeneration || 0,
        createdAt: Date.now(), expiresAt: Timestamp.fromMillis(Math.min(invitation.expiresAt.toMillis(), Date.now() + 30 * 60000)), installApproved: false };
      tx.create(ref, relay);
      return { relay, member, home };
    });
    res.cookie('__session', receipt, { ...cookieOptions, maxAge: Math.max(0, result.relay.expiresAt.toMillis() - Date.now()) });
    res.json(view(result));
  }));
  router.post('/status', wrap(async (req, res) => {
    const result = await readRelay(relayRef(req));
    res.json(result ? view(result) : null);
  }));
  router.post('/from-session', wrap(async (req, res) => {
    await throttle(req, 'installation-session');
    const bearer = /^Bearer (.+)$/.exec(req.get('authorization') || '')?.[1];
    let session; try { session = await auth.verifyIdToken(bearer || '', true); } catch { throw fail('sign_in_required'); }
    const receipt = randomBytes(32).toString('base64url'), ref = db.collection('invitationRelays').doc(hash(receipt));
    const result = await db.runTransaction(async tx => {
      const member = data(await tx.get(db.collection('members').doc(session.uid)));
      const home = member && data(await tx.get(db.collection('households').doc(member.householdId)));
      if (!member?.active || !home?.active || (session.accessVersion || 0) !== (member.accessVersion || 0)) throw fail('access_revoked', 403);
      // This is a fresh, authenticated installation request, never a renewal of an invitation.
      const relay = { id: ref.id, kind: 'session', memberId: member.id, accessVersion: member.accessVersion || 0,
        createdAt: Date.now(), expiresAt: Timestamp.fromMillis(Date.now() + 10 * 60000), installApproved: true, language: language(req.body.language) };
      tx.create(ref, relay); return { relay, member, home };
    });
    res.cookie('__session', receipt, { ...cookieOptions, maxAge: 10 * 60000 }).json(view(result));
  }));
  router.post('/install', wrap(async (req, res) => {
    const ref = relayRef(req);
    expectedFlow(req, ref);
    const result = await db.runTransaction(async tx => {
      const result = await readRelay(ref, tx);
      if (!result) throw fail('installation_expired');
      const approval = { installApproved: true, language: language(req.body.language) };
      tx.update(ref, approval);
      Object.assign(result.relay, approval);
      return result;
    });
    res.json(view(result));
  }));
  router.post('/claim', wrap(async (req, res) => {
    await throttle(req, 'installation-claim', 80);
    if (!valid(req.body.clientKey)) throw fail('installation_expired');
    const ref = relayRef(req); expectedFlow(req, ref);
    const before = await readRelay(ref);
    if (!before) throw fail('installation_expired');
    const bearer = /^Bearer (.+)$/.exec(req.get('authorization') || '')?.[1];
    if (bearer) {
      let session; try { session = await auth.verifyIdToken(bearer, true); } catch { /* The invitation itself authorizes a new session after revocation. */ }
      if (session && session.uid !== before.member.id && req.body.switchAccount !== true) throw fail('confirm_account_switch', 409);
    }
    const claimantHash = hash(req.body.clientKey);
    // Signing failure cannot consume the invitation. The transaction rechecks all access afterward.
    const customToken = await auth.createCustomToken(before.member.id, { accessVersion: before.member.accessVersion || 0 });
    await db.runTransaction(async tx => {
      const result = await readRelay(ref, tx);
      if (!result) throw fail('installation_expired');
      if (result.member.id !== before.member.id || (result.member.accessVersion || 0) !== (before.member.accessVersion || 0)) throw fail('access_revoked', 403);
      if (result.relay.claimantHash && result.relay.claimantHash !== claimantHash) throw fail('used_invitation');
      tx.update(ref, { claimantHash, claimedAt: result.relay.claimedAt || Date.now() });
      if (result.invitation && !result.invitation.usedAt) {
        tx.update(result.invitationRef, { usedAt: Date.now(), claimRelay: ref.id });
        tx.update(result.memberRef, { activeInvitationHash: null });
      }
    });
    res.json({ customToken });
  }));
  router.post('/complete', wrap(async (req, res) => {
    const bearer = /^Bearer (.+)$/.exec(req.get('authorization') || '')?.[1];
    if (!bearer || !valid(req.body.clientKey)) throw fail('sign_in_required');
    let session; try { session = await auth.verifyIdToken(bearer, true); } catch { throw fail('sign_in_required'); }
    const ref = relayRef(req);
    if (ref) expectedFlow(req, ref);
    if (ref) await db.runTransaction(async tx => {
      const relay = data(await tx.get(ref));
      if (!relay || relay.completedAt) return;
      if (session.uid !== relay.memberId || relay.claimantHash !== hash(req.body.clientKey)) throw fail('sign_in_required');
      tx.update(ref, { completedAt: Date.now() });
    });
    res.clearCookie('__session', cookieOptions).json({ ok: true });
  }));
  router.post('/cancel', wrap(async (req, res) => {
    const ref = relayRef(req);
    if (ref) {
      expectedFlow(req, ref);
      await ref.delete();
    }
    res.clearCookie('__session', cookieOptions).json({ ok: true });
  }));
  return router;
}

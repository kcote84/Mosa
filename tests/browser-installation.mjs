import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit, devices } from 'playwright-core';
import { randomBytes, createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { Timestamp } from 'firebase-admin/firestore';
import sharp from 'sharp';
import { adminContext } from '../scripts/admin-context.mjs';
const { db } = adminContext(true), origin = 'http://127.0.0.1:5000';
await mkdir('qa/installation', { recursive: true });
after(() => db.terminate());
let sequence = 0;
async function invitation(uid) {
  const id = uid || `browser-person-${++sequence}`, token = randomBytes(32).toString('base64url');
  const hash = createHash('sha256').update(token).digest('hex');
  await db.collection('households').doc('browser-home').set({ name: 'Foyer Démo', active: true, branches: ['viel'] });
  await db.collection('members').doc(id).set({ name: `Camille ${id}`, householdId: 'browser-home', role: 'member', active: true, activeInvitationHash: hash, accessVersion: 0 }, { merge: true });
  await db.collection('invitations').doc(hash).set({ memberId: id, usedAt: null, expiresAt: Timestamp.fromMillis(Date.now() + 48 * 3600000) });
  return { id, token, hash, url: `${origin}/connexion/#invitation=${token}` };
}
const unused = async invite => assert.equal((await db.collection('invitations').doc(invite.hash).get()).data().usedAt, null);
const contexts = [];
async function context(browser, { ios = false, standalone = false, embedded = false, serviceWorkers = 'allow' } = {}) {
  const ctx = await browser.newContext({ ...(ios ? devices['iPhone 13'] : devices['Pixel 7']), bypassCSP: true, serviceWorkers,
    ...(embedded ? { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 [FBAN/Messenger;FBAV/1]' } : {}) });
  // Only the demo Auth endpoint needs the CSP bypass. This does not assert real iOS installation support.
  if (standalone) await ctx.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
  contexts.push(ctx); return ctx;
}
const shown = async locator => { await locator.waitFor({ state: 'visible', timeout: 15000 }); };
const home = page => shown(page.locator('.app-shell'));
async function noOverflow(page) { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); }
test('navigation réelle Chromium et WebKit, comptes fictifs et stockage séparé', { timeout: 240000 }, async t => {
  const chrome = await chromium.launch({ headless: true }), safari = await webkit.launch({ headless: true });
  try {
    await t.test('Safari → nouvelle icône : copie du seul cookie simulée, connexion puis réouverture persistante', async () => {
      const inv = await invitation(), browser = await context(safari, { ios: true }), page = await browser.newPage();
      await page.goto(inv.url); await shown(page.getByRole('button', { name: 'Installer Mosa', exact: true }));
      assert.equal(new URL(page.url()).hash, ''); await unused(inv);
      await page.getByRole('button', { name: 'English', exact: true }).click();
      await page.getByRole('button', { name: 'Install Mosa', exact: true }).click();
      await shown(page.getByRole('heading', { name: 'Add Mosa to your phone' }));
      await page.getByRole('button', { name: 'Français', exact: true }).click();
      await shown(page.getByRole('heading', { name: 'Ajoute Mosa à ton téléphone' }));
      await page.reload(); await shown(page.getByRole('heading', { name: 'Ajoute Mosa à ton téléphone' })); await unused(inv);
      await noOverflow(page); await page.screenshot({ path: 'qa/installation/safari-fr.png', fullPage: true });
      await page.getByRole('button', { name: 'English', exact: true }).click();
      await shown(page.getByRole('heading', { name: 'Add Mosa to your phone' }));
      await page.screenshot({ path: 'qa/installation/safari-en.png', fullPage: true });
      const app = await context(safari, { ios: true, standalone: true });
      await app.addCookies((await browser.cookies()).filter(c => c.name === '__session'));
      const icon = await app.newPage(); await icon.goto(origin); await home(icon);
      assert.equal(await icon.locator('html').getAttribute('lang'), 'en');
      assert.match(await icon.locator('h1').innerText(), new RegExp(inv.id));
      await icon.reload(); await home(icon);
      assert.equal(await icon.getByRole('button', { name: 'Ajouter Mosa à mon téléphone' }).count(), 0);
      await noOverflow(icon);
    });
    await t.test('Android : proposition native à usage unique, installation non imposée', async () => {
      const inv = await invitation(), ctx = await context(chrome), page = await ctx.newPage();
      await page.goto(inv.url); await shown(page.getByRole('button', { name: 'Installer Mosa', exact: true }));
      await page.evaluate(() => {
        window.promptCalls = 0;
        const event = new Event('beforeinstallprompt', { cancelable: true });
        event.prompt = async () => { window.promptCalls++; }; event.userChoice = Promise.resolve({ outcome: 'dismissed' });
        window.dispatchEvent(event);
      });
      await page.getByRole('button', { name: 'Installer Mosa', exact: true }).click();
      await page.getByRole('button', { name: 'Installer sur mon téléphone' }).click();
      assert.equal(await page.evaluate(() => window.promptCalls), 1); await unused(inv);
      assert.equal(await page.getByRole('button', { name: 'Installer sur mon téléphone' }).count(), 0);
      await shown(page.getByText('Dans le menu de Chrome', { exact: false }));
      await page.getByText('Je reste dans le navigateur', { exact: true }).click();
      await page.getByRole('button', { name: 'Continuer ici' }).click(); await home(page);
    });
    await t.test('icône iPhone déjà installée, sans cookie copié : collage direct et bon foyer', async () => {
      const inv = await invitation(), ctx = await context(safari, { ios: true, standalone: true }), page = await ctx.newPage();
      await page.goto(origin); await page.getByLabel('Mon lien personnel').fill('Allô ! Voici ton invitation Mosa.\n' + inv.url);
      await page.getByRole('button', { name: 'Me connecter', exact: true }).click();
      await page.getByRole('button', { name: 'Ouvrir mon album' }).click(); await home(page);
      assert.match(await page.locator('h1').innerText(), new RegExp(inv.id));
    });
    await t.test('compte différent : jamais remplacé sans confirmation; compte identique conservé', async () => {
      const one = await invitation(), two = await invitation(), ctx = await context(chrome, { standalone: true }), page = await ctx.newPage();
      await page.goto(one.url); await page.getByRole('button', { name: 'Ouvrir mon album' }).click(); await home(page);
      await page.goto(one.url); await shown(page.getByText('Tu es déjà connecté au bon compte.'));
      await page.getByRole('button', { name: 'Ouvrir mon album' }).click(); await home(page);
      await page.goto(two.url); await shown(page.getByRole('heading', { name: 'Changer de compte ?' })); await unused(two);
      await page.getByRole('button', { name: 'Garder le compte actuel' }).click(); await home(page);
      assert.match(await page.locator('h1').innerText(), new RegExp(one.id));
      await page.goto(two.url); await page.getByRole('button', { name: `Me connecter comme Camille ${two.id}` }).click(); await home(page);
      assert.match(await page.locator('h1').innerText(), new RegExp(two.id));
    });
    await t.test('réponse de connexion perdue : rechargement puis reprise sans nouveau lien', async () => {
      const inv = await invitation(), ctx = await context(chrome, { standalone: true }), page = await ctx.newPage();
      let lost = false;
      await page.route('**/api/auth/installation/claim', async route => {
        if (!lost) { lost = true; const response = await route.fetch(); assert.equal(response.status(), 200); await route.abort(); }
        else await route.continue();
      });
      await page.goto(inv.url); await page.getByRole('button', { name: 'Ouvrir mon album' }).click();
      await shown(page.getByRole('alert')); await page.reload();
      await page.getByRole('button', { name: 'Ouvrir mon album' }).click(); await home(page);
    });
    await t.test('messagerie intégrée et navigateur sans proposition : consignes et lien intacts', async () => {
      const inv = await invitation(), ctx = await context(chrome, { embedded: true }), page = await ctx.newPage();
      await page.goto(inv.url); await shown(page.getByRole('heading', { name: 'Ouvre Mosa dans ton navigateur' }));
      await unused(inv); await noOverflow(page); await page.screenshot({ path: 'qa/installation/messenger-fr.png', fullPage: true });
      const clean = await context(chrome), other = await clean.newPage();
      await other.goto(inv.url); await other.getByRole('button', { name: 'Installer Mosa', exact: true }).click();
      await shown(other.getByText('Dans le menu de Chrome', { exact: false })); await unused(inv);
    });
    await t.test('installation après utilisation dans Safari : relais issu de la session existante', async () => {
      const inv = await invitation(), ctx = await context(safari, { ios: true }), page = await ctx.newPage();
      await page.goto(inv.url); await page.getByRole('button', { name: 'Continuer dans le navigateur' }).click(); await home(page);
      await page.getByRole('button', { name: 'Ajouter Mosa à mon téléphone' }).click();
      await shown(page.getByRole('heading', { name: 'Ajoute Mosa à ton téléphone' }));
      const app = await context(safari, { ios: true, standalone: true }); await app.addCookies((await ctx.cookies()).filter(c => c.name === '__session'));
      const icon = await app.newPage(); await icon.goto(origin); await home(icon);
      assert.match(await icon.locator('h1').innerText(), new RegExp(inv.id));
    });
    await t.test('un lien rouvert sur le même compte peut préparer une icône sans réclamer le lien à nouveau', async () => {
      const inv = await invitation(), ctx = await context(safari, { ios: true }), page = await ctx.newPage();
      await page.goto(inv.url);
      await page.getByRole('button', { name: 'Continuer dans le navigateur' }).click();
      await home(page);
      await page.goto(inv.url);
      await shown(page.getByText('Tu es déjà connecté au bon compte.'));
      await page.getByRole('button', { name: 'Ajouter Mosa à mon téléphone' }).click();
      await shown(page.getByRole('heading', { name: 'Ajoute Mosa à ton téléphone' }));
      await page.reload();
      await shown(page.getByRole('heading', { name: 'Ajoute Mosa à ton téléphone' }));
      const app = await context(safari, { ios: true, standalone: true });
      await app.addCookies((await ctx.cookies()).filter(c => c.name === '__session'));
      const icon = await app.newPage(); await icon.goto(origin); await home(icon);
      assert.match(await icon.locator('h1').innerText(), new RegExp(inv.id));
    });
    await t.test('sans invitation, interruption avant préparation et retour avec le même lien', async () => {
      const inv = await invitation(), ctx = await context(chrome), page = await ctx.newPage();
      await page.goto(origin); await shown(page.getByLabel('Mon lien personnel'));
      await page.route('**/api/auth/installation/prepare', route => route.abort());
      await page.goto(inv.url); await shown(page.getByRole('alert')); await unused(inv);
      await page.unroute('**/api/auth/installation/prepare'); await page.reload();
      await shown(page.getByRole('button', { name: 'Installer Mosa', exact: true })); await unused(inv);
    });
    await t.test('liens expirés et remplacés : erreur claire, aucun compte connecté', async () => {
      const expired = await invitation();
      await db.collection('invitations').doc(expired.hash).update({ expiresAt: Timestamp.fromMillis(Date.now() - 1) });
      const ctx = await context(chrome), page = await ctx.newPage(); await page.goto(expired.url);
      await shown(page.getByRole('alert')); assert.match(await page.getByRole('alert').innerText(), /48 heures/);
      const old = await invitation(); await invitation(old.id); await page.goto(old.url);
      await shown(page.getByRole('alert')); assert.match(await page.getByRole('alert').innerText(), /plus récent/);
      assert.equal(await page.locator('.app-shell').count(), 0);
    });
    await t.test('photos partagées Android : boîte locale conservée jusqu’à la page d’envoi après connexion', async () => {
      const inv = await invitation(), ctx = await context(chrome, { standalone: true }), page = await ctx.newPage();
      await page.goto(origin); await page.evaluate(() => navigator.serviceWorker.ready); await page.reload();
      const bytes = [...await sharp({ create: { width: 80, height: 60, channels: 3, background: '#e97243' } }).jpeg().toBuffer()];
      const target = await page.evaluate(async bytes => {
        const form = new FormData(); form.append('photos', new File([new Uint8Array(bytes)], 'demo-partage.jpg', { type: 'image/jpeg' }));
        const response = await fetch('/share-target', { method: 'POST', body: form }); return response.url;
      }, bytes);
      assert.match(target, /share=/); await page.goto(target);
      await shown(page.getByText('Tes photos partagées attendent ici', { exact: false }));
      await page.getByLabel('Mon lien personnel').fill(inv.url); await page.getByRole('button', { name: 'Me connecter', exact: true }).click();
      await page.getByRole('button', { name: 'Ouvrir mon album' }).click(); await home(page);
      await shown(page.getByRole('img', { name: 'demo-partage.jpg', exact: true }));
      await shown(page.getByText('1 photo reçue depuis ta galerie.', { exact: false }));
      assert.equal(await page.locator('input[type="checkbox"]:checked').count(), 0);
    });
    await t.test('le portrait est réservé au rôle admin et ouvrir Inviter ne génère aucun lien', async () => {
      const inv = await invitation();
      await db.collection('members').doc(inv.id).update({ role: 'admin' });
      const ctx = await context(chrome, { standalone: true }), page = await ctx.newPage();
      const button = name => page.getByRole('button', { name, exact: true });
      let created = 0;
      await page.route('**/api/admin/invitations', route => {
        created++;
        return route.fulfill({ json: { token: 'a'.repeat(43), memberName: 'Camille ' + inv.id, expiresAt: Date.now() + 60000 } });
      });
      await page.goto(inv.url); await button('Ouvrir mon album').click();
      await shown(page.getByRole('heading', { name: 'Portrait général' }));
      await button('Inviter').first().click();
      await page.locator('dialog select').selectOption(inv.id);
      assert.equal(created, 0);
      await button('Créer le lien personnel').click();
      await shown(button('Copier le lien'));
      assert.equal(created, 1);
      assert.equal(await button('Partager le lien').count(), 0);
      await noOverflow(page);
    });
    for (const ios of [false, true]) await t.test('ajout familial et reprise sans doublon sur ' + (ios ? 'WebKit' : 'Chromium'), async () => {
      // Let Playwright intercept these three API calls directly, including on WebKit.
      const inv = await invitation(), ctx = await context(ios ? safari : chrome, { ios, standalone: true, serviceWorkers: 'block' });
      const page = await ctx.newPage(), button = name => page.getByRole('button', { name, exact: true });
      // Keep the cross-origin Auth emulator handshake outside Playwright's routing layer.
      await page.goto(inv.url); await button('Ouvrir mon album').click(); await home(page);
      assert.equal(await button('Admin').count(), 0);
      assert.equal(await page.getByText('Portrait général').count(), 0);
      const uploads = [], checks = [];
      await page.route('**/api/households', route => route.fulfill({ json: [{ id: 'demo', name: 'Chez Mamie', branches: [] }] }));
      await page.route('**/api/uploads', route => {
        const { uploadId, recipientIds, caption } = route.request().postDataJSON();
        uploads.push({ uploadId, recipientIds, caption });
        return uploads.length === 2 ? route.abort() : route.fulfill({ json: { id: 'demo' } });
      });
      await page.route('**/api/uploads/status', route => {
        checks.push(route.request().postDataJSON());
        return route.fulfill({ json: { stored: true } });
      });
      await button('Ajouter').click();
      const buffer = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#ed905f' } }).png().toBuffer();
      await page.locator('input[type=file]').setInputFiles([1, 2, 3].map(i => ({ name: 'demo-' + i + '.png', buffer, mimeType: 'image/png' })));
      await shown(button('Recadrer la photo 3'));
      assert.equal(await page.locator('input[type=text]').count(), 0);
      await page.locator('.compose-choose').click();
      const recipient = page.getByRole('checkbox');
      assert.equal(await recipient.isChecked(), false);
      await recipient.check();
      await button('Garder mon choix (1)').click();
      await button('Notre album').click(); await button('Ajouter').click();
      await button('Envoyer 3 photos à 1 foyer').click();
      await shown(page.locator('dialog').getByText('Chez Mamie'));
      assert.equal(uploads.length, 0);
      await button('Confirmer l’envoi').click();
      await button('Vérifier et reprendre').click();
      await shown(button('Voir mes envois'));
      assert.deepEqual(checks, [{ uploadId: uploads[1].uploadId }]);
      assert.equal(uploads.length, 3);
      assert.equal(new Set(uploads.map(u => u.uploadId)).size, 3);
      assert(uploads.every(u => u.caption === undefined && u.recipientIds.join() === 'demo'));
      await button('Voir mes envois').click();
      await shown(page.locator('.segmented .active').filter({ hasText: 'Mes envois' }));
      await noOverflow(page);
    });
    await t.test('deux invitations dans deux onglets identifient toujours le compte choisi', async () => {
      const first = await invitation(), second = await invitation(), ctx = await context(chrome, { standalone: true });
      const a = await ctx.newPage(), b = await ctx.newPage();
      await a.goto(first.url); await shown(a.getByRole('button', { name: 'Ouvrir mon album' }));
      await b.goto(second.url); await shown(b.getByRole('button', { name: 'Ouvrir mon album' }));
      await a.getByRole('button', { name: 'Ouvrir mon album' }).click();
      await shown(a.getByRole('alert')); await unused(first); await unused(second);
      await a.getByRole('button', { name: 'Reprendre mon lien' }).click();
      await a.getByRole('button', { name: 'Ouvrir mon album' }).click();
      await home(a); assert.match(await a.locator('h1').innerText(), new RegExp(first.id));
      await unused(second);
    });
  } finally {
    for (const ctx of contexts) await ctx.close();
    await chrome.close(); await safari.close();
  }
});

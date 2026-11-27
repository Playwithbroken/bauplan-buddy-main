// Owned real-auth laboratory. Only presence transport is interrupted; no replies are fabricated.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from '@playwright/test';
export async function rehearseQuotePresence({db,page,expect,base,managerToken,provider,publicAuth,users,rendererOrigin,root,desktopMode,positionRun=false,fieldRun=false,overviewRun=false}:any){
 const [database]=await db.$queryRawUnsafe('SELECT current_database() AS name');assert.match(database.name,/^auth_gateway_test_[a-f0-9]{32}$/);
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date()),directory=resolve(root,`tmp/${overviewRun?'quote-overview-presence':fieldRun?'quote-field-presence':positionRun?'quote-position-presence':'quote-presence'}-${date}`,desktopMode?'desktop':'browser');await mkdir(directory,{recursive:true});let stage='prepare';
 const checks:string[]=[],sent:any[]=[],errors:string[]=[],external:string[]=[];
 const request=async(path:string,method='GET',body?:unknown,bearer=managerToken)=>{const reply=await fetch(base+path,{method,headers:{authorization:`Bearer ${bearer}`,'content-type':'application/json','x-user-id':'forged','x-role':'ADMIN','x-tenant-id':'company-b'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});return{status:reply.status,body:reply.status===204?{}:await reply.json() as any};};
 const actor=async(role:string,org='company-a')=>{const email=`presence-quote-${randomUUID()}@example.test`,password=`Test-${randomUUID()}!`,created=await provider.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{organization_id:org,role}});assert(!created.error&&created.data.user);users.push(created.data.user.id);const member=await db.user.create({data:{supabaseId:created.data.user.id,email,organizationId:org,role,status:'ACTIVE',firstName:'Mara',lastName:'Angebotstest'}});const signed=await publicAuth.auth.signInWithPassword({email,password});assert(!signed.error&&signed.data.session);return{member,email,password,token:signed.data.session.access_token};};
 const known=await publicAuth.auth.getUser(managerToken);assert(!known.error&&known.data.user);const primary=await db.user.findUniqueOrThrow({where:{supabaseId:known.data.user.id}});await db.user.update({where:{id:primary.id},data:{firstName:'Alex',lastName:'Angebotstest'}});
 const peer=await actor('USER'),foreign=await actor('USER','company-b'),guest=await actor('GUEST');
 const customer = await db.businessPartner.create({ data: {
   organizationId: 'company-a', number: 'K-QUOTE-PRESENCE', legalName: 'Planung Labor', roles: ['CUSTOMER'],
 } });
 const quoteInput = {
   customerId: customer.id, projectName: 'Angebot Teamlabor',
   positions: [
     { title: 'Werkstattbaugruppe', description: 'Synthetischer Kalkulationsfall', quantity: 2, unit: 'Stk.', unitPrice: 185.5678 },
     { title: 'Montagehinweis', description: 'Hinweis ohne Preis', quantity: 1, unit: 'Stk.', unitPrice: 0 },
   ],
 };
 const created = await request('/api/quotes', 'POST', quoteInput);
 const secondQuote = await request('/api/quotes', 'POST', { ...quoteInput, projectName: 'Zweites Laborangebot' });
 assert.equal(created.status, 201);
 assert.equal(secondQuote.status, 201);
 const quote = created.body.data, used = secondQuote.body.data, endpoint = `/api/quotes/${quote.id}/presence`;
 const [firstItem, secondItem] = quote.positions;
 assert(firstItem.id && secondItem.id && firstItem.id !== secondItem.id);
 const before=JSON.stringify(await db.quote.findUniqueOrThrow({where:{id:quote.id},include:{items:true}}));
 const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,...(overviewRun ? { serviceWorkers: 'block' as const } : {})}),second=await context.newPage();second.setDefaultTimeout(15000);second.on('pageerror',error=>errors.push(error.message));
 await context.route('**/*',async route=>{const url=new URL(route.request().url());if(['http:','https:'].includes(url.protocol)&&!['localhost','127.0.0.1'].includes(url.hostname)){external.push(url.origin);return route.abort('blockedbyclient');}return route.continue();});
 try{
  stage='security-and-lifecycle';const nonce=randomUUID(),join={sessionId:nonce,mode:'editing',activeField:'positions'};
  assert.equal((await request(endpoint,'POST',join,guest.token)).status,403);assert.equal((await request(endpoint,'POST',join,foreign.token)).status,404);
  for(const extra of [{name:'Spoof'},{organizationId:'company-b'},{fieldValue:'PRIVATE'},{activeField:'PRIVATE'},{mode:'viewing'}])assert.equal((await request(endpoint,'POST',{...join,...extra})).status,400);
  assert.equal((await request(endpoint,'POST',join,peer.token)).status,200);const higher=await request(`${endpoint}/${nonce}`,'PATCH',{sequence:3,mode:'editing',activeField:'conditions'},peer.token);assert.equal(higher.status,200);
  const lower=await request(`${endpoint}/${nonce}`,'PATCH',{sequence:2,mode:'editing',activeField:'reference'},peer.token);assert.equal(lower.body.data.lease.activeField,'conditions');assert.equal(lower.body.data.lease.sequence,3);
  assert.equal((await request(`${endpoint}/${nonce}`,'PATCH',{sequence:4,mode:'viewing'})).status,404);assert.equal((await request(`${endpoint}/${nonce}`,'DELETE')).status,404);
  assert.equal((await request(`${endpoint}/${nonce}`,'PATCH',{sequence:4,mode:'editing'},peer.token)).body.data.lease.activeField,null);
  await assert.rejects(db.$executeRawUnsafe('UPDATE "QuotePresenceLease" SET "activeField"=$1 WHERE "id"=$2','PRIVATE',nonce),/23514[\s\S]*QuotePresenceLease_check/);
  await assert.rejects(db.$executeRawUnsafe('UPDATE "QuotePresenceLease" SET "mode"=$1,"activeField"=$2 WHERE "id"=$3','viewing','positions',nonce),/23514[\s\S]*QuotePresenceLease_check/);
  await assert.rejects(db.quotePresenceLease.create({data:{id:randomUUID(),organizationId:'company-b',quoteId:quote.id,actorId:foreign.member.id,mode:'viewing',lastSeenAt:new Date(),expiresAt:new Date(Date.now()+30000)}}));
  assert.equal((await request(`${endpoint}/${nonce}`,'DELETE',undefined,peer.token)).status,204);assert.equal((await request(endpoint,'POST',join,peer.token)).status,409);assert.equal((await request(`${endpoint}/${nonce}`,'PATCH',{sequence:5,mode:'editing'},peer.token)).status,409);
  const tombstone=randomUUID();assert.equal((await request(`${endpoint}/${tombstone}`,'DELETE')).status,204);assert.equal((await request(endpoint,'POST',{...join,sessionId:tombstone})).status,409);
  const cap=await Promise.all(Array.from({length:5},()=>request(endpoint,'POST',{sessionId:randomUUID(),mode:'viewing'})));assert.equal(cap.filter(row=>row.status===200).length,4);assert.equal(cap.filter(row=>row.status===429).length,1);for(const row of cap.filter(row=>row.status===200))assert.equal((await request(`${endpoint}/${row.body.data.lease.sessionId}`,'DELETE')).status,204);
  checks.push('verified-JWT-membership-USER-allowed-GUEST-denied-tenant-session-ownership-and-no-values','real-SQL-field-and-cross-tenant-FK-guards-monotone-sequences-close-tombstones-and-parallel-cap');
  const positionNonce = randomUUID();
  const positionPath = `${endpoint}/${positionNonce}`;
  const rejectedPosition = await request(endpoint, 'POST', { ...join, sessionId: positionNonce, activePositionId: used.positions[0].id, activePositionField: 'price' }, peer.token);
  assert.equal(rejectedPosition.status, 200);
  assert.equal(rejectedPosition.body.data.lease.activeField, null);
  assert.equal(rejectedPosition.body.data.lease.activePositionId, undefined);
  assert.equal(rejectedPosition.body.data.lease.activePositionField, undefined);
  await assert.rejects(db.$executeRawUnsafe('UPDATE "QuotePresenceLease" SET "activePositionField"=$1 WHERE "id"=$2', 'price', positionNonce),
    /23514[\s\S]*QuotePresenceLease_position_field_check/);
  const savedPosition = await request(positionPath, 'PATCH', {
    sequence: 1, mode: 'editing', activeField: 'positions', activePositionId: firstItem.id, activePositionField: 'price',
  }, peer.token);
  assert.equal(savedPosition.body.data.lease.activePositionId, firstItem.id);
  const observerNonce = randomUUID();
  const observer = await request(endpoint, 'POST', { sessionId: observerNonce, mode: 'viewing' });
  assert.equal(observer.body.data.peers[0].activeFields[0].field, 'positions');
  assert.equal(observer.body.data.peers[0].activePositions[0].positionId, firstItem.id);
  assert.equal(observer.body.data.peers[0].activePositions[0].fields[0].field, 'price');
  assert.equal((await request(positionPath, 'DELETE', undefined, peer.token)).status, 204);
  assert.equal((await request(`${endpoint}/${observerNonce}`, 'DELETE')).status, 204);
  checks.push('same-quote-position-validation-and-compatible-area-response');
  await db.quote.update({ where: { id: used.id }, data: { status: 'APPROVED' } });
  const usedPath = `/api/quotes/${used.id}/presence`, usedNonce = randomUUID();
  const readonly = await request(usedPath, 'POST', { ...join, sessionId: usedNonce, activePositionId: used.positions[0].id, activePositionField: 'price' });
  assert.equal(readonly.status, 200);
  assert.equal(readonly.body.data.lease.mode, 'viewing');
  assert.equal(readonly.body.data.lease.activeField, null);
  assert.equal(readonly.body.data.lease.activePositionId, undefined);
  assert.equal(readonly.body.data.lease.activePositionField, undefined);
  assert.equal((await request(`${usedPath}/${usedNonce}`, 'DELETE')).status, 204);
  checks.push('accepted-quote-cannot-advertise-editing-or-an-active-position');
  stage='real-two-user-editors';await page.goto(`${rendererOrigin}/#/quotes`);await page.getByRole('article',{name:`Angebot ${quote.number}`,exact:true}).getByRole('button',{name:'Bearbeiten',exact:true}).click();
  await second.goto(`${rendererOrigin}/#/login`);await second.getByLabel('E-Mail',{exact:true}).fill(peer.email);await second.getByLabel('Passwort',{exact:true}).fill(peer.password);const loggingIn=second.waitForResponse(reply=>new URL(reply.url()).pathname==='/api/auth/session'&&reply.request().method()==='POST');await second.getByRole('button',{name:'Anmelden',exact:true}).click();assert.equal((await loggingIn).status(),200);await expect(second).toHaveURL(/#\/dashboard/,{timeout:20000});await second.goto(`${rendererOrigin}/#/quotes`);
  const phoneCard = second.getByRole('article', { name: `Angebot ${quote.number}`, exact: true });
  const overviewPath = '/api/quotes/presence-overview';
  if (overviewRun) {
    stage = 'overview-live-indicator';
    await expect(phoneCard).toContainText('Alex Angebotstest bearbeitet den Entwurf', { timeout: 15000 });
    const acceptedCard = second.getByRole('article', { name: `Angebot ${used.number}`, exact: true });
    await expect(acceptedCard).toBeVisible();
    await expect(acceptedCard).not.toContainText('bearbeitet den Entwurf');
    assert(await phoneCard.evaluate((element: HTMLElement) => element.scrollWidth <= element.clientWidth + 1));
    await phoneCard.scrollIntoViewIfNeeded();
    await second.screenshot({ path: resolve(directory, 'quote-overview-phone.png'), timeout: 10000 });

    stage = 'overview-read-only-and-company-scope';
    const ids = { quoteIds: [quote.id, used.id, randomUUID()] };
    assert.equal((await request(overviewPath, 'POST', ids, guest.token)).status, 403);
    assert.deepEqual((await request(overviewPath, 'POST', ids, foreign.token)).body.data.quotes, []);
    assert.deepEqual((await request(overviewPath, 'POST', ids)).body.data.quotes, []);
    assert.equal((await request(overviewPath, 'POST', { quoteIds: [quote.id, quote.id] }, peer.token)).status, 400);
    assert.equal((await request(overviewPath, 'POST', { ...ids, mode: 'editing' }, peer.token)).status, 400);
    const overview = await request(overviewPath, 'POST', ids, peer.token);
    assert.equal(overview.status, 200);
    assert.equal(overview.body.data.quotes.length, 1);
    assert.equal(overview.body.data.quotes[0].quoteId, quote.id);
    assert.equal(overview.body.data.quotes[0].editors[0].name, 'Alex Angebotstest');
    assert.deepEqual(Object.keys(overview.body.data.quotes[0].editors[0]).sort(), ['expiresAt', 'name', 'userId']);
    assert.equal(await db.quotePresenceLease.count({ where: { actorId: peer.member.id, closedAt: null, expiresAt: { gt: new Date() } } }), 0);

    stage = 'overview-connection-loss';
    const overviewUrl = (url: URL) => url.pathname === overviewPath;
    let interrupted = 0;
    const unavailable = (route: any) => { interrupted++; return route.abort('failed'); };
    await second.route(overviewUrl, unavailable);
    try {
      await expect(phoneCard).not.toContainText('Alex Angebotstest', { timeout: 15000 });
      assert(interrupted > 0, 'The test must intercept a real overview poll');
    } finally {
      await second.unroute(overviewUrl, unavailable);
    }
    await expect(phoneCard).toContainText('Alex Angebotstest bearbeitet den Entwurf', { timeout: 15000 });
    checks.push('live-overview-on-390px-only-correct-draft-company-and-other-editors-no-overview-lease',
      'overview-silently-withdraws-stale-names-and-recovers-after-network-loss');
  }
  await phoneCard.getByRole('button',{name:'Bearbeiten',exact:true}).click();
  const main=page.getByRole('dialog',{name:`${quote.number} – Entwurf bearbeiten`,exact:true}),other=second.getByRole('dialog',{name:`${quote.number} – Entwurf bearbeiten`,exact:true}),mainPresence=()=>main.getByRole('region',{name:'Mitarbeiter an diesem Angebot',exact:true}),otherPresence=()=>other.getByRole('region',{name:'Mitarbeiter an diesem Angebot',exact:true});
  await expect(mainPresence().getByText('Mara Angebotstest',{exact:true})).toBeVisible({timeout:15000});await expect(otherPresence().getByText('Alex Angebotstest',{exact:true})).toBeVisible({timeout:15000});checks.push('real-MANAGER-and-USER-editor-logins-see-each-other-on-same-quote');
  const own=main.getByLabel('Bauvorhaben',{exact:true}),ownNode=await own.elementHandle();await own.focus();await own.evaluate((input:HTMLInputElement)=>input.setSelectionRange(2,5));
  const capture=(req:any)=>{if(new URL(req.url()).pathname.startsWith(endpoint)&&['POST','PATCH'].includes(req.method()))sent.push(req.postDataJSON());};second.on('request',capture);
  stage='three-active-areas';
  for(const [field,label] of [['reference','Bauvorhaben'],[`position-field:title:${firstItem.id}`,'Überschrift 1'],['conditions','Gesamtbeleg Art']]){
   if(field==='conditions')await other.locator('[data-document-presence-field="conditions"] summary').click();await other.getByLabel(label,{exact:true}).focus();const area=main.locator(`[data-document-presence-field="${field}"]`);await expect(area).toHaveAttribute('data-presence-active','true',{timeout:15000});await expect(area).toHaveAccessibleName(/Mara Angebotstest arbeitet hier/);await expect(main.locator('[data-presence-active="true"]')).toHaveCount(1,{timeout:15000});
   assert(await ownNode!.evaluate((input:HTMLInputElement)=>input===document.querySelector('input[value="Angebot Teamlabor"]')));await expect(own).toHaveValue('Angebot Teamlabor');assert.deepEqual(await own.evaluate((input:HTMLInputElement)=>[input.selectionStart,input.selectionEnd]),[2,5]);
  }
  stage = 'stable-position-focus';
  const marker = (target: any, positionId: string, field = 'price') =>
    target.locator(`[data-document-presence-field="position-field:${field}:${positionId}"]`);
  await other.getByLabel('Menge 1', { exact: true }).focus();
  await expect(marker(main, firstItem.id, 'quantity')).toHaveAttribute('data-presence-active', 'true', { timeout: 15_000 });
  await other.getByLabel('Basispreis 1', { exact: true }).focus();
  await expect(marker(main, firstItem.id)).toHaveAttribute('data-presence-active', 'true', { timeout: 15_000 });
  await expect(marker(main, firstItem.id, 'quantity')).not.toHaveAttribute('data-presence-active');
  await expect(main.locator(`[data-document-presence-field="position:${firstItem.id}"]`)).not.toHaveAttribute('data-presence-active');
  await main.getByRole('button', { name: 'Aktionen für Position 1' }).click();
  await page.getByRole('menuitem', { name: 'Position 1 nach unten', exact: true }).click();
  await expect(marker(main, firstItem.id)).toHaveAccessibleName(/Basispreis in Position 2.*Mara Angebotstest/);
  await expect(marker(main, secondItem.id)).not.toHaveAttribute('data-presence-active');
  await main.getByLabel('Basispreis 2', { exact: true }).focus();
  await expect(marker(other, firstItem.id)).toHaveAttribute('data-presence-active', 'true', { timeout: 15_000 });
  await marker(main, firstItem.id).scrollIntoViewIfNeeded();
  await marker(other, firstItem.id).scrollIntoViewIfNeeded();
  if (!overviewRun) {
    if (desktopMode) await page.bringToFront();
    await page.screenshot({ path: resolve(directory, 'position-desktop.png') });
    await second.screenshot({ path: resolve(directory, 'position-handy.png') });
  }
  await main.getByRole('button', { name: 'Aktionen für Position 2' }).click();
  await page.getByRole('menuitem', { name: 'Position 2 nach oben', exact: true }).click();
  await other.getByRole('button', { name: 'Position hinzufügen', exact: true }).click();
  await other.getByLabel('Überschrift 3', { exact: true }).focus();
  await expect(main.locator('[data-document-presence-field="positions"]')).toHaveAttribute('data-presence-active', 'true', { timeout: 15_000 });
  await expect(marker(main, firstItem.id)).not.toHaveAttribute('data-presence-active', { timeout: 15_000 });
  await other.getByRole('button', { name: 'Aktionen für Position 3' }).click();
  await second.getByRole('menuitem', { name: 'Position 3 entfernen', exact: true }).click();
  checks.push('specific-input-follows-field-switch-and-row-reordering-unsaved-row-uses-area');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(second.getByRole('menu')).toHaveCount(0);
  await own.focus();
  await other.getByLabel('Bauvorhaben', { exact: true }).focus();
  await expect(main.locator('[data-document-presence-field="reference"]')).toHaveAttribute('data-presence-active', 'true', { timeout: 15_000 });
  await expect(other.locator('[data-document-presence-field="reference"]')).toHaveAttribute('data-presence-active', 'true', { timeout: 15_000 });
  assert(await other.evaluate((element: HTMLElement) => element.scrollWidth <= element.clientWidth + 1));
  if (!fieldRun && !overviewRun) {
    await own.scrollIntoViewIfNeeded();
    if (desktopMode) await page.bringToFront();
    await page.screenshot({ path: resolve(directory, 'quote-fields-desktop.png') });
    await other.getByLabel('Bauvorhaben', { exact: true }).scrollIntoViewIfNeeded();
    await second.screenshot({ path: resolve(directory, 'quote-fields-phone.png') });
  }
  await other.getByRole('button',{name:'Abbrechen',exact:true}).focus();await expect(main.locator('[data-presence-active="true"]')).toHaveCount(0,{timeout:15000});
  const extra=randomUUID();assert.equal((await request(endpoint,'POST',{sessionId:extra,mode:'editing',activeField:'positions'},peer.token)).status,200);await other.getByLabel('Bauvorhaben',{exact:true}).focus();await expect(main.locator('[data-presence-active="true"]')).toHaveCount(2,{timeout:15000});assert.equal((await request(`${endpoint}/${extra}`,'DELETE',undefined,peer.token)).status,204);await expect(main.locator('[data-presence-active="true"]')).toHaveCount(1,{timeout:15000});
  checks.push('three-named-area-focus-changes-blur-multiple-tabs-and-390px-layout','peer-movement-preserves-input-node-value-and-selection');
  stage='network-loss';const block=(url:URL)=>url.pathname===endpoint||url.pathname.startsWith(endpoint+'/'),offline=async(route:any)=>route.abort('failed');await page.route(block,offline);
  try{
    await expect(mainPresence()).toContainText('Anwesenheit derzeit nicht bestätigt',{timeout:15000});
    await expect(main.locator('[data-presence-active="true"]')).toHaveCount(0);
    await expect(otherPresence().getByText('Alex Angebotstest',{exact:true})).toHaveCount(0,{timeout:40000});
    await expect(otherPresence()).toContainText('kein weiterer Mitarbeiter');
    if (!overviewRun) {
      if(desktopMode)await page.bringToFront();
      await page.screenshot({path:resolve(directory,'quote-offline-unknown.png')});
    }
  }finally{await page.unroute(block,offline);}
  await expect(mainPresence().getByText('Mara Angebotstest',{exact:true})).toBeVisible({timeout:20000});await expect(otherPresence().getByText('Alex Angebotstest',{exact:true})).toBeVisible({timeout:20000});checks.push('real-network-loss-removes-field-markers-natural-30s-expiry-and-reconnect');
  stage='live-membership';await db.user.update({where:{id:peer.member.id},data:{role:'GUEST'}});await expect(mainPresence().getByText('Mara Angebotstest',{exact:true})).toHaveCount(0,{timeout:15000});await expect(otherPresence()).toContainText('Anwesenheit derzeit nicht bestätigt',{timeout:15000});await db.user.update({where:{id:peer.member.id},data:{role:'USER'}});await expect(mainPresence().getByText('Mara Angebotstest',{exact:true})).toBeVisible({timeout:20000});checks.push('live-role-revocation-removes-USER-peer');
  assert.equal(JSON.stringify(await db.quote.findUniqueOrThrow({where:{id:quote.id},include:{items:true}})),before);checks.push('presence-alone-does-not-change-quote-items-total-or-update-version');
  stage='optimistic-conflict';await other.getByLabel('Bauvorhaben',{exact:true}).fill('MEINE-UNGESPEICHERTE-EINGABE');
  const positions=quote.positions.map((row:any)=>({id:row.id,title:row.title,description:row.description,quantity:row.quantity,unit:row.unit,unitPrice:row.unitPrice}));assert.equal((await request(`/api/quotes/${quote.id}`,'PATCH',{expectedUpdatedAt:quote.updatedAt,projectName:'ANDERER-MITARBEITER',validUntil:null,positions})).status,200);
  const conflict=second.waitForResponse(reply=>new URL(reply.url()).pathname===`/api/quotes/${quote.id}`&&reply.request().method()==='PATCH');await other.getByRole('button',{name:'Änderungen speichern',exact:true}).click();assert.equal((await conflict).status(),409);await expect(other.getByRole('alert')).toContainText('zwischenzeitlich geändert');await expect(other.getByLabel('Bauvorhaben',{exact:true})).toHaveValue('MEINE-UNGESPEICHERTE-EINGABE');await second.screenshot({path:resolve(directory,'quote-conflict-input-kept.png')});
  assert(sent.length>=3);for(const body of sent){assert(Object.keys(body).every(key=>['sessionId','sequence','mode','activeField','activePositionId','activePositionField'].includes(key)));if(body.activeField)assert(['reference','positions','conditions'].includes(body.activeField));if(body.activePositionId)assert([firstItem.id,secondItem.id].includes(body.activePositionId));if(body.activePositionField)assert(['title','quantity','price'].includes(body.activePositionField));}assert(!JSON.stringify(sent).includes('MEINE-UNGESPEICHERTE-EINGABE'));second.off('request',capture);await ownNode?.dispose();checks.push('real-409-keeps-unsaved-quote-input-no-typed-values-in-presence');
  stage='confirmed-close';const closing=page.waitForResponse((reply:any)=>new URL(reply.url()).pathname.startsWith(endpoint+'/')&&reply.request().method()==='DELETE');await main.getByRole('button',{name:'Abbrechen',exact:true}).click();assert.equal((await closing).status(),204);assert.equal(await db.quotePresenceLease.count({where:{quoteId:quote.id,actorId:primary.id,closedAt:null,expiresAt:{gt:new Date()}}}),0);await expect(otherPresence().getByText('Alex Angebotstest',{exact:true})).toHaveCount(0,{timeout:15000});
  const windowsCard = page.getByRole('article', { name: `Angebot ${quote.number}`, exact: true });
  if (overviewRun && desktopMode) {
    stage = 'windows-overview-indicator';
    await page.bringToFront();
    await expect(windowsCard).toContainText('Mara Angebotstest bearbeitet den Entwurf', { timeout: 15000 });
    await windowsCard.scrollIntoViewIfNeeded();
    await expect(windowsCard.getByText('Mara Angebotstest', { exact: true })).toBeVisible();
    await page.screenshot({ path: resolve(directory, 'quote-overview-windows.png'), timeout: 10000 })
      .catch(() => console.log('Windows compositor did not return the optional overview screenshot.'));
  }
  second.once('dialog',dialog=>dialog.accept());await other.getByRole('button',{name:'Abbrechen',exact:true}).click();await expect.poll(async()=>db.quotePresenceLease.count({where:{quoteId:quote.id,closedAt:null,expiresAt:{gt:new Date()}}}),{timeout:15000}).toBe(0);
  if (overviewRun && desktopMode) {
    await expect(windowsCard).not.toContainText('Mara Angebotstest', { timeout: 15000 });
    checks.push('packaged-windows-overview-shows-peer-and-clears-indicator-after-close');
  }
  const final = await db.quote.findUniqueOrThrow({ where: { id: quote.id }, include: { items: true } });
  assert.equal(final.totalAmount.toFixed(2), '371.14');
  const retained = final.items.find((item: any) => item.id === firstItem.id);
  assert.equal(retained.unitPrice.toFixed(4), '185.5678');
  assert.equal(retained.quantity.toNumber(), 2);
  assert.equal(await db.quoteDispatch.count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  checks.push('confirmed-DELETE-and-SQL-zero-leases-preserve-exact-financial-values-no-mail');
  stage = 'deleted-position';
  const removedNonce = randomUUID(), watchingNonce = randomUUID();
  assert.equal((await request(endpoint, 'POST', { ...join, sessionId: removedNonce, activePositionId: secondItem.id, activePositionField: 'quantity' }, peer.token)).status, 200);
  assert.equal((await request(`/api/quotes/${quote.id}`, 'PATCH', {
    expectedUpdatedAt: final.updatedAt.toISOString(), projectName: 'ANDERER-MITARBEITER', validUntil: null, positions: [positions[0]],
  })).status, 200);
  const afterRemoval = await request(endpoint, 'POST', { sessionId: watchingNonce, mode: 'viewing' });
  assert.equal(afterRemoval.body.data.peers[0].activePositions, undefined);
  assert.equal(afterRemoval.body.data.peers[0].activeFields, undefined);
  assert.equal((await request(`${endpoint}/${removedNonce}`, 'DELETE', undefined, peer.token)).status, 204);
  assert.equal((await request(`${endpoint}/${watchingNonce}`, 'DELETE')).status, 204);
  checks.push('removed-position-is-absent-from-an-already-open-lease');
  await writeFile(resolve(directory,'result.json'),JSON.stringify({mode:desktopMode?'windows-and-separate-chromium':'two-separate-chromium-contexts',provider:'real-local-supabase',responsesMocked:false,checks,areas:3,pollMs:5000,ttlMs:30000,activeLeasesAfterClose:0,financialValuesUnchanged:true,unsavedConflictInputPreserved:true,externalRequests:external.length,rendererErrors:errors.length,externalDeliveries:0},null,2)+'\n');await Promise.all(['failure.json','failure.png','failure-second.png'].map(file=>rm(resolve(directory,file),{force:true})));console.log('PASS: real two-employee quote presence, three active areas, exact input preservation, production expiry, revocation and 409; no mail.');
 }catch(error:any){await writeFile(resolve(directory,'failure.json'),JSON.stringify({stage,message:String(error.message).replace(/eyJ[\w.-]+/g,'[token]').slice(0,1600)},null,2)+'\n');await page.screenshot({path:resolve(directory,'failure.png'),timeout:5000}).catch(()=>undefined);await second.screenshot({path:resolve(directory,'failure-second.png'),timeout:5000}).catch(()=>undefined);throw error;}finally{await context.close();await browser.close();}
}

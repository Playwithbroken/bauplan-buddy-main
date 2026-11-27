// Real shared DB, two independently authenticated employees; no presence replies are mocked.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {writeFile,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from '@playwright/test';
export async function rehearseInvoicePresence({db,page,expect,invoice,financialBefore,user,foreign,base,managerToken,provider,publicAuth,users,rendererOrigin,directory,openCheck,checks,desktopMode,fieldsMode=false,overviewRun=false}:any){
  const [database]=await db.$queryRawUnsafe('SELECT current_database() AS name');assert.match(database.name,/^auth_gateway_test_[a-f0-9]{32}$/);
  const endpoint=`/api/invoices/${invoice.id}/presence`,joined={sessionId:randomUUID(),mode:'viewing'};
  const request=async(path:string,method='GET',body?:unknown,bearer=managerToken)=>{
    const response=await fetch(base+path,{method,headers:{authorization:`Bearer ${bearer}`,'content-type':'application/json','x-tenant-id':'company-b','x-user-id':'forged','x-role':'ADMIN'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});
    return{status:response.status,body:response.status===204?{}:await response.json() as any};
  };
  const known=await publicAuth.auth.getUser(managerToken);assert(!known.error&&known.data.user);
  const primary=await db.user.findUniqueOrThrow({where:{supabaseId:known.data.user.id}});assert.equal(primary.organizationId,'company-a');
  await db.user.update({where:{id:primary.id},data:{firstName:'Alex',lastName:'Präsenztest'}});
  const email=`presence-${randomUUID()}@example.test`,password=`Test-${randomUUID()}!`;
  const created=await provider.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{organization_id:'company-a',role:'MANAGER'}});assert(!created.error&&created.data.user);users.push(created.data.user.id);
  const peer=await db.user.create({data:{email,supabaseId:created.data.user.id,organizationId:'company-a',role:'MANAGER',status:'ACTIVE',firstName:'Mara',lastName:'Präsenztest'}});
  const signed=await publicAuth.auth.signInWithPassword({email,password});assert(!signed.error&&signed.data.session);const peerToken=signed.data.session.access_token;
  const localChecks:string[]=[],browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,...(overviewRun ? { serviceWorkers: 'block' as const } : {})});let stage='api-guards';
  const external:string[]=[],errors:string[]=[];
  await context.route('**/*',async route=>{const target=new URL(route.request().url());if(['http:','https:'].includes(target.protocol)&&!['127.0.0.1','localhost'].includes(target.hostname)){external.push(target.origin);await route.abort('blockedbyclient');}else await route.continue();});
  const second=await context.newPage();second.setDefaultTimeout(15000);second.on('pageerror',error=>errors.push(error.message));
  try{
    assert.equal((await request(endpoint,'POST',joined,user)).status,403);assert.equal((await request(endpoint,'POST',joined,foreign)).status,404);
    for(const patch of [{name:'Spoof'},{actorId:peer.id},{organizationId:'company-b'},{fieldValue:'Secret'},{mode:['viewing']}])assert.equal((await request(endpoint,'POST',{...joined,...patch})).status,400);
    localChecks.push('real-JWT-actor-tenant-role-and-metadata-only-input-guards');
    const start=await request(endpoint,'POST',joined);assert.equal(start.status,200);assert.equal(start.body.data.advisoryOnly,true);assert.equal(start.body.data.ttlMs,30000);
    const changed=await request(`${endpoint}/${joined.sessionId}`,'PATCH',{sequence:3,mode:'editing'});assert.equal(changed.status,200);const older=await request(`${endpoint}/${joined.sessionId}`,'PATCH',{sequence:2,mode:'viewing'});assert.equal(older.status,200);assert.equal(older.body.data.lease.sequence,3);assert.equal(older.body.data.lease.mode,'editing');
    if(fieldsMode){
      for(const activeField of ['PRIVATE',{},['payment'],1])assert.equal((await request(endpoint,'POST',{sessionId:randomUUID(),mode:'editing',activeField})).status,400);
      assert.equal((await request(endpoint,'POST',{sessionId:randomUUID(),mode:'viewing',activeField:'payment'})).status,400);
      assert.equal((await request(`${endpoint}/${joined.sessionId}`,'PATCH',{sequence:4,mode:'editing',activeField:'payment'})).body.data.lease.activeField,'payment');
      assert.equal((await request(`${endpoint}/${joined.sessionId}`,'PATCH',{sequence:3,mode:'editing',activeField:'buyer_reference'})).body.data.lease.activeField,'payment');
      assert.equal((await request(`${endpoint}/${joined.sessionId}`,'PATCH',{sequence:5,mode:'editing'})).body.data.lease.activeField,null);
      await assert.rejects(db.$executeRawUnsafe('UPDATE "InvoicePresenceLease" SET "activeField"=$1 WHERE "id"=$2','PRIVATE',joined.sessionId),/activeField_check/);
      await assert.rejects(db.$executeRawUnsafe('UPDATE "InvoicePresenceLease" SET "mode"=$1,"activeField"=$2 WHERE "id"=$3','viewing','payment',joined.sessionId),/activeField_check/);
      localChecks.push('fixed-area-API-and-real-SQL-constraints-stale-sequence-and-explicit-blur');
    }
    assert.equal((await request(`${endpoint}/${joined.sessionId}`,'PATCH',{sequence:4,mode:'viewing'},peerToken)).status,404);assert.equal((await request(`${endpoint}/${joined.sessionId}`,'DELETE',undefined,peerToken)).status,404);
    assert.equal((await request(`${endpoint}/${joined.sessionId}`,'DELETE')).status,204);
    assert.equal((await request(endpoint,'POST',joined)).status,409);assert.equal((await request(`${endpoint}/${joined.sessionId}`,'PATCH',{sequence:10,mode:'editing'})).status,409);
    const tombstone=randomUUID();assert.equal((await request(`${endpoint}/${tombstone}`,'DELETE')).status,204);assert.equal((await request(endpoint,'POST',{...joined,sessionId:tombstone})).status,409);
    await expect.poll(async()=>db.invoicePresenceLease.count({where:{invoiceId:invoice.id,actorId:primary.id,closedAt:null,expiresAt:{gt:new Date()}}}),{timeout:40000}).toBe(0);
    const cap=await Promise.all(Array.from({length:5},()=>request(endpoint,'POST',{sessionId:randomUUID(),mode:'viewing'})));assert.equal(cap.filter(row=>row.status===200).length,4);assert.equal(cap.filter(row=>row.status===429).length,1);
    for(const result of cap.filter(row=>row.status===200))assert.equal((await request(`${endpoint}/${result.body.data.lease.sessionId}`,'DELETE')).status,204);
    localChecks.push('shared-SQL-sequences-ownership-close-before-join-and-parallel-session-cap');

    stage='second-login';await second.goto(`${rendererOrigin}/#/login`);await second.getByLabel('E-Mail',{exact:true}).fill(email);await second.getByLabel('Passwort',{exact:true}).fill(password);
    const auth=second.waitForResponse(reply=>new URL(reply.url()).pathname==='/api/auth/session'&&reply.request().method()==='POST');await second.getByRole('button',{name:'Anmelden',exact:true}).click();assert.equal((await auth).status(),200);
    await expect(second).toHaveURL(/#\/dashboard/,{timeout:20000});
    await second.goto(`${rendererOrigin}/#/invoices`);await second.getByRole('tab',{name:'Rechnungen',exact:true}).click();
    if (overviewRun) {
      const overviewPath = '/api/invoices/presence-overview';
      const ids = { invoiceIds: [invoice.id, randomUUID()] };
      const preflight = { name: `E-Rechnung prüfen · ${invoice.number}`, exact: true };
      const edit = { name: `E-Rechnung-Grunddaten · ${invoice.number}`, exact: true };
      const card = { name: `Rechnung ${invoice.number}`, exact: true };
      const phoneCard = second.getByRole('article', card);
      const primaryCard = page.getByRole('article', card);
      stage = 'overview-preflight-and-scopes';
      await expect(phoneCard).toBeVisible();
      await openCheck();
      await expect.poll(async () => db.invoicePresenceLease.count({
        where: { invoiceId: invoice.id, actorId: primary.id, closedAt: null, mode: 'viewing', expiresAt: { gt: new Date() } },
      })).toBe(1);
      assert.deepEqual((await request(overviewPath, 'POST', ids, peerToken)).body.data.invoices, []);
      await page.getByRole('dialog', preflight).getByRole('button', { name: 'Grunddaten ergänzen', exact: true }).click();
      await expect(phoneCard).toContainText('Alex Präsenztest bearbeitet die Grunddaten', { timeout: 15000 });
      assert(await phoneCard.evaluate((element: HTMLElement) => element.scrollWidth <= element.clientWidth + 1));
      await phoneCard.scrollIntoViewIfNeeded();
      await second.screenshot({ path: resolve(directory, 'invoice-overview-phone.png'), timeout: 10000 });
      assert.equal((await request(overviewPath, 'POST', ids, user)).status, 403);
      assert.deepEqual((await request(overviewPath, 'POST', ids, foreign)).body.data.invoices, []);
      assert.deepEqual((await request(overviewPath, 'POST', ids)).body.data.invoices, []);
      assert.equal((await request(overviewPath, 'POST', { invoiceIds: [invoice.id, invoice.id] }, peerToken)).status, 400);
      assert.equal((await request(overviewPath, 'POST', { ...ids, mode: 'editing' }, peerToken)).status, 400);
      const found = await request(overviewPath, 'POST', ids, peerToken);
      assert.equal(found.status, 200);
      assert.deepEqual(found.body.data.invoices.map((row: any) => row.invoiceId), [invoice.id]);
      const [editor] = found.body.data.invoices[0].editors;
      assert.equal(editor.name, 'Alex Präsenztest');
      assert.deepEqual(Object.keys(editor).sort(), ['expiresAt', 'name', 'userId']);
      assert.equal(await db.invoicePresenceLease.count({ where: { actorId: peer.id } }), 0);
      localChecks.push('390px-invoice-card-shows-only-other-active-editors-tenant-role-and-read-only-overview');

      stage = 'overview-connection-loss';
      const overviewUrl = (url: URL) => url.pathname === overviewPath;
      let interrupted = 0;
      const unavailable = (route: any) => { interrupted++; return route.abort('failed'); };
      await second.route(overviewUrl, unavailable);
      try {
        await expect(phoneCard).not.toContainText('Alex Präsenztest', { timeout: 15000 });
        assert(interrupted > 0);
      } finally {
        await second.unroute(overviewUrl, unavailable);
      }
      await expect(phoneCard).toContainText('Alex Präsenztest bearbeitet die Grunddaten', { timeout: 15000 });
      await page.getByRole('dialog', edit).getByRole('button', { name: 'Zur Vorprüfung', exact: true }).click();
      await expect(phoneCard).not.toContainText('Alex Präsenztest', { timeout: 15000 });
      await page.getByRole('dialog', preflight).getByRole('button', { name: 'Schließen', exact: true }).click();
      localChecks.push('confirmed-editor-hides-on-connection-loss-and-when-returning-to-read-only-view');

      stage = 'overview-primary-client';
      await second.getByRole('button', { name: `Weitere Aktionen für Rechnung ${invoice.number}`, exact: true }).click();
      await second.getByRole('menuitem', { name: 'E-Rechnung: Daten prüfen', exact: true }).click();
      await second.getByRole('dialog', preflight).getByRole('button', { name: 'Grunddaten ergänzen', exact: true }).click();
      if (desktopMode) await page.bringToFront();
      await expect(primaryCard).toContainText('Mara Präsenztest bearbeitet die Grunddaten', { timeout: 15000 });
      await expect(primaryCard.getByText('Mara Präsenztest', { exact: true })).toBeVisible();
      await second.getByRole('dialog', edit).getByRole('button', { name: 'Zur Vorprüfung', exact: true }).click();
      await second.getByRole('dialog', preflight).getByRole('button', { name: 'Schließen', exact: true }).click();
      await expect(primaryCard).not.toContainText('Mara Präsenztest', { timeout: 15000 });
      await expect.poll(async () => db.invoicePresenceLease.count({
        where: { invoiceId: invoice.id, closedAt: null, expiresAt: { gt: new Date() } },
      })).toBe(0);
      assert.equal(JSON.stringify(await db.invoice.findUniqueOrThrow({ where: { id: invoice.id }, include: { items: true } })), financialBefore);
      assert.equal(await db.invoiceEInvoiceDetails.count({ where: { invoiceId: invoice.id } }), 0);
      assert.equal(await db.invoiceDispatch.count({ where: { invoiceId: invoice.id } }), 0);
      assert.deepEqual(errors, []);
      assert.deepEqual(external, []);
      localChecks.push('primary-client-shows-and-clears-colleague-after-close-without-saving-or-dispatching');
      await writeFile(resolve(directory, 'overview-result.json'), JSON.stringify({
        mode: desktopMode ? 'packaged-windows-and-chromium' : 'two-chromium-contexts', provider: 'real-local-supabase',
        responsesMocked: false, checks: localChecks, activeLeasesAfterClose: 0, financialValuesUnchanged: true,
      }, null, 2) + '\n');
      await Promise.all(['presence-failure.json', 'presence-failure-second.png'].map(file => rm(resolve(directory, file), { force: true })));
      return;
    }
    stage='two-viewers';await second.getByRole('button',{name:`Weitere Aktionen für Rechnung ${invoice.number}`,exact:true}).click();await second.getByRole('menuitem',{name:'E-Rechnung: Daten prüfen',exact:true}).click();
    await openCheck();let mainDialog=page.getByRole('dialog',{name:`E-Rechnung prüfen · ${invoice.number}`,exact:true});let otherDialog=second.getByRole('dialog',{name:`E-Rechnung prüfen · ${invoice.number}`,exact:true});
    const mainPresence=()=>page.getByRole('region',{name:'Mitarbeiter an dieser Rechnung',exact:true}),otherPresence=()=>second.getByRole('region',{name:'Mitarbeiter an dieser Rechnung',exact:true});
    await expect(mainPresence().getByText('Mara Präsenztest',{exact:true})).toBeVisible();await expect(otherPresence().getByText('Alex Präsenztest',{exact:true})).toBeVisible();assert.equal(await mainPresence().getByText('Max Mustermann',{exact:true}).count(),0);
    await page.screenshot({path:resolve(directory,'presence-two-employees.png')});await second.screenshot({path:resolve(directory,'presence-phone-viewing.png')});
    assert(await otherDialog.evaluate((element:HTMLElement)=>element.scrollWidth<=element.clientWidth+1));
    localChecks.push('two-real-independent-company-logins-see-each-other-on-the-same-invoice');
    stage='edit-conflict';await otherDialog.getByRole('button',{name:'Grunddaten ergänzen',exact:true}).click();otherDialog=second.getByRole('dialog',{name:`E-Rechnung-Grunddaten · ${invoice.number}`,exact:true});
    if(fieldsMode){
      // Production peer polling is 5s with an 8s request bound; the default 5s assertion is too short.
      stage='five-active-areas';await mainDialog.getByRole('button',{name:'Grunddaten ergänzen',exact:true}).click();const mainEditor=page.getByRole('dialog',{name:`E-Rechnung-Grunddaten · ${invoice.number}`,exact:true});
      const own=mainEditor.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true}),node=await own.elementHandle(),original=await own.inputValue();await own.focus();await own.evaluate((input:HTMLInputElement)=>input.setSelectionRange(2,5));
      const sent:any[]=[];const capture=(req:any)=>{if(new URL(req.url()).pathname.startsWith(endpoint)&&['POST','PATCH'].includes(req.method()))sent.push(req.postDataJSON());};second.on('request',capture);
      try{
        for(const [field,label] of [['buyer_reference','Käuferreferenz / Leitweg-ID'],['payment','Zahlungsart'],['service','Art der Leistungsangabe'],['electronic_addresses','Elektronische Absenderadresse · E-Mail'],['seller_contact','Name oder Abteilung']]){
          await otherDialog.getByLabel(label,{exact:true}).focus();const area=mainEditor.locator(`[data-invoice-presence-field="${field}"]`);await expect(area).toHaveAttribute('data-presence-active','true',{timeout:15000});await expect(area).toHaveAccessibleName(/Mara Präsenztest arbeitet hier/);await expect(mainEditor.locator('[data-presence-active="true"]')).toHaveCount(1,{timeout:15000});
          assert(await node!.evaluate((input:HTMLInputElement)=>input===document.querySelector('input[aria-label="Käuferreferenz / Leitweg-ID"]')));await expect(own).toHaveValue(original);assert.deepEqual(await own.evaluate((input:HTMLInputElement)=>[input.selectionStart,input.selectionEnd]),[2,5]);
        }
        await otherDialog.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true}).focus();await expect(mainEditor.locator('[data-invoice-presence-field="buyer_reference"]')).toHaveAttribute('data-presence-active','true',{timeout:15000});
        await own.scrollIntoViewIfNeeded();await page.screenshot({path:resolve(directory,'presence-fields-named-reference.png')});await otherDialog.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true}).scrollIntoViewIfNeeded();await expect(otherDialog.locator('[data-invoice-presence-field="buyer_reference"]')).toHaveAttribute('data-presence-active','true',{timeout:15000});await second.screenshot({path:resolve(directory,'presence-fields-phone-reference.png')});
        assert(await otherDialog.evaluate((element:HTMLElement)=>element.scrollWidth<=element.clientWidth+1));
        await otherDialog.getByRole('checkbox',{name:'Alle Leistungs-, Referenz-, Zahlungs- und Kontaktdaten für diesen Beleg geprüft.',exact:true}).focus();await expect(mainEditor.locator('[data-presence-active="true"]')).toHaveCount(0,{timeout:15000});
        const extra=randomUUID();assert.equal((await request(endpoint,'POST',{sessionId:extra,mode:'editing',activeField:'payment'},peerToken)).status,200);await otherDialog.getByLabel('Name oder Abteilung',{exact:true}).focus();await expect(mainEditor.locator('[data-presence-active="true"]')).toHaveCount(2,{timeout:15000});assert.equal((await request(`${endpoint}/${extra}`,'DELETE',undefined,peerToken)).status,204);await expect(mainEditor.locator('[data-presence-active="true"]')).toHaveCount(1,{timeout:15000});
        assert(sent.length>=5);for(const body of sent){assert(Object.keys(body).every(key=>['sessionId','sequence','mode','activeField'].includes(key)));if(body.activeField)assert(['service','buyer_reference','payment','electronic_addresses','seller_contact'].includes(body.activeField));}
      }finally{second.off('request',capture);await node?.dispose();}
      localChecks.push('five-named-area-outlines-follow-real-focus-blur-and-390px-phone-layout','peer-markers-preserve-input-DOM-value-and-selection','multiple-tabs-merge-areas-and-transmit-only-fixed-metadata');
      stage='edit-conflict';await mainEditor.getByRole('button',{name:'Zur Vorprüfung',exact:true}).click();mainDialog=page.getByRole('dialog',{name:`E-Rechnung prüfen · ${invoice.number}`,exact:true});
    }
    await expect(mainPresence()).toContainText('bearbeitet Grunddaten');await otherDialog.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true}).fill('MEINE-UNGESPEICHERTE-EINGABE');
    const facts=(await request(`/api/invoices/${invoice.id}/e-invoice-details`)).body.data;
    assert.equal((await request(`/api/invoices/${invoice.id}/e-invoice-details`,'POST',{details:{...facts.details,buyerReference:'ANDERER-MITARBEITER-V4'},expectedVersion:facts.version,idempotencyKey:randomUUID(),confirmation:'SAVE_INVOICE_EINVOICE_DETAILS'})).status,201);
    await otherDialog.getByRole('checkbox',{name:'Alle Leistungs-, Referenz-, Zahlungs- und Kontaktdaten für diesen Beleg geprüft.',exact:true}).check();
    const conflict=second.waitForResponse(reply=>new URL(reply.url()).pathname===`/api/invoices/${invoice.id}/e-invoice-details`&&reply.request().method()==='POST');await otherDialog.getByRole('button',{name:'Grunddaten speichern',exact:true}).click();assert.equal((await conflict).status(),409);
    await expect(otherDialog.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true})).toHaveValue('MEINE-UNGESPEICHERTE-EINGABE');await expect(otherDialog.getByRole('alert')).toContainText('anderer Vorgang');
    await second.screenshot({path:resolve(directory,'presence-conflict-keeps-input.png')});
    second.once('dialog',dialog=>dialog.accept());await otherDialog.getByRole('button',{name:'Zur Vorprüfung',exact:true}).click();otherDialog=second.getByRole('dialog',{name:`E-Rechnung prüfen · ${invoice.number}`,exact:true});
    localChecks.push('real-editor-mode-and-optimistic-conflict-preserve-unsaved-input');

    stage='natural-expiry';const block=(url:URL)=>url.pathname===endpoint||url.pathname.startsWith(endpoint+'/');
    const offline=async(route:any)=>route.abort('failed');await page.route(block,offline);
    try{
      await expect(mainPresence()).toContainText('Anwesenheit derzeit nicht bestätigt');await expect(mainPresence().getByText('Mara Präsenztest',{exact:true})).toHaveCount(0);
      // Actual production 30-second TTL, not a shortened test configuration or simulated roster.
      await expect(otherPresence().getByText('Alex Präsenztest',{exact:true})).toHaveCount(0,{timeout:40000});await expect(otherPresence()).toContainText('kein weiterer Mitarbeiter');
      // A native window can be occluded during the second employee's browser run.
      // Activate it before requesting compositor evidence; keep every state assertion.
      if(desktopMode){await page.bringToFront();await expect(mainPresence()).toContainText('Anwesenheit derzeit nicht bestätigt');}
      await page.screenshot({path:resolve(directory,'presence-offline-unknown.png')});
    }finally{await page.unroute(block,offline);}
    await expect(mainPresence().getByText('Mara Präsenztest',{exact:true})).toBeVisible({timeout:20000});await expect(otherPresence().getByText('Alex Präsenztest',{exact:true})).toBeVisible({timeout:20000});
    localChecks.push('real-network-loss-clears-certainty-natural-30-second-expiry-and-reconnection');
    stage='live-role-change';await db.user.update({where:{id:peer.id},data:{role:'USER'}});await expect(mainPresence().getByText('Mara Präsenztest',{exact:true})).toHaveCount(0);await expect(otherPresence()).toContainText('Anwesenheit derzeit nicht bestätigt');
    await db.user.update({where:{id:peer.id},data:{role:'MANAGER'}});await expect(mainPresence().getByText('Mara Präsenztest',{exact:true})).toBeVisible({timeout:20000});
    localChecks.push('live-role-revocation-removes-unauthorized-peer-without-waiting-for-lease-expiry');
    stage='confirmed-close';mainDialog=page.getByRole('dialog',{name:`E-Rechnung prüfen · ${invoice.number}`,exact:true});
    const leaving=page.waitForResponse((reply:any)=>new URL(reply.url()).pathname.startsWith(endpoint+'/')&&reply.request().method()==='DELETE');await mainDialog.getByRole('button',{name:'Schließen',exact:true}).click();assert.equal((await leaving).status(),204);
    assert.equal(await db.invoicePresenceLease.count({where:{invoiceId:invoice.id,actorId:primary.id,closedAt:null,expiresAt:{gt:new Date()}}}),0);
    // A peer can have a pre-close response in flight: production poll 5s + request bound 8s.
    await expect(otherPresence().getByText('Alex Präsenztest',{exact:true})).toHaveCount(0,{timeout:15000});await expect(otherPresence()).toContainText('kein weiterer Mitarbeiter',{timeout:15000});
    await otherDialog.getByRole('button',{name:'Schließen',exact:true}).click();
    await expect.poll(async()=>db.invoicePresenceLease.count({where:{invoiceId:invoice.id,closedAt:null,expiresAt:{gt:new Date()}}})).toBe(0);
    assert.equal(JSON.stringify(await db.invoice.findUniqueOrThrow({where:{id:invoice.id},include:{items:true}})),financialBefore);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    localChecks.push('close-removes-presence-no-financial-change-or-external-delivery');checks.push(...localChecks.map(value=>'presence-'+value));
    await writeFile(resolve(directory,'presence-result.json'),JSON.stringify({mode:desktopMode?'windows-and-separate-chromium':'two-separate-chromium-contexts',provider:'real-local-supabase',responsesMocked:false,checks:localChecks,productionTtlMs:30000,pollMs:5000,naturalExpiryVerified:true,unsavedConflictInputPreserved:true,financialValuesUnchanged:true,activeLeasesAfterClose:0,externalRequests:external.length,rendererErrors:errors.length,fieldOutlinesImplemented:fieldsMode,activeAreaCount:fieldsMode?5:0},null,2)+'\n');
    await Promise.all(['presence-failure.json','presence-failure-second.png'].map(file=>rm(resolve(directory,file),{force:true})));
  }catch(error:any){
    const leases=await db.invoicePresenceLease.findMany({where:{invoiceId:invoice.id},select:{id:true,actorId:true,mode:true,activeField:true,sequence:true,closedAt:true,lastSeenAt:true,expiresAt:true}});
    await writeFile(resolve(directory,'presence-failure.json'),JSON.stringify({stage,message:String(error.message).replaceAll(password,'[secret]').replace(/eyJ[\w.-]+/g,'[token]').slice(0,2000),leases},null,2)+'\n');await second.screenshot({path:resolve(directory,'presence-failure-second.png'),timeout:5000}).catch(()=>undefined);throw error;
  }finally{await context.close();await browser.close();}
}

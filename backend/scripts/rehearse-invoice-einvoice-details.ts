import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {mkdir,rm,writeFile,readFile,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());
const iban='DE89370400440532013000',otherIban='DE12500105170648489890';
export async function rehearseInvoiceEInvoiceDetails({db,fixture,page,expect,rendererOrigin,root,desktopMode,provider,publicAuth,users,electronicMode=false,pdfMode=false,desktop,xmlMode=false,orderXmlMode=false,adjustmentXmlMode=false,xmlArtifactMode=false,presenceMode=false,fieldsMode=false,overviewRun=false,evidenceName,invoiceReleaseRun=false,releaseEmailRun=false,cancellationRun=false,cancellationApprovalRun=false,base,managerToken}:any){
  const [database]=await db.$queryRawUnsafe('SELECT current_database() AS name');assert.match(database.name,/^auth_gateway_test_[a-f0-9]{32}$/);
  const directory=resolve(root,`tmp/invoice-einvoice-${evidenceName??(overviewRun?'presence-overview':fieldsMode?'presence-fields':presenceMode?'presence':xmlArtifactMode?'xml-artifact':adjustmentXmlMode?'adjustment-xml':orderXmlMode?'order-xml':xmlMode?'xml-preview':pdfMode?'pdf':electronicMode?'contacts':'details')}-${today()}`,desktopMode?'desktop':'browser');await mkdir(directory,{recursive:true});
  const validatorWork=resolve(directory,'validator-work');
  const capture=(name:string)=>desktopMode&&cancellationRun?Promise.resolve():page.screenshot({path:resolve(directory,name)});
  if(xmlMode)Object.assign(process.env,{EINVOICE_VALIDATOR_RUNTIME_DIR:resolve(root,'.cache/einvoice-validator/runtime'),EINVOICE_VALIDATOR_MANIFEST_PATH:resolve(root,'electron/resources/einvoice-validator/manifest.json'),EINVOICE_VALIDATOR_MODULE_PATH:resolve(root,'electron/einvoice-validator.cjs'),INVOICE_XML_PREVIEW_WORK_DIR:validatorWork});
  const pdfs:string[]=[],orderXmlResults:any[]=[];
  const checkPdf=(bytes:Buffer,buyerReference:string) => {
    assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
    const python=process.env.CUSTOMER_REFERENCE_QA_PYTHON;assert(python);
    const extracted=execFileSync(python,['-X','utf8','-c','import io,sys,pdfplumber;d=pdfplumber.open(io.BytesIO(sys.stdin.buffer.read()));print("\\n".join(p.extract_text() or "" for p in d.pages));d.close()'],{input:bytes,encoding:'utf8',stdio:['pipe','pipe','ignore']});
    const compact=(value:string)=>value.replace(/\s/g,'');
    for(const value of [buyerReference,'Leistungszeitraum','1.10.2026 - 20.10.2026','Barzahlung','441,66',...contactInputs.map(([,value])=>value)])assert(compact(extracted).includes(compact(value)),`PDF contains explicit saved fact: ${value}`);
    assert(!extracted.includes('LIVE-CHANGED'));return extracted;
  };
  const electronic={sellerEndpoint:{scheme:'EM',value:'seller-explicit@example.test'},buyerEndpoint:{scheme:'EM',value:'buyer-explicit@example.test'},sellerContact:{name:'Buchhaltung Labor',phone:'+49 561 123456',email:'contact-explicit@example.test'}};
  const contactInputs=[['Elektronische Absenderadresse · E-Mail',electronic.sellerEndpoint.value],['Elektronische Empfängeradresse · E-Mail',electronic.buyerEndpoint.value],['Name oder Abteilung',electronic.sellerContact.name],['Telefon der Kontaktstelle',electronic.sellerContact.phone],['E-Mail der Kontaktstelle',electronic.sellerContact.email]];
  const checks:string[]=[];let stage='prepare-owned-invoice',reverseReleaseId:string|undefined;const request=fixture.request;
  const actor=async(role:string,organizationId:string)=>{
    const email=`einvoice-details-${randomUUID()}@example.test`,password=`Test-${randomUUID()}!`;
    const created=await provider.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{organization_id:organizationId,role}});assert(!created.error&&created.data.user);users.push(created.data.user.id);
    await db.user.create({data:{email,supabaseId:created.data.user.id,organizationId,role,status:'ACTIVE'}});
    const signed=await publicAuth.auth.signInWithPassword({email,password});assert(!signed.error&&signed.data.session);return signed.data.session.access_token;
  };
  try{
    await db.organization.update({where:{id:'company-a'},data:{iban,...(xmlMode?{vatId:'DE123456789'}:{})}});
    const order=await fixture.createQuoteProject('E-Rechnung Grunddaten Labor',{documentAdjustment:null,positions:[{title:'Grunddaten Labor',description:'Nur synthetischer Referenzfall.',quantity:2,unit:'Std.',unitPrice:185.5678}]},'371.14');
    const created=await request('/api/invoices','POST',{idempotencyKey:randomUUID(),projectId:order.projectId,customerId:'chain-customer-company-a',issueDate:today(),dueDate:today(),items:[{title:'Grunddaten Labor',description:'Nur synthetischer Referenzfall.',quantity:2,unit:'Std.',unitPrice:185.5678,taxRate:19}]});assert.equal(created.status,201);
    const invoice=await db.invoice.findUniqueOrThrow({where:{id:created.body.data.id},include:{items:true}});const financialBefore=JSON.stringify(invoice);const path=`/api/invoices/${invoice.id}/e-invoice-details`;
    const user=await actor('USER','company-a'),foreign=await actor('MANAGER','company-b');
    if (overviewRun) {
      stage = 'invoice-overview-presence';
      await page.goto(`${rendererOrigin}/#/invoices`);
      await page.getByRole('tab', { name: 'Rechnungen', exact: true }).click();
      const openCheck = async () => {
        await page.getByRole('button', { name: `Weitere Aktionen für Rechnung ${invoice.number}`, exact: true }).click();
        await page.getByRole('menuitem', { name: 'E-Rechnung: Daten prüfen', exact: true }).click();
      };
      const { rehearseInvoicePresence } = await import('./rehearse-invoice-presence');
      await rehearseInvoicePresence({db,page,expect,invoice,financialBefore,user,foreign,base,managerToken,provider,
        publicAuth,users,rendererOrigin,directory,openCheck,checks,desktopMode,overviewRun});
      return;
    }
    const initial=await request(path);assert.equal(initial.status,200);assert.deepEqual([initial.body.data.version,initial.body.data.details,initial.body.data.savedIban],[0,null,iban]);
    const details={schemaVersion:1,service:{kind:'date',date:'2026-10-20'},buyerReference:'EXPLICIT-BUYER-REF',payment:{meansCode:'58',iban}};
    const input={details,expectedVersion:0,idempotencyKey:randomUUID(),confirmation:'SAVE_INVOICE_EINVOICE_DETAILS'};
    assert.equal((await request(path,'GET',undefined,user)).status,403);assert.equal((await request(path,'GET',undefined,foreign)).status,404);
    assert.equal((await request(path,'POST',input,user)).status,403);assert.equal((await request(path,'POST',input,foreign)).status,404);
    for(const patch of [{details:{...details,service:{kind:'date',date:'2026-02-30'}}},{details:{...details,buyerReference:''}},{details:{...details,payment:{meansCode:'59',iban}}},{organizationId:'company-b'}])assert.equal((await request(path,'POST',{...input,...patch})).status,400);
    assert.equal((await request(path,'POST',{...input,details:{...details,payment:{meansCode:'58',iban:otherIban}}})).status,409);
    assert.equal(await db.invoiceEInvoiceDetails.count({where:{invoiceId:invoice.id}}),0);checks.push('role-tenant-input-and-frozen-account-guards');
    stage='concurrent-versioned-save';
    const race=await Promise.all([request(path,'POST',input),request(path,'POST',input)]);assert.deepEqual(race.map(row=>row.status).sort(),[200,201]);assert(race.every(row=>row.body.data.version===1));assert.equal(await db.invoiceEInvoiceDetails.count({where:{invoiceId:invoice.id}}),1);
    assert.equal((await request(path,'POST',{...input,details:{...details,buyerReference:'DIFFERENT'}})).status,409);
    assert.equal((await request(path,'POST',{...input,idempotencyKey:randomUUID()})).status,409);
    const second={...input,expectedVersion:1,idempotencyKey:randomUUID(),details:{...details,service:{kind:'period',from:'2026-10-01',to:'2026-10-20'},buyerReference:'REF-V2'}};
    assert.equal((await request(path,'POST',second)).status,201);const old=await db.invoiceEInvoiceDetails.findFirstOrThrow({where:{invoiceId:invoice.id,version:1}});assert.deepEqual(old.details,details);
    await assert.rejects(db.$executeRawUnsafe('UPDATE "InvoiceEInvoiceDetails" SET "detailsHash"=$1 WHERE "id"=$2','0'.repeat(64),old.id),/immutable/);
    await assert.rejects(db.$executeRawUnsafe('DELETE FROM "InvoiceEInvoiceDetails" WHERE "id"=$1',old.id),/immutable/);
    await assert.rejects(db.invoiceEInvoiceDetails.create({data:{...old,id:randomUUID(),organizationId:'company-b',idempotencyKey:randomUUID(),version:3}}));
    assert.equal(JSON.stringify(await db.invoice.findUniqueOrThrow({where:{id:invoice.id},include:{items:true}})),financialBefore);checks.push('idempotent-race-stale-version-immutable-history-and-unchanged-finances');
    await db.organization.update({where:{id:'company-a'},data:{iban:otherIban}});assert.equal((await request(path)).body.data.savedIban,iban);checks.push('saved-iban-is-independent-of-live-company-profile');
    const preflightPath=`/api/invoices/${invoice.id}/e-invoice-preflight`;const preflight=await request(preflightPath);assert.equal(preflight.status,200);
    for(const code of ['service_date','buyer_reference','payment_method','saved_calculation'])assert.equal(preflight.body.data.checks.find((row:any)=>row.code===code)?.state,'present');
    assert.equal(preflight.body.data.exportAvailable,false);assert.equal(preflight.body.data.validation,'NOT_RUN');
    const orderInvoice=await db.invoice.findFirstOrThrow({where:{projectId:fixture.projectId}});const orderPreflight=await request(`/api/invoices/${orderInvoice.id}/e-invoice-preflight`);
    for(const code of ['service_date','buyer_reference','payment_method'])assert.equal(orderPreflight.body.data.checks.find((row:any)=>row.code===code)?.state,'missing');
    assert.equal(orderInvoice.calculationSnapshot,null);const linkedOrder=await db.customerOrderConfirmation.findFirstOrThrow({where:{invoiceId:orderInvoice.id}});assert(linkedOrder.snapshot.documentAdjustment);
    assert.equal(orderPreflight.body.data.checks.find((row:any)=>row.code==='saved_calculation')?.state,'present');checks.push('preflight-recognizes-verified-AB-adjustments-but-preserves-missing-explicit-details');
    if(electronicMode){
      for(const code of ['electronic_addresses','seller_contact'])assert.equal(preflight.body.data.checks.find((row:any)=>row.code===code)?.state,'missing');
      for(const group of [{...electronic,buyerEndpoint:{scheme:'0204',value:'12345'}},{...electronic,sellerEndpoint:{scheme:'EM',value:'invalid'}},{...electronic,sellerContact:{...electronic.sellerContact,phone:''}},{...electronic,sellerContact:{...electronic.sellerContact,email:'wrong'}}])assert.equal((await request(path,'POST',{...second,expectedVersion:2,idempotencyKey:randomUUID(),details:{...second.details,schemaVersion:2,electronic:group}})).status,400);
      assert.equal(await db.invoiceEInvoiceDetails.count({where:{invoiceId:invoice.id}}),2);checks.push('V1-keeps-contact-gaps-and-invalid-V2-facts-never-create-a-revision');
    }

    stage='real-ui-read-and-unknown-write';await page.getByRole('dialog').getByRole('button',{name:'Schließen',exact:true}).click();await page.goto(`${rendererOrigin}/#/invoices`);await page.reload();await page.getByRole('tab',{name:'Rechnungen',exact:true}).click();
    const openCheck=async()=>{await page.getByRole('button',{name:`Weitere Aktionen für Rechnung ${invoice.number}`,exact:true}).click();await page.getByRole('menuitem',{name:'E-Rechnung: Daten prüfen',exact:true}).click();};
    await openCheck();let parent=page.getByRole('dialog',{name:`E-Rechnung prüfen · ${invoice.number}`,exact:true});await parent.getByRole('button',{name:'Grunddaten ergänzen',exact:true}).click();
    let editor=page.getByRole('dialog',{name:`E-Rechnung-Grunddaten · ${invoice.number}`,exact:true});await expect(editor.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true})).toHaveValue('REF-V2');await expect(editor.getByLabel('Leistung von',{exact:true})).toHaveValue('2026-10-01');
    await editor.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true}).fill('UI-REF-V3');await editor.getByLabel('Zahlungsart',{exact:true}).selectOption('10');
    if(electronicMode){
      await editor.getByRole('checkbox',{name:'Elektronische Rechnungsadressen und Kontaktstelle ergänzen',exact:true}).check();
      for(const [label,value] of contactInputs){await expect(editor.getByLabel(label,{exact:true})).toHaveValue('');await editor.getByLabel(label,{exact:true}).fill(value);}
      await editor.getByRole('checkbox',{name:'Alle Leistungs-, Referenz-, Zahlungs- und Kontaktdaten für diesen Beleg geprüft.',exact:true}).check();
    }else await editor.getByRole('checkbox',{name:'Leistungsangaben, Käuferreferenz und Zahlungsart für diesen Beleg geprüft.',exact:true}).check();
    let posts=0;const match=(url:URL)=>url.pathname===new URL('http://lab'+path).pathname;
    const lose=async(route:any)=>{if(route.request().method()!=='POST')return route.continue();posts++;const reply=await route.fetch({maxRetries:0});assert.equal(reply.status(),201);await route.abort('failed');};
    await page.route(match,lose);try{await editor.getByRole('button',{name:'Grunddaten speichern',exact:true}).click();await expect(editor.getByRole('button',{name:'Gespeicherten Stand prüfen',exact:true})).toBeVisible();assert.equal(posts,1);}finally{await page.unroute(match,lose);}
    await expect(editor.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true})).toBeDisabled();await expect(editor.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true})).toHaveValue('UI-REF-V3');
    if(electronicMode)for(const [label,value] of contactInputs){await expect(editor.getByLabel(label,{exact:true})).toHaveValue(value);await expect(editor.getByLabel(label,{exact:true})).toBeDisabled();}
    const failRead=async(route:any)=>{if(route.request().method()!=='GET')return route.continue();await route.abort('failed');};await page.route(match,failRead);
    try{await editor.getByRole('button',{name:'Gespeicherten Stand prüfen',exact:true}).click();await expect(editor.getByRole('alert')).toContainText('Bearbeitung bleibt gesperrt');await capture('unconfirmed.png');}finally{await page.unroute(match,failRead);}
    await editor.getByRole('button',{name:'Gespeicherten Stand prüfen',exact:true}).click();await expect(editor.getByText('Gespeicherte Version 3',{exact:true})).toBeVisible();await expect(editor.getByRole('button',{name:'Grunddaten speichern',exact:true})).toBeDisabled();
    assert.equal(await db.invoiceEInvoiceDetails.count({where:{invoiceId:invoice.id}}),3);await capture('recovered.png');checks.push('real-ui-retains-unknown-write-and-recovers-after-failed-read-without-another-post');
    if(electronicMode){
      for(const [label,value] of contactInputs)await expect(editor.getByLabel(label,{exact:true})).toHaveValue(value);
      await expect(editor.getByRole('checkbox',{name:'Elektronische Rechnungsadressen und Kontaktstelle ergänzen',exact:true})).toBeDisabled();
      const current=(await request(path)).body.data;assert.equal(current.details.schemaVersion,2);assert.deepEqual(current.details.electronic,electronic);
      const downgrade=await request(path,'POST',{...second,expectedVersion:3,idempotencyKey:randomUUID()});assert.equal(downgrade.status,409);assert.equal(downgrade.body.error,'invoice_einvoice_details_downgrade');
      const oldReplay=await request(path,'POST',input);assert.equal(oldReplay.status,200);assert.equal(oldReplay.body.data.version,3);assert.equal(oldReplay.body.data.details.schemaVersion,2);
      assert.equal(await db.invoiceEInvoiceDetails.count({where:{invoiceId:invoice.id}}),3);assert.deepEqual((await db.invoiceEInvoiceDetails.findFirstOrThrow({where:{invoiceId:invoice.id,version:1}})).details,details);
      const explicit=await request(preflightPath);for(const code of ['electronic_addresses','seller_contact'])assert.equal(explicit.body.data.checks.find((row:any)=>row.code===code)?.state,'present');assert.equal(explicit.body.data.exportAvailable,false);assert.equal(explicit.body.data.validation,'NOT_RUN');
      await editor.getByLabel('Name oder Abteilung',{exact:true}).scrollIntoViewIfNeeded();await capture('contact-fields.png');
      if(!desktopMode){const viewport=page.viewportSize();await page.setViewportSize({width:390,height:844});await expect(editor).toBeVisible();const box=await editor.boundingBox();assert(box&&box.x>=0&&box.x+box.width<=391);assert(await editor.evaluate((element:HTMLElement)=>element.scrollWidth<=element.clientWidth+1));await capture('contact-fields-narrow.png');await page.setViewportSize(viewport);}
      checks.push('explicit-V2-survives-readback-rejects-downgrade-and-old-replay-keeps-latest-facts');
    }
    await editor.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true}).fill('UNSAVED');page.once('dialog',(dialog:any)=>dialog.dismiss());await editor.getByRole('button',{name:'Zur Vorprüfung',exact:true}).click();await expect(editor.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true})).toHaveValue('UNSAVED');
    await editor.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true}).fill('UI-REF-V3');await editor.getByRole('button',{name:'Zur Vorprüfung',exact:true}).click();
    parent=page.getByRole('dialog',{name:`E-Rechnung prüfen · ${invoice.number}`,exact:true});await expect(parent.getByText('Leistungsdatum bzw. Leistungszeitraum ist ausdrücklich in einer gespeicherten Grunddaten-Version erfasst.',{exact:true})).toBeVisible();await expect(parent.getByRole('button',{name:/XML herunterladen/})).toHaveCount(0);await parent.getByRole('button',{name:'Schließen',exact:true}).click();
    await page.reload();await page.getByRole('tab',{name:'Rechnungen',exact:true}).click();await openCheck();await page.getByRole('dialog').getByRole('button',{name:'Grunddaten ergänzen',exact:true}).click();editor=page.getByRole('dialog',{name:`E-Rechnung-Grunddaten · ${invoice.number}`,exact:true});await expect(editor.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true})).toHaveValue('UI-REF-V3');await editor.getByRole('button',{name:'Zur Vorprüfung',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Schließen',exact:true}).click();checks.push('dirty-close-and-reload-preserve-correct-version-and-preflight-remains-non-exportable');

    if(presenceMode){
      stage='two-employee-presence';const {rehearseInvoicePresence}=await import('./rehearse-invoice-presence');
      await rehearseInvoicePresence({db,page,expect,invoice,financialBefore,request,user,foreign,base,managerToken,provider,publicAuth,users,rendererOrigin,directory,openCheck,checks,desktopMode,fieldsMode});
    }
    if(pdfMode){
      stage='actual-ui-pdf-downloads';
      for(const bearer of [user,foreign])assert.equal((await request(`/api/invoices/${invoice.id}/pdf?orientation=portrait&paper=digital`,'GET',undefined,bearer)).status,bearer===user?403:404);
      const article=page.getByRole('article',{name:`Rechnung ${invoice.number}`,exact:true});
      for(const orientation of ['portrait','landscape'])for(const paper of ['digital','letterhead']){
        await article.getByRole('button',{name:`Weitere Aktionen für Rechnung ${invoice.number}`,exact:true}).click();await page.getByRole('menuitemradio',{name:orientation==='portrait'?'A4 Hochformat':'A4 Querformat',exact:true}).click();
        const checkbox=article.getByRole('checkbox',{name:`Mit Briefpapier für Rechnung ${invoice.number}`,exact:true});if(paper==='digital')await checkbox.check();else await checkbox.uncheck();
        const filename=`${invoice.number}-${orientation}-${paper}.pdf`,savedPath=resolve(directory,filename);
        if(desktop){
          await desktop.evaluate(({BrowserWindow}:any,target:string)=>{const session=BrowserWindow.getAllWindows().find((window:any)=>!window.isDestroyed()).webContents.session;(globalThis as any).__invoiceDetailPdfDownload={state:'waiting'};session.once('will-download',(_event:any,item:any)=>{item.setSavePath(target);item.once('done',(_done:any,state:string)=>{(globalThis as any).__invoiceDetailPdfDownload={state,filename:item.getFilename()};});});},savedPath);
          await article.getByRole('button',{name:'Gespeicherten Beleg als PDF laden',exact:true}).click();await expect.poll(async()=>(await desktop.evaluate(()=>(globalThis as any).__invoiceDetailPdfDownload)).state,{timeout:30000}).toBe('completed');
          assert.equal((await desktop.evaluate(()=>(globalThis as any).__invoiceDetailPdfDownload)).filename,filename);
        }else{const downloading=page.waitForEvent('download');await article.getByRole('button',{name:'Gespeicherten Beleg als PDF laden',exact:true}).click();const download=await downloading;assert.equal(download.suggestedFilename(),filename);assert.equal(await download.failure(),null);await download.saveAs(savedPath);}
        const text=checkPdf(await readFile(savedPath),'UI-REF-V3');await writeFile(savedPath+'.txt',text);pdfs.push(filename);
      }
      checks.push('four-actual-UI-PDF-downloads-print-the-saved-V2-facts-in-both-orientations-and-paper-modes');
    }
    if(xmlMode){
      stage='real-XML-draft-preview';const previewPath=`/api/invoices/${invoice.id}/xml-preview`,checkPath=`/api/invoices/${invoice.id}/xml-preview-check`;
      const prepared=await request(previewPath);assert.equal(prepared.status,200);assert.equal(prepared.body.data.ready,true);const input={expectedFingerprint:prepared.body.data.fingerprint,confirmation:'CHECK_INVOICE_XML_DRAFT'};
      assert.equal((await request(previewPath,'GET',undefined,user)).status,403);assert.equal((await request(previewPath,'GET',undefined,foreign)).status,404);assert.equal((await request(checkPath,'POST',input,user)).status,403);assert.equal((await request(checkPath,'POST',input,foreign)).status,404);
      assert.equal((await request(checkPath,'POST',{...input,xml:'<Invoice/>'})).status,400);assert.equal((await request(checkPath,'POST',{...input,expectedFingerprint:'0'.repeat(64)})).status,409);
      await openCheck();let xmlParent=page.getByRole('dialog',{name:`E-Rechnung prüfen · ${invoice.number}`,exact:true});const panel=xmlParent.getByRole('region',{name:'XML-Entwurfsprüfung',exact:true});await expect(panel.getByRole('button',{name:'XML-Entwurf extern prüfen',exact:true})).toBeEnabled();
      // KoSIT has a 60-second server bound and the client has a 75-second bound.
      // Await that actual API contract, rather than Playwright's 15-second UI default.
      const validating=page.waitForResponse((reply:any)=>new URL(reply.url()).pathname===checkPath&&reply.request().method()==='POST',{timeout:75000});await panel.getByRole('button',{name:'XML-Entwurf extern prüfen',exact:true}).click();const checked=await validating;assert.equal(checked.status(),200);const result=(await checked.json()).data;assert.equal(result.accepted,true);assert.equal(result.persisted,false);assert.equal(result.exportAvailable,false);assert.equal(result.detailsVersion,3);assert.equal(result.policy.validatorConfigurationRelease,'2026-08-31');
      await expect(panel.getByText('XML-Entwurf von KoSIT akzeptiert',{exact:true})).toBeVisible();await capture('xml-accepted.png');await writeFile(resolve(directory,'xml-accepted.json'),JSON.stringify(result,null,2)+'\n');
      assert.equal(await db.invoiceEInvoiceDetails.count({where:{invoiceId:invoice.id}}),3);assert.equal(JSON.stringify(await db.invoice.findUniqueOrThrow({where:{id:invoice.id},include:{items:true}})),financialBefore);
      await xmlParent.getByRole('button',{name:'Schließen',exact:true}).click();await openCheck();xmlParent=page.getByRole('dialog',{name:`E-Rechnung prüfen · ${invoice.number}`,exact:true});await expect(xmlParent.getByText('XML-Entwurf von KoSIT akzeptiert',{exact:true})).toHaveCount(0);checks.push('real-KoSIT-draft-preview-is-explicit-read-only-role-scoped-and-not-persisted');
      await expect.poll(async()=>(await readdir(validatorWork)).length).toBe(0);const nextPanel=xmlParent.getByRole('region',{name:'XML-Entwurfsprüfung',exact:true});await expect(nextPanel.getByRole('button',{name:'XML-Entwurf extern prüfen',exact:true})).toBeEnabled();
      const pending=page.waitForResponse((reply:any)=>new URL(reply.url()).pathname===checkPath&&reply.request().method()==='POST',{timeout:75000});await nextPanel.getByRole('button',{name:'XML-Entwurf extern prüfen',exact:true}).click();await expect.poll(async()=>(await readdir(validatorWork)).filter(name=>name.startsWith('validation-')).length,{timeout:15000}).toBeGreaterThan(0);
      const latestData=(await request(path)).body.data;const changed=await request(path,'POST',{details:{...latestData.details,buyerReference:'CHANGED-DURING-XML-CHECK'},expectedVersion:3,idempotencyKey:randomUUID(),confirmation:'SAVE_INVOICE_EINVOICE_DETAILS'});assert.equal(changed.status,201);assert.equal((await pending).status(),409);await expect(nextPanel.getByRole('alert')).toContainText('Belegstand hat sich geändert');await expect(nextPanel.getByRole('button',{name:'XML-Entwurf extern prüfen',exact:true})).toBeDisabled();await expect(nextPanel.getByText('XML-Entwurf von KoSIT akzeptiert',{exact:true})).toHaveCount(0);await capture('xml-stale-rejected.png');await xmlParent.getByRole('button',{name:'Schließen',exact:true}).click();await expect.poll(async()=>(await readdir(validatorWork)).length).toBe(0);checks.push('source-changed-after-real-validator-start-discards-stale-diagnostic-without-final-export');
    }
    if(xmlArtifactMode){stage='durable-XML-checkpoint';await rehearseXmlArtifacts({db,page,expect,invoice,financialBefore,openCheck,path,request,user,foreign,base,managerToken,directory,validatorWork,checks,desktopMode,desktop,cancellationRun});}
    if(xmlMode){
      stage='reverse-charge-XML-draft';
      const taxInput={projectId:order.projectId,customerId:'chain-customer-company-a',issueDate:today(),dueDate:today(),taxTreatment:'REVERSE_CHARGE_13B',taxEvidence:'LAB: ausdruecklicher synthetischer Bauleistungsnachweis',reverseChargeConfirmation:'CONFIRM_REVERSE_CHARGE_13B',items:[{title:'Bauleistung Labor',description:'Synthetischer §-13b-Referenzfall.',quantity:2,unit:'Std.',unitPrice:185.5678,taxRate:0}]};
      const invoicesBefore=await db.invoice.count();
      for(const patch of [{reverseChargeConfirmation:undefined},{taxEvidence:undefined}])assert.equal((await request('/api/invoices','POST',{...taxInput,idempotencyKey:randomUUID(),...patch})).status,400);
      assert.equal(await db.invoice.count(),invoicesBefore);
      const createTaxDraft=async(patch:any={})=>{
        const reply=await request('/api/invoices','POST',{...taxInput,idempotencyKey:randomUUID(),...patch});assert.equal(reply.status,201);
        const record=await db.invoice.findUniqueOrThrow({where:{id:reply.body.data.id},include:{items:true}});
        const facts={schemaVersion:2,service:{kind:'date',date:'2026-10-20'},buyerReference:'LAB-13B-EXPLICIT',payment:{meansCode:'10',iban:null},electronic};
        assert.equal((await request(`/api/invoices/${record.id}/e-invoice-details`,'POST',{details:facts,expectedVersion:0,idempotencyKey:randomUUID(),confirmation:'SAVE_INVOICE_EINVOICE_DETAILS'})).status,201);
        return record;
      };
      // Identity is frozen at creation. Updating live master data must not repair
      // an older invoice that has no explicit buyer VAT identifier.
      const partnerWhere={organizationId_id:{organizationId:'company-a',id:'chain-customer-company-a'}};
      await db.businessPartner.update({where:partnerWhere,data:{vatId:null}});
      const missingBuyer=await createTaxDraft();
      await db.businessPartner.update({where:partnerWhere,data:{vatId:'DE987654321'}});
      const zero=await createTaxDraft({taxTreatment:'STANDARD',taxNote:'Nur Labor: 0 %, steuerfrei, § 13b, Reverse Charge sind keine eindeutige Steuerkategorie.'});
      const reverse=await createTaxDraft();
      reverseReleaseId=reverse.id;
      assert.equal((reverse.customerSnapshot as any).vatId,'DE987654321');
      assert.equal(reverse.taxNote,'Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)');assert(reverse.taxConfirmedBy&&reverse.taxConfirmedAt&&reverse.taxEvidence);
      assert.deepEqual([reverse.subtotalAmount,reverse.taxAmount,reverse.totalAmount].map((value:any)=>value.toFixed(2)),['371.14','0.00','371.14']);
      await db.businessPartner.update({where:partnerWhere,data:{vatId:'DE111111111'}});
      for(const [record,code]of [[missingBuyer,'reverse_charge_buyer_identifier'],[zero,'tax_scope']] as const){
        const prepared=await request(`/api/invoices/${record.id}/xml-preview`);assert.equal(prepared.status,200);assert.equal(prepared.body.data.ready,false);assert.equal(prepared.body.data.fingerprint,null);assert(prepared.body.data.issues.some((issue:any)=>issue.code===code));
        assert.equal((await request(`/api/invoices/${record.id}/xml-preview-check`,'POST',{expectedFingerprint:'0'.repeat(64),confirmation:'CHECK_INVOICE_XML_DRAFT'})).status,409);
      }
      checks.push('reverse-charge-creation-requires-evidence-and-confirmation-frozen-missing-buyer-and-ordinary-zero-stay-blocked');
      const reverseBefore=JSON.stringify(reverse),reverseCheckPath=`/api/invoices/${reverse.id}/xml-preview-check`;
      const openReverse=async()=>{
        await page.getByRole('button',{name:`Weitere Aktionen für Rechnung ${reverse.number}`,exact:true}).click();
        await page.getByRole('menuitem',{name:'E-Rechnung: Daten prüfen',exact:true}).click();
        return page.getByRole('dialog',{name:`E-Rechnung prüfen · ${reverse.number}`,exact:true});
      };
      await page.reload();await page.getByRole('tab',{name:'Rechnungen',exact:true}).click();
      let reverseDialog=await openReverse();let reversePanel=reverseDialog.getByRole('region',{name:'XML-Entwurfsprüfung',exact:true});
      await expect(reversePanel.getByRole('button',{name:'XML-Entwurf extern prüfen',exact:true})).toBeEnabled();
      const validating=page.waitForResponse((reply:any)=>new URL(reply.url()).pathname===reverseCheckPath&&reply.request().method()==='POST',{timeout:75000});
      await reversePanel.getByRole('button',{name:'XML-Entwurf extern prüfen',exact:true}).click();const checked=await validating;assert.equal(checked.status(),200);
      const result=(await checked.json()).data;assert.equal(result.accepted,true);assert.equal(result.errors,0);assert.equal(result.detailsVersion,1);assert.equal(result.persisted,false);assert.equal(result.exportAvailable,false);
      await expect(reversePanel.getByText('XML-Entwurf von KoSIT akzeptiert',{exact:true})).toBeVisible();await capture('reverse-accepted.png');await writeFile(resolve(directory,'reverse-accepted.json'),JSON.stringify(result,null,2)+'\n');
      assert.equal(JSON.stringify(await db.invoice.findUniqueOrThrow({where:{id:reverse.id},include:{items:true}})),reverseBefore);assert.equal(await db.invoiceEInvoiceDetails.count({where:{invoiceId:reverse.id}}),1);
      checks.push('real-KoSIT-reverse-charge-draft-uses-frozen-buyer-identity-and-keeps-finances-unchanged');
      await reverseDialog.getByRole('button',{name:'Schließen',exact:true}).click();await expect.poll(async()=>(await readdir(validatorWork)).length).toBe(0);
      reverseDialog=await openReverse();reversePanel=reverseDialog.getByRole('region',{name:'XML-Entwurfsprüfung',exact:true});await expect(reversePanel.getByRole('button',{name:'XML-Entwurf extern prüfen',exact:true})).toBeEnabled();
      const pending=page.waitForResponse((reply:any)=>new URL(reply.url()).pathname===reverseCheckPath&&reply.request().method()==='POST',{timeout:75000});void pending.catch(()=>undefined);
      await reversePanel.getByRole('button',{name:'XML-Entwurf extern prüfen',exact:true}).click();await expect.poll(async()=>(await readdir(validatorWork)).filter(name=>name.startsWith('validation-')).length,{timeout:15000}).toBeGreaterThan(0);
      // The existing V1 database guard already makes the confirmed tax basis
      // immutable. Keep that guard and change only an allowed details revision.
      await assert.rejects(db.invoice.update({where:{id:reverse.id},data:{taxEvidence:'LAB: unzulaessige Nachweisaenderung'}}),/invoice_calculation_immutable/);
      const changedFacts=(await request(`/api/invoices/${reverse.id}/e-invoice-details`)).body.data;
      assert.equal((await request(`/api/invoices/${reverse.id}/e-invoice-details`,'POST',{details:{...changedFacts.details,buyerReference:'LAB-13B-CHANGED-DURING-CHECK'},expectedVersion:1,idempotencyKey:randomUUID(),confirmation:'SAVE_INVOICE_EINVOICE_DETAILS'})).status,201);
      assert.equal((await pending).status(),409);await expect(reversePanel.getByRole('alert')).toContainText('Belegstand hat sich geändert');await expect(reversePanel.getByRole('button',{name:'XML-Entwurf extern prüfen',exact:true})).toBeDisabled();await expect(reversePanel.getByText('XML-Entwurf von KoSIT akzeptiert',{exact:true})).toHaveCount(0);
      const changed=await db.invoice.findUniqueOrThrow({where:{id:reverse.id},include:{items:true}});assert.equal(JSON.stringify(changed),reverseBefore);assert.equal(await db.invoiceEInvoiceDetails.count({where:{invoiceId:reverse.id}}),2);
      await capture('reverse-stale-rejected.png');await reverseDialog.getByRole('button',{name:'Schließen',exact:true}).click();await expect.poll(async()=>(await readdir(validatorWork)).length).toBe(0);
      checks.push('reverse-charge-confirmation-is-immutable-and-allowed-source-revision-change-discards-running-diagnostic');
    }
    if(orderXmlMode){
      const endpoint='/api/invoices/customer-order-confirmations';
      const rows:any[]=[{name:'standard',kind:'standard',adjustment:null,expected:['414.35','78.73','493.08']},{name:'reverse',kind:'reverse',adjustment:null,expected:['414.35','0.00','414.35']},{name:'half-cent',kind:'half-cent',adjustment:null,expected:['0.06','0.01','0.07']}];
      if(adjustmentXmlMode){const {ORDER_ADJUSTMENT_XML_CASES}=await import('./rehearse-invoice-xml-preview');rows.push(...ORDER_ADJUSTMENT_XML_CASES.filter(row=>['fixed-discount','percentage-surcharge','reverse-discount','rounded-zero-discount'].includes(row.name)).map(row=>({...row,expected:row.expected.slice(2)})));}
      if(xmlArtifactMode)rows.push({name:'large-rounding',kind:'large-rounding',adjustment:null,expected:['9.00','1.71','10.71']});
      for(const row of rows){
        const kind=row.name;stage=`order-XML-${kind}`;const small=['half-cent','large-rounding'].includes(row.kind),reverse=row.kind==='reverse';
        const positions=small?Array.from({length:row.kind==='large-rounding'?300:2},(_,index)=>({title:`Centposition ${index+1}`,description:`Synthetische Rundungsposition ${index+1}.`,quantity:1,unit:'Stk.',unitPrice:0.03})):[{title:'Baugruppe 1',description:'Werkstattfertigung nach Zeichnung.',quantity:2,unit:'Stk.',unitPrice:185.5678},{title:'Baugruppe 2',description:'Montage und Nacharbeit.',quantity:3.5,unit:'Std.',unitPrice:12.3456}];
        const expected=row.expected;
        const order=await fixture.createQuoteProject(`XML AB Labor ${kind}`,{documentAdjustment:row.adjustment,positions},expected[0]);
        const created=await request(endpoint,'POST',{quoteId:order.quote.id,expectedQuoteUpdatedAt:order.quote.updatedAt,issueDate:today(),deliveryDate:null,projectId:null,paymentTerms:'14 Tage netto',deliveryTerms:'',customerOrderNumber:`XML-AB-${kind}`,customerReference:'Labor Bauleitung',taxTreatment:reverse?'REVERSE_CHARGE_13B':'STANDARD',taxRate:reverse?0:19,taxNote:null,idempotencyKey:randomUUID(),confirmation:'CREATE_CUSTOMER_ORDER_CONFIRMATION'});assert.equal(created.status,201);
        assert.equal((await request(`${endpoint}/${created.body.data.id}/confirm`,'POST',{expectedVersion:1,confirmation:'CONFIRM_CUSTOMER_ORDER_CONFIRMATION'})).status,200);
        const billed=await request(`${endpoint}/${created.body.data.id}/create-invoice`,'POST',{expectedVersion:2,projectId:order.projectId,issueDate:today(),dueDate:today(),taxTreatment:reverse?'REVERSE_CHARGE_13B':'STANDARD',...(reverse?{taxEvidence:'LAB: bestaetigte Bauleistung aus AB',reverseChargeConfirmation:'CONFIRM_REVERSE_CHARGE_13B'}:{}),confirmation:'CREATE_FULL_ORDER_INVOICE'});assert.equal(billed.status,201);
        const invoice=await db.invoice.findUniqueOrThrow({where:{id:billed.body.data.invoice.id},include:{items:true}}),before=JSON.stringify(invoice);
        assert.equal(invoice.calculationSnapshot,null);assert.deepEqual([invoice.subtotalAmount,invoice.taxAmount,invoice.totalAmount].map((value:any)=>value.toFixed(2)),expected);
        const sourceBefore=JSON.stringify(await db.customerOrderConfirmation.findUniqueOrThrow({where:{id:created.body.data.id}}));
        const facts={schemaVersion:2,service:{kind:'date',date:'2026-10-20'},buyerReference:`EXPLICIT-AB-${kind}`,payment:{meansCode:'10',iban:null},electronic};
        assert.equal((await request(`/api/invoices/${invoice.id}/e-invoice-details`,'POST',{details:facts,expectedVersion:0,idempotencyKey:randomUUID(),confirmation:'SAVE_INVOICE_EINVOICE_DETAILS'})).status,201);
        const inventory=await request(`/api/invoices/${invoice.id}/e-invoice-preflight`);assert.equal(inventory.status,200);const check=inventory.body.data.checks.find((row:any)=>row.code==='saved_calculation');assert.equal(check.state,'present');assert(check.message.includes('Auftragsbestätigung'));
        await page.reload();await page.getByRole('tab',{name:'Rechnungen',exact:true}).click();await page.getByRole('button',{name:`Weitere Aktionen für Rechnung ${invoice.number}`,exact:true}).click();await page.getByRole('menuitem',{name:'E-Rechnung: Daten prüfen',exact:true}).click();
        const dialog=page.getByRole('dialog',{name:`E-Rechnung prüfen · ${invoice.number}`,exact:true}),panel=dialog.getByRole('region',{name:'XML-Entwurfsprüfung',exact:true});await expect(panel.getByRole('button',{name:'XML-Entwurf extern prüfen',exact:true})).toBeEnabled();
        const pending=page.waitForResponse((reply:any)=>new URL(reply.url()).pathname===`/api/invoices/${invoice.id}/xml-preview-check`&&reply.request().method()==='POST',{timeout:75000});void pending.catch(()=>undefined);
        await panel.getByRole('button',{name:'XML-Entwurf extern prüfen',exact:true}).click();const validated=await pending;assert.equal(validated.status(),200);const receipt=(await validated.json()).data;
        assert.equal(receipt.accepted,true);assert.equal(receipt.persisted,false);assert.equal(receipt.exportAvailable,false);assert.equal(receipt.errors,0);
        await expect(panel.getByText('XML-Entwurf von KoSIT akzeptiert',{exact:true})).toBeVisible();await capture(`order-${kind}-accepted.png`);await writeFile(resolve(directory,`order-${kind}-accepted.json`),JSON.stringify(receipt,null,2)+'\n');
        assert.equal(JSON.stringify(await db.invoice.findUniqueOrThrow({where:{id:invoice.id},include:{items:true}})),before);assert.equal(JSON.stringify(await db.customerOrderConfirmation.findUniqueOrThrow({where:{id:created.body.data.id}})),sourceBefore);
        if(xmlArtifactMode&&['fixed-discount','reverse-discount'].includes(kind)){
          const archive=dialog.getByRole('region',{name:'Gespeicherte XML-Prüfkopien',exact:true});await expect(archive.getByText('Noch keine XML-Prüfkopie gespeichert.',{exact:true})).toBeVisible();await archive.getByRole('checkbox',{name:'Diesen Rechnungsstand prüfen und als XML-Prüfkopie speichern.',exact:true}).check();
          const saving=page.waitForResponse((reply:any)=>new URL(reply.url()).pathname===`/api/invoices/${invoice.id}/xml-artifacts`&&reply.request().method()==='POST',{timeout:75000});await archive.getByRole('button',{name:'Prüfen und Prüfkopie speichern',exact:true}).click();assert.equal((await saving).status(),201);await expect(archive.getByText('Prüfkopie · Stand 1',{exact:true})).toBeVisible();
          const stored=await db.invoiceXmlArtifact.findFirstOrThrow({where:{invoiceId:invoice.id}});assert.equal(stored.manifest.validation.documentSha256,receipt.documentSha256);assert(stored.document.toString().includes('<cac:AllowanceCharge>'));checks.push(`artifact-AB-${kind}-stores-exact-accepted-XML-with-original-terms`);
          assert.equal(JSON.stringify(await db.invoice.findUniqueOrThrow({where:{id:invoice.id},include:{items:true}})),before);assert.equal(JSON.stringify(await db.customerOrderConfirmation.findUniqueOrThrow({where:{id:created.body.data.id}})),sourceBefore);
        }
        orderXmlResults.push({kind,number:invoice.number,expected,accepted:true,invoiceUnchanged:true,sourceUnchanged:true,calculationSnapshotStillNull:true});checks.push(`real-AB-${kind}-XML-preserves-frozen-prices-original-tax-and-source-without-generic-backfill`);
        await dialog.getByRole('button',{name:'Schließen',exact:true}).click();await expect.poll(async()=>(await readdir(validatorWork)).length).toBe(0);
      }
      const sources=await db.customerOrderConfirmation.findMany({where:{organizationId:'company-a',invoiceId:{not:null}}});let incomplete:any;
      for(const source of sources)if(source.snapshot.documentAdjustment!=null&&await db.invoiceEInvoiceDetails.count({where:{invoiceId:source.invoiceId}})===0){incomplete=source;break;}assert(incomplete?.invoiceId);
      const unsupported=await request(`/api/invoices/${incomplete.invoiceId}/xml-preview`);assert.equal(unsupported.status,200);assert.equal(unsupported.body.data.ready,false);assert(unsupported.body.data.issues.some((issue:any)=>issue.code==='service_date'));checks.push('AB-without-explicit-XML-facts-stays-blocked-despite-adjustment-support');
    }
    stage='dispatch-freeze-race';
    // The lab mounts routers only: no SMTP worker/transport is started.
    const environment=Object.fromEntries(['INVOICE_SMTP_HOST','INVOICE_SMTP_PORT','INVOICE_SMTP_USER','INVOICE_SMTP_PASSWORD','INVOICE_SMTP_FROM'].map(key=>[key,process.env[key]]));
    let queued:any;
    try{
      Object.assign(process.env,{INVOICE_SMTP_HOST:'127.0.0.1',INVOICE_SMTP_PORT:'65530',INVOICE_SMTP_USER:'lab-only',INVOICE_SMTP_PASSWORD:'lab-only',INVOICE_SMTP_FROM:'lab@example.test'});
      const queueVersion=(await request(path)).body.data.version;
      const fourth={...second,expectedVersion:queueVersion,idempotencyKey:randomUUID(),details:{schemaVersion:electronicMode?2:1,service:second.details.service,buyerReference:'RACE-REF-V4',payment:{meansCode:'10',iban:null},...(electronicMode?{electronic}:{})}};
      const pair=await Promise.all([request(path,'POST',fourth),request(`/api/invoices/${invoice.id}/email-dispatches`,'POST',{recipient:'never-delivered@example.test',idempotencyKey:randomUUID(),confirmation:'SEND_INVOICE_EMAIL'})]);
      assert([201,409].includes(pair[0].status));assert.equal(pair[1].status,202);queued=await db.invoiceDispatch.findUniqueOrThrow({where:{id:pair[1].body.data.id}});assert.equal(queued.status,'QUEUED');assert.equal(queued.attempts,0);
    }finally{for(const [key,value]of Object.entries(environment)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
    const latest=await db.invoiceEInvoiceDetails.findFirstOrThrow({where:{invoiceId:invoice.id},orderBy:{version:'desc'}});assert.equal(queued.snapshot.eInvoiceDetails.version,latest.version);assert.equal(queued.snapshot.eInvoiceDetails.hash,latest.detailsHash);assert.deepEqual(queued.snapshot.eInvoiceDetails.details,latest.details);
    if(electronicMode){assert.equal(queued.snapshot.eInvoiceDetails.details.schemaVersion,2);assert.deepEqual(queued.snapshot.eInvoiceDetails.details.electronic,electronic);checks.push('queued-snapshot-freezes-the-complete-explicit-electronic-contact-group');}
    if(pdfMode){
      assert.equal(queued.snapshot.presentation.invoiceDetailsVersion,1);await db.organization.update({where:{id:'company-a'},data:{email:'LIVE-CHANGED@example.test',phone:'999999'}});
      const {renderInvoicePdf}=await import('../services/invoice-service/src/domain/invoiceEmail');const bytes=await renderInvoicePdf(queued.snapshot),text=checkPdf(bytes,latest.details.buyerReference);
      await writeFile(resolve(directory,'queued-snapshot.pdf'),bytes);await writeFile(resolve(directory,'queued-snapshot.pdf.txt'),text);pdfs.push('queued-snapshot.pdf');checks.push('new-queued-print-policy-renders-the-frozen-contact-and-payment-facts-without-live-company-data');
    }
    const locked=await request(path);assert.equal(locked.body.data.editable,false);assert.equal(locked.body.data.lockedReason,'dispatch_exists');assert.equal((await request(path,'POST',{...second,expectedVersion:latest.version,idempotencyKey:randomUUID()})).status,409);
    await assert.rejects(db.invoiceEInvoiceDetails.create({data:{...latest,id:randomUUID(),version:latest.version+1,idempotencyKey:randomUUID()}}),/locked/);
    assert.equal(JSON.stringify(await db.invoice.findUniqueOrThrow({where:{id:invoice.id},include:{items:true}})),financialBefore);assert.equal(await db.invoicePayment.count({where:{invoiceId:invoice.id}}),0);checks.push('dispatch-and-details-share-lock-and-queued-snapshot-freezes-latest-version');
    await openCheck();await page.getByRole('dialog').getByRole('button',{name:'Grunddaten ergänzen',exact:true}).click();editor=page.getByRole('dialog',{name:`E-Rechnung-Grunddaten · ${invoice.number}`,exact:true});await expect(editor.getByText('Für diesen Beleg existiert bereits ein Versandauftrag. Die Grunddaten bleiben gesperrt.',{exact:true})).toBeVisible();await expect(editor.getByRole('button',{name:'Grunddaten speichern',exact:true})).toHaveCount(0);await expect(editor.getByLabel('Käuferreferenz / Leitweg-ID',{exact:true})).toBeDisabled();await capture('frozen-after-queue.png');
    await editor.getByRole('button',{name:'Zur Vorprüfung',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Schließen',exact:true}).click();checks.push('real-ui-is-read-only-after-queued-dispatch');
    if(invoiceReleaseRun){
      stage='final-invoice-release';
      const standard=await request('/api/invoices','POST',{idempotencyKey:randomUUID(),projectId:order.projectId,customerId:'chain-customer-company-a',issueDate:today(),dueDate:today(),items:[{title:'Freigabelabor',description:'Synthetischer Freigabefall.',quantity:2,unit:'Std.',unitPrice:185.5678,taxRate:19}]});
      assert.equal(standard.status,201);
      assert.equal((await request(`/api/invoices/${standard.body.data.id}/e-invoice-details`,'POST',{details:latest.details,expectedVersion:0,idempotencyKey:randomUUID(),confirmation:'SAVE_INVOICE_EINVOICE_DETAILS'})).status,201);
      await rehearseFinalRelease({db,page,expect,request,base,admin:managerToken,manager:await actor('MANAGER','company-a'),
        reader:await actor('USER','company-a'),foreign:await actor('ADMIN','company-b'),standard:standard.body.data,reverseReleaseId,directory,checks,desktop,desktopMode,releaseEmailRun,cancellationRun,cancellationApprovalRun});
    }
    await writeFile(resolve(directory,'result.json'),JSON.stringify({mode:desktopMode?'packaged-electron':'chromium',provider:'real-local-supabase',responsesMocked:false,transportFailuresInjected:true,checks,financialValuesUnchanged:!process.argv.includes('--invoice-refund-allocation-booking-evidence'),...(checks.includes('refund-allocation-booking-real-atomic-rollback-concurrency-stale-history-idempotency-full-correction-disabled-flag-lost-responses-and-responsive-ui')?{invoiceTotalsAndStatusUnchanged:true,intendedCollectiveCreditChangesVerified:true}:{}),queuedSyntheticDispatches:(checks.some(check=>check.startsWith('cancellation-email-'))?4:releaseEmailRun?3:1)+(checks.includes('refund-allocation-review-real-two-paid-stornos-read-only-stale-history-role-tenant-and-ui')?2:0),externalDeliveries:0,...(releaseEmailRun?{loopbackAccepted:(checks.includes('cancellation-email-accepted')?2:1)+(checks.includes('refund-allocation-review-real-two-paid-stornos-read-only-stale-history-role-tenant-and-ui')?2:0),loopbackUncertain:checks.includes('cancellation-email-uncertain-no-resend')?2:1}:{}),xmlExportAvailable:invoiceReleaseRun,xmlDraftPreviewVerified:xmlMode,...(orderXmlMode?{orderXmlVerified:true,orderXmlResults,...(adjustmentXmlMode?{documentAdjustmentXmlVerified:true}:{})}:{}),...(xmlMode?{reverseChargeXmlVerified:true,ordinaryZeroTaxBlocked:true,taxEvidenceImmutable:true,reverseChargeSourceChangeRejected:true}:{}),source:'explicit-versioned-invoice-details',corePdfExtended:true,pdfDetailsVerified:pdfMode,pdfs,electronicFactsIncluded:electronicMode},null,2)+'\n');
    await Promise.all(['failure.json','failure.png'].map(file=>rm(resolve(directory,file),{force:true})));
    console.log(releaseEmailRun?'PASS: released invoice email over loopback SMTP, byte-identical attachments and safe handling of uncertain acceptance.':invoiceReleaseRun?'PASS: immutable customer-invoice release, original bytes and lost-response recovery; no external delivery.':'PASS: explicit E-invoice details, real SQL immutable revisions, UI lost-response recovery and dispatch freeze; no external delivery or final XML export.');
  }catch(error:any){await writeFile(resolve(directory,'failure.json'),JSON.stringify({stage,message:String(error.message).replace(/eyJ[\w.-]+/g,'[token]').slice(0,650)},null,2)+'\n');await capture('failure.png').catch(()=>undefined);console.error(`Invoice details acceptance failed at ${stage}; credentials omitted.`);throw error;}
}

async function rehearseFinalRelease({db,page,expect,request,base,admin,manager,reader,foreign,standard,reverseReleaseId,directory,checks,desktop,desktopMode,releaseEmailRun,cancellationRun,cancellationApprovalRun}:any) {
  const prior=process.env.INVOICE_RELEASE_PILOT_ENABLED;
  const endpoint=`/api/invoices/${standard.id}/release`;
  const approval=(approvalHash:string,orientation='portrait')=>({
    approvalHash,orientation,idempotencyKey:randomUUID(),confirmation:'RELEASE_CHECKED_INVOICE',
  });
  const checkpoint=async(id:string)=>{
    const preview=(await request(`/api/invoices/${id}/xml-preview`)).body.data;
    assert.equal(preview.ready,true);
    const saved=await request(`/api/invoices/${id}/xml-artifacts`,'POST',{
      expectedFingerprint:preview.fingerprint,idempotencyKey:randomUUID(),confirmation:'SAVE_INVOICE_XML_CHECKPOINT',
    });
    assert.equal(saved.status,201);
    return saved.body.data;
  };
  try{
    delete process.env.INVOICE_RELEASE_PILOT_ENABLED;
    assert.equal((await request(endpoint)).body.data.state,'UNAVAILABLE');
    assert.equal((await request(endpoint,'POST',approval('a'.repeat(64)))).status,403);
    process.env.INVOICE_RELEASE_PILOT_ENABLED='true';
    assert.equal((await request(endpoint)).body.data.state,'BLOCKED');
    assert.equal((await request(endpoint,'GET',undefined,foreign)).status,404);
    await checkpoint(standard.id);
    const original=(await request(endpoint)).body.data;
    assert.equal(original.state,'READY');
    assert.equal(original.amount,'441.66');
    assert.equal((await request(endpoint,'POST',approval(original.approvalHash),manager)).status,403);
    assert.equal((await request(endpoint,'POST',approval(original.approvalHash),foreign)).status,404);
    assert.equal((await request(endpoint,'POST',approval(original.approvalHash,'landscape'))).status,409);
    const detailsPath=`/api/invoices/${standard.id}/e-invoice-details`;
    const old=(await request(detailsPath)).body.data;
    assert.equal((await request(detailsPath,'POST',{
      details:{...old.details,buyerReference:'RELEASE-LATEST-LAB'},expectedVersion:old.version,idempotencyKey:randomUUID(),confirmation:'SAVE_INVOICE_EINVOICE_DETAILS',
    })).status,201);
    assert.equal((await request(endpoint,'POST',approval(original.approvalHash))).status,409);
    assert.equal(await db.invoiceRelease.count(),0);
    const saved=await checkpoint(standard.id);

    await page.reload();
    await page.getByRole('tab',{name:'Rechnungen',exact:true}).click();
    await page.getByRole('button',{name:`Weitere Aktionen für Rechnung ${standard.number}`,exact:true}).click();
    await page.getByRole('menuitem',{name:'E-Rechnung: Daten prüfen',exact:true}).click();
    const section=page.getByRole('region',{name:'Verbindliche Rechnungsfreigabe',exact:true});
    const consent=section.getByRole('checkbox',{name:'Ich habe Belegdaten, Beträge und Prüfhinweise fachlich geprüft.',exact:true});
    const submit=section.getByRole('button',{name:'Rechnung verbindlich freigeben',exact:true});
    await expect(submit).toBeDisabled();
    await consent.check();
    await section.getByLabel('Ausrichtung der freigegebenen PDF-Datei').selectOption('landscape');
    await expect(submit).toBeDisabled();
    await expect(consent).not.toBeChecked();
    await consent.check();
    const match=(url:URL)=>url.pathname===endpoint;
    let payload:ReturnType<typeof approval>|undefined;
    let attempts=0;
    const lose=async(route:any)=>{
      if(route.request().method()!=='POST')return route.continue();
      attempts++;
      payload=route.request().postDataJSON();
      const replies=await Promise.all([route.fetch({maxRetries:0}),request(endpoint,'POST',payload)]);
      assert.deepEqual([replies[0].status(),replies[1].status].sort(),[200,201]);
      await route.abort('failed');
    };
    await page.route(match,lose);
    try{await submit.click();await expect(section.getByRole('alert')).toContainText('Freigabe nicht bestätigt');}
    finally{await page.unroute(match,lose);}
    assert(payload);
    assert.equal(attempts,1);
    await section.getByRole('button',{name:'Freigabestand laden',exact:true}).click();
    const releasedDialog=page.getByRole('dialog',{name:`Freigegebene Rechnung · ${standard.number}`,exact:true});
    await expect(releasedDialog.getByRole('button',{name:'Freigegebene XML herunterladen'})).toBeVisible();
    assert.equal((await request(endpoint,'POST',{...payload,idempotencyKey:randomUUID()})).status,409);
    const released=(await request(endpoint)).body.data;
    assert.equal(released.state,'RELEASED');
    assert.equal(released.artifactVersion,saved.version);
    assert.equal(await db.invoiceRelease.count(),1);
    assert.equal((await db.invoice.findUniqueOrThrow({where:{id:standard.id}})).status,'RELEASED');
    assert.equal((await request(`/api/invoices/${standard.id}/status`,'PATCH',{status:'DRAFT'})).status,409);
    await assert.rejects(db.invoice.update({where:{id:standard.id},data:{status:'DRAFT'}}),/invoice_release_source_locked/);
    const item=await db.invoiceItem.findFirstOrThrow({where:{invoiceId:standard.id}});
    await assert.rejects(db.invoiceItem.update({where:{id:item.id},data:{description:'versuchte Änderung'}}),/invoice_release_source_locked|invoice_calculation_items_immutable/);
    await assert.rejects(db.invoiceRelease.delete({where:{organizationId_invoiceId:{organizationId:'company-a',invoiceId:standard.id}}}),/invoice_release_immutable/);
    for(const format of ['xml','pdf'] as const){
      const response=await fetch(`${base}${endpoint}/${format}`,{headers:{authorization:`Bearer ${manager}`}});
      assert.equal(response.status,200);
      const bytes=Buffer.from(await response.arrayBuffer());
      assert.equal(createHash('sha256').update(bytes).digest('hex'),released[`${format}Sha256`]);
      await writeFile(resolve(directory,`released-standard.${format}`),bytes);
      assert.equal((await request(`${endpoint}/${format}`,'GET',undefined,foreign)).status,404);
      if(format==='xml'){
        assert.equal(saved.validation.documentSha256,released.xmlSha256);
        assert(bytes.toString().includes('RELEASE-LATEST-LAB'));
      }else{
        assert.match(bytes.toString('latin1'),/\/MediaBox \[0 0 841\.89 595\.28\]/);
      }
    }
    if(!desktopMode){
      await page.setViewportSize({width:390,height:844});
      assert(await releasedDialog.evaluate((el:HTMLElement)=>el.scrollWidth<=el.clientWidth+1));
      await page.screenshot({path:resolve(directory,'released-narrow.png')});
      await page.setViewportSize({width:1440,height:960});
    }
    await releasedDialog.getByRole('button',{name:'Schließen',exact:true}).click();
    await expect(page.getByRole('button',{name:'Freigegebene Dateien',exact:true})).toBeVisible();
    assert(reverseReleaseId);
    await checkpoint(reverseReleaseId);
    const reversePath=`/api/invoices/${reverseReleaseId}/release`;
    const reverse=(await request(reversePath)).body.data;
    assert.equal(reverse.taxTreatment,'REVERSE_CHARGE_13B');
    assert.equal(reverse.amount,'371.14');
    assert.equal((await request(reversePath,'POST',approval(reverse.approvalHash))).status,201);
    assert.equal(await db.invoiceRelease.count(),2);
    assert.equal(await db.invoiceDispatch.count({where:{invoiceId:{in:[standard.id,reverseReleaseId]}}}),0);
    checks.push('invoice-release-pilot-role-tenant-stale-orientation-race-lost-response-frozen-download-and-reverse-charge');
    if(releaseEmailRun)await rehearseReleasedEmail({db,page,expect,request,standard,reverseReleaseId,manager,reader,foreign,directory,checks,desktopMode});
    if(cancellationRun)await rehearseCancellationDraft({db,page,expect,request,base,standard,reverseReleaseId,manager,reader,foreign,directory,checks,desktop,desktopMode,cancellationApprovalRun});
  }finally{
    if(prior===undefined)delete process.env.INVOICE_RELEASE_PILOT_ENABLED;
    else process.env.INVOICE_RELEASE_PILOT_ENABLED=prior;
  }
}

async function rehearseCancellationDraft({db,page,expect,request,base,standard,reverseReleaseId,manager,reader,foreign,directory,checks,desktop,desktopMode,cancellationApprovalRun}:any){
  const endpoint=`/api/invoices/${standard.id}/cancellation-draft`;
  const reason='Rechnung wurde irrtümlich doppelt angekündigt.';
  const input={reason,confirmation:'CREATE_FULL_CANCELLATION_DRAFT'};
  const prior=process.env.INVOICE_CANCELLATION_PILOT_ENABLED;
  const priorApproval=process.env.INVOICE_CANCELLATION_RELEASE_PILOT_ENABLED;
  const priorBooking=process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED;
  const priorExport=process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED;
  const priorPaid=process.env.INVOICE_CANCELLATION_PAID_PILOT_ENABLED;
  const refundRun=process.argv.includes('--invoice-cancellation-refund-evidence')||process.argv.includes('--invoice-refund-bank-match-evidence')||process.argv.includes('--invoice-bank-refund-creation-evidence')||process.argv.includes('--invoice-refund-allocation-review-evidence');
  const paidRun=process.argv.includes('--invoice-cancellation-paid-evidence')||refundRun;
  const pdfRun=process.argv.includes('--invoice-cancellation-pdf-evidence')||paidRun;
  const emailRun=process.argv.includes('--invoice-cancellation-email-evidence');
  const correctedPaymentsRun=process.argv.includes('--invoice-cancellation-corrected-payments-evidence');
  const exportRun=process.argv.includes('--invoice-cancellation-export-evidence')||pdfRun||emailRun||correctedPaymentsRun;
  const bookingRun=process.argv.includes('--invoice-cancellation-booking-evidence')||exportRun;
  let original=await db.invoice.findUniqueOrThrow({where:{id:standard.id},include:{items:true}});
  let expectedPaymentEntries=0,correctedHistory='';
  try{
    process.env.INVOICE_CANCELLATION_PILOT_ENABLED='false';
    assert.equal((await request(endpoint)).body.data.blocked,'UNAVAILABLE');
    assert.equal((await request(endpoint,'POST',input)).status,409);
    process.env.INVOICE_CANCELLATION_PILOT_ENABLED='true';
    process.env.INVOICE_CANCELLATION_RELEASE_PILOT_ENABLED=String(cancellationApprovalRun);
    process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED=String(bookingRun);
    process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED=String(exportRun);
    assert.equal((await request(endpoint,'POST',input,manager)).status,403);
    assert.equal((await request(endpoint,'GET',undefined,foreign)).status,404);
    assert.equal((await request(endpoint,'POST',{...input,amount:'-1.00'})).status,400);
    const ambiguous=await request(`/api/invoices/${reverseReleaseId}/cancellation-draft`);
    assert.equal(ambiguous.body.data.blocked,'NOT_SENT');

    if(paidRun){
      process.env.INVOICE_CANCELLATION_PAID_PILOT_ENABLED='false';
      const receipt=await request(`/api/invoices/${standard.id}/payments`,'POST',{
        amount:'100.00',paymentDate:today(),method:'BANK_TRANSFER',reference:'PAID-LAB-1',
        idempotencyKey:randomUUID(),confirmation:'RECORD_MANUAL_PAYMENT',
      });
      assert.equal(receipt.status,201);
      assert.equal((await request(endpoint,'POST',input)).status,409);
      process.env.INVOICE_CANCELLATION_PAID_PILOT_ENABLED='true';
      const ready=(await request(endpoint)).body.data;
      assert.equal(ready.blocked,null);assert.equal(ready.refundDueAmount,'100.00');
      const latest=await db.invoice.findUniqueOrThrow({where:{id:standard.id},include:{items:true}});
      assert.deepEqual({...latest,updatedAt:original.updatedAt},original);
      original=latest;expectedPaymentEntries=1;
    }
    if(correctedPaymentsRun){
      const paymentsPath=`/api/invoices/${standard.id}/payments`;
      const record=async(amount:string,reference:string)=>{
        const response=await request(paymentsPath,'POST',{amount,paymentDate:today(),method:'BANK_TRANSFER',reference,
          idempotencyKey:randomUUID(),confirmation:'RECORD_MANUAL_PAYMENT'});
        assert.equal(response.status,201);return response.body.entryId;
      };
      const reverse=async(id:string)=>{
        const response=await request(`${paymentsPath}/${id}/reversals`,'POST',{
          reason:'Synthetische doppelte Erfassung berichtigt',idempotencyKey:randomUUID(),confirmation:'REVERSE_MANUAL_PAYMENT',
        });
        assert.equal(response.status,201);
      };
      const first=await record('100.00','KORR-LAB-1');
      assert.equal((await request(endpoint)).body.data.blocked,'PAYMENT_EXISTS');
      const second=await record('341.66','KORR-LAB-2');
      assert.equal((await request(paymentsPath)).body.data.status,'PAID');
      assert.equal((await request(endpoint,'POST',input)).status,409);
      await assert.rejects(db.invoiceCancellationDraft.create({data:{
        organizationId:'company-a',invoiceId:standard.id,reason,createdBy:'test-admin',
      }}),/invoice_cancellation_source_locked/);
      await reverse(first);
      assert.equal((await request(endpoint)).body.data.blocked,'PAYMENT_EXISTS');
      await reverse(second);
      const eligible=(await request(endpoint)).body.data;
      assert.equal(eligible.blocked,null);assert.equal(eligible.paymentHistoryEntries,4);
      const latest=await db.invoice.findUniqueOrThrow({where:{id:standard.id},include:{items:true}});
      assert.deepEqual({...latest,updatedAt:original.updatedAt},original);
      original=latest;
      expectedPaymentEntries=4;
      correctedHistory=JSON.stringify(await db.invoicePayment.findMany({where:{invoiceId:standard.id},orderBy:{id:'asc'}}));
    }
    const card=page.getByRole('article',{name:`Rechnung ${standard.number}`,exact:true});
    await card.getByRole('button',{name:'Stornoentwurf',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:`Stornoentwurf · ${standard.number}`,exact:true});
    const submit=dialog.getByRole('button',{name:'Stornoentwurf anlegen',exact:true});
    await expect(submit).toBeDisabled();
    if(correctedPaymentsRun)await expect(dialog.getByText(/4 Einträge bleiben in der Zahlungshistorie erhalten/)).toBeVisible();
    await expect(dialog.getByRole('definition').last()).toContainText('-441,66');
    await dialog.getByLabel('Grund für das Vollstorno',{exact:true}).fill(reason);
    const match=(url:URL)=>url.pathname===endpoint;
    const lose=async(route:any)=>{
      if(route.request().method()!=='POST')return route.continue();
      const [first,replay]=await Promise.all([route.fetch({maxRetries:0}),request(endpoint,'POST',input)]);
      assert.deepEqual([first.status(),replay.status].sort(),[200,201]);
      await route.abort('failed');
    };
    await page.route(match,lose);
    try{
      await submit.click();
      await expect(dialog.getByRole('alert')).toContainText('Speichern nicht bestätigt');
    }finally{await page.unroute(match,lose);}
    await dialog.getByRole('button',{name:'Stornoentwurf laden',exact:true}).click();
    await expect(dialog.getByText('Stornoentwurf gespeichert',{exact:true})).toBeVisible();
    const saved=(await request(endpoint)).body.data;
    assert.deepEqual(saved.totals,{currency:'EUR',net:'-371.14',tax:'-70.52',gross:'-441.66'});
    assert.equal(saved.originalIssueDate,original.issueDate.toISOString().slice(0,10));
    assert.equal(saved.exportAvailable,false);
    assert.equal(await db.invoiceCancellationDraft.count(),1);
    assert.equal((await request(endpoint,'POST',{...input,reason:'Andere Begründung für denselben Beleg'})).status,409);
    await assert.rejects(db.invoiceCancellationDraft.update({where:{id:saved.draft.id},data:{reason:'Veränderter Grund'}}),/invoice_cancellation_draft_immutable/);
    const checked=page.waitForResponse((reply:any)=>new URL(reply.url()).pathname===endpoint+'/check'&&reply.request().method()==='POST');
    await dialog.getByRole('button',{name:'Storno-XML prüfen',exact:true}).click();
    await expect(dialog.getByText('Storno-XML von KoSIT akzeptiert',{exact:true})).toBeVisible({timeout:75000});
    const technical=(await (await checked).json()).data;
    if(cancellationApprovalRun){
      const approvePath=endpoint+'/approve';
      const intent={draftId:saved.draft.id,fingerprint:technical.fingerprint,confirmation:'APPROVE_FULL_CANCELLATION'};
      process.env.INVOICE_CANCELLATION_RELEASE_PILOT_ENABLED='false';
      assert.equal((await request(approvePath,'POST',intent)).status,409);
      process.env.INVOICE_CANCELLATION_RELEASE_PILOT_ENABLED='true';
      assert.equal((await request(approvePath,'POST',intent,manager)).status,403);
      assert.equal((await request(approvePath,'POST',intent,foreign)).status,404);
      assert.equal((await request(approvePath,'POST',{...intent,fingerprint:'0'.repeat(64)})).status,409);
      const approvalMatch=(url:URL)=>url.pathname===approvePath;
      const loseApproval=async(route:any)=>{
        const committed=await route.fetch({maxRetries:0,timeout:75000});
        assert.equal(committed.status(),201);
        await route.abort('failed');
      };
      await page.route(approvalMatch,loseApproval);
      try{
        await dialog.getByRole('button',{name:'Storno intern freigeben',exact:true}).click();
        await expect(dialog.getByRole('alert')).toContainText('Freigabe nicht bestätigt',{timeout:75000});
      }finally{await page.unroute(approvalMatch,loseApproval);}
      await dialog.getByRole('button',{name:'Stornoentwurf laden',exact:true}).click();
      await expect(dialog.getByText('Storno intern freigegeben',{exact:true})).toBeVisible();
      const replay=await request(approvePath,'POST',intent);
      assert.equal(replay.status,200);assert.equal(replay.body.replayed,true);
      assert.equal(replay.body.data.exportAvailable,false);
      assert.equal(await db.invoiceCancellationApproval.count(),1);
      const approval=await db.invoiceCancellationApproval.findFirstOrThrow({where:{invoiceId:standard.id}});
      assert.equal(approval.number,'ST-'+saved.draft.id);
      assert(approval.document.toString('utf8').includes(`<cbc:ID>${approval.number}</cbc:ID>`));
      for(const [bytes,digest] of [[approval.document,'documentSha256'],[approval.reportXml,'reportXmlSha256'],[approval.reportHtml,'reportHtmlSha256']] as const){
        assert.equal(createHash('sha256').update(bytes).digest('hex'),approval.validation[digest]);
      }
      if(exportRun){
        const documentPath=`${endpoint}/document?number=${approval.number}&sha256=${approval.validation.documentSha256}`;
        assert.equal((await request(documentPath)).status,409);
        assert.equal((await request(documentPath+'&format=pdf&orientation=portrait')).status,409);
        await expect(dialog.getByRole('button',{name:'Storno-XML herunterladen',exact:true})).toHaveCount(0);
        await expect(dialog.getByRole('button',{name:'Storno-PDF herunterladen',exact:true})).toHaveCount(0);
        if(emailRun)assert.equal((await request(endpoint+'/email','POST',{
          number:approval.number,orientation:'portrait',recipient:'cancellation@example.test',idempotencyKey:randomUUID(),confirmation:'SEND_BOOKED_CANCELLATION_EMAIL',
        })).status,409);
      }
      await assert.rejects(db.invoiceCancellationApproval.delete({where:{organizationId_invoiceId:{organizationId:'company-a',invoiceId:standard.id}}}),/invoice_cancellation_approval_immutable/);
      assert.equal(await db.invoicePayment.count({where:{invoiceId:standard.id}}),expectedPaymentEntries);
      assert.equal(await db.invoiceDispatch.count({where:{invoiceId:standard.id}}),1);
      checks.push('cancellation-approval-exact-xml-revalidated-immutable-tenant-replay-and-no-booking');
    }
    assert.equal(JSON.stringify(await db.invoice.findUniqueOrThrow({where:{id:standard.id},include:{items:true}})),JSON.stringify(original));
    if(bookingRun){
      const number='ST-'+saved.draft.id;
      const bookingPath=endpoint+'/book',book:{number:string;confirmation:string;expectedRefundDueAmount?:string}={number,confirmation:'BOOK_FULL_CANCELLATION'};
      if(paidRun){
        const receipt=await request(`/api/invoices/${standard.id}/payments`,'POST',{
          amount:'341.66',paymentDate:today(),method:'CASH',reference:'PAID-LAB-2',idempotencyKey:randomUUID(),confirmation:'RECORD_MANUAL_PAYMENT',
        });
        assert.equal(receipt.status,201);
        assert.equal((await request(bookingPath,'POST',{...book,expectedRefundDueAmount:'100.00'})).status,409);
        assert.equal((await request(bookingPath,'POST',book)).status,409);
        await assert.rejects(db.invoiceCancellationBooking.create({data:{
          organizationId:'company-a',invoiceId:standard.id,bookedAt:new Date(),bookingDate:new Date(today()+'T00:00:00.000Z'),
          bookedBy:'test-admin',netAmount:'-371.14',taxAmount:'-70.52',grossAmount:'-441.66',refundDueAmount:'100.00',
        }}),/invoice_cancellation_booking_blocked/);
        book.expectedRefundDueAmount='441.66';expectedPaymentEntries=2;
        correctedHistory=JSON.stringify(await db.invoicePayment.findMany({where:{invoiceId:standard.id},orderBy:{id:'asc'}}));
        const latest=await db.invoice.findUniqueOrThrow({where:{id:standard.id},include:{items:true}});
        assert.equal(latest.status,'PAID');assert.deepEqual({...latest,status:original.status,updatedAt:original.updatedAt},original);
        original=latest;
        await dialog.getByRole('button',{name:'Schließen',exact:true}).click();
        await card.getByRole('button',{name:'Stornoentwurf',exact:true}).click();
        await expect(dialog.getByText(/Zur Erstattung vorgemerkt/)).toContainText('441,66');
      }
      if(correctedPaymentsRun){
        const paymentsPath=`/api/invoices/${standard.id}/payments`;
        const receipt=await request(paymentsPath,'POST',{amount:'1.00',paymentDate:today(),method:'CASH',reference:'KORR-LAB-LATE',
          idempotencyKey:randomUUID(),confirmation:'RECORD_MANUAL_PAYMENT'});
        assert.equal(receipt.status,201);
        assert.equal((await request(bookingPath,'POST',book)).status,409);
        await assert.rejects(db.invoiceCancellationBooking.create({data:{
          organizationId:'company-a',invoiceId:standard.id,bookedAt:new Date(),bookingDate:new Date(today()+'T00:00:00.000Z'),
          bookedBy:'test-admin',netAmount:'-371.14',taxAmount:'-70.52',grossAmount:'-441.66',
        }}),/invoice_cancellation_booking_blocked/);
        const reversed=await request(`${paymentsPath}/${receipt.body.entryId}/reversals`,'POST',{
          reason:'Synthetische späte Erfassung berichtigt',idempotencyKey:randomUUID(),confirmation:'REVERSE_MANUAL_PAYMENT',
        });
        assert.equal(reversed.status,201);
        expectedPaymentEntries=6;
        correctedHistory=JSON.stringify(await db.invoicePayment.findMany({where:{invoiceId:standard.id},orderBy:{id:'asc'}}));
        const latest=await db.invoice.findUniqueOrThrow({where:{id:standard.id},include:{items:true}});
        assert.deepEqual({...latest,updatedAt:original.updatedAt},original);
        original=latest;
      }
      const reportPath=`/api/invoices/management-report?year=${today().slice(0,4)}`;
      const before=(await request(reportPath)).body.data;
      process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED='false';
      assert.equal((await request(bookingPath,'POST',book)).status,409);
      process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED='true';
      assert.equal((await request(bookingPath,'POST',book,manager)).status,403);
      assert.equal((await request(bookingPath,'POST',book,foreign)).status,404);
      assert.equal((await request(bookingPath,'POST',{...book,amount:'-1.00'})).status,400);
      const submitBooking=dialog.getByRole('button',{name:'Storno intern buchen',exact:true});
      await expect(submitBooking).toBeDisabled();
      await dialog.getByRole('checkbox',{name:paidRun?'Ich bestätige das Vollstorno und den Erstattungsanspruch von 441,66 €.'
        :'Ich bestätige das Vollstorno und das Ausbuchen der offenen Forderung.',exact:true}).check();
      const bookingMatch=(url:URL)=>url.pathname===bookingPath;
      const loseBooking=async(route:any)=>{
        const [committed,repeated]=await Promise.all([route.fetch({maxRetries:0}),request(bookingPath,'POST',book)]);
        assert.deepEqual([committed.status(),repeated.status].sort(),[200,201]);
        await route.abort('failed');
      };
      await page.route(bookingMatch,loseBooking);
      try{await submitBooking.click();await expect(dialog.getByRole('alert')).toContainText('Buchung nicht bestätigt');}
      finally{await page.unroute(bookingMatch,loseBooking);}
      await dialog.getByRole('button',{name:'Stornoentwurf laden',exact:true}).click();
      await expect(dialog.getByText('Storno intern gebucht',{exact:true})).toBeVisible();
      const stored=await db.invoiceCancellationBooking.findFirstOrThrow({where:{invoiceId:standard.id}});
      assert.deepEqual([stored.netAmount,stored.taxAmount,stored.grossAmount].map((amount:any)=>amount.toFixed(2)),['-371.14','-70.52','-441.66']);
      assert.equal(await db.invoiceCancellationBooking.count(),1);
      await assert.rejects(db.invoiceCancellationBooking.delete({where:{organizationId_invoiceId:{organizationId:'company-a',invoiceId:standard.id}}}),/invoice_cancellation_booking_immutable/);
      const latest=await db.invoice.findUniqueOrThrow({where:{id:standard.id},include:{items:true}});
      assert.equal(latest.status,'CANCELLED');
      assert.equal(JSON.stringify({...latest,status:original.status,updatedAt:original.updatedAt}),JSON.stringify(original));
      const paymentsPath=`/api/invoices/${standard.id}/payments`;
      const payments=(await request(paymentsPath)).body.data;
      assert.equal(payments.balanceAmount,'0.00');assert.equal(payments.canRecord,false);
      if(paidRun){
        assert.equal(payments.receivedAmount,'441.66');assert.equal(payments.refundDueAmount,'441.66');assert.equal(payments.entries.length,2);
        assert(payments.entries.every((entry:any)=>entry.kind==='RECEIPT'&&!entry.reversed));
        assert.equal(JSON.stringify(await db.invoicePayment.findMany({where:{invoiceId:standard.id},orderBy:{id:'asc'}})),correctedHistory);
        const listed=(await request('/api/invoices')).body.data.find((row:any)=>row.id===standard.id);
        assert.equal(listed.refundDueAmount,'441.66');
      }
      if(correctedPaymentsRun){
        assert.equal(payments.receivedAmount,'0.00');assert.equal(payments.entries.length,expectedPaymentEntries);
        assert(payments.entries.filter((entry:any)=>entry.kind==='RECEIPT').every((entry:any)=>entry.reversed));
        assert.equal(JSON.stringify(await db.invoicePayment.findMany({where:{invoiceId:standard.id},orderBy:{id:'asc'}})),correctedHistory);
        await assert.rejects(db.invoicePayment.delete({where:{id:payments.entries[0].id}}),/immutable/);
        checks.push('cancellation-after-exact-payment-reversals-retains-six-entries-blocks-active-and-late-payments');
      }
      assert.equal((await request(paymentsPath,'POST',{amount:'1.00',paymentDate:today(),method:'BANK_TRANSFER',reference:'ST-LAB',
        idempotencyKey:randomUUID(),confirmation:'RECORD_MANUAL_PAYMENT'})).status,409);
      const after=(await request(reportPath)).body.data;
      assert.equal(Math.round((Number(after.yearTotals.billedNet)-Number(before.yearTotals.billedNet))*100),-37114);
      assert.equal(Math.round((Number(after.currentOpenItems.openReceivablesGross)-Number(before.currentOpenItems.openReceivablesGross))*100),paidRun?0:-44166);
      if(paidRun){
        assert.deepEqual(after.customerCredits,{grossAmount:'441.66',count:1});
        checks.push('paid-cancellation-retains-actual-receipts-freezes-customer-credit-checks-stale-amount-and-management-total');
      }
      const evidence=(await request(`/api/invoices/management-report/documents?kind=billed&year=${today().slice(0,4)}`)).body.data;
      assert.equal(evidence.totalAmount,after.yearTotals.billedNet);
      assert.equal(evidence.totalCount,after.yearTotals.billedCount);
      assert(evidence.rows.some((row:any)=>row.number===number&&row.reference===standard.number&&row.amount==='-371.14'));
      const detail=(await request(`/api/invoices/management-report/documents/invoice/${standard.id}`)).body.data;
      assert.equal(detail.cancellationBooked,true);
      assert.equal(detail.balanceAmount,'0.00');
      const downloadButton=dialog.getByRole('button',{name:'Storno-XML herunterladen',exact:true});
      if(exportRun){
        const archive=await db.invoiceCancellationApproval.findFirstOrThrow({where:{invoiceId:standard.id}});
        const sha256=archive.validation.documentSha256;
        const documentPath=`${endpoint}/document?number=${number}&sha256=${sha256}`;
        process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED='false';
        assert.equal((await request(endpoint)).body.data.exportAvailable,false);
        assert.equal((await request(documentPath)).status,403);
        process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED='true';
        assert.equal((await request(documentPath,'GET',undefined,foreign)).status,404);
        assert.equal((await request(documentPath.replace(sha256,'0'.repeat(64)))).status,409);
        assert.equal((await request(documentPath.replace(number,'ST-'+randomUUID()))).status,409);
        const attachment=await fetch(base+documentPath,{headers:{Authorization:`Bearer ${manager}`}});
        assert.equal(attachment.status,200);
        const xmlFilename=`Stornobeleg-${number}.xml`;
        assert.equal(attachment.headers.get('content-disposition'),`attachment; filename="${xmlFilename}"`);
        assert.equal(attachment.headers.get('cache-control'),'private, no-store');
        assert.match(attachment.headers.get('content-type')??'',/^application\/xml/);
        assert.deepEqual(Buffer.from(await attachment.arrayBuffer()),Buffer.from(archive.document));
        const saveDownload=async(button:any,path:string,filename:string)=>{
          const target=resolve(directory,path);
          if(desktop){
            await desktop.evaluate(({BrowserWindow}:any,target:string)=>{
              const session=BrowserWindow.getAllWindows().find((window:any)=>!window.isDestroyed()).webContents.session;
              (globalThis as any).__stornoDownload={state:'waiting'};
              session.once('will-download',(_event:any,item:any)=>{
                item.setSavePath(target);
                item.once('done',(_done:any,state:string)=>{(globalThis as any).__stornoDownload={state,filename:item.getFilename()};});
              });
            },target);
            await button.click();
            await expect.poll(async()=>await desktop.evaluate(()=>(globalThis as any).__stornoDownload),{timeout:30000}).toEqual({state:'completed',filename});
          }else{
            const download=page.waitForEvent('download');
            await button.click();
            const file=await download;
            assert.equal(file.suggestedFilename(),filename);
            await file.saveAs(target);
          }
          return readFile(target);
        };
        assert.deepEqual(await saveDownload(downloadButton,'storno-xml.xml',xmlFilename),Buffer.from(archive.document));
        if(pdfRun){
          assert.equal((await request(documentPath+'&format=pdf')).status,400);
          assert.equal((await request(documentPath+'&format=pdf&orientation=portrait','GET',undefined,foreign)).status,404);
          const pdfButton=dialog.getByRole('button',{name:'Storno-PDF herunterladen',exact:true});
          const pdfFilename=`Stornobeleg-${number}.pdf`;
          const python=process.env.CUSTOMER_REFERENCE_QA_PYTHON??'python';
          for(const orientation of ['portrait','landscape']){
            await dialog.getByRole('combobox',{name:'PDF-Format',exact:true}).selectOption(orientation);
            const bytes=await saveDownload(pdfButton,`storno-${orientation}.pdf`,pdfFilename);
            const response=await fetch(base+documentPath+`&format=pdf&orientation=${orientation}`,{headers:{Authorization:`Bearer ${manager}`}});
            assert.equal(response.status,200);
            assert.match(response.headers.get('content-type')??'',/^application\/pdf/);
            assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
            const extracted=execFileSync(python,['-X','utf8','-c',
              'import io,sys,pdfplumber; d=pdfplumber.open(io.BytesIO(sys.stdin.buffer.read())); assert all((p.width>p.height)==(sys.argv[1]=="landscape") for p in d.pages); print("\\n".join(p.extract_text() or "" for p in d.pages))',
              orientation],{input:bytes,encoding:'utf8',stdio:['pipe','pipe','ignore']});
            for(const fact of ['Stornorechnung',number,standard.number,'Buchungsdatum','Synthetischer Freigabefall.','-371,14','-70,52','-441,66','Druckansicht']){
              assert(extracted.includes(fact),`cancellation PDF missing ${fact}`);
            }
            assert(!/Fällig am|Zahlungsziel/.test(extracted));
          if(paidRun)assert(extracted.includes('Kundenguthaben')&&extracted.includes('441,66'));
          }
          checks.push('cancellation-pdf-original-reference-negative-booked-amounts-portrait-and-landscape');
        }
        assert.equal(await db.invoiceDispatch.count({where:{invoiceId:standard.id}}),1);
        checks.push('cancellation-export-booked-original-xml-role-tenant-hash-and-download');
      }else await expect(downloadButton).toHaveCount(0);
      if(!desktopMode){
        const viewport=page.viewportSize();await page.setViewportSize({width:390,height:844});
        assert(await dialog.evaluate((node:HTMLElement)=>node.scrollWidth<=node.clientWidth+1));
        await page.screenshot({path:resolve(directory,'cancellation-booking-narrow.png')});
        await page.setViewportSize(viewport);
      }
      await dialog.getByRole('button',{name:'Schließen',exact:true}).click();
      await expect(card.getByText('Storniert',{exact:true})).toBeVisible();
      checks.push('cancellation-booking-once-immutable-closed-receivable-billed-evidence-lost-response');
      if(emailRun)await rehearseCancellationEmail({db,page,card,dialog,expect,request,base,endpoint,number,standard,manager,foreign,directory,checks,desktopMode});
      if(refundRun)await rehearseRefunds({db,page,card,expect,request,standard,manager,reader,foreign,directory,checks,desktopMode});
      if(process.argv.includes('--invoice-refund-allocation-review-evidence'))await rehearseRefundAllocationReview({db,page,expect,request,standard,manager,reader,foreign,directory,checks,desktopMode});
      return;
    }
    if(!desktopMode){
      const viewport=page.viewportSize();await page.setViewportSize({width:390,height:844});
      assert(await dialog.evaluate((node:HTMLElement)=>node.scrollWidth<=node.clientWidth+1));
      await page.screenshot({path:resolve(directory,'cancellation-draft-narrow.png')});
      await page.setViewportSize(viewport);
    }
    assert.equal((await request(`/api/invoices/${standard.id}/payments`,'POST',{
      amount:'1.00',paymentDate:today(),method:'BANK_TRANSFER',reference:'ST-LAB',idempotencyKey:randomUUID(),confirmation:'RECORD_MANUAL_PAYMENT',
    })).status,201);
    const blocked=(await request(endpoint)).body.data;
    assert.equal(blocked.blocked,'PAYMENT_EXISTS');assert.equal(blocked.draft.id,saved.draft.id);
    assert.equal((await request(endpoint+'/check','POST',{draftId:saved.draft.id,confirmation:'CHECK_CANCELLATION_XML_DRAFT'})).status,409);
    await dialog.getByRole('button',{name:'Schließen',exact:true}).click();
    checks.push('cancellation-draft-ko-sit-full-reversal-replay-frozen-original-role-tenant-and-later-payment-block');
  }finally{
    if(prior===undefined)delete process.env.INVOICE_CANCELLATION_PILOT_ENABLED;
    else process.env.INVOICE_CANCELLATION_PILOT_ENABLED=prior;
    if(priorApproval===undefined)delete process.env.INVOICE_CANCELLATION_RELEASE_PILOT_ENABLED;
    else process.env.INVOICE_CANCELLATION_RELEASE_PILOT_ENABLED=priorApproval;
    if(priorBooking===undefined)delete process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED;
    else process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED=priorBooking;
    if(priorExport===undefined)delete process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED;
    else process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED=priorExport;
    if(priorPaid===undefined)delete process.env.INVOICE_CANCELLATION_PAID_PILOT_ENABLED;
    else process.env.INVOICE_CANCELLATION_PAID_PILOT_ENABLED=priorPaid;
  }
}

async function startInvoiceSmtp(){
  const captures:Array<{recipient:string;mime:string}>=[];
  const smtp=createServer(socket=>{
    socket.setTimeout(8000,()=>socket.destroy());
    socket.on('error',()=>undefined);
    socket.setEncoding('utf8');
    socket.write('220 localhost invoice test\r\n');
    let pending='',recipient='',receiving=false;
    let data:string[]=[];
    socket.on('data',chunk=>{
      pending+=chunk;
      for(let index=pending.indexOf('\r\n');index>=0;index=pending.indexOf('\r\n')){
        const line=pending.slice(0,index);
        pending=pending.slice(index+2);
        if(receiving){
          if(line!=='.'){data.push(line.startsWith('..')?line.slice(1):line);continue;}
          captures.push({recipient,mime:data.join('\r\n')});
          receiving=false;data=[];
          if(recipient.includes('uncertain-')){socket.destroy();return;}
          socket.write('250 message stored\r\n');
        }else if(/^(EHLO|HELO|MAIL FROM)/i.test(line))socket.write('250 localhost\r\n');
        else if(/^RCPT TO:/i.test(line)){recipient=line;socket.write('250 recipient ok\r\n');}
        else if(line==='DATA'){receiving=true;socket.write('354 send data\r\n');}
        else if(line==='QUIT')socket.end('221 closing\r\n');
        else socket.write('500 invalid command\r\n');
      }
    });
  });
  await new Promise<void>((done,fail)=>{smtp.once('error',fail);smtp.listen(0,'127.0.0.1',done);});
  const address=smtp.address();assert(address&&typeof address!=='string');
  const env={INVOICE_SMTP_HOST:'127.0.0.1',INVOICE_SMTP_PORT:String(address.port),INVOICE_SMTP_USER:'lab',
    INVOICE_SMTP_PASSWORD:'lab',INVOICE_SMTP_FROM:'Rechnungslabor <invoice@example.test>',INVOICE_SMTP_SECURE:'false',
    };
  return {smtp,captures,env};
}

async function rehearseCancellationEmail({db,page,card,dialog,expect,request,base,endpoint,number,standard,manager,foreign,directory,checks,desktopMode}:any){
  const {smtp,captures,env:configuration}=await startInvoiceSmtp();
  const env={...configuration,INVOICE_CANCELLATION_EMAIL_PILOT_ENABLED:'false'};
  const prior=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
  const path=endpoint+'/email',statusPath=path+'?number='+number;
  const recipient=desktopMode?'uncertain-cancellation@example.test':'cancellation@example.test';
  const payload={number,orientation:'portrait',recipient,idempotencyKey:randomUUID(),confirmation:'SEND_BOOKED_CANCELLATION_EMAIL'};
  try{
    Object.assign(process.env,env);
    assert.equal((await request(statusPath)).body.data.available,false);
    assert.equal((await request(path,'POST',payload)).status,503);
    process.env.INVOICE_CANCELLATION_EMAIL_PILOT_ENABLED='true';
    assert.equal((await request(statusPath,'GET',undefined,foreign)).status,404);
    assert.equal((await request(path,'POST',payload,foreign)).status,404);
    assert.equal((await request(path,'POST',{...payload,number:'ST-'+randomUUID()})).status,404);
    assert.equal((await request(path,'POST',{...payload,recipient:'a@example.test,b@example.test'})).status,400);
    await card.getByRole('button',{name:'Stornobeleg',exact:true}).click();
    await dialog.getByRole('button',{name:'Stornorechnung per E-Mail',exact:true}).click();
    const email=page.getByRole('dialog',{name:'Stornorechnung per E-Mail senden',exact:true});
    await email.getByLabel('Rechnungs-E-Mail-Empfänger',{exact:true}).fill(recipient);
    const send=email.getByRole('button',{name:'PDF und XRechnung versenden',exact:true});
    const consent=email.getByRole('checkbox',{name:'Stornoversand bestätigen',exact:true});
    await expect(send).toBeDisabled();
    await consent.check();
    await email.getByRole('combobox',{name:'Rechnungs-PDF-Seitenformat',exact:true}).selectOption('landscape');
    await expect(consent).not.toBeChecked();
    await consent.check();
    const match=(url:URL)=>url.pathname===path;
    let body:any,posts=0;
    const lose=async(route:any)=>{
      if(route.request().method()!=='POST')return route.continue();
      posts++;
      body=route.request().postDataJSON();
      const [first,replay]=await Promise.all([route.fetch({maxRetries:0}),request(path,'POST',body,manager)]);
      assert.deepEqual([first.status(),replay.status].sort(),[200,202]);
      await route.abort('failed');
    };
    await page.route(match,lose);
    try{
      await send.click();
      await expect(email.getByRole('alert')).toContainText('Versandauftrag nicht bestätigt');
    }finally{await page.unroute(match,lose);}
    await email.getByRole('button',{name:'Versandstand prüfen',exact:true}).click();
    await expect(email.getByText('Versand eingeplant',{exact:true})).toBeVisible();
    assert.equal(posts,1);
    assert.equal(body.orientation,'landscape');
    const queued=(await request(statusPath)).body.data.dispatch;
    assert.equal((await request(path,'POST',{...body,idempotencyKey:randomUUID()})).status,409);
    assert.equal((await request(path,'POST',{...body,orientation:'portrait'})).status,409);
    assert.equal((await request(path,'POST',body)).status,200);
    const record=await db.invoiceDispatch.findUniqueOrThrow({where:{id:queued.id}});
    await assert.rejects(db.invoiceDispatch.update({where:{id:queued.id},data:{cancellationPdf:Buffer.from('%PDF-changed')}}),/invoice_released_dispatch_immutable/);
    const archive=await db.invoiceCancellationApproval.findFirstOrThrow({where:{invoiceId:standard.id}});
    const documentPath=`${endpoint}/document?number=${number}&sha256=${archive.validation.documentSha256}&format=pdf&orientation=landscape`;
    const pdf=await fetch(base+documentPath,{headers:{Authorization:`Bearer ${manager}`}});
    assert.equal(pdf.status,200);
    assert.deepEqual(Buffer.from(await pdf.arrayBuffer()),record.cancellationPdf);
    const invoiceRequire=createRequire(resolve('services/invoice-service/package.json'));
    const {simpleParser}=createRequire(resolve('services/procurement-service/package.json'))('mailparser');
    const nodemailer=invoiceRequire('nodemailer');
    const {createInvoiceEmailWorker}=await import('../services/invoice-service/src/messaging/invoiceEmailWorker');
    const worker=createInvoiceEmailWorker({info(){},warn(){},error(){}},options=>nodemailer.createTransport({...options,auth:undefined,requireTLS:false,ignoreTLS:true}));
    try{
      process.env.INVOICE_CANCELLATION_EMAIL_PILOT_ENABLED='false';
      assert.equal(await worker.runOnce(),0);
      process.env.INVOICE_CANCELLATION_EMAIL_PILOT_ENABLED='true';
      assert.equal(await worker.runOnce(),1);
      assert.equal(await worker.runOnce(),0);
    }finally{worker.stop();}
    assert.equal(captures.length,1);
    assert(captures[0].recipient.includes(`<${recipient}>`));
    const message=await simpleParser(captures[0].mime);
    assert.equal(message.attachments.length,2);
    assert.deepEqual(message.attachments.find((item:any)=>item.filename===`Stornobeleg-${number}.pdf`)?.content,record.cancellationPdf);
    assert.deepEqual(message.attachments.find((item:any)=>item.filename===`Stornobeleg-${number}.xml`)?.content,archive.document);
    assert(message.text.includes(standard.number));
    const sent=(await request(statusPath)).body.data.dispatch;
    assert.equal(sent.status,desktopMode?'UNCERTAIN':'SENT');assert.equal(sent.attempts,1);assert.equal(sent.nextAttemptAt,null);
    const original=(await request(`/api/invoices/${standard.id}/release-email`)).body.data.dispatch;
    assert.equal(original.status,'SENT');assert.notEqual(original.id,sent.id);
    assert.equal((await request(`/api/invoices/${standard.id}/email-dispatches/${sent.id}/retry`,'POST',{
      confirmation:'RETRY_INVOICE_EMAIL',idempotencyKey:randomUUID(),
    })).status,409);
    assert.equal((await db.invoice.findUniqueOrThrow({where:{id:standard.id}})).status,'CANCELLED');
    await email.getByRole('button',{name:'Versandstand prüfen',exact:true}).click();
    await expect(email.getByText(desktopMode?'Annahme durch den Mailserver ungeklärt':'Vom Mailserver angenommen',{exact:true})).toBeVisible();
    if(!desktopMode){
      const viewport=page.viewportSize();await page.setViewportSize({width:390,height:844});
      assert(await email.evaluate((node:HTMLElement)=>node.scrollWidth<=node.clientWidth+1));
      await page.screenshot({path:resolve(directory,'cancellation-email-narrow.png')});
      await page.setViewportSize(viewport);
    }
    await email.getByRole('button',{name:'Schließen',exact:true}).click();
    checks.push(desktopMode?'cancellation-email-uncertain-no-resend':'cancellation-email-accepted');
    checks.push('cancellation-email-loopback-frozen-attachments-single-dispatch-lost-response');
  }finally{
    for(const [key,value]of Object.entries(prior)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
    await new Promise<void>(done=>smtp.close(()=>done()));
  }
}

async function rehearseReleasedEmail({db,page,expect,request,standard,reverseReleaseId,manager,reader,foreign,directory,checks,desktopMode}:any) {
  const {smtp,captures,env:configuration}=await startInvoiceSmtp();
  const env={...configuration,INVOICE_RELEASE_EMAIL_PILOT_ENABLED:'true'};
  const prior=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
  const endpoint=`/api/invoices/${standard.id}/email-dispatches`,statusPath=`/api/invoices/${standard.id}/release-email`;
  const recipient='released@example.test';
  const payload={recipient,confirmation:'SEND_RELEASED_INVOICE_EMAIL',idempotencyKey:randomUUID()};
  try{
    Object.assign(process.env,{...env,INVOICE_RELEASE_EMAIL_PILOT_ENABLED:'false'});
    assert.equal((await request(statusPath)).body.data.available,false);
    assert.equal((await request(endpoint,'POST',payload)).status,503);
    process.env.INVOICE_RELEASE_EMAIL_PILOT_ENABLED='true';
    assert.equal((await request(endpoint,'POST',payload,foreign)).status,404);
    assert.equal((await request(statusPath,'GET',undefined,foreign)).status,404);
    assert.equal((await request(endpoint,'POST',{...payload,orientation:'landscape'})).status,400);
    assert.equal((await request(endpoint,'POST',{...payload,confirmation:'SEND_INVOICE_EMAIL'})).status,409);
    await page.reload();
    await page.getByRole('tab',{name:'Rechnungen',exact:true}).click();
    const card=page.getByRole('article',{name:`Rechnung ${standard.number}`,exact:true});
    await card.getByRole('button',{name:'E-Mail-Versand',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Versand der freigegebenen Rechnung',exact:true});
    await dialog.getByLabel('Rechnungs-E-Mail-Empfänger',{exact:true}).fill(recipient);
    await expect(dialog.getByLabel('Rechnungs-PDF-Seitenformat',{exact:true})).toHaveCount(0);
    await dialog.getByRole('checkbox',{name:'Rechnungsversand bestätigen',exact:true}).check();
    const match=(url:URL)=>url.pathname===endpoint;
    let body:any,writes=0;
    const lose=async(route:any)=>{
      if(route.request().method()!=='POST')return route.continue();
      writes++;
      body=route.request().postDataJSON();
      const [first,replay]=await Promise.all([route.fetch({maxRetries:0}),request(endpoint,'POST',body,manager)]);
      assert.deepEqual([first.status(),replay.status].sort(),[200,202]);
      await route.abort('failed');
    };
    await page.route(match,lose);
    try{
      await dialog.getByRole('button',{name:'PDF und XRechnung versenden',exact:true}).click();
      await expect(dialog.getByRole('alert')).toContainText('Versandauftrag nicht bestätigt');
    }finally{await page.unroute(match,lose);}
    await dialog.getByRole('button',{name:'Versandstand prüfen',exact:true}).click();
    await expect(dialog.getByText('Versand eingeplant',{exact:true})).toBeVisible();
    assert.equal(writes,1);
    const queued=(await request(statusPath)).body.data.dispatch;
    assert.equal(queued.status,'QUEUED');
    assert.equal((await request(endpoint,'POST',{...body,recipient:'other@example.test'})).status,409);
    assert.equal((await request(endpoint,'POST',{...body,idempotencyKey:randomUUID()})).status,409);
    assert.equal((await db.invoice.findUniqueOrThrow({where:{id:standard.id}})).status,'RELEASED');
    await assert.rejects(db.invoice.update({where:{id:standard.id},data:{status:'SENT'}}),/invoice_release_source_locked/);
    await assert.rejects(db.invoiceDispatch.update({where:{id:queued.id},data:{recipient:'other@example.test'}}),/invoice_released_dispatch_immutable/);
    const reverseEndpoint=`/api/invoices/${reverseReleaseId}/email-dispatches`;
    const reverse=(await request(reverseEndpoint,'POST',{...payload,recipient:'uncertain-released@example.test',idempotencyKey:randomUUID()})).body.data;
    assert.equal(reverse.status,'QUEUED');

    // The legacy queue rehearsal has its own fixture. This SMTP run consumes only the two release jobs.
    await db.invoiceDispatch.updateMany({where:{releaseInvoiceId:null},data:{nextAttemptAt:new Date(Date.now()+600000)}});
    const invoiceRequire=createRequire(resolve('services/invoice-service/package.json'));
    const procurementRequire=createRequire(resolve('services/procurement-service/package.json'));
    const nodemailer=invoiceRequire('nodemailer'),{simpleParser}=procurementRequire('mailparser');
    const {createInvoiceEmailWorker}=await import('../services/invoice-service/src/messaging/invoiceEmailWorker');
    const worker=createInvoiceEmailWorker({info(){},warn(){},error(){}},options=>nodemailer.createTransport({...options,auth:undefined,requireTLS:false,ignoreTLS:true}));
    try{assert.equal(await worker.runOnce(),2);assert.equal(await worker.runOnce(),0);}
    finally{worker.stop();}
    assert.equal(captures.length,2);
    for(const [invoiceId,recipientText]of [[standard.id,recipient],[reverseReleaseId,'uncertain-released@example.test']]){
      const capture=captures.find(message=>message.recipient.includes(`<${recipientText}>`));assert(capture);
      const message=await simpleParser(capture.mime);
      const frozen=await db.invoiceRelease.findUniqueOrThrow({where:{organizationId_invoiceId:{organizationId:'company-a',invoiceId}},include:{artifact:true}});
      assert.equal(message.attachments.length,2);
      assert.deepEqual(message.attachments.find((attachment:any)=>attachment.contentType==='application/pdf').content,frozen.pdf);
      assert.deepEqual(message.attachments.find((attachment:any)=>attachment.contentType==='application/xml').content,frozen.artifact.document);
    }
    const uncertain=await db.invoiceDispatch.findUniqueOrThrow({where:{id:reverse.id}});
    assert.equal(uncertain.status,'UNCERTAIN');assert.equal(uncertain.attempts,1);assert.equal(uncertain.nextAttemptAt,null);
    assert.equal((await request(`${reverseEndpoint}/${reverse.id}/retry`,'POST',{idempotencyKey:randomUUID(),confirmation:'RETRY_INVOICE_EMAIL'})).status,409);
    assert.equal((await db.invoice.findUniqueOrThrow({where:{id:reverseReleaseId}})).status,'RELEASED');
    assert.equal((await db.invoice.findUniqueOrThrow({where:{id:standard.id}})).status,'SENT');
    assert.equal((await request(`/api/invoices/${standard.id}/payments`)).body.data.canRecord,true);
    assert.equal((await request(`/api/invoices/${standard.id}/pdf?orientation=portrait`)).status,409);
    await dialog.getByRole('button',{name:'Versandstand prüfen',exact:true}).click();
    await expect(dialog.getByText('Vom Mailserver angenommen',{exact:true})).toBeVisible();
    if(!desktopMode){
      const viewport=page.viewportSize();await page.setViewportSize({width:390,height:844});
      assert(await dialog.evaluate((node:HTMLElement)=>node.scrollWidth<=node.clientWidth+1));
      const alignment=await dialog.getByRole('heading',{name:'Versand der freigegebenen Rechnung'}).evaluate((title:HTMLElement)=>{
        const description=title.parentElement?.querySelector('p');
        return [getComputedStyle(title).textAlign,description&&getComputedStyle(description).textAlign];
      });
      assert.deepEqual(alignment,['left','left']);
      await page.screenshot({path:resolve(directory,'released-email-narrow.png')});
      await page.setViewportSize(viewport);
    }
    await dialog.getByRole('button',{name:'Schließen',exact:true}).click();
    await expect(card.getByText('Versendet',{exact:true})).toBeVisible();
    await expect(card.getByRole('button',{name:'Freigegebene Dateien',exact:true})).toBeVisible();
    checks.push('released-email-real-loopback-smtp-original-mime-bytes-role-concurrency-recovery-and-uncertain-no-resend');
  }finally{
    for(const [key,value]of Object.entries(prior)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
    await new Promise<void>(done=>smtp.close(()=>done()));
  }
}

async function rehearseXmlArtifacts({db,page,expect,invoice,financialBefore,openCheck,path,request,user,foreign,base,managerToken,directory,validatorWork,checks,desktopMode,desktop,cancellationRun}:any){
  const endpoint=`/api/invoices/${invoice.id}/xml-artifacts`,hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
  const readinessPath=`/api/invoices/${invoice.id}/xml-release-readiness`;
  const source=(await request(`/api/invoices/${invoice.id}/xml-preview`)).body.data;assert.equal(source.ready,true);
  const input={expectedFingerprint:source.fingerprint,idempotencyKey:randomUUID(),confirmation:'SAVE_INVOICE_XML_CHECKPOINT'};
  const raw=async(url:string,method='GET',body?:unknown,bearer=managerToken)=>{
    const response=await fetch(base+url,{method,headers:{authorization:`Bearer ${bearer}`,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(75000)});
    const bytes=Buffer.from(await response.arrayBuffer());return{status:response.status,headers:response.headers,bytes,body:response.headers.get('content-type')?.includes('application/json')?JSON.parse(bytes.toString()):null};
  };
  for(const [bearer,status]of [[user,403],[foreign,404]]){
    assert.equal((await request(endpoint,'GET',undefined,bearer)).status,status);assert.equal((await request(endpoint,'POST',input,bearer)).status,status);
    assert.equal((await request(readinessPath,'GET',undefined,bearer)).status,status);
  }
  assert.equal((await raw(`${readinessPath}?release=true`)).status,400);
  const checkReadiness=async(expected:string)=>{
    const reply=await raw(readinessPath);
    assert.equal(reply.status,200);
    assert.equal(reply.headers.get('cache-control'),'private, no-store');
    const view=reply.body.data;
    assert.equal(view.invoiceId,invoice.id);
    assert.equal(view.state,expected);
    assert.equal(view.releaseAvailable,false);
    assert.equal(Boolean(view.evidence),expected==='TECHNICAL_EVIDENCE_PRESENT');
    assert.deepEqual(view.issues,[]);
    return view;
  };
  for(const patch of [{xml:'<Invoice/>'},{organizationId:'company-b'},{confirmation:'FINALIZE'},{idempotencyKey:'bad'}])assert.equal((await request(endpoint,'POST',{...input,...patch})).status,400);
  assert.equal((await request(endpoint,'POST',{...input,expectedFingerprint:'0'.repeat(64)})).status,409);
  assert.equal(await db.invoiceXmlArtifact.count({where:{invoiceId:invoice.id}}),0);checks.push('artifact-role-tenant-input-and-stale-source-guards');
  await openCheck();let dialog=page.getByRole('dialog',{name:`E-Rechnung prüfen · ${invoice.number}`,exact:true});let panel=dialog.getByRole('region',{name:'Gespeicherte XML-Prüfkopien',exact:true});
  const readiness=()=>dialog.getByRole('region',{name:'Freigabevoraussetzungen',exact:true});
  const checkReadinessInUi=async(text:string)=>{
    await readiness().getByRole('button',{name:'Freigabevoraussetzungen prüfen',exact:true}).click();
    await expect(readiness().getByRole('status')).toContainText(text);
  };
  await expect(panel.getByText('Noch keine XML-Prüfkopie gespeichert.',{exact:true})).toBeVisible();await expect(panel.getByRole('button',{name:'Prüfen und Prüfkopie speichern',exact:true})).toBeDisabled();
  await checkReadiness('CHECKPOINT_MISSING');
  await checkReadinessInUi('XML-Prüfkopie fehlt');
  let posts=0;const match=(url:URL)=>url.pathname===endpoint;
  const lose=async(route:any)=>{if(route.request().method()!=='POST')return route.continue();posts++;const reply=await route.fetch({maxRetries:0,timeout:75000});assert.equal(reply.status(),201);await route.abort('failed');};
  await page.route(match,lose);try{await panel.getByRole('checkbox',{name:'Diesen Rechnungsstand prüfen und als XML-Prüfkopie speichern.',exact:true}).check();await panel.getByRole('button',{name:'Prüfen und Prüfkopie speichern',exact:true}).click();await expect(panel.getByRole('alert')).toContainText('Speichern nicht bestätigt',{timeout:75000});}finally{await page.unroute(match,lose);}
  assert.equal(posts,1);let saved=await db.invoiceXmlArtifact.findFirstOrThrow({where:{invoiceId:invoice.id}});assert.equal(saved.version,1);assert.equal(saved.sourceFingerprint,source.fingerprint);
  assert.equal(hash(saved.document),saved.manifest.validation.documentSha256);assert.equal(hash(saved.reportXml),saved.manifest.validation.reportXmlSha256);assert.equal(hash(saved.reportHtml),saved.manifest.validation.reportHtmlSha256);
  assert.equal(saved.manifest.validation.accepted,true);assert.equal(saved.manifest.disposition,'VALIDATED_XML_DRAFT');
  const failRead=async(route:any)=>{if(route.request().method()!=='GET')return route.continue();await route.abort('failed');};
  await page.route(match,failRead);try{await panel.getByRole('button',{name:'Speicherstand prüfen',exact:true}).click();await expect(panel.getByRole('alert')).toContainText('konnte nicht bestätigt');await expect(panel.getByRole('button',{name:'Prüfen und Prüfkopie speichern',exact:true})).toBeDisabled();}finally{await page.unroute(match,failRead);}
  await panel.getByRole('button',{name:'Speicherstand prüfen',exact:true}).click();await expect(panel.getByText('Gespeicherten Stand 1 gefunden.',{exact:true})).toBeVisible();assert.equal(await db.invoiceXmlArtifact.count({where:{invoiceId:invoice.id}}),1);
  checks.push('artifact-real-ui-lost-commit-recovery-and-failed-read-without-second-write');
  const replay={...input,idempotencyKey:saved.idempotencyKey};
  const repeated=await Promise.all([request(endpoint,'POST',replay),request(endpoint,'POST',replay)]);assert(repeated.every((r:any)=>r.status===200&&r.body.replayed&&r.body.data.id===saved.id));
  assert.equal((await request(endpoint,'POST',{...replay,expectedFingerprint:'f'.repeat(64)})).status,409);
  await assert.rejects(db.$executeRawUnsafe('UPDATE "InvoiceXmlArtifact" SET "manifestHash"=$1 WHERE "id"=$2','0'.repeat(64),saved.id),/immutable/);
  await assert.rejects(db.$executeRawUnsafe('DELETE FROM "InvoiceXmlArtifact" WHERE "id"=$1',saved.id),/immutable/);
  await assert.rejects(db.invoiceXmlArtifact.create({data:{...saved,id:randomUUID(),organizationId:'company-b',version:2,idempotencyKey:randomUUID()}}));
  await assert.rejects(db.invoiceXmlArtifact.create({data:{...saved,id:randomUUID(),version:3,idempotencyKey:randomUUID()}}),/version_conflict/);
  checks.push('artifact-idempotent-replay-sql-immutable-history-and-cross-tenant-version-guards');
  await dialog.getByRole('button',{name:'Schließen',exact:true}).click();await page.reload();await page.getByRole('tab',{name:'Rechnungen',exact:true}).click();await openCheck();dialog=page.getByRole('dialog',{name:`E-Rechnung prüfen · ${invoice.number}`,exact:true});panel=dialog.getByRole('region',{name:'Gespeicherte XML-Prüfkopien',exact:true});
  await expect(panel.getByText('Prüfkopie · Stand 1',{exact:true})).toBeVisible();
  const verified=await checkReadiness('TECHNICAL_EVIDENCE_PRESENT');
  assert.deepEqual(verified.evidence,{
    artifactId:saved.id,version:1,detailsVersion:source.detailsVersion,
    validatedAt:saved.createdAt.toISOString(),warnings:saved.manifest.validation.warnings,
  });
  const viewport=page.viewportSize();
  if(!desktopMode)await page.setViewportSize({width:390,height:844});
  await checkReadinessInUi('Technischer Nachweis bestätigt');
  await expect(readiness().getByRole('status')).toContainText('Die fachliche Prüfung und die endgültige Rechnungsfreigabe stehen noch aus.');
  assert(await dialog.evaluate((el:HTMLElement)=>el.scrollWidth<=el.clientWidth+1));
  if(!desktopMode){
    await readiness().getByRole('status').scrollIntoViewIfNeeded();
    await page.screenshot({path:resolve(directory,'release-readiness-narrow.png')});
    await page.setViewportSize(viewport);
  }
  const filename='saved-xml-checkpoint-v1.xml',savedPath=resolve(directory,filename),suggested=`${invoice.number}-Pruefkopie-v1.xml`;
  if(desktop){
    await desktop.evaluate(({BrowserWindow}:any,target:string)=>{const session=BrowserWindow.getAllWindows().find((window:any)=>!window.isDestroyed()).webContents.session;(globalThis as any).__invoiceXmlArtifactDownload={state:'waiting'};session.once('will-download',(_event:any,item:any)=>{item.setSavePath(target);item.once('done',(_done:any,state:string)=>{(globalThis as any).__invoiceXmlArtifactDownload={state,filename:item.getFilename()};});});},savedPath);
    await panel.getByRole('button',{name:'XML-Prüfkopie Stand 1 herunterladen',exact:true}).click();await expect.poll(async()=>(await desktop.evaluate(()=>(globalThis as any).__invoiceXmlArtifactDownload)).state,{timeout:30000}).toBe('completed');assert.equal((await desktop.evaluate(()=>(globalThis as any).__invoiceXmlArtifactDownload)).filename,suggested);
  }else{const download=page.waitForEvent('download');await panel.getByRole('button',{name:'XML-Prüfkopie Stand 1 herunterladen',exact:true}).click();const file=await download;assert.equal(file.suggestedFilename(),suggested);assert.equal(await file.failure(),null);await file.saveAs(savedPath);}
  assert.deepEqual(await readFile(savedPath),saved.document);
  const downloadPath=`${endpoint}/${saved.id}/document?manifestHash=${saved.manifestHash}`;
  const actual=await raw(downloadPath);assert.equal(actual.status,200);assert.deepEqual(actual.bytes,saved.document);assert(actual.headers.get('content-disposition')?.includes('Pruefkopie-v1.xml'));assert.equal(actual.headers.get('cache-control'),'private, no-store');
  for(const [bearer,status]of [[user,403],[foreign,404]])assert.equal((await raw(downloadPath,'GET',undefined,bearer)).status,status);
  assert.equal((await raw(downloadPath.replace(saved.manifestHash,'0'.repeat(64)))).status,409);
  if(!desktopMode||!cancellationRun)await page.screenshot({path:resolve(directory,'artifact-persisted-and-download.png')});
  if(!desktopMode){const viewport=page.viewportSize();await page.setViewportSize({width:390,height:844});await panel.getByText('Prüfkopie · Stand 1',{exact:true}).scrollIntoViewIfNeeded();assert(await dialog.evaluate((el:HTMLElement)=>el.scrollWidth<=el.clientWidth+1));await page.screenshot({path:resolve(directory,'artifact-narrow.png')});await page.setViewportSize(viewport);}
  checks.push('artifact-reload-and-authenticated-ui-download-preserve-original-bytes-and-hash');
  await dialog.getByRole('button',{name:'Schließen',exact:true}).click();await expect.poll(async()=>(await readdir(validatorWork)).length).toBe(0);
  const attempted={...input,idempotencyKey:randomUUID()},saving=raw(endpoint,'POST',attempted);void saving.catch(()=>undefined);
  await expect.poll(async()=>(await readdir(validatorWork)).filter((name:string)=>name.startsWith('validation-')).length,{timeout:15000}).toBeGreaterThan(0);
  const facts=(await request(path)).body.data;assert.equal((await request(path,'POST',{details:{...facts.details,buyerReference:'CHANGED-DURING-ARTIFACT-SAVE'},expectedVersion:facts.version,idempotencyKey:randomUUID(),confirmation:'SAVE_INVOICE_EINVOICE_DETAILS'})).status,201);
  assert.equal((await saving).status,409);assert.equal(await db.invoiceXmlArtifact.count({where:{invoiceId:invoice.id}}),1);
  const history=(await request(endpoint)).body.data;assert.equal(history.records[0].current,false);
  await checkReadiness('CHECKPOINT_STALE');
  await openCheck();
  await checkReadinessInUi('XML-Prüfkopie gehört zu einem früheren Stand');
  await dialog.getByRole('button',{name:'Schließen',exact:true}).click();
  const historical=await raw(downloadPath);assert.equal(historical.status,200);assert.deepEqual(historical.bytes,saved.document);
  checks.push('artifact-source-change-during-real-validator-discards-save-and-retains-old-copy');
  const fresh=(await request(`/api/invoices/${invoice.id}/xml-preview`)).body.data;
  const secondInput={...input,idempotencyKey:randomUUID(),expectedFingerprint:fresh.fingerprint};
  const second=await raw(endpoint,'POST',secondInput);assert.equal(second.status,201);assert.equal(second.body.data.version,2);assert.notEqual(second.body.data.validation.documentSha256,saved.manifest.validation.documentSha256);
  assert.equal((await checkReadiness('TECHNICAL_EVIDENCE_PRESENT')).evidence.version,2);
  checks.push('artifact-release-readiness-read-only-current-evidence-missing-stale-role-and-tenant-guards');
  const after=(await request(endpoint)).body.data;assert.deepEqual(after.records.map((r:any)=>[r.version,r.current]),[[2,true],[1,false]]);
  assert.deepEqual((await db.invoiceXmlArtifact.findUniqueOrThrow({where:{id:saved.id}})).document,saved.document);
  assert.equal(JSON.stringify(await db.invoice.findUniqueOrThrow({where:{id:invoice.id},include:{items:true}})),financialBefore);
  checks.push('artifact-new-version-keeps-old-evidence-and-original-financial-values');
  await writeFile(resolve(directory,'artifact-result.json'),JSON.stringify({checks:checks.filter((value:string)=>value.startsWith('artifact-')),versions:after.records,firstDocumentSha256:hash(saved.document),immutableSql:true,lostResponseRecoveredWithoutSecondWrite:true,staleSaveRejected:true,originalBytesDownloaded:true,financialValuesUnchanged:true,finalized:false,externalDeliveries:0},null,2)+'\n');
}


async function rehearseRefunds({db,page,card,expect,request,standard,manager,reader,foreign,directory,checks,desktopMode}:any){
  const prior=process.env.INVOICE_REFUND_PILOT_ENABLED;
  const endpoint=`/api/invoices/${standard.id}/refunds`,historyPath=`/api/invoices/${standard.id}/payments`;
  const reportPath=`/api/invoices/management-report?year=${today().slice(0,4)}`;
  const original=JSON.stringify(await db.invoice.findUnique({where:{id:standard.id},include:{payments:true,cancellationBooking:true}}));
  const input={amount:'100.00',paymentDate:today(),method:'BANK_TRANSFER',reference:'REFUND-LAB-001',idempotencyKey:randomUUID(),confirmation:'RECORD_MANUAL_REFUND',expectedOutstandingAmount:'441.66'};
  try{
    process.env.INVOICE_REFUND_PILOT_ENABLED='false';assert.equal((await request(endpoint,'POST',input)).status,403);
    process.env.INVOICE_REFUND_PILOT_ENABLED='true';
    assert.equal((await request(endpoint,'POST',input,foreign)).status,404);
    assert.equal((await request(endpoint,'POST',{...input,organizationId:'company-b'})).status,400);
    assert.equal((await request(endpoint,'POST',{...input,paymentDate:'2099-01-01'})).status,400);
    assert.equal((await request(endpoint,'POST',{...input,paymentDate:'1900-01-01'})).status,400);
    assert.equal((await request(endpoint,'POST',{...input,amount:'441.67'})).status,409);
    const first=await request(endpoint,'POST',input,manager);assert.equal(first.status,201);
    assert.equal(first.body.data.refunds.outstandingAmount,'341.66');assert.equal(first.body.data.receivedAmount,'441.66');
    const id=first.body.entryId;
    assert(!('requestHash' in first.body.data.refunds.entries[0]));assert(!('idempotencyKey' in first.body.data.refunds.entries[0]));
    assert.equal((await request(endpoint,'POST',input,manager)).status,200);
    assert.equal((await request(endpoint,'POST',{...input,amount:'99.00'},manager)).status,409);
    assert.equal((await request(endpoint,'POST',{...input,idempotencyKey:randomUUID()},manager)).status,409);
    assert.equal((await request(endpoint,'POST',{...input,idempotencyKey:randomUUID(),expectedOutstandingAmount:'341.66'},manager)).status,409);
    assert.equal(await db.invoiceRefund.count(),1);
    await assert.rejects(db.invoiceRefund.update({where:{id},data:{amount:'1.00'}}),/invoice_refund_immutable/);
    await assert.rejects(db.invoiceRefund.delete({where:{id}}),/invoice_refund_immutable/);
    const stored=await db.invoiceRefund.findUniqueOrThrow({where:{id}});
    await assert.rejects(db.invoiceRefund.create({data:{...stored,id:randomUUID(),idempotencyKey:randomUUID(),amount:'341.67'}}),/invoice_refund_exceeds_credit/);
    if(process.argv.includes('--invoice-refund-bank-match-evidence')||process.argv.includes('--invoice-bank-refund-creation-evidence')||process.argv.includes('--invoice-refund-allocation-review-evidence'))await rehearseBankRefundMatch({db,page,expect,request,standard,manager,reader,foreign,directory,checks,desktopMode,refundId:id});
    if(process.argv.includes('--invoice-bank-refund-creation-evidence')||process.argv.includes('--invoice-refund-allocation-review-evidence'))await rehearseBankRefundCreation({db,page,expect,request,standard,manager,reader,foreign,directory,checks,desktopMode});
    const countBeforeCorrection=await db.invoiceRefund.count();
    const correction={reason:'Synthetischen Belegbezug korrigiert',idempotencyKey:randomUUID(),confirmation:'REVERSE_MANUAL_REFUND',expectedOutstandingAmount:'341.66'};
    const reversalPath=`${endpoint}/${id}/reversals`;
    assert.equal((await request(reversalPath,'POST',{...correction,reason:'kurz'})).status,400);
    const corrected=await request(reversalPath,'POST',correction,manager);assert.equal(corrected.status,201);
    assert.equal(corrected.body.data.refunds.outstandingAmount,'441.66');assert.equal(corrected.body.data.refunds.entries[0].reversed,true);
    assert.equal((await request(reversalPath,'POST',correction,manager)).status,200);
    assert.equal((await request(reversalPath,'POST',{...correction,idempotencyKey:randomUUID(),expectedOutstandingAmount:'441.66'})).status,409);
    const committed=await request(endpoint,'POST',{...input,idempotencyKey:randomUUID(),reference:'REFUND-LAB-002'});assert.equal(committed.status,201);
    assert.deepEqual((await request(reportPath)).body.data.customerCredits,{grossAmount:'341.66',count:1});
    await card.getByRole('button',{name:'Rückzahlungen',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:`Rückzahlungen · ${standard.number}`,exact:true});
    await expect(dialog.getByText('Zur Erstattung offen',{exact:true})).toBeVisible();
    await expect(dialog.getByRole('region',{name:'Kundenguthaben'})).toContainText('341,66');
    await dialog.getByRole('textbox',{name:'Betrag in Euro',exact:true}).fill('50,00');
    await dialog.getByRole('textbox',{name:'Belegbezug / Referenz',exact:true}).fill('REFUND-LAB-UI');
    await dialog.getByRole('checkbox',{name:'Tatsächliche Rückzahlung bestätigen',exact:true}).check();
    const loseResponse=async(route:any)=>{const response=await route.fetch({maxRetries:0});assert.equal(response.status(),201);await route.abort('failed');};
    const matches=(url:URL)=>url.pathname===endpoint;
    await page.route(matches,loseResponse);
    try{await dialog.getByRole('button',{name:'Geprüfte Rückzahlung speichern',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('Speicherung konnte nicht bestätigt');}
    finally{await page.unroute(matches,loseResponse);}
    await expect(dialog.getByRole('textbox',{name:'Betrag in Euro',exact:true})).toBeDisabled();
    await dialog.getByRole('button',{name:'Vorgang erneut bestätigen',exact:true}).click();
    await expect(dialog.getByRole('status')).toContainText('Gespeichert.');
    assert.equal(await db.invoiceRefund.count(),countBeforeCorrection+3);
    assert.equal((await request(historyPath)).body.data.refunds.outstandingAmount,'291.66');
    if(!desktopMode){const viewport=page.viewportSize();await page.setViewportSize({width:390,height:844});await dialog.locator('[data-dialog-body]').evaluate((node:HTMLElement)=>{node.scrollTop=0;});await page.screenshot({path:resolve(directory,'refund-partial-narrow.png')});await page.setViewportSize(viewport);}
    await dialog.getByRole('button',{name:'Dialog schließen',exact:true}).click();
    const final={...input,amount:'291.66',expectedOutstandingAmount:'291.66',reference:'REFUND-LAB-FINAL',idempotencyKey:randomUUID()};
    const race=await Promise.all([request(endpoint,'POST',final),request(endpoint,'POST',{...final,idempotencyKey:randomUUID(),reference:'REFUND-LAB-RACE'})]);
    assert.deepEqual(race.map(row=>row.status).sort(),[201,409]);
    const paid=(await request(historyPath)).body.data;
    assert.equal(paid.refunds.outstandingAmount,'0.00');assert.equal(paid.refunds.refundedAmount,'441.66');assert.equal(paid.refunds.canRecord,false);
    assert.equal(paid.receivedAmount,'441.66');assert.equal(paid.balanceAmount,'0.00');assert.equal(paid.status,'CANCELLED');
    assert.deepEqual((await request(reportPath)).body.data.customerCredits,{grossAmount:'0.00',count:0});
    const detail=(await request(`/api/invoices/management-report/documents/invoice/${standard.id}`)).body.data;
    assert.equal(detail.refundedAmount,'441.66');assert.equal(detail.outstandingRefundAmount,'0.00');
    const listed=(await request('/api/invoices')).body.data.find((row:any)=>row.id===standard.id);assert.equal(listed.outstandingRefundAmount,'0.00');assert.equal(listed.refundDueAmount,'441.66');
    process.env.INVOICE_REFUND_PILOT_ENABLED='false';
    assert.equal((await request(endpoint,'POST',input,manager)).status,200);
    assert.equal((await request(historyPath)).body.data.refunds.enabled,false);
    assert.equal(JSON.stringify(await db.invoice.findUnique({where:{id:standard.id},include:{payments:true,cancellationBooking:true}})),original);
    await page.reload();await card.getByRole('button',{name:'Rückzahlungen',exact:true}).click();
    await expect(page.getByRole('dialog').getByText(/Rückzahlung vollständig erfasst/)).toBeVisible();
    if(!desktopMode)await page.screenshot({path:resolve(directory,'refund-settled.png')});
    await page.getByRole('dialog').getByRole('button',{name:'Dialog schließen',exact:true}).click();
    checks.push('refund-partial-correction-immutable-history-lost-response-race-exact-credit-and-zero-management-balance');
  }finally{if(prior===undefined)delete process.env.INVOICE_REFUND_PILOT_ENABLED;else process.env.INVOICE_REFUND_PILOT_ENABLED=prior;}
}

async function rehearseBankRefundMatch({db,page,expect,request,standard,manager,reader,foreign,directory,checks,desktopMode,refundId}:any){
  const prior=process.env.BANK_REFUND_MATCH_PILOT_ENABLED;
  const historyPath=`/api/invoices/${standard.id}/payments`,refundUndo=`/api/invoices/${standard.id}/refunds/${refundId}/reversals`;
  const reportPath=`/api/invoices/management-report?year=${today().slice(0,4)}`;
  const before=(await request(historyPath)).body.data,reportBefore=(await request(reportPath)).body.data;
  const yesterday=new Date(new Date(today()+'T00:00:00Z').getTime()-86400000).toISOString().slice(0,10);
  const sourceCsv='Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung'+[
    `REFUND-A;${today()};Laborkunde;${standard.number};-100,00;EUR`,`REFUND-B;${today()};Laborkunde;Parallel;-100,00;EUR`,
    `REFUND-WRONG;${today()};Laborkunde;Wrong;-99,00;EUR`,`REFUND-POSITIVE;${today()};Laborkunde;Incoming;100,00;EUR`,
    `REFUND-DATE;${yesterday};Laborkunde;Wrong date;-100,00;EUR`,`REFUND-CAP;${today()};Laborkunde;Capacity;-100,00;EUR`,
  ].map(row=>'\n'+row).join('');
  const imported=await request('/api/invoices/bank-statement-imports','POST',{accountIban:'DE89370400440532013000',fileName:'refund-bank-labor.csv',sourceCsv,expectedSourceSha256:createHash('sha256').update(sourceCsv).digest('hex'),confirmation:'IMPORT_BANK_STATEMENT_FOR_REVIEW',idempotencyKey:randomUUID()});
  assert.equal(imported.status,201);
  const [a,b,wrong,positive,wrongDate,capacity]=imported.body.data.entries.map((row:any)=>row.entryId);
  const path=(id=a)=>`/api/invoices/bank-statement-entries/${id}/refund-matches`;
  const link=()=>({invoiceId:standard.id,refundId,reason:'Bankoriginal, Kunde und Rückzahlung geprüft',idempotencyKey:randomUUID(),confirmation:'LINK_EXISTING_BANK_REFUND'});
  const undo=()=>({reason:'Synthetische Zuordnung korrigiert',idempotencyKey:randomUUID(),confirmation:'UNLINK_BANK_REFUND'});
  try{
    process.env.BANK_REFUND_MATCH_PILOT_ENABLED='false';
    const disabled=await request(path());assert.equal(disabled.status,200);assert.equal(disabled.body.data.canLink,false);assert.equal((await request(path(),'POST',link())).status,403);
    process.env.BANK_REFUND_MATCH_PILOT_ENABLED='true';
    const read=await request(path());assert.equal(read.status,200);assert.equal(read.body.data.matchKind,'REFUND');assert.equal(read.body.data.canCreateReceipt,false);assert.equal(read.body.data.candidates[0].paymentId,refundId);assert.equal(read.body.data.candidates[0].amount,'100.00');
    assert.equal((await request(path(),'GET',undefined,reader)).status,403);assert.equal((await request(path(),'POST',link(),reader)).status,403);
    assert.equal((await request(path(),'GET',undefined,foreign)).status,404);assert.equal((await request(path(),'POST',link(),foreign)).status,404);
    assert.equal((await request(path()+'?invoiceNumber=UNRELATED')).body.data.candidates.length,0);
    for(const patch of [{confirmation:'LINK_EXISTING_BANK_RECEIPT'},{paymentId:refundId},{amount:'1.00'},{organizationId:'company-b'}])assert.equal((await request(path(),'POST',{...link(),...patch})).status,400);
    for(const id of [wrong,positive,wrongDate]){assert.equal((await request(path(id))).body.data.candidates.length,0);assert.equal((await request(path(id),'POST',link())).status,409);}
    await page.getByRole('button',{name:'Bankimport · Prüfliste',exact:true}).click();
    const imports=page.getByRole('dialog',{name:'Bankimport · Prüfliste',exact:true});
    await imports.getByRole('listitem').filter({hasText:'refund-bank-labor.csv'}).getByRole('button',{name:'Import ansehen',exact:true}).click();
    await imports.getByRole('listitem').filter({hasText:'Buchungs-ID: REFUND-A'}).getByRole('button',{name:'Zuordnung prüfen',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Bankabgleich Rückzahlung · REFUND-A',exact:true});
    await expect(dialog.getByRole('radio')).not.toBeChecked();await expect(dialog.getByRole('button',{name:'Neue Zahlung aus Bankbuchung',exact:true})).toHaveCount(0);
    if(!desktopMode){const viewport=page.viewportSize();await page.setViewportSize({width:390,height:844});await dialog.locator('[data-dialog-body]').evaluate((node:HTMLElement)=>{node.scrollTop=0;});assert(await dialog.locator('[data-dialog-body]').evaluate((node:HTMLElement)=>node.scrollWidth<=node.clientWidth+1));await page.screenshot({path:resolve(directory,'refund-bank-candidates-narrow.png')});await page.setViewportSize(viewport);}
    await dialog.getByRole('radio').check();await dialog.getByRole('textbox',{name:'Prüfvermerk zur Zuordnung',exact:true}).fill('Bankoriginal und Kunden-Rückzahlung geprüft');
    await dialog.getByRole('checkbox').check();
    const loseResponse=async(route:any)=>{const response=await route.fetch({maxRetries:0});assert.equal(response.status(),201);await route.abort('failed');};
    const matches=(url:URL)=>url.pathname===path();
    await page.route(matches,loseResponse);
    try{await dialog.getByRole('button',{name:'Vorhandene Rückzahlung verknüpfen',exact:true}).click();await expect(dialog.getByRole('alert')).toBeVisible();}finally{await page.unroute(matches,loseResponse);}
    await expect(dialog.getByRole('radio')).toBeDisabled();await dialog.getByRole('button',{name:'Zuordnung sicher erneut prüfen',exact:true}).click();
    await expect(dialog.getByRole('heading',{name:'Verknüpfte Rückzahlung',exact:true})).toBeVisible();
    const linked=(await request(path())).body.data,matchId=linked.activeMatchId;assert(matchId);assert.equal(await db.bankRefundMatchEvent.count(),1);
    const supplierReview=await request(`/api/invoices/bank-statement-entries/${a}/supplier-invoice-review`);
    assert.equal(supplierReview.status,200);assert.equal(supplierReview.body.data.occupiedByCustomerRefund,true);assert.deepEqual(supplierReview.body.data.candidates,[]);
    assert.deepEqual((await request(historyPath)).body.data,before);assert.equal(await db.invoiceRefund.count(),1);
    const recorded=await db.bankRefundMatchEvent.findUniqueOrThrow({where:{id:matchId}});
    await assert.rejects(db.bankRefundMatchEvent.update({where:{id:matchId},data:{reason:'Nachträglich geändert'}}),/immutable/);
    await assert.rejects(db.bankRefundMatchEvent.delete({where:{id:matchId}}),/immutable/);
    const correction={reason:'Synthetische Korrektur',idempotencyKey:randomUUID(),confirmation:'REVERSE_MANUAL_REFUND',expectedOutstandingAmount:'341.66'};
    const blocked=await request(refundUndo,'POST',correction);assert.equal(blocked.status,409);assert.equal(blocked.body.error,'invoice_refund_unlink_bank_match_first');
    const refund=await db.invoiceRefund.findUniqueOrThrow({where:{id:refundId}});
    await assert.rejects(db.invoiceRefund.create({data:{...refund,id:randomUUID(),kind:'REVERSAL',reversalOfId:refundId,note:'Direkte Korrektur muss scheitern',idempotencyKey:randomUUID(),requestHash:'a'.repeat(64)}}),/invoice_refund_unlink_bank_match_first/);
    const raw=(entryId:string)=>({...recorded,id:randomUUID(),entryId,idempotencyKey:randomUUID()});
    await assert.rejects(db.bankRefundMatchEvent.create({data:raw(b)}),/already_linked/);
    if(!desktopMode)await page.screenshot({path:resolve(directory,'refund-bank-linked.png')});
    process.env.BANK_REFUND_MATCH_PILOT_ENABLED='false';
    await dialog.getByRole('textbox',{name:'Grund für das Aufheben',exact:true}).fill('Falsche Bankbuchung im Labor gewählt');await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button',{name:'Zuordnung begründet aufheben',exact:true}).click();await expect(dialog.getByRole('status')).toContainText('Nur die Zuordnung');
    assert.equal((await request(path())).body.data.activeMatchId,null);
    await dialog.getByRole('button',{name:'Zurück zur Importliste',exact:true}).click();await page.getByRole('dialog',{name:'Bankimport · Prüfliste',exact:true}).getByRole('button',{name:'Schließen',exact:true}).click();
    process.env.BANK_REFUND_MATCH_PILOT_ENABLED='true';
    const same=link(),repeat=await Promise.all([request(path(),'POST',same,manager),request(path(),'POST',same,manager)]);assert.deepEqual(repeat.map(row=>row.status).sort(),[200,201]);
    const repeatId=repeat[0].body.data.activeMatchId;const firstUndo=undo();assert.equal((await request(path()+`/${repeatId}/reversals`,'POST',firstUndo)).status,201);assert.equal((await request(path()+`/${repeatId}/reversals`,'POST',firstUndo)).status,200);
    const race=await Promise.all([request(path(a),'POST',link()),request(path(b),'POST',link())]);assert.deepEqual(race.map(row=>row.status).sort(),[201,409]);
    const winner=race.findIndex(row=>row.status===201);assert.equal((await request(path([a,b][winner])+`/${race[winner].body.data.activeMatchId}/reversals`,'POST',undo())).status,201);
    await db.$transaction(async(tx:any)=>{for(let i=0;i<99;i++){const row=await tx.bankRefundMatchEvent.create({data:raw(capacity)});await tx.bankRefundMatchEvent.create({data:{...raw(capacity),kind:'UNLINK',reversalOfId:row.id}});}},{timeout:30000});
    const last=await request(path(capacity),'POST',link());assert.equal(last.status,201);assert.equal(last.body.data.events.length,199);assert.equal(last.body.data.linkLimitReached,true);
    process.env.BANK_REFUND_MATCH_PILOT_ENABLED='false';
    const finalUndo=await request(path(capacity)+`/${last.body.data.activeMatchId}/reversals`,'POST',undo());assert.equal(finalUndo.status,201);assert.equal(finalUndo.body.data.events.length,200);
    process.env.BANK_REFUND_MATCH_PILOT_ENABLED='true';assert.equal((await request(path(capacity),'POST',link())).status,409);
    assert.deepEqual((await request(historyPath)).body.data,before);assert.equal(await db.invoiceRefund.count(),1);
    const {generatedAt:ignored,...reportAfter}=(await request(reportPath)).body.data;const {generatedAt:old,...expectedReport}=reportBefore;assert.deepEqual(reportAfter,expectedReport);
    checks.push('bank-refund-matching-real-import-negative-direction-explicit-ui-lost-response-role-tenant-race-immutable-unlink-before-correction-100-link-capacity-and-unchanged-credit');
  }finally{if(prior===undefined)delete process.env.BANK_REFUND_MATCH_PILOT_ENABLED;else process.env.BANK_REFUND_MATCH_PILOT_ENABLED=prior;}
}

async function rehearseBankRefundCreation({db,page,expect,request,standard,manager,reader,foreign,directory,checks,desktopMode}:any){
  const prior=process.env.BANK_REFUND_CREATION_PILOT_ENABLED,priorMatching=process.env.BANK_REFUND_MATCH_PILOT_ENABLED;
  const historyPath=`/api/invoices/${standard.id}/payments`,manualPath=`/api/invoices/${standard.id}/refunds`,reportPath=`/api/invoices/management-report?year=${today().slice(0,4)}`;
  const countBefore=await db.invoiceRefund.count(),reportBefore=(await request(reportPath)).body.data;
  const yesterday=new Date(new Date(today()+'T00:00:00Z').getTime()-86400000).toISOString().slice(0,10);
  const sourceCsv='Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung'+[
    `REFUND-NEW-A;${today()};Laborkunde;${standard.number};-50,00;EUR`,`REFUND-NEW-B;${today()};Laborkunde;Parallel;-50,00;EUR`,
    `REFUND-NEW-LARGE;${today()};Laborkunde;Excess;-341,67;EUR`,`REFUND-NEW-POS;${today()};Laborkunde;Incoming;50,00;EUR`,`REFUND-NEW-DATE;${yesterday};Laborkunde;Old;-50,00;EUR`,
  ].map(row=>'\n'+row).join('');
  const sourceSha256=createHash('sha256').update(sourceCsv).digest('hex');
  const imported=await request('/api/invoices/bank-statement-imports','POST',{accountIban:'DE89370400440532013000',fileName:'bank-refund-creation-labor.csv',sourceCsv,expectedSourceSha256:sourceSha256,confirmation:'IMPORT_BANK_STATEMENT_FOR_REVIEW',idempotencyKey:randomUUID()});assert.equal(imported.status,201);
  const [a,b,large,positive,old]=imported.body.data.entries.map((row:any)=>row.entryId);
  const matchPath=(id=a)=>`/api/invoices/bank-statement-entries/${id}/refund-matches`,path=(id=a)=>matchPath(id)+'/refunds',target=(id=a)=>matchPath(id)+'/refund-target?invoiceNumber='+encodeURIComponent(standard.number);
  const input=()=>({invoiceId:standard.id,reason:'Bankoriginal und noch nicht erfasste Rückzahlung geprüft',idempotencyKey:randomUUID(),expectedOutstandingAmount:'341.66',expectedSourceSha256:sourceSha256,confirmation:'RECORD_AND_LINK_BANK_REFUND'});
  const unlink=(matchId:string)=>({reason:'Synthetische Zuordnung vor Korrektur aufgehoben',idempotencyKey:randomUUID(),confirmation:'UNLINK_BANK_REFUND'});
  const reverse=async(id:string)=>{const response=await request(`${manualPath}/${id}/reversals`,'POST',{reason:'Synthetische Erfassung zur Wiederholungsprüfung korrigiert',idempotencyKey:randomUUID(),confirmation:'REVERSE_MANUAL_REFUND',expectedOutstandingAmount:'291.66'});assert.equal(response.status,201);assert.equal(response.body.data.refunds.outstandingAmount,'341.66');};
  try{
    process.env.BANK_REFUND_MATCH_PILOT_ENABLED='true';process.env.BANK_REFUND_CREATION_PILOT_ENABLED='false';
    assert.equal((await request(matchPath())).body.data.canCreateRefund,false);assert.equal((await request(target())).status,409);assert.equal((await request(path(),'POST',input())).status,409);
    process.env.BANK_REFUND_CREATION_PILOT_ENABLED='true';
    const checked=await request(target());assert.equal(checked.status,200);assert.equal(checked.body.data.canRecord,true);assert.equal(checked.body.data.outstandingAmount,'341.66');assert.equal(checked.body.data.outstandingAfterAmount,'291.66');
    assert.equal((await request(target(),'GET',undefined,reader)).status,403);assert.equal((await request(path(),'POST',input(),reader)).status,403);
    assert.equal((await request(target(),'GET',undefined,foreign)).status,404);assert.equal((await request(path(),'POST',input(),foreign)).status,404);
    assert.equal((await request(target(large))).body.data.blockedReason,'exceeds_credit');assert.equal((await request(target(old))).body.data.blockedReason,'date_before_cancellation');assert.equal((await request(target(positive))).status,409);
    assert.equal((await request(path(),'POST',{...input(),expectedOutstandingAmount:'341.65'})).body.error,'bank_refund_credit_changed');
    assert.equal((await request(path(),'POST',{...input(),expectedSourceSha256:'0'.repeat(64)})).body.error,'bank_refund_source_changed');
    for(const patch of [{amount:'1.00'},{paymentDate:today()},{organizationId:'company-b'},{confirmation:'RECORD_AND_LINK_BANK_RECEIPT'}])assert.equal((await request(path(),'POST',{...input(),...patch})).status,400);
    const actor=await db.user.findFirstOrThrow({where:{organizationId:'company-a',role:'ADMIN',status:'ACTIVE'}});
    const sourceRow={organizationId:'company-a',invoiceId:standard.id,kind:'REFUND',sourceBankEntryId:a,amount:'50.00',paymentDate:new Date(today()+'T00:00:00Z'),method:'BANK_TRANSFER',reference:'Bankimport REFUND-NEW-A',note:'Synthetische direkte Quelle',recordedBy:actor.id,idempotencyKey:randomUUID(),requestHash:'a'.repeat(64)};
    await assert.rejects(db.invoiceRefund.create({data:sourceRow}),/bank_refund_matching_proof_required/);assert.equal(await db.invoiceRefund.count(),countBefore);
    await page.getByRole('button',{name:'Bankimport · Prüfliste',exact:true}).click();
    const imports=page.getByRole('dialog',{name:'Bankimport · Prüfliste',exact:true});
    await imports.getByRole('listitem').filter({hasText:'bank-refund-creation-labor.csv'}).getByRole('button',{name:'Import ansehen',exact:true}).click();
    await imports.getByRole('listitem').filter({hasText:'Buchungs-ID: REFUND-NEW-A'}).getByRole('button',{name:'Zuordnung prüfen',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Bankabgleich Rückzahlung · REFUND-NEW-A',exact:true});
    await dialog.getByRole('button',{name:'Neue Rückzahlung aus Bankbuchung',exact:true}).click();
    await dialog.getByRole('textbox',{name:'Genaue Rechnungsnummer für Rückzahlung',exact:true}).fill(standard.number);
    await dialog.getByRole('button',{name:'Stornobeleg und Guthaben prüfen',exact:true}).click();
    await expect(dialog.getByRole('region',{name:'Geprüfter Stornobeleg',exact:true})).toContainText('291,66');
    if(!desktopMode){const viewport=page.viewportSize();await page.setViewportSize({width:390,height:844});await dialog.getByRole('region',{name:'Geprüfter Stornobeleg',exact:true}).scrollIntoViewIfNeeded();assert(await dialog.locator('[data-dialog-body]').evaluate((node:HTMLElement)=>node.scrollWidth<=node.clientWidth+1));await page.screenshot({path:resolve(directory,'bank-refund-creation-narrow.png')});await page.setViewportSize(viewport);}
    await dialog.getByRole('textbox',{name:'Prüfvermerk zur neuen Rückzahlung',exact:true}).fill('Ausgang, Kunde und offenes Stornoguthaben geprüft');await dialog.getByRole('checkbox').check();
    let uiInput:any;const matches=(url:URL)=>url.pathname===path();
    const loseResponse=async(route:any)=>{uiInput=route.request().postDataJSON();const response=await route.fetch({maxRetries:0});assert.equal(response.status(),201);await route.abort('failed');};
    await page.route(matches,loseResponse);try{await dialog.getByRole('button',{name:'Neue Rückzahlung erfassen und verknüpfen',exact:true}).click();await expect(dialog.getByRole('alert')).toBeVisible();}finally{await page.unroute(matches,loseResponse);}
    await expect(dialog.getByRole('textbox',{name:'Genaue Rechnungsnummer für Rückzahlung',exact:true})).toBeDisabled();
    process.env.BANK_REFUND_CREATION_PILOT_ENABLED='false';await dialog.getByRole('button',{name:'Diesen Rückzahlungsvorgang sicher erneut prüfen',exact:true}).click();
    await expect(dialog.getByRole('status')).toContainText('keine weitere Rückzahlung');await expect(dialog.getByRole('status')).toContainText('291,66');await expect(dialog.getByRole('status')).toBeInViewport({ratio:1});
    const first=(await request(matchPath())).body.data,firstRefund=first.originRefundId;assert(firstRefund);assert.equal(await db.invoiceRefund.count(),countBefore+1);
    const replay=await request(path(),'POST',uiInput);assert.equal(replay.status,200);assert.equal(replay.body.entryId,firstRefund);
    const reportWithRefund=(await request(reportPath)).body.data;
    assert.equal(reportWithRefund.customerCredits.grossAmount,'291.66');
    const cents=(value:string)=>BigInt(value.replace('.',''));
    assert.equal(cents(reportWithRefund.bankPayments.yearTotals.customerRefunds)-cents(reportBefore.bankPayments.yearTotals.customerRefunds),5000n);
    const manual={amount:'50.00',paymentDate:today(),method:'BANK_TRANSFER',reference:'Anderer manueller Bezug',idempotencyKey:randomUUID(),confirmation:'RECORD_MANUAL_REFUND',expectedOutstandingAmount:'291.66'};
    assert.equal((await request(manualPath,'POST',manual)).body.error,'invoice_refund_bank_duplicate_review');
    if(!desktopMode)await page.screenshot({path:resolve(directory,'bank-refund-creation-saved.png')});
    await dialog.getByRole('button',{name:'Zurück zur Importliste',exact:true}).click();await page.getByRole('dialog',{name:'Bankimport · Prüfliste',exact:true}).getByRole('button',{name:'Schließen',exact:true}).click();
    assert.equal((await request(matchPath()+`/${first.activeMatchId}/reversals`,'POST',unlink(first.activeMatchId))).status,201);
    process.env.BANK_REFUND_CREATION_PILOT_ENABLED='true';
    const detached=(await request(matchPath())).body.data;assert.equal(detached.originRefundId,firstRefund);assert.equal(detached.canCreateRefund,false);assert.equal(detached.candidates[0].paymentId,firstRefund);
    assert.equal((await request(path(),'POST',input())).status,409);assert.equal((await request(path(b),'POST',input())).body.error,'bank_refund_existing_refund');
    const stored=await db.invoiceRefund.findUniqueOrThrow({where:{id:firstRefund}});
    await assert.rejects(db.invoiceRefund.create({data:{...stored,id:randomUUID(),sourceBankEntryId:null,reference:'Manuell dupliziert',idempotencyKey:randomUUID()}}),/invoice_refund_bank_duplicate_review/);
    assert.equal((await request(matchPath(b),'POST',{invoiceId:standard.id,refundId:firstRefund,reason:'Falschen Ursprung prüfen',idempotencyKey:randomUUID(),confirmation:'LINK_EXISTING_BANK_REFUND'})).status,409);
    await reverse(firstRefund);
    assert.equal((await request(matchPath())).body.data.canCreateRefund,true);
    const same=input(),twice=await Promise.all([request(path(),'POST',same,manager),request(path(),'POST',same,manager)]);assert.deepEqual(twice.map(row=>row.status).sort(),[200,201]);assert.equal(twice[0].body.entryId,twice[1].body.entryId);
    const second=twice[0];assert.equal((await request(matchPath()+`/${second.body.data.activeMatchId}/reversals`,'POST',unlink(second.body.data.activeMatchId))).status,201);await reverse(second.body.entryId);
    const race=await Promise.all([request(path(a),'POST',input()),request(path(b),'POST',input())]);assert.deepEqual(race.map(row=>row.status).sort(),[201,409]);
    const winner=race.findIndex(row=>row.status===201),saved=race[winner];assert.equal((await request(matchPath([a,b][winner])+`/${saved.body.data.activeMatchId}/reversals`,'POST',unlink(saved.body.data.activeMatchId))).status,201);await reverse(saved.body.entryId);
    assert.equal(await db.invoiceRefund.count(),countBefore+6);
    const final=(await request(historyPath)).body.data;assert.equal(final.refunds.outstandingAmount,'341.66');assert.equal(final.refunds.refundedAmount,'100.00');assert.equal(final.receivedAmount,'441.66');assert.equal(final.balanceAmount,'0.00');
    const {generatedAt:ignored,...after}=(await request(reportPath)).body.data;const {generatedAt:oldTime,...expected}=reportBefore;assert.deepEqual(after,expected);
    checks.push('bank-refund-creation-real-ui-lost-response-atomic-proof-source-origin-stale-credit-duplicate-review-role-tenant-concurrency-and-correction-roundtrip');
  }finally{if(prior===undefined)delete process.env.BANK_REFUND_CREATION_PILOT_ENABLED;else process.env.BANK_REFUND_CREATION_PILOT_ENABLED=prior;if(priorMatching===undefined)delete process.env.BANK_REFUND_MATCH_PILOT_ENABLED;else process.env.BANK_REFUND_MATCH_PILOT_ENABLED=priorMatching;}
}

async function rehearseRefundAllocationReview({db,page,expect,request,standard,manager,reader,foreign,directory,checks,desktopMode}:any){
  const flags={INVOICE_REFUND_PILOT_ENABLED:'true',BANK_REFUND_MATCH_PILOT_ENABLED:'true',BANK_REFUND_CREATION_PILOT_ENABLED:'true',BANK_REFUND_ALLOCATION_REVIEW_PILOT_ENABLED:'true',BANK_REFUND_ALLOCATION_BOOKING_PILOT_ENABLED:'false',INVOICE_RELEASE_EMAIL_PILOT_ENABLED:'true'};
  const {smtp,captures,env:configuration}=await startInvoiceSmtp();const environment={...flags,...configuration},prior=Object.fromEntries(Object.keys(environment).map(key=>[key,process.env[key]]));
  const fixture=await db.invoice.findUniqueOrThrow({where:{id:standard.id}}),originalDetails=(await request(`/api/invoices/${standard.id}/e-invoice-details`)).body.data.details;
  const sourceInvoices:any[]=[];
  try{
    Object.assign(process.env,environment);
    for(let index=0;index<2;index++){
      const created=await request('/api/invoices','POST',{projectId:fixture.projectId,customerId:fixture.customerId,issueDate:fixture.issueDate.toISOString().slice(0,10),dueDate:fixture.dueDate.toISOString().slice(0,10),idempotencyKey:randomUUID(),items:[{description:'Synthetischer Beleg für Sammelprüfung '+(index+1),quantity:1,unit:'Stk.',unitPrice:100,taxRate:19}]});
      assert.equal(created.status,201);const invoice=created.body.data;
      const initial=(await request(`/api/invoices/${invoice.id}/e-invoice-details`)).body.data;
      const facts={...originalDetails,buyerReference:'ALLOCATION-READ-ONLY-'+(index+1),payment:{meansCode:'58',iban:initial.savedIban}};
      const saved=await request(`/api/invoices/${invoice.id}/e-invoice-details`,'POST',{details:facts,expectedVersion:0,idempotencyKey:randomUUID(),confirmation:'SAVE_INVOICE_EINVOICE_DETAILS'});assert.equal(saved.status,201);
      const preview=(await request(`/api/invoices/${invoice.id}/xml-preview`)).body.data;assert.equal(preview.ready,true);
      assert.equal((await request(`/api/invoices/${invoice.id}/xml-artifacts`,'POST',{expectedFingerprint:preview.fingerprint,idempotencyKey:randomUUID(),confirmation:'SAVE_INVOICE_XML_CHECKPOINT'})).status,201);
      const release=(await request(`/api/invoices/${invoice.id}/release`)).body.data;
      assert.equal((await request(`/api/invoices/${invoice.id}/release`,'POST',{approvalHash:release.approvalHash,orientation:'portrait',idempotencyKey:randomUUID(),confirmation:'RELEASE_CHECKED_INVOICE'})).status,201);
      const dispatch=await request(`/api/invoices/${invoice.id}/email-dispatches`,'POST',{recipient:`allocation-${index+1}@example.test`,confirmation:'SEND_RELEASED_INVOICE_EMAIL',idempotencyKey:randomUUID()});assert.equal(dispatch.status,202);
      await db.invoiceDispatch.updateMany({where:{status:'QUEUED',id:{not:dispatch.body.data.id}},data:{nextAttemptAt:new Date(Date.now()+600000)}});
      const invoiceRequire=createRequire(resolve('services/invoice-service/package.json')),nodemailer=invoiceRequire('nodemailer');
      const {createInvoiceEmailWorker}=await import('../services/invoice-service/src/messaging/invoiceEmailWorker');
      const worker=createInvoiceEmailWorker({info(){},warn(){},error(){}},options=>nodemailer.createTransport({...options,auth:undefined,requireTLS:false,ignoreTLS:true}));
      try{assert.equal(await worker.runOnce(),1);}finally{worker.stop();}
      assert.equal((await db.invoice.findUniqueOrThrow({where:{id:invoice.id}})).status,'SENT');
      assert.equal((await request(`/api/invoices/${invoice.id}/payments`,'POST',{amount:'119.00',paymentDate:today(),method:'BANK_TRANSFER',reference:'ALLOCATION-PAID-'+index,idempotencyKey:randomUUID(),confirmation:'RECORD_MANUAL_PAYMENT'})).status,201);
      const cancellation=`/api/invoices/${invoice.id}/cancellation-draft`;
      assert.equal((await request(cancellation,'POST',{reason:'Synthetisches Vollstorno für Verteilungsprüfung',confirmation:'CREATE_FULL_CANCELLATION_DRAFT'})).status,201);
      const draft=(await request(cancellation)).body.data.draft;
      const checked=await request(cancellation+'/check','POST',{draftId:draft.id,confirmation:'CHECK_CANCELLATION_XML_DRAFT'});assert.equal(checked.status,200);
      assert.equal((await request(cancellation+'/approve','POST',{draftId:draft.id,fingerprint:checked.body.data.fingerprint,confirmation:'APPROVE_FULL_CANCELLATION'})).status,201);
      assert.equal((await request(cancellation+'/book','POST',{number:'ST-'+draft.id,expectedRefundDueAmount:'119.00',confirmation:'BOOK_FULL_CANCELLATION'})).status,201);
      sourceInvoices.push(invoice);
    }
    assert.equal(captures.length,2);
    const [first,second]=sourceInvoices;
    const sourceCsv=`Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung\nALLOCATION-REVIEW;${today()};Laborkunde;${first.number} und ${second.number};-75,00;EUR`;
    const sha=createHash('sha256').update(sourceCsv).digest('hex');
    const imported=await request('/api/invoices/bank-statement-imports','POST',{accountIban:'DE89370400440532013000',fileName:'refund-allocation-review.csv',sourceCsv,expectedSourceSha256:sha,confirmation:'IMPORT_BANK_STATEMENT_FOR_REVIEW',idempotencyKey:randomUUID()});assert.equal(imported.status,201);
    const entryId=imported.body.data.entries[0].entryId,path=`/api/invoices/bank-statement-entries/${entryId}/refund-matches`,endpoint=path+'/allocation-review';
    const payload={allocations:[{invoiceNumber:first.number,amount:'50.00'},{invoiceNumber:second.number,amount:'25.00'}],expectedSourceSha256:sha,confirmation:'CHECK_BANK_REFUND_ALLOCATION'};
    const snapshot=async()=>createHash('sha256').update(JSON.stringify({invoices:await db.invoice.findMany({orderBy:{id:'asc'},include:{items:{orderBy:{id:'asc'}},payments:{orderBy:{id:'asc'}},cancellationBooking:{include:{refunds:{orderBy:{id:'asc'}}}}}}),matches:await db.bankRefundMatchEvent.findMany({orderBy:{id:'asc'}})})).digest('hex');
    const review=async(body:any=payload,token?:string)=>{const before=await snapshot();const response=await request(endpoint,'POST',body,token);assert.equal(await snapshot(),before);return response;};
    process.env.BANK_REFUND_ALLOCATION_REVIEW_PILOT_ENABLED='false';assert.equal((await review()).status,409);process.env.BANK_REFUND_ALLOCATION_REVIEW_PILOT_ENABLED='true';
    assert.equal((await review(payload,reader)).status,403);assert.equal((await review(payload,foreign)).status,404);
    for(const patch of [{organizationId:'company-b'},{confirmation:'BOOK_BANK_REFUND_ALLOCATION'},{allocations:[payload.allocations[0],payload.allocations[0]]},{allocations:[payload.allocations[0],{invoiceNumber:second.number,amount:'25.001'}]}])assert.equal((await review({...payload,...patch})).status,400);
    assert.equal((await review({...payload,expectedSourceSha256:'0'.repeat(64)})).status,409);
    assert.equal((await review({...payload,allocations:[payload.allocations[0],{invoiceNumber:'FOREIGN-OR-MISSING',amount:'25.00'}]})).status,404);
    const checked=await review(payload,manager);assert.equal(checked.status,200);assert.equal(checked.body.data.ready,true);assert.equal(checked.body.data.writesPerformed,false);assert.equal(checked.body.data.bookAvailable,false);assert.deepEqual(checked.body.data.rows.map((row:any)=>row.outstandingAfterAmount),['69.00','94.00']);
    const mismatch=await review({...payload,allocations:[payload.allocations[0],{...payload.allocations[1],amount:'24.99'}]});assert.equal(mismatch.body.data.differenceAmount,'0.01');assert.equal(mismatch.body.data.ready,false);
    const receipt=await request(`/api/invoices/${first.id}/refunds`,'POST',{amount:'1.00',paymentDate:today(),method:'CASH',reference:'STALE-ALLOCATION-REVIEW',idempotencyKey:randomUUID(),expectedOutstandingAmount:'119.00',confirmation:'RECORD_MANUAL_REFUND'});assert.equal(receipt.status,201);
    const changed=await review();assert.notEqual(changed.body.data.fingerprint,checked.body.data.fingerprint);assert.equal(changed.body.data.rows[0].outstandingAfterAmount,'68.00');
    assert.equal((await request(`/api/invoices/${first.id}/refunds/${receipt.body.entryId}/reversals`,'POST',{reason:'Synthetischen Prüfstand zurücksetzen',idempotencyKey:randomUUID(),expectedOutstandingAmount:'118.00',confirmation:'REVERSE_MANUAL_REFUND'})).status,201);
    const restored=await review();assert.equal(restored.body.data.rows[0].outstandingAfterAmount,'69.00');assert.notEqual(restored.body.data.fingerprint,checked.body.data.fingerprint);
    await page.reload();await page.getByRole('tab',{name:'Rechnungen',exact:true}).click();await page.getByRole('button',{name:'Bankimport · Prüfliste',exact:true}).click();
    const imports=page.getByRole('dialog',{name:'Bankimport · Prüfliste',exact:true});await imports.getByRole('listitem').filter({hasText:'refund-allocation-review.csv'}).getByRole('button',{name:'Import ansehen',exact:true}).click();await imports.getByRole('listitem').filter({hasText:'Buchungs-ID: ALLOCATION-REVIEW'}).getByRole('button',{name:'Zuordnung prüfen',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Bankabgleich Rückzahlung · ALLOCATION-REVIEW',exact:true});await dialog.getByRole('button',{name:'Sammelrückzahlung prüfen',exact:true}).click();
    for(const [index,number,amount]of [[1,first.number,'50,00'],[2,second.number,'25,00']]){await dialog.getByRole('textbox',{name:`Rechnungsnummer ${index}`,exact:true}).fill(number);await dialog.getByRole('textbox',{name:`Teilbetrag in Euro ${index}`,exact:true}).fill(amount);}
    const beforeUi=await snapshot();await dialog.getByRole('button',{name:'Verteilung und Guthaben prüfen',exact:true}).click();await expect(dialog.getByRole('heading',{name:'Summe und Guthaben passen – noch nicht gebucht',exact:true})).toBeVisible();assert.equal(await snapshot(),beforeUi);await expect(dialog.getByRole('button',{name:/erfassen und verknüpfen/i})).toHaveCount(0);
    if(!desktopMode){const viewport=page.viewportSize();await page.setViewportSize({width:390,height:844});await dialog.getByRole('region',{name:'Geprüfte Verteilung',exact:true}).scrollIntoViewIfNeeded();assert(await dialog.locator('[data-dialog-body]').evaluate((node:HTMLElement)=>node.scrollWidth<=node.clientWidth+1));await page.screenshot({path:resolve(directory,'allocation-review-narrow.png')});await page.setViewportSize(viewport);await page.screenshot({path:resolve(directory,'allocation-review-wide.png')});}
    page.once('dialog',(prompt:any)=>prompt.dismiss());await dialog.getByRole('button',{name:'Zurück zur Importliste',exact:true}).click();await expect(dialog.getByRole('textbox',{name:'Rechnungsnummer 1',exact:true})).toHaveValue(first.number);
    await dialog.getByRole('textbox',{name:'Teilbetrag in Euro 2',exact:true}).fill('24,00');await expect(dialog.getByRole('region',{name:'Geprüfte Verteilung',exact:true})).toHaveCount(0);await dialog.getByRole('button',{name:'Verteilung und Guthaben prüfen',exact:true}).click();await expect(dialog.getByRole('status')).toContainText('Noch zu verteilen:');await expect(dialog.getByRole('status')).toContainText('1,00');assert.equal(await snapshot(),beforeUi);
    await dialog.getByRole('button',{name:'Verteilung verwerfen',exact:true}).click();await dialog.getByRole('button',{name:'Zurück zur Importliste',exact:true}).click();await page.getByRole('dialog',{name:'Bankimport · Prüfliste',exact:true}).getByRole('button',{name:'Schließen',exact:true}).click();
    checks.push('refund-allocation-review-real-two-paid-stornos-read-only-stale-history-role-tenant-and-ui');
    if(process.argv.includes('--invoice-refund-allocation-booking-evidence'))await rehearseRefundAllocationBooking({db,page,expect,request,manager,reader,foreign,directory,checks,desktopMode,first,second,path,payload,entryId});
  }finally{for(const[key,value]of Object.entries(prior)){if(value===undefined)delete process.env[key];else process.env[key]=value;}await new Promise<void>(done=>smtp.close(()=>done()));}
}

async function rehearseRefundAllocationBooking({db,page,expect,request,manager,reader,foreign,directory,checks,desktopMode,first,second,path,payload,entryId}:any){
  const endpoint=path+'/allocations',review=()=>request(path+'/allocation-review','POST',payload),ids=[first.id,second.id];
  const invoiceFacts=()=>db.invoice.findMany({where:{id:{in:ids}},orderBy:{id:'asc'},select:{id:true,status:true,totalAmount:true,subtotalAmount:true,taxAmount:true,currency:true,customerId:true,projectId:true}});
  const originalInvoiceFacts=JSON.stringify(await invoiceFacts());
  const financial=async()=>JSON.stringify({refunds:await db.invoiceRefund.findMany({where:{invoiceId:{in:ids}},orderBy:{id:'asc'}}),events:await db.bankRefundMatchEvent.findMany({where:{entryId},orderBy:{id:'asc'}}),groups:await db.bankRefundAllocation.findMany({where:{entryId},orderBy:{id:'asc'}})});
  const credit=async()=>Promise.all(ids.map(async id=>(await request(`/api/invoices/${id}/payments`)).body.data.refunds.outstandingAmount));
  let checked=(await review()).body.data;
  const operation=()=>({allocations:payload.allocations,expectedSourceSha256:payload.expectedSourceSha256,expectedFingerprint:checked.fingerprint,reason:'Synthetisches Bankoriginal und Zahlungsavis geprüft',idempotencyKey:randomUUID(),confirmation:'BOOK_BANK_REFUND_ALLOCATION'});
  const before=await financial();assert.equal((await request(endpoint,'POST',operation())).status,403);assert.equal(await financial(),before);
  process.env.BANK_REFUND_ALLOCATION_BOOKING_PILOT_ENABLED='true';checked=(await review()).body.data;assert.equal(checked.bookAvailable,true);
  const stale=operation();
  const temporary=await request(`/api/invoices/${first.id}/refunds`,'POST',{amount:'1.00',paymentDate:today(),method:'CASH',reference:'ALLOCATION-BOOKING-STALE',expectedOutstandingAmount:'119.00',confirmation:'RECORD_MANUAL_REFUND',idempotencyKey:randomUUID()});assert.equal(temporary.status,201);
  const afterManual=await financial();assert.equal((await request(endpoint,'POST',stale)).status,409);assert.equal(await financial(),afterManual);
  assert.equal((await request(`/api/invoices/${first.id}/refunds/${temporary.body.entryId}/reversals`,'POST',{reason:'Synthetischen Zwischenstand zurücksetzen',expectedOutstandingAmount:'118.00',confirmation:'REVERSE_MANUAL_REFUND',idempotencyKey:randomUUID()})).status,201);
  const baseline=await financial();assert.equal((await request(endpoint,'POST',stale)).status,409);assert.equal(await financial(),baseline);
  checked=(await review()).body.data;let book=operation();
  assert.equal((await request(endpoint,'POST',book,reader)).status,403);assert.equal((await request(endpoint,'POST',book,foreign)).status,404);
  for(const patch of [{organizationId:'company-b'},{recordedBy:'forged'},{confirmation:'CHECK_BANK_REFUND_ALLOCATION'},{allocations:[payload.allocations[0],payload.allocations[0]]}])assert.equal((await request(endpoint,'POST',{...book,...patch})).status,400);
  assert.equal((await request(endpoint,'POST',{...book,expectedSourceSha256:'0'.repeat(64)})).status,409);assert.equal(await financial(),baseline);
  assert(/^[a-f0-9-]{36}$/.test(second.id));
  await db.$executeRawUnsafe(`CREATE FUNCTION allocation_test_fail_second() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic_second_line_failure'; END $$`);
  await db.$executeRawUnsafe(`CREATE TRIGGER allocation_test_fail_second BEFORE INSERT ON "InvoiceRefund" FOR EACH ROW WHEN (NEW."invoiceId"='${second.id}' AND NEW."allocationId" IS NOT NULL) EXECUTE FUNCTION allocation_test_fail_second()`);
  try{assert.equal((await request(endpoint,'POST',book)).status,503);assert.equal(await financial(),baseline);assert.deepEqual(await credit(),['119.00','119.00']);}
  finally{await db.$executeRawUnsafe('DROP TRIGGER allocation_test_fail_second ON "InvoiceRefund"');await db.$executeRawUnsafe('DROP FUNCTION allocation_test_fail_second()');}
  const competing={...book,idempotencyKey:randomUUID()};const race=await Promise.all([request(endpoint,'POST',book,manager),request(endpoint,'POST',competing,manager)]);assert.deepEqual(race.map(value=>value.status).sort(),[201,409]);if(race[1].status===201)book=competing;
  const booked=race.find(value=>value.status===201).body,allocationId=booked.allocationId;assert.equal(booked.data.activeAllocationId,allocationId);assert.deepEqual(await credit(),['69.00','94.00']);
  assert.equal(await db.bankRefundAllocation.count({where:{entryId}}),1);assert.equal(await db.invoiceRefund.count({where:{allocationId}}),2);assert.equal(await db.bankRefundMatchEvent.count({where:{allocationId}}),2);
  const stable=await financial();process.env.BANK_REFUND_ALLOCATION_BOOKING_PILOT_ENABLED='false';const replay=await request(endpoint,'POST',book);assert.equal(replay.status,200);assert.equal(replay.body.replayed,true);assert.equal(replay.body.allocationId,allocationId);assert.equal(await financial(),stable);
  assert.equal((await request(endpoint,'POST',{...book,reason:'Abweichender Prüfvermerk'})).status,409);
  const firstRefund=await db.invoiceRefund.findFirstOrThrow({where:{allocationId,invoiceId:first.id}});
  const individual=await request(`/api/invoices/${first.id}/refunds/${firstRefund.id}/reversals`,'POST',{reason:'Unzulässige einzelne Korrektur prüfen',expectedOutstandingAmount:'69.00',confirmation:'REVERSE_MANUAL_REFUND',idempotencyKey:randomUUID()});assert.equal(individual.status,409);assert.equal(individual.body.error,'invoice_refund_reverse_allocation_together');
  assert.equal((await request(`/api/invoices/${first.id}/refunds`,'POST',{amount:'50.00',paymentDate:today(),method:'BANK_TRANSFER',reference:'Anderer Belegbezug',expectedOutstandingAmount:'69.00',confirmation:'RECORD_MANUAL_REFUND',idempotencyKey:randomUUID()})).status,409);
  assert.equal((await request(path+'/refund-target?invoiceNumber='+encodeURIComponent(first.number))).status,409);assert.equal(await financial(),stable);
  await assert.rejects(db.bankRefundAllocation.update({where:{id:allocationId},data:{reason:'Nachträglich ändern'}}));await assert.rejects(db.bankRefundAllocation.delete({where:{id:allocationId}}));
  const stored=await db.bankRefundAllocation.findUniqueOrThrow({where:{id:allocationId}});
  await assert.rejects(db.$transaction(async(tx:any)=>{await tx.bankRefundAllocation.create({data:{organizationId:stored.organizationId,entryId,kind:'BOOK',sourceSha256:stored.sourceSha256,reviewFingerprint:stored.reviewFingerprint,reason:'Unvollständigen Nachweis prüfen',recordedBy:stored.recordedBy,idempotencyKey:randomUUID(),requestHash:'f'.repeat(64)}});await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');}));
  await assert.rejects(db.$transaction(async(tx:any)=>{
    const head=await tx.bankRefundAllocation.create({data:{organizationId:stored.organizationId,entryId,kind:'REVERSAL',reversalOfId:stored.id,sourceSha256:stored.sourceSha256,reviewFingerprint:stored.reviewFingerprint,reason:'Unzulässige Teilkorrektur prüfen',recordedBy:stored.recordedBy,idempotencyKey:randomUUID(),requestHash:'e'.repeat(64)}});
    const event=await tx.bankRefundMatchEvent.findFirstOrThrow({where:{allocationId},include:{refund:true}}),p=event.refund;
    await tx.bankRefundMatchEvent.create({data:{organizationId:stored.organizationId,entryId,invoiceId:event.invoiceId,refundId:event.refundId,kind:'UNLINK',allocationId:head.id,reversalOfId:event.id,invoiceNumber:event.invoiceNumber,customerName:event.customerName,paymentReference:event.paymentReference,reason:head.reason,recordedBy:head.recordedBy,idempotencyKey:randomUUID(),requestHash:head.requestHash}});
    await tx.invoiceRefund.create({data:{organizationId:stored.organizationId,invoiceId:p.invoiceId,kind:'REVERSAL',allocationId:head.id,reversalOfId:p.id,amount:p.amount,paymentDate:p.paymentDate,method:p.method,reference:p.reference,note:head.reason,recordedBy:head.recordedBy,idempotencyKey:randomUUID(),requestHash:head.requestHash}});
    await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
  }));
  assert.equal(await financial(),stable);
  const expectedAllocation = { id: allocationId, entryId, bookingId: 'ALLOCATION-REVIEW' };
  const paymentPath = '/api/invoices/' + first.id + '/payments';
  const invoicePayments = (await request(paymentPath)).body.data;
  assert.deepEqual(invoicePayments.refunds.entries.find((row: any) => row.id === firstRefund.id).allocation, expectedAllocation);
  assert.equal((await request(paymentPath, 'GET', undefined, foreign)).status, 404);
  assert.equal((await request(paymentPath, 'GET', undefined, reader)).status, 403);
  await page.reload();
  await page.getByRole('tab', { name: 'Rechnungen', exact: true }).click();
  await page.getByRole('article', { name: 'Rechnung ' + first.number, exact: true }).getByRole('button', { name: 'Rückzahlungen', exact: true }).click();
  const invoiceDialog = page.getByRole('dialog', { name: 'Rückzahlungen · ' + first.number, exact: true });
  await invoiceDialog.getByRole('button', { name: 'Sammelrückzahlung ansehen', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Bankabgleich Rückzahlung · ALLOCATION-REVIEW', exact: true });
  await expect(dialog.getByRole('region',{name:'Gebuchte Sammelrückzahlung',exact:true})).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Neue Rückzahlung aus Bankbuchung',exact:true})).toHaveCount(0);
  await dialog.getByRole('button',{name:'Verteilung korrigieren',exact:true}).click();await dialog.getByRole('textbox',{name:'Grund für die gemeinsame Korrektur',exact:true}).fill('Synthetische gesamte Verteilung korrigiert');await dialog.getByRole('checkbox',{name:'Gesamte Verteilung geprüft. Alle zugehörigen Rückzahlungserfassungen gemeinsam korrigieren.',exact:true}).check();
  const correctionUrl=`**${endpoint}/${allocationId}/reversals`;let correctionInput:any;
  const lose=async(route:any)=>{correctionInput=route.request().postDataJSON();const response=await route.fetch({maxRetries:0});assert.equal(response.status(),201);await route.abort('failed');};
  await page.route(correctionUrl,lose);
  try{await dialog.getByRole('button',{name:'Gesamte Verteilung gemeinsam korrigieren',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('Antwort ist nicht bestätigt');assert.deepEqual(await credit(),['119.00','119.00']);await expect(dialog.getByRole('textbox',{name:'Grund für die gemeinsame Korrektur',exact:true})).toBeDisabled();}finally{await page.unroute(correctionUrl,lose);}
  await dialog.getByRole('button',{name:'Diesen Sammelvorgang sicher erneut prüfen',exact:true}).click();await expect(dialog.getByRole('status')).toContainText('bereits gespeichert');assert.equal(await db.bankRefundAllocation.count({where:{entryId}}),2);assert.deepEqual(await credit(),['119.00','119.00']);
  const undone=await financial();assert.equal((await request(endpoint+'/'+allocationId+'/reversals','POST',correctionInput)).status,200);assert.equal(await financial(),undone);
  const corrections=await Promise.all([1,2].map(()=>request(endpoint+'/'+allocationId+'/reversals','POST',{...correctionInput,idempotencyKey:randomUUID()})));assert.deepEqual(corrections.map(value=>value.status),[409,409]);assert.equal(await financial(),undone);
  // The original booking still replays its historical proof after full correction.
  const historical=await request(endpoint,'POST',book);assert.equal(historical.status,200);assert.equal(historical.body.data.allocations[0].reversed,true);assert.equal(await financial(),undone);
  const correctedPayments = (await request(paymentPath)).body.data;
  const reversalRow = correctedPayments.refunds.entries.find((row: any) => row.reversalOfId === firstRefund.id);
  assert.deepEqual(reversalRow.allocation, expectedAllocation);
  await dialog.getByRole('button', { name: 'Zurück zu den Rückzahlungen', exact: true }).click();
  const openCredit = invoiceDialog.getByText('Zur Erstattung offen', { exact: true }).locator('..');
  await expect(openCredit).toContainText('119,00 €');
  await invoiceDialog.getByRole('article').filter({ hasText: 'Korrektur innerhalb der Sammelrückzahlung' }).getByRole('button', { name: 'Sammelrückzahlung ansehen', exact: true }).click();
  const selectedHistory = dialog.getByRole('region', { name: 'Historie der Sammelrückzahlungen', exact: true }).locator('article > details[open]');
  await expect(selectedHistory).toContainText('Synthetische gesamte Verteilung korrigiert');
  process.env.BANK_REFUND_ALLOCATION_BOOKING_PILOT_ENABLED='true';await dialog.getByRole('button',{name:'Sammelrückzahlung prüfen',exact:true}).click();
  for(const [index,number,amount]of [[1,first.number,'50,00'],[2,second.number,'25,00']]){await dialog.getByRole('textbox',{name:`Rechnungsnummer ${index}`,exact:true}).fill(number);await dialog.getByRole('textbox',{name:`Teilbetrag in Euro ${index}`,exact:true}).fill(amount);}
  await dialog.getByRole('button',{name:'Verteilung und Guthaben prüfen',exact:true}).click();await expect(dialog.getByRole('region',{name:'Gemeinsame Erfassung bestätigen',exact:true})).toBeVisible();
  await dialog.getByRole('textbox',{name:'Prüfvermerk zur Sammelrückzahlung',exact:true}).fill('Synthetische neue Verteilung nach vollständiger Korrektur');await dialog.getByRole('checkbox',{name:'Bankoriginal, Kunde und alle Teilbeträge geprüft. Diese Rückzahlung wurde noch nicht erfasst. Gesamte Verteilung gemeinsam erfassen.',exact:true}).check();
  let bookInput:any;const loseBook=async(route:any)=>{bookInput=route.request().postDataJSON();const response=await route.fetch({maxRetries:0});assert.equal(response.status(),201);await route.abort('failed');};await page.route('**'+endpoint,loseBook);
  try{await dialog.getByRole('button',{name:'Sammelrückzahlung gemeinsam erfassen',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('Antwort ist nicht bestätigt');assert.deepEqual(await credit(),['69.00','94.00']);await expect(dialog.getByRole('textbox',{name:'Rechnungsnummer 1',exact:true})).toBeDisabled();}finally{await page.unroute('**'+endpoint,loseBook);}
  await dialog.getByRole('button',{name:'Diesen Sammelvorgang sicher erneut prüfen',exact:true}).click();await expect(dialog.getByRole('status')).toContainText('bereits gespeichert');assert.equal(await db.bankRefundAllocation.count({where:{entryId}}),3);assert.deepEqual(await credit(),['69.00','94.00']);
  const viewport=page.viewportSize();if(!desktopMode)await page.setViewportSize({width:390,height:844});await dialog.getByRole('region',{name:'Gebuchte Sammelrückzahlung',exact:true}).scrollIntoViewIfNeeded();assert(await dialog.locator('[data-dialog-body]').evaluate((node:HTMLElement)=>node.scrollWidth<=node.clientWidth+1));if(!desktopMode)await page.screenshot({path:resolve(directory,'allocation-booked-mobile.png')});if(!desktopMode)await page.setViewportSize(viewport);
  await dialog.getByRole('button', { name: 'Zurück zu den Rückzahlungen', exact: true }).click();
  await expect(openCredit).toContainText('69,00 €');
  await invoiceDialog.getByRole('button', { name: 'Schließen', exact: true }).click();
  assert.equal((await request(endpoint,'POST',bookInput)).status,200);assert.equal(await db.bankRefundAllocation.count({where:{entryId}}),3);
  assert.equal(JSON.stringify(await invoiceFacts()),originalInvoiceFacts);
  checks.push('refund-allocation-booking-real-atomic-rollback-concurrency-stale-history-idempotency-full-correction-disabled-flag-lost-responses-and-responsive-ui');
  checks.push('invoice-refund-opens-exact-bank-allocation-and-historical-correction-then-refreshes-credit');
}

import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {InvoiceXmlPreviewPanel} from './InvoiceXmlPreviewPanel';
import {DocumentDialog} from './DocumentDialog';
import {DialogManagerProvider} from '@/contexts/DialogManagerContext';
import {invoiceXmlPreviewApi as api,type XmlPreviewState,type XmlDraftResult,type XmlArtifact,type XmlReleaseReadiness} from '@/services/api/invoiceXmlPreview.api';
import {invoiceAdvanceReconciliationApi as advanceApi,type AdvanceReconciliation} from '@/services/api/invoiceAdvanceReconciliation.api';
let mockOrganization='a',mockRole='MANAGER';
jest.mock('@/contexts/AuthContext',()=>({useAuth:()=>({user:{id:'u1',organizationId:mockOrganization,role:mockRole},hasRole:(roles:string[])=>roles.includes(mockRole)})}));
jest.mock('@/services/apiClient',()=>({ apiClient:{}, ApiError:class extends Error {} }));
jest.mock('@/services/api/invoiceXmlPreview.api',()=>({invoiceXmlPreviewApi:{prepare:jest.fn(),check:jest.fn(),artifacts:jest.fn(),saveArtifact:jest.fn(),downloadArtifact:jest.fn(),releaseReadiness:jest.fn(),release:jest.fn(),approve:jest.fn(),downloadReleased:jest.fn()},xmlPreviewError:()=> 'Prüflauf nicht bestätigt.'}));
jest.mock('@/services/api/invoiceAdvanceReconciliation.api',()=>({
  ...jest.requireActual('@/services/api/invoiceAdvanceReconciliation.api'),
  invoiceAdvanceReconciliationApi:{load:jest.fn(),save:jest.fn()},
}));
beforeEach(()=>{jest.mocked(api.release).mockReset().mockResolvedValue({state:'UNAVAILABLE',invoiceId:'i1',invoiceNumber:'RE-1'});});
const state:XmlPreviewState={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',dataSource:'SAVED_INVOICE',disposition:'DRAFT_PREVIEW_ONLY',exportAvailable:false,ready:true,fingerprint:'a'.repeat(64),detailsVersion:3,issues:[]};
const result:XmlDraftResult={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',fingerprint:state.fingerprint!,detailsVersion:3,disposition:'DRAFT_PREVIEW_ONLY',exportAvailable:false,persisted:false,validatedAt:'2026-10-29T10:00:00.000Z',accepted:true,documentSha256:'b'.repeat(64),reportXmlSha256:'c'.repeat(64),reportHtmlSha256:'d'.repeat(64),policy:{standard:'EN16931',xrechnungVersion:'3.0.2',validatorEngineVersion:'1.6.3',validatorConfigurationRelease:'2026-08-31',cenRulesVersion:'1.3.16',javaRuntimeVersion:'21.0.12+8'},errors:0,warnings:0,diagnostics:[]};
const saved:XmlArtifact={id:'artifact-1',invoiceId:'i1',invoiceNumber:'RE-1',version:1,sourceFingerprint:state.fingerprint!,detailsVersion:3,idempotencyKey:'artifact-key-1',createdAt:result.validatedAt,manifestHash:'e'.repeat(64),validation:result,disposition:'VALIDATED_XML_DRAFT',finalized:false,current:true};
beforeEach(()=>{jest.clearAllMocks();Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=> 'test-key-12345'});mockOrganization='a';mockRole='MANAGER';jest.mocked(api.prepare).mockResolvedValue(state);jest.mocked(api.check).mockResolvedValue(result);jest.mocked(api.artifacts).mockReset().mockResolvedValue({schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',records:[]});jest.mocked(api.saveArtifact).mockReset().mockResolvedValue(saved);});
const button=()=>screen.getByRole('button',{name:'XML-Entwurf extern prüfen',exact:true});
const readinessButton=()=>screen.getByRole('button',{name:'Freigabevoraussetzungen prüfen',exact:true});
it('reloads an incomplete advance, saves the verified proof and refreshes XML independently',async()=>{
  jest.mocked(api.prepare).mockResolvedValueOnce({...state,ready:false,fingerprint:null,issues:[{code:'final_advance_payment_changed',message:'Abschlag prüfen.'}]});
  const view:AdvanceReconciliation={invoiceId:'i1',invoiceNumber:'RE-1',reviewHash:'d'.repeat(64),current:false,issue:null,serviceCompletedOn:'2026-11-12',maxServiceDate:'2026-11-17',
    deduction:{net:'300.00',tax:'57.00',gross:'357.00'},payments:[{invoiceId:'advance-1',number:'RE-AB-1',state:'PAID',receivedAmount:'357.00',lastPaidOn:'2026-11-11'}]};
  jest.mocked(advanceApi.load).mockResolvedValueOnce({...view,issue:'order_billing_advance_payment_open',payments:[{...view.payments[0],state:'PARTIAL',receivedAmount:'120.00',lastPaidOn:null}]}).mockResolvedValueOnce(view);
  jest.mocked(advanceApi.save).mockResolvedValueOnce({invoiceNumber:'RE-1',changed:true});
  render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);
  const reconciliation=within(await screen.findByRole('region',{name:'Zahlungsabgleich für Abschläge'}));
  await reconciliation.findByText(/Teilweise bezahlt/);
  const save=reconciliation.getByRole('button',{name:'Zahlungsnachweis speichern'});
  expect(save).toBeDisabled();
  expect(button()).toBeDisabled();
  fireEvent.click(reconciliation.getByRole('button',{name:'Zahlungsabgleich neu laden'}));
  await reconciliation.findByText(/Bezahlt ·/);
  expect(reconciliation.getByLabelText('Datum der Leistungsausführung')).toHaveAttribute('readonly');
  fireEvent.click(reconciliation.getByRole('button',{name:'Zahlungsnachweis speichern'}));
  await screen.findByText(/Zahlungsnachweis geprüft/);
  await waitFor(()=>expect(button()).toBeEnabled());
  expect(advanceApi.save).toHaveBeenCalledWith('i1',view.reviewHash,'2026-11-12',expect.any(AbortSignal));
  expect(api.check).not.toHaveBeenCalled();
});
it('shows the old and new totals before a user applies a recalculated deduction',async()=>{
  jest.mocked(api.prepare).mockResolvedValueOnce({...state,ready:false,fingerprint:null,issues:[{code:'final_advance_payment_changed',message:'Abschlag prüfen.'}]});
  const reviewHash='e'.repeat(64);
  jest.mocked(advanceApi.load).mockResolvedValueOnce({invoiceId:'i1',invoiceNumber:'RE-1',reviewHash:'d'.repeat(64),current:false,issue:null,
    serviceCompletedOn:'2026-11-12',maxServiceDate:'2026-11-17',deduction:{net:'300.00',tax:'57.00',gross:'357.00'},
    payable:{net:'700.00',tax:'133.00',gross:'833.00'},payments:[{invoiceId:'advance-1',number:'RE-AB-1',state:'CANCELLED',receivedAmount:'0.00',lastPaidOn:null}],
    revision:{reviewHash,serviceCompletedOn:'2026-11-12',deduction:{net:'0.00',tax:'0.00',gross:'0.00'},payable:{net:'1000.00',tax:'190.00',gross:'1190.00'}}});
  jest.mocked(advanceApi.save).mockResolvedValueOnce({invoiceNumber:'RE-1',changed:true});
  const onDraftRevised=jest.fn();
  render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1" onDraftRevised={onDraftRevised}/>);
  const comparison=within(await screen.findByLabelText('Beträge vor und nach der Korrektur'));
  expect(comparison.getByText(/833,00/)).toBeVisible();
  expect(comparison.getByText(/1\.190,00/)).toBeVisible();
  expect(advanceApi.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Korrigierte Beträge speichern'}));
  await screen.findByText(/Korrigierte Beträge gespeichert/);
  expect(advanceApi.save).toHaveBeenCalledWith('i1',reviewHash,'2026-11-12',expect.any(AbortSignal),true);
  expect(onDraftRevised).toHaveBeenCalledTimes(1);
});
it('requires new clock evidence when a same-day receipt was rebooked',async()=>{
  jest.mocked(api.prepare).mockResolvedValueOnce({...state,ready:false,fingerprint:null,issues:[{code:'final_advance_payment_changed',message:'Abschlag prüfen.'}]});
  const reviewHash='f'.repeat(64);
  jest.mocked(advanceApi.load).mockResolvedValueOnce({invoiceId:'i1',invoiceNumber:'RE-1',reviewHash,current:false,issue:'order_billing_same_day_evidence_required',sameDayEvidenceRequired:true,
    serviceCompletedOn:'2026-11-12',maxServiceDate:'2026-11-17',deduction:{net:'300.00',tax:'57.00',gross:'357.00'},
    payments:[{invoiceId:'advance-1',number:'RE-AB-1',state:'PAID',receivedAmount:'357.00',lastPaidOn:'2026-11-12'}]});
  jest.mocked(advanceApi.save).mockResolvedValueOnce({invoiceNumber:'RE-1',changed:true});
  render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);
  const evidence=within(await screen.findByRole('group',{name:'Zahlung am Leistungstag'}));
  const save=screen.getByRole('button',{name:'Zahlungsnachweis speichern'});
  expect(save).toBeDisabled();
  fireEvent.change(evidence.getByLabelText('Letzter Zahlungseingang'),{target:{value:'09:10'}});
  fireEvent.change(evidence.getByLabelText('Leistung ausgeführt um'),{target:{value:'14:00'}});
  fireEvent.change(evidence.getByLabelText('Nachweis zu Zahlung und Leistung'),{target:{value:'Ersatzbuchung 18, Abnahmeprotokoll 5'}});
  fireEvent.click(save);
  await screen.findByText(/Zahlungsnachweis geprüft/);
  expect(advanceApi.save).toHaveBeenCalledWith('i1',reviewHash,'2026-11-12',expect.any(AbortSignal),false,
    {latestReceiptTime:'09:10',completionTime:'14:00',reference:'Ersatzbuchung 18, Abnahmeprotokoll 5'});
});
it('recovers a committed release after a lost response by reading, without a second approval',async()=>{
  const common={invoiceId:'i1',invoiceNumber:'RE-1',artifactVersion:1};
  jest.mocked(api.release).mockResolvedValue({...common,state:'READY',approvalHash:'e'.repeat(64),warnings:0,amount:'441.66',
    customer:'Muster GmbH',taxTreatment:'STANDARD',orientation:'portrait'});
  jest.mocked(api.approve).mockRejectedValueOnce(new Error('lost'));
  const onReleased=jest.fn();
  render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1" onReleased={onReleased}/>);
  await screen.findByText(/Muster GmbH/);
  const approve=await screen.findByRole('button',{name:'Rechnung verbindlich freigeben'});
  expect(approve).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox',{name:'Ich habe Belegdaten, Beträge und Prüfhinweise fachlich geprüft.'}));
  fireEvent.click(approve);
  await screen.findByText(/Freigabe nicht bestätigt/);
  expect(screen.queryByRole('button',{name:'Rechnung verbindlich freigeben'})).not.toBeInTheDocument();
  jest.mocked(api.release).mockResolvedValue({...common,state:'RELEASED',releasedAt:result.validatedAt,pdfSha256:'b'.repeat(64),xmlSha256:'c'.repeat(64)});
  fireEvent.click(screen.getByRole('button',{name:'Freigabestand laden'}));
  await screen.findByRole('button',{name:'Freigegebene XML herunterladen'});
  expect(onReleased).toHaveBeenCalledTimes(1);
  expect(api.approve).toHaveBeenCalledTimes(1);
});
it('checks current release evidence only on request and clears the result when refreshing the draft',async()=>{
  const readiness:XmlReleaseReadiness={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',checkedAt:result.validatedAt,
    releaseAvailable:false,state:'TECHNICAL_EVIDENCE_PRESENT',issues:[],
    evidence:{artifactId:saved.id,version:1,detailsVersion:3,validatedAt:result.validatedAt,warnings:1}};
  jest.mocked(api.releaseReadiness).mockResolvedValueOnce({...readiness,state:'CHECKPOINT_MISSING',evidence:null}).mockResolvedValueOnce(readiness);
  render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);
  await waitFor(()=>expect(readinessButton()).toBeEnabled());
  expect(api.releaseReadiness).not.toHaveBeenCalled();
  fireEvent.click(readinessButton());
  await screen.findByText('XML-Prüfkopie fehlt');
  fireEvent.click(readinessButton());
  await screen.findByText('Technischer Nachweis bestätigt');
  expect(screen.getByText(/fachliche Prüfung und die endgültige Rechnungsfreigabe stehen noch aus/)).toBeVisible();
  expect(screen.getByText(/1 Hinweis aus dem Prüflauf/)).toBeVisible();
  expect(api.saveArtifact).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Datengrundlage neu laden'}));
  await waitFor(()=>expect(readinessButton()).toBeEnabled());
  expect(screen.queryByText('Technischer Nachweis bestätigt')).not.toBeInTheDocument();
});
it('prepares a copy and checks only on click, shows bounded draft scope and no download/send control',async()=>{
  render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);await waitFor(()=>expect(button()).toBeEnabled());expect(api.check).not.toHaveBeenCalled();fireEvent.click(button());await screen.findByText('XML-Entwurf von KoSIT akzeptiert');expect(api.check).toHaveBeenCalledWith('i1',state.fingerprint,expect.any(AbortSignal));expect(screen.getByText(/wird nicht gespeichert/)).toBeVisible();expect(screen.queryByRole('button',{name:/herunterladen|versenden/i})).not.toBeInTheDocument();
});
it('offers Service-BW beside the current XML copy and the released XML through a plain external link',async()=>{
  jest.mocked(api.artifacts).mockResolvedValue({schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',records:[{...saved,current:false}]});
  const draft=render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);
  await screen.findByText(/Gespeicherter früherer Stand/);
  expect(screen.queryByRole('link',{name:'Service-BW-Validator öffnen'})).not.toBeInTheDocument();
  draft.unmount();
  jest.mocked(api.artifacts).mockResolvedValue({schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',records:[saved]});
  const current=render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);
  const link=await screen.findByRole('link',{name:'Service-BW-Validator öffnen'});
  expect(link).toHaveAttribute('href','https://erechnungsvalidator.service-bw.de/');
  expect(link).toHaveAttribute('target','_blank');
  expect(link).toHaveAttribute('rel','noopener noreferrer');
  expect(api.saveArtifact).not.toHaveBeenCalled();
  expect(api.downloadArtifact).not.toHaveBeenCalled();
  current.unmount();
  jest.mocked(api.release).mockResolvedValue({state:'RELEASED',invoiceId:'i1',invoiceNumber:'RE-1',artifactVersion:1,
    releasedAt:result.validatedAt,pdfSha256:'b'.repeat(64),xmlSha256:'c'.repeat(64)});
  render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1" released/>);
  const released=await screen.findByRole('region',{name:'Verbindliche Rechnungsfreigabe'});
  expect(await within(released).findByRole('link',{name:'Service-BW-Validator öffnen'})).toHaveAttribute('href',link.getAttribute('href'));
  expect(within(released).getByRole('button',{name:'Freigegebene XML herunterladen'})).toBeVisible();
  expect(api.downloadReleased).not.toHaveBeenCalled();
  expect(api.approve).not.toHaveBeenCalled();
});
it('blocks unsupported data, permits explicit reload, and surfaces rejection messages as plain text',async()=>{
  jest.mocked(api.prepare).mockResolvedValueOnce({...state,ready:false,fingerprint:null,issues:[{code:'tax_scope',message:'Nullsteuer braucht einen eigenen Vertrag.'}]});render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);await screen.findByText(/Vor dem Prüflauf klären/);expect(button()).toBeDisabled();expect(api.check).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'Datengrundlage neu laden'}));await waitFor(()=>expect(button()).toBeEnabled());
  jest.mocked(api.check).mockResolvedValueOnce({...result,accepted:false,errors:1,diagnostics:[{code:'BR-1',severity:'error',message:'<script>Keine Referenz</script>'}]});fireEvent.click(button());await screen.findByText('XML-Entwurf von KoSIT abgewiesen');expect(screen.getByText(/<script>Keine Referenz/)).toBeVisible();expect(document.querySelector('script')).toBeNull();
});
it('does not retain an old success after a failed check or a fresh preparation',async()=>{
  render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);await waitFor(()=>expect(button()).toBeEnabled());fireEvent.click(button());await screen.findByText('XML-Entwurf von KoSIT akzeptiert');jest.mocked(api.check).mockRejectedValueOnce(new Error('stale'));fireEvent.click(button());await screen.findByRole('alert');expect(button()).toBeDisabled();expect(screen.queryByText('XML-Entwurf von KoSIT akzeptiert')).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Datengrundlage neu laden'}));await waitFor(()=>expect(button()).toBeEnabled());expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('discards a late previous-company result and aborts its request on scope change',async()=>{
  let resolve!:(value:XmlDraftResult)=>void;jest.mocked(api.check).mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));const view=render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);await waitFor(()=>expect(button()).toBeEnabled());fireEvent.click(button());const signal=jest.mocked(api.check).mock.calls[0][2]!;mockOrganization='b';view.rerender(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);await waitFor(()=>expect(signal.aborted).toBe(true));await act(async()=>resolve(result));expect(screen.queryByText('XML-Entwurf von KoSIT akzeptiert')).not.toBeInTheDocument();
});
const saveButton=()=>screen.getByRole('button',{name:'Prüfen und Prüfkopie speichern',exact:true});
const confirm=()=>screen.getByRole('checkbox',{name:'Diesen Rechnungsstand prüfen und als XML-Prüfkopie speichern.',exact:true});
it('saves only after explicit confirmation and keeps the stored draft version visible',async()=>{
  render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);await screen.findByText('Noch keine XML-Prüfkopie gespeichert.');expect(saveButton()).toBeDisabled();expect(api.saveArtifact).not.toHaveBeenCalled();fireEvent.click(confirm());fireEvent.click(saveButton());
  await screen.findByText('Prüfkopie · Stand 1');expect(api.saveArtifact).toHaveBeenCalledTimes(1);expect(api.saveArtifact).toHaveBeenCalledWith('i1',state.fingerprint,expect.any(String),expect.any(AbortSignal));expect(confirm()).not.toBeChecked();expect(screen.getByText(/Der Beleg bleibt ein Entwurf\.$/)).toBeVisible();
});
it('lost save response requires a read before retry and reuses the original write key',async()=>{
  jest.mocked(api.saveArtifact).mockRejectedValueOnce(new Error('lost'));render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);await screen.findByText('Noch keine XML-Prüfkopie gespeichert.');fireEvent.click(confirm());fireEvent.click(saveButton());await screen.findByText(/Speichern nicht bestätigt/);expect(saveButton()).toBeDisabled();
  const key=jest.mocked(api.saveArtifact).mock.calls[0][2];fireEvent.click(screen.getByRole('button',{name:'Speicherstand prüfen',exact:true}));await screen.findByText(/Noch kein gespeicherter Stand gefunden/);expect(api.saveArtifact).toHaveBeenCalledTimes(1);fireEvent.click(saveButton());await screen.findByText('Prüfkopie · Stand 1');expect(jest.mocked(api.saveArtifact).mock.calls[1][2]).toBe(key);
});
it('recovers a committed save without a second POST and labels old source copies',async()=>{
  jest.mocked(api.saveArtifact).mockRejectedValueOnce(new Error('lost'));render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);await screen.findByText('Noch keine XML-Prüfkopie gespeichert.');fireEvent.click(confirm());fireEvent.click(saveButton());await screen.findByText(/Speichern nicht bestätigt/);
  jest.mocked(api.artifacts).mockResolvedValue({schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',records:[{...saved,current:false}]});fireEvent.click(screen.getByRole('button',{name:'Speicherstand prüfen',exact:true}));await screen.findByText('Gespeicherten Stand 1 gefunden.');expect(api.saveArtifact).toHaveBeenCalledTimes(1);expect(screen.getByText(/Gespeicherter früherer Stand/)).toBeVisible();
});
it('never exposes a late saved artifact after company switch',async()=>{
  let resolve!:(value:XmlArtifact)=>void;jest.mocked(api.saveArtifact).mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));const view=render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);await screen.findByText('Noch keine XML-Prüfkopie gespeichert.');fireEvent.click(confirm());fireEvent.click(saveButton());const signal=jest.mocked(api.saveArtifact).mock.calls[0][3]!;
  mockOrganization='b';view.rerender(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);expect(signal.aborted).toBe(true);await act(async()=>resolve(saved));expect(screen.queryByText('Prüfkopie · Stand 1')).not.toBeInTheDocument();
});
it('download failure never offers an unverified replacement and ordinary users get no controls',async()=>{
  jest.mocked(api.artifacts).mockResolvedValue({schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',records:[saved]});jest.mocked(api.downloadArtifact).mockRejectedValue(new Error('hash'));const view=render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);fireEvent.click(await screen.findByRole('button',{name:'XML-Prüfkopie Stand 1 herunterladen'}));await screen.findByText(/nicht sicher heruntergeladen/);expect(api.downloadArtifact).toHaveBeenCalledWith('i1',saved,expect.any(AbortSignal));
  mockRole='USER';view.rerender(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);expect(screen.queryByRole('region')).not.toBeInTheDocument();
});
it('closes the real dialog after asynchronous readiness and a check without a false unsaved-input warning',async()=>{
  let ready!:(value:XmlPreviewState)=>void;jest.mocked(api.prepare).mockImplementationOnce(()=>new Promise(resolve=>{ready=resolve;}));const close=jest.fn(),confirmClose=jest.spyOn(window,'confirm').mockReturnValue(false);
  try{
    render(<DialogManagerProvider><DocumentDialog open onOpenChange={close} title="XML-Datenprüfung" description="Entwurf prüfen" footer={null} cancelLabel="Schließen"><InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/></DocumentDialog></DialogManagerProvider>);
    await screen.findByRole('dialog',{name:'XML-Datenprüfung'});await act(async()=>ready(state));await waitFor(()=>expect(button()).toBeEnabled());fireEvent.click(button());await screen.findByText('XML-Entwurf von KoSIT akzeptiert');fireEvent.click(screen.getByRole('button',{name:'Schließen',exact:true}));
    expect(confirmClose).not.toHaveBeenCalled();expect(close).toHaveBeenCalledWith(false);
  }finally{confirmClose.mockRestore();}
});
it('requires a fresh confirmation after source reload and does not reuse the old-source write key',async()=>{
  Object.defineProperty(crypto,'randomUUID',{configurable:true,value:jest.fn().mockReturnValueOnce('old-source-key').mockReturnValueOnce('new-source-key')});jest.mocked(api.saveArtifact).mockRejectedValueOnce(new Error('stale'));
  render(<InvoiceXmlPreviewPanel invoiceId="i1" number="RE-1"/>);await screen.findByText('Noch keine XML-Prüfkopie gespeichert.');fireEvent.click(confirm());fireEvent.click(saveButton());await screen.findByText(/Speichern nicht bestätigt/);fireEvent.click(screen.getByRole('button',{name:'Speicherstand prüfen',exact:true}));await screen.findByText(/Noch kein gespeicherter Stand gefunden/);
  const fresh={...state,fingerprint:'f'.repeat(64),detailsVersion:4};
  const reload=screen.getByRole('button',{name:'Datengrundlage neu laden',exact:true});
  await waitFor(()=>expect(reload).toBeEnabled());
  let finishReload!:(value:XmlPreviewState)=>void;
  jest.mocked(api.prepare).mockImplementationOnce(()=>new Promise(resolve=>{finishReload=resolve;}));
  fireEvent.click(reload);
  expect(button()).toBeDisabled();
  await act(async()=>finishReload(fresh));
  expect(confirm()).toBeEnabled();
  expect(confirm()).not.toBeChecked();
  expect(saveButton()).toBeDisabled();
  fireEvent.click(confirm());
  fireEvent.click(saveButton());
  await screen.findByText('Prüfkopie · Stand 1');
  expect(jest.mocked(api.saveArtifact).mock.calls[1].slice(0,3)).toEqual(['i1',fresh.fingerprint,'new-source-key']);
});

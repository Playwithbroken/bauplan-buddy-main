import nodemailer, { type Transporter } from 'nodemailer';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { buildInvoiceEmailSubject, buildInvoiceEmailText, invoicePdfFilename, renderInvoicePdf } from '../domain/invoiceEmail';
import { cancellationDispatchSnapshot, cancellationInvoiceEmailEnabled, partialCancellationEmailEnabled, getInvoiceEmailRetryDelayMs, hashInvoiceDispatchSnapshot, releasedDispatchSnapshot, releasedInvoiceEmailEnabled, releasedSmtpFailure, sanitizeInvoiceEmailError, type CancellationDispatchSnapshot, type InvoiceDispatchSnapshot, type ReleasedDispatchSnapshot } from '../domain/invoiceDispatch';
import { xmlArtifactBytesHash } from '../domain/invoiceXmlArtifact';
import { checkedFinalInvoicePdf, finalInvoicePaymentInclude } from '../domain/invoiceFinalPaymentOutput';

type Logger = { info(payload: unknown, message?: string): void; warn(payload: unknown, message?: string): void; error(payload: unknown, message?: string): void };
type InvoiceSmtpConfiguration = { host: string; port: number; secure: boolean; user: string; password: string; from: string };
type SmtpProbeTransport = { verify(): Promise<unknown>; close(): void };

export const readInvoiceSmtpConfiguration = (environment: NodeJS.ProcessEnv = process.env): InvoiceSmtpConfiguration | null => {
  const host = environment.INVOICE_SMTP_HOST?.trim(); const user = environment.INVOICE_SMTP_USER?.trim(); const password = environment.INVOICE_SMTP_PASSWORD; const from = environment.INVOICE_SMTP_FROM?.trim(); const port = Number(environment.INVOICE_SMTP_PORT ?? 587);
  if (!host || !user || !password || !from || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host, user, password, from, port, secure: environment.INVOICE_SMTP_SECURE === 'true' };
};

const transportOptions = (configuration: InvoiceSmtpConfiguration) => ({ host: configuration.host, port: configuration.port, secure: configuration.secure, requireTLS: !configuration.secure, auth: { user: configuration.user, pass: configuration.password }, connectionTimeout: 3_000, greetingTimeout: 3_000, socketTimeout: 3_000 });
export const isInvoiceRecipientAccepted = (result: { accepted?: unknown }, recipient: string) => Array.isArray(result.accepted) && result.accepted.some((value) => String(value).trim().toLowerCase() === recipient.trim().toLowerCase());
const queueSelect={
  id:true,organizationId:true,invoiceId:true,releaseInvoiceId:true,cancellationInvoiceId:true,partialCancellationInvoiceId:true,
  status:true,attempts:true,maxAttempts:true,recipient:true,subject:true,note:true,snapshot:true,snapshotHash:true,
  invoice:{select:{customerOrderBillingInvoices:{where:{billingType:'FINAL'},select:{id:true},take:1}}},
} as const;
const paymentChanged = 'Zahlungsstand der Abschläge konnte vor dem Versand nicht bestätigt werden.';

export const probeInvoiceSmtp = async (environment: NodeJS.ProcessEnv = process.env, createTransport: (options: ReturnType<typeof transportOptions>) => SmtpProbeTransport = (options) => nodemailer.createTransport(options)) => {
  const configuration = readInvoiceSmtpConfiguration(environment);
  if (!configuration) return { configured: false, ready: false };
  const transport = createTransport(transportOptions(configuration));
  try { await transport.verify(); return { configured: true, ready: true }; }
  catch { return { configured: true, ready: false }; }
  finally { transport.close(); }
};

export const createInvoiceEmailWorker = (logger: Logger, createTransport:(options:ReturnType<typeof transportOptions>)=>Pick<Transporter,'sendMail'|'close'> = options=>nodemailer.createTransport(options)) => {
  const configuration = readInvoiceSmtpConfiguration();
  if (!configuration) { logger.warn({}, 'invoice email delivery disabled: SMTP configuration incomplete'); return { enabled: false, start: () => undefined, stop: () => undefined, runOnce: async () => 0 }; }
  const db = getPrismaClient(); const transport = createTransport(transportOptions(configuration));
  let timer: NodeJS.Timeout | undefined; let running = false;
  const finalInvoiceSendIsReady = async (candidate: Prisma.InvoiceDispatchGetPayload<{ select: typeof queueSelect }>) => {
    if (!candidate.invoice?.customerOrderBillingInvoices.length) return true;
    const invoice = await db.invoice.findFirst({ where: { id: candidate.invoiceId, organizationId: candidate.organizationId }, include: finalInvoicePaymentInclude });
    if (!invoice) return false;
    const result = await checkedFinalInvoicePdf(db, invoice);
    return Boolean(result.verified && !result.issue);
  };
  const deliverReleased=async(candidate:Prisma.InvoiceDispatchGetPayload<{select:typeof queueSelect}>,attempt:number)=>{
    const claimed={id:candidate.id,status:'SENDING' as const,attempts:attempt};
    const fail=async(state:'temporary'|'rejected'|'uncertain',message:string)=>{
      const retry=state==='temporary'&&attempt<candidate.maxAttempts;
      await db.invoiceDispatch.updateMany({where:claimed,data:{
        status:state==='uncertain'?'UNCERTAIN':'FAILED',lastError:message,
        nextAttemptAt:retry?new Date(Date.now()+getInvoiceEmailRetryDelayMs(attempt)):null,
      }});
      logger.warn({dispatchId:candidate.id,attempt,outcome:state},'released invoice email requires attention');
    };
    const scope={organizationId:candidate.organizationId,invoiceId:candidate.invoiceId};
    let snapshot:ReleasedDispatchSnapshot|CancellationDispatchSnapshot;
    let pdf:Buffer,xml:Buffer;
    try{
      if(candidate.partialCancellationInvoiceId){
        const booking=await db.invoicePartialCancellationBooking.findUnique({
          where:{organizationId_invoiceId:scope},
          select:{invoice:{select:{id:true,number:true,status:true}},approval:{select:{number:true,document:true}},dispatch:{select:{id:true,cancellationPdf:true}}},
        });
        const saved=candidate.snapshot as unknown as CancellationDispatchSnapshot;
        if(!booking||!['SENT','OVERDUE','PAID'].includes(booking.invoice.status)||booking.dispatch?.id!==candidate.id||!booking.dispatch.cancellationPdf){
          throw new Error('invoice_partial_dispatch_files_invalid');
        }
        pdf=booking.dispatch.cancellationPdf;xml=booking.approval.document;
        snapshot=cancellationDispatchSnapshot(booking.invoice,booking.approval.number,saved.orientation,pdf,xmlArtifactBytesHash(xml),candidate,true);
      }else if(candidate.cancellationInvoiceId){
        const booking=await db.invoiceCancellationBooking.findUnique({
          where:{organizationId_invoiceId:scope},
          select:{invoice:{select:{id:true,number:true,status:true}},approval:{select:{number:true,document:true}},dispatch:{select:{id:true,cancellationPdf:true}}},
        });
        const saved=candidate.snapshot as unknown as CancellationDispatchSnapshot;
        if(!booking||booking.invoice.status!=='CANCELLED'||booking.dispatch?.id!==candidate.id||!booking.dispatch.cancellationPdf){
          throw new Error('invoice_cancellation_dispatch_files_invalid');
        }
        pdf=booking.dispatch.cancellationPdf;xml=booking.approval.document;
        snapshot=cancellationDispatchSnapshot(booking.invoice,booking.approval.number,saved.orientation,pdf,xmlArtifactBytesHash(xml),candidate);
      }else{
        const release=await db.invoiceRelease.findUnique({
          where:{organizationId_invoiceId:scope},
          select:{invoice:{select:{id:true,number:true,status:true}},pdf:true,pdfSha256:true,xmlSha256:true,artifact:{select:{document:true}}},
        });
        if(!release||release.invoice.status!=='RELEASED')throw new Error('invoice_release_missing');
        pdf=release.pdf;xml=release.artifact.document;
        snapshot=releasedDispatchSnapshot(release.invoice,release,candidate);
      }
      if(hashInvoiceDispatchSnapshot(snapshot)!==candidate.snapshotHash
        ||hashInvoiceDispatchSnapshot(candidate.snapshot as unknown as typeof snapshot)!==candidate.snapshotHash)throw new Error('invoice_release_snapshot_changed');
    }catch{
      await fail('rejected','Freigegebene Anhänge konnten nicht bestätigt werden.');
      return;
    }
    const filename=snapshot.schemaVersion===2?`Rechnung-${snapshot.invoiceNumber.replace(/[^a-zA-Z0-9._-]/g,'-').slice(0,100)}`:
      `${snapshot.schemaVersion===4?'Teilstorno':'Stornobeleg'}-${snapshot.cancellationNumber}`;
    const label=snapshot.schemaVersion===2?`Rechnung ${snapshot.invoiceNumber}`:
      `${snapshot.schemaVersion===4?'Teilstornorechnung':'Stornorechnung'} ${snapshot.cancellationNumber}`;
    const contents=snapshot.schemaVersion===2?`anbei erhalten Sie die ${label} als XRechnung und PDF.`:
      `anbei erhalten Sie die ${label} zur Rechnung ${snapshot.invoiceNumber} als XRechnung und PDF.`;
    let messageId:string|null;
    try{
      if(candidate.releaseInvoiceId&&!await finalInvoiceSendIsReady(candidate)){
        await fail('rejected',paymentChanged);
        return;
      }
      const result=await transport.sendMail({
        from:configuration.from,to:snapshot.recipient,subject:snapshot.subject||label,
        text:['Guten Tag,','',contents,snapshot.note,'','Freundliche Grüße'].filter(value=>value!==null).join('\n'),
        attachments:[
          {filename:`${filename}.xml`,content:xml,contentType:'application/xml'},
          {filename:`${filename}.pdf`,content:pdf,contentType:'application/pdf'},
        ],
      });
      if(!isInvoiceRecipientAccepted(result,snapshot.recipient))throw new Error('smtp_receipt_uncertain');
      messageId=result.messageId||null;
    }catch(error){
      const state=releasedSmtpFailure(error);
      await fail(state,state==='uncertain'?'Annahme durch den Mailserver nicht bestätigt.':'Der Mailserver hat den Auftrag abgelehnt.');
      return;
    }
    try{
      await db.$transaction(async tx=>{
        await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id"=${candidate.invoiceId} AND "organizationId"=${candidate.organizationId} FOR UPDATE`);
        const stored=await tx.invoiceDispatch.updateMany({where:claimed,data:{status:'SENT',sentAt:new Date(),providerMessageId:messageId,nextAttemptAt:null,lastError:null}});
        if(stored.count!==1)throw new Error('invoice_dispatch_attempt_changed');
        if(candidate.releaseInvoiceId){
          const invoice=await tx.invoice.updateMany({where:{id:candidate.invoiceId,organizationId:candidate.organizationId,status:'RELEASED'},data:{status:'SENT'}});
          if(invoice.count!==1)throw new Error('invoice_release_status_changed');
        }
      });
    }catch{
      await fail('uncertain','Die Annahme konnte nicht sicher gespeichert werden.');
    }
  };
  const runOnce = async () => {
    if (running) return 0; running = true; let processed = 0;
    try {
      const now=new Date(), stale={status:'SENDING' as const,updatedAt:{lt:new Date(now.getTime()-10*60_000)}};
      const ordinary={releaseInvoiceId:null,cancellationInvoiceId:null,partialCancellationInvoiceId:null};
      await db.invoiceDispatch.updateMany({where:{...stale,OR:[{releaseInvoiceId:{not:null}},{cancellationInvoiceId:{not:null}},{partialCancellationInvoiceId:{not:null}}]},data:{status:'UNCERTAIN',nextAttemptAt:null,lastError:'Annahme nach Verbindungsunterbrechung ungeklärt.'}});
      await db.invoiceDispatch.updateMany({ where: { ...stale, ...ordinary }, data: { status: 'FAILED', nextAttemptAt: now, lastError: 'Versand nach Zeitüberschreitung erneut eingeplant' } });
      const protectedQueue=[{status:'QUEUED' as const},{status:'FAILED' as const,nextAttemptAt:{lte:now}}];
      const candidates = await db.invoiceDispatch.findMany({
        where:{attempts:{lt:5},OR:[
          {...ordinary,status:{in:['QUEUED','FAILED']},OR:[{nextAttemptAt:null},{nextAttemptAt:{lte:now}}]},
          ...(releasedInvoiceEmailEnabled()?[{releaseInvoiceId:{not:null},OR:protectedQueue}]:[]),
          ...(cancellationInvoiceEmailEnabled()?[{cancellationInvoiceId:{not:null},OR:protectedQueue}]:[]),
          ...(partialCancellationEmailEnabled()?[{partialCancellationInvoiceId:{not:null},OR:protectedQueue}]:[]),
        ]},
        select:queueSelect,orderBy:{createdAt:'asc'},take:10,
      });
      for (const candidate of candidates) {
        if (candidate.attempts >= candidate.maxAttempts) continue;
        const protectedDispatch=candidate.releaseInvoiceId||candidate.cancellationInvoiceId||candidate.partialCancellationInvoiceId;
        const claimed = await db.invoiceDispatch.updateMany({ where: { id: candidate.id, organizationId: candidate.organizationId, status: candidate.status, attempts: candidate.attempts }, data: { status: 'SENDING', attempts: { increment: 1 }, lastError: null, ...(protectedDispatch?{nextAttemptAt:null}:{}) } });
        if (claimed.count !== 1) continue; processed += 1; const attempt = candidate.attempts + 1;
        if (protectedDispatch) {
          await deliverReleased(candidate,attempt);
          continue;
        }
        try {
          const snapshot = candidate.snapshot as unknown as InvoiceDispatchSnapshot;
          if (snapshot.schemaVersion !== 1 || snapshot.invoice.id !== candidate.invoiceId) throw new Error('invoice_dispatch_snapshot_invalid');
          if (!await finalInvoiceSendIsReady(candidate)) {
            await db.invoiceDispatch.update({ where: { id: candidate.id }, data: { status: 'FAILED', attempts: candidate.maxAttempts, lastError: paymentChanged, nextAttemptAt: null } });
            continue;
          }
          const result = await transport.sendMail({ from: configuration.from, to: candidate.recipient, subject: candidate.subject || buildInvoiceEmailSubject(snapshot), text: buildInvoiceEmailText(snapshot, candidate.note || undefined), attachments: [{ filename: invoicePdfFilename(snapshot), content: await renderInvoicePdf(snapshot), contentType: 'application/pdf' }] });
          if (!isInvoiceRecipientAccepted(result, candidate.recipient)) throw new Error('smtp_recipient_not_accepted');
          const sentAt = new Date();
          await db.$transaction([
            db.invoiceDispatch.update({ where: { id: candidate.id }, data: { status: 'SENT', sentAt, providerMessageId: result.messageId || null, nextAttemptAt: null, lastError: null } }),
            db.invoice.updateMany({ where: { id: candidate.invoiceId, organizationId: candidate.organizationId, status: 'DRAFT' }, data: { status: 'SENT' } }),
          ]);
        } catch (error) {
          const lastError = sanitizeInvoiceEmailError(error); const terminal = attempt >= candidate.maxAttempts;
          await db.invoiceDispatch.update({ where: { id: candidate.id }, data: { status: 'FAILED', lastError, nextAttemptAt: terminal ? null : new Date(Date.now() + getInvoiceEmailRetryDelayMs(attempt)) } });
          logger.error({ dispatchId: candidate.id, attempt, error: lastError }, 'invoice email delivery failed');
        }
      }
      return processed;
    } finally { running = false; }
  };
  const poll=()=>void runOnce().catch(()=>logger.error({},'invoice email queue unavailable'));
  return { enabled: true, runOnce, start: () => { poll(); timer = setInterval(poll, Number(process.env.INVOICE_EMAIL_POLL_MS ?? 5_000)); timer.unref(); logger.info({}, 'invoice email worker started'); }, stop: () => { if (timer) clearInterval(timer); transport.close(); } };
};

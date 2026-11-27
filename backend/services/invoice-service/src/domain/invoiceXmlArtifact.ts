import {createHash,randomUUID} from 'node:crypto';
import {eInvoiceDetailsHash} from './invoiceEInvoiceDetails';
import type {XmlPreviewSource} from './invoiceXmlPreview';
import {INVOICE_XML_PREVIEW_POLICY,type validateInvoiceXmlDraft} from '../security/invoiceXmlValidator';

export class InvoiceXmlArtifactError extends Error { constructor(message:string,public status=409){super(message);} }
const object=(value:unknown):value is Record<string,any>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const hash=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const text=(value:unknown,max=128):value is string=>typeof value==='string'&&Boolean(value.trim())&&value.length<=max;
const integer=(value:unknown):value is number=>Number.isSafeInteger(value)&&Number(value)>0&&Number(value)<=1000000;
const time=(value:unknown):value is string=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
export const xmlArtifactBytesHash=(value:Buffer)=>createHash('sha256').update(value).digest('hex');
export function parseXmlArtifactInput(body:unknown){
  if(!object(body)||Object.keys(body).some(key=>!['expectedFingerprint','idempotencyKey','confirmation'].includes(key))||!hash(body.expectedFingerprint)||typeof body.idempotencyKey!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(body.idempotencyKey)||body.confirmation!=='SAVE_INVOICE_XML_CHECKPOINT')return null;
  return{expectedFingerprint:body.expectedFingerprint,idempotencyKey:body.idempotencyKey};
}
export const xmlArtifactRequestHash=(invoiceId:string,actorId:string,expectedFingerprint:string)=>eInvoiceDetailsHash({invoiceId,actorId,expectedFingerprint});
type Validation=Awaited<ReturnType<typeof validateInvoiceXmlDraft>>;
export function createXmlArtifactData(invoice:any,source:{fingerprint:string|null;detailsVersion:number|null;xml?:string},validated:Validation,actorId:string,idempotencyKey:string,version:number,now=new Date()){
  if(validated.evidence.accepted!==true||validated.evidence.exitCode!==0)throw new InvoiceXmlArtifactError('invoice_xml_artifact_rejected');
  const document=Buffer.from(source.xml??'','utf8'),reportXml=Buffer.from(validated.evidence.reportXml),reportHtml=Buffer.from(validated.evidence.reportHtml);
  const id=randomUUID(),createdAt=now.toISOString(),requestHash=xmlArtifactRequestHash(invoice.id,actorId,source.fingerprint!);
  const manifest={schemaVersion:1,disposition:'VALIDATED_XML_DRAFT',id,organizationId:invoice.organizationId,invoiceId:invoice.id,invoiceNumber:invoice.number,version,sourceFingerprint:source.fingerprint,detailsVersion:source.detailsVersion,idempotencyKey,requestHash,createdBy:actorId,createdAt,validation:{...validated.summary,validatedAt:createdAt}};
  const row={id,organizationId:invoice.organizationId,invoiceId:invoice.id,version,sourceFingerprint:source.fingerprint!,idempotencyKey,requestHash,manifest,manifestHash:eInvoiceDetailsHash(manifest),document,reportXml,reportHtml,createdBy:actorId,createdAt:now};
  readXmlArtifact(row);return row;
}
/** Hashes verify the saved copy. They do not assert legal finalization or prevent DB-owner tampering. */
export function readXmlArtifact(row:any,withBytes=true){
  const bad=():never=>{throw new InvoiceXmlArtifactError('invoice_xml_artifact_corrupt');};
  const m=row?.manifest;
  if(!object(m)||m.schemaVersion!==1||m.disposition!=='VALIDATED_XML_DRAFT'||!hash(row.manifestHash)||eInvoiceDetailsHash(m)!==row.manifestHash||!integer(m.version)||!integer(m.detailsVersion)||!hash(m.sourceFingerprint)||!hash(m.requestHash)||!time(m.createdAt)||!text(m.invoiceNumber,100)||!text(m.id)||!text(m.organizationId)||!text(m.invoiceId)||!text(m.createdBy))return bad();
  if(Object.keys(m).sort().join()!==['schemaVersion','disposition','id','organizationId','invoiceId','invoiceNumber','version','sourceFingerprint','detailsVersion','idempotencyKey','requestHash','createdBy','createdAt','validation'].sort().join())return bad();
  for(const field of ['id','organizationId','invoiceId','version','sourceFingerprint','idempotencyKey','requestHash','createdBy'])if(row[field]!==m[field])return bad();
  if(!(row.createdAt instanceof Date)||row.createdAt.toISOString()!==m.createdAt||!parseXmlArtifactInput({expectedFingerprint:m.sourceFingerprint,idempotencyKey:m.idempotencyKey,confirmation:'SAVE_INVOICE_XML_CHECKPOINT'})||m.requestHash!==xmlArtifactRequestHash(m.invoiceId,m.createdBy,m.sourceFingerprint))return bad();
  const v=m.validation;
  if(!object(v)||v.accepted!==true||v.errors!==0||!Number.isSafeInteger(v.warnings)||v.warnings<0||v.warnings>1000000||v.validatedAt!==m.createdAt||!hash(v.documentSha256)||!hash(v.reportXmlSha256)||!hash(v.reportHtmlSha256)||!object(v.policy)||Object.entries(INVOICE_XML_PREVIEW_POLICY).some(([key,value])=>v.policy[key]!==value)||!Array.isArray(v.diagnostics)||v.diagnostics.length>50||v.diagnostics.length>v.warnings||v.diagnostics.some((d:any)=>!object(d)||d.severity!=='warning'||typeof d.code!=='string'||!/^[A-Za-z0-9_.:-]{1,100}$/.test(d.code)||!text(d.message,1000)))return bad();
  if(withBytes)for(const [field,digest,max] of [['document','documentSha256',5*1024*1024],['reportXml','reportXmlSha256',20*1024*1024],['reportHtml','reportHtmlSha256',20*1024*1024]] as const){if(!Buffer.isBuffer(row[field])||!row[field].length||row[field].length>max||xmlArtifactBytesHash(row[field])!==v[digest])return bad();}
  return{id:m.id,invoiceId:m.invoiceId,invoiceNumber:m.invoiceNumber,version:m.version,sourceFingerprint:m.sourceFingerprint,detailsVersion:m.detailsVersion,idempotencyKey:m.idempotencyKey,createdAt:m.createdAt,manifestHash:row.manifestHash as string,validation:v as Validation['summary']&{validatedAt:string},disposition:'VALIDATED_XML_DRAFT' as const,finalized:false as const};
}
export const xmlArtifactSelect={id:true,organizationId:true,invoiceId:true,version:true,sourceFingerprint:true,idempotencyKey:true,requestHash:true,manifest:true,manifestHash:true,createdBy:true,createdAt:true} as const;
export function verifyCurrentXmlArtifact(
  row: Parameters<typeof readXmlArtifact>[0],
  source: XmlPreviewSource,
  invoice: {id:string; organizationId:string; number:string},
) {
  if (!source.ready || !source.xml || row.organizationId !== invoice.organizationId) return null;
  try {
    const saved = readXmlArtifact(row);
    if (saved.invoiceId !== invoice.id || saved.invoiceNumber !== invoice.number
      || saved.sourceFingerprint !== source.fingerprint || saved.detailsVersion !== source.detailsVersion
      || saved.validation.documentSha256 !== xmlArtifactBytesHash(Buffer.from(source.xml, 'utf8'))) return null;
    return {
      artifactId:saved.id as string,
      version:saved.version as number,
      detailsVersion:saved.detailsVersion as number,
      validatedAt:saved.validation.validatedAt,
      warnings:saved.validation.warnings,
    };
  } catch (error) {
    if (error instanceof InvoiceXmlArtifactError) return null;
    throw error;
  }
}
export const xmlArtifactFilename=(number:string,version:number)=>`${number.replace(/[^A-Za-z0-9._-]/g,'_').slice(0,80)||'Rechnung'}-Pruefkopie-v${version}.xml`;

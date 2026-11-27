import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
// Reuse the existing hash-verified, bounded KoSIT adapter. No procurement
// router, database or mail worker is imported by that standalone module.
import {validateEInvoiceXml} from '../../../procurement-service/src/security/eInvoiceStandardValidator';
export const INVOICE_XML_PREVIEW_POLICY={standard:'EN16931',xrechnungVersion:'3.0.2',validatorEngineVersion:'1.6.3',validatorConfigurationRelease:'2026-08-31',cenRulesVersion:'1.3.16',javaRuntimeVersion:'21.0.12+8'} as const;
export type XmlDiagnostic={code:string;severity:'error'|'warning';message:string};
function plain(value:string){
  return value.replace(/<[^>]*>/g,' ').replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi,entity=>{
    const named:Record<string,string>={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"};if(named[entity])return named[entity];
    const n=entity.startsWith('&#x')?parseInt(entity.slice(3,-1),16):parseInt(entity.slice(2,-1),10);
    return Number.isSafeInteger(n)&&n>=32&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):'';
  }).replace(/\s+/g,' ').trim().slice(0,1000);
}
export function invoiceXmlDiagnostics(report:string,accepted:boolean){
  if(Buffer.byteLength(report,'utf8')>20*1024*1024)throw new Error('invoice_xml_report_too_large');
  const diagnostics:XmlDiagnostic[]=[];let errors=0,warnings=0;
  const messages=[...report.matchAll(/<(?:[\w.-]+:)?message\b([^>]*)>([\s\S]*?)<\/(?:[\w.-]+:)?message>/g)];
  const entries=messages.length?messages:[...report.matchAll(/<(?:[\w.-]+:)?failed-assert\b([^>]*)>([\s\S]*?)<\/(?:[\w.-]+:)?failed-assert>/g)];
  for(const match of entries){
    const code=/(?:^|\s)code="([A-Za-z0-9_.:-]{1,100})"/.exec(match[1])?.[1]??/(?:^|\s)id="([A-Za-z0-9_.:-]{1,100})"/.exec(match[1])?.[1]??'XML_RULE';
    const flag=/(?:^|\s)(?:level|flag)="([^"]+)"/.exec(match[1])?.[1]?.toLowerCase();
    if(messages.length&&!['error','warning'].includes(flag??''))continue;
    const severity=flag==='warning'?'warning':'error';if(severity==='warning')warnings++;else errors++;
    const message=plain(match[2]);if(diagnostics.length<50)diagnostics.push({code,severity,message:message||'Die externe Prüfung meldet einen Regelverstoß.'});
  }
  if(!accepted&&!errors){errors=1;diagnostics.unshift({code:'KOSIT_REJECTED',severity:'error',message:'Der externe Validator hat den XML-Entwurf abgewiesen. Die Struktur oder Pflichtangaben müssen geprüft werden.'});}
  if(accepted&&errors)throw new Error('invoice_xml_result_conflict');
  return{errors,warnings,diagnostics:diagnostics.slice(0,50)};
}
export async function validateInvoiceXmlDraft(xml:string,environment:NodeJS.ProcessEnv=process.env){
  const evidence=await validateEInvoiceXml(Buffer.from(xml,'utf8'),{...environment,EINVOICE_VALIDATOR_WORK_DIR:environment.INVOICE_XML_PREVIEW_WORK_DIR?.trim()||resolve(tmpdir(),'bauplan-invoice-xml-preview')});
  if(Object.entries(INVOICE_XML_PREVIEW_POLICY).some(([key,value])=>evidence.policy[key as keyof typeof evidence.policy]!==value))throw new Error('invoice_xml_policy_mismatch');
  if(evidence.documentSha256!==createHash('sha256').update(xml).digest('hex')||(evidence.accepted&&evidence.exitCode!==0))throw new Error('invoice_xml_evidence_mismatch');
  const diagnostics=invoiceXmlDiagnostics(evidence.reportXml.toString('utf8'),evidence.accepted);
  return{evidence,summary:{accepted:evidence.accepted,documentSha256:evidence.documentSha256,reportXmlSha256:evidence.reportXmlSha256,reportHtmlSha256:evidence.reportHtmlSha256,policy:{...INVOICE_XML_PREVIEW_POLICY},...diagnostics}};
}

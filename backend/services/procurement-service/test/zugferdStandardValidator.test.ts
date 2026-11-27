import assert from 'node:assert/strict';
import test from 'node:test';
import PDFDocument from 'pdfkit';
import {
  MUSTANG_VALIDATOR_VERSION,
  parseMustangValidationReport,
  readZugferdValidatorConfiguration,
  validateZugferdPdf,
} from '../src/security/zugferdStandardValidator';

const report = (status: 'valid' | 'invalid') => Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<validation><xml><info><profile>urn:cen.eu:en16931:2017</profile><validator version="${MUSTANG_VALIDATOR_VERSION}"/></info><summary status="${status}"/></xml><summary status="${status}"/></validation>`);

test('production requires explicit pinned Mustang runtime paths', () => {
  const missing = readZugferdValidatorConfiguration({ NODE_ENV: 'production' }, 'C:/empty');
  assert.equal(missing.required, true);
  assert.equal(missing.configured, false);
  const configured = readZugferdValidatorConfiguration({
    NODE_ENV: 'production', ZUGFERD_VALIDATOR_JAVA_PATH: 'C:/java.exe', ZUGFERD_VALIDATOR_JAR_PATH: 'C:/mustang.jar',
  }, 'C:/empty');
  assert.equal(configured.configured, true);
});

test('development discovers the pinned Mustang jar and shared Java runtime', () => {
  const configuration = readZugferdValidatorConfiguration({ NODE_ENV: 'development' }, process.cwd());
  assert.equal(configuration.configured, true);
  assert.match(configuration.jarPath ?? '', /Mustang-CLI-2\.26\.0\.jar$/);
  assert.match((configuration.javaPath ?? '').replace(/\\/g, '/'), /einvoice-validator\/runtime\/java\/bin\/java\.exe$/);
});

test('parses only bounded explicit valid or invalid Mustang reports', () => {
  assert.deepEqual(parseMustangValidationReport(report('valid')), { accepted: true, profile: 'urn:cen.eu:en16931:2017' });
  assert.equal(parseMustangValidationReport(report('invalid')).accepted, false);
  assert.throws(() => parseMustangValidationReport(Buffer.from('<validation><summary status="valid"/></validation>')), /report_invalid/);
  assert.throws(() => parseMustangValidationReport(Buffer.from(`<!DOCTYPE x>${report('valid').toString()}`)), /report_invalid/);
});

test('runs the pinned Mustang validator against the complete hybrid PDF', { skip: !readZugferdValidatorConfiguration().configured }, async () => {
  const cii = Buffer.from(`<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"><rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017#compliant#urn:factur-x.eu:1p0:en16931</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext></rsm:CrossIndustryInvoice>`);
  const pdf = await new Promise<Buffer>((resolvePdf) => {
    const document = new PDFDocument({ size: 'A4' }); const chunks: Buffer[] = [];
    document.on('data', (chunk: Buffer) => chunks.push(chunk)); document.on('end', () => resolvePdf(Buffer.concat(chunks)));
    document.text('Intentionally invalid ZUGFeRD test document'); document.file(cii, { name: 'factur-x.xml', type: 'application/xml' }); document.end();
  });
  const evidence = await validateZugferdPdf(pdf);
  assert.equal(evidence.accepted, false);
  assert.equal(evidence.policy.validatorKind, 'MUSTANG');
  assert.equal(evidence.policy.validatedArtifact, 'ORIGINAL_PDF');
  assert.match(evidence.reportXml.toString(), /<summary status="invalid"\/>/);
  assert.match(evidence.reportHtml.toString(), /Nicht bestanden/);
});

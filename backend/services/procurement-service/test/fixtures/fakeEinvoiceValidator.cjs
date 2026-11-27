const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const policy = {
  standard: 'EN16931', xrechnungVersion: '3.0.2', validatorEngineVersion: '1.6.0',
  validatorConfigurationRelease: '2026-01-31', cenRulesVersion: '1.3.15', javaRuntimeVersion: '21.0.12+8',
};

exports.createEInvoiceValidator = ({ workRoot }) => ({
  getStatus: async () => ({ ok: true, available: true, policy }),
  validateXmlContent: async (xml) => {
    await fs.mkdir(workRoot, { recursive: true });
    const jobDir = await fs.mkdtemp(path.join(workRoot, 'fake-'));
    const invoiceXmlPath = path.join(jobDir, 'invoice.xml');
    const reportXmlPath = path.join(jobDir, 'invoice-report.xml');
    const reportHtmlPath = path.join(jobDir, 'invoice-report.html');
    const reportXml = '<report valid="true"/>';
    const reportHtml = '<html>valid</html>';
    const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
    await Promise.all([
      fs.writeFile(invoiceXmlPath, xml), fs.writeFile(reportXmlPath, reportXml),
      fs.writeFile(reportHtmlPath, reportHtml),
    ]);
    return {
      ok: true, accepted: true, exitCode: 0, invoiceXmlPath, reportXmlPath, reportHtmlPath,
      documentSha256: hash(xml), reportXmlSha256: xml.includes('Tamper') ? '0'.repeat(64) : hash(reportXml), reportHtmlSha256: hash(reportHtml), policy,
    };
  },
});

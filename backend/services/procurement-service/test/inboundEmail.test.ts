import assert from 'node:assert/strict';
import test from 'node:test';
import { parseInboundEmail } from '../src/domain/inboundEmail';
import { readProcurementImapConfiguration, shouldImportInboundAttachment } from '../src/messaging/documentInboxEmailWorker';

test('IMAP configuration requires tenant mapping and one server-side credential', () => {
  assert.equal(readProcurementImapConfiguration({}), null);
  assert.equal(readProcurementImapConfiguration({ PROCUREMENT_IMAP_HOST: 'imap.example.com', PROCUREMENT_IMAP_USER: 'inbox@example.com', PROCUREMENT_IMAP_PASSWORD: 'secret' }), null);
  assert.deepEqual(readProcurementImapConfiguration({ PROCUREMENT_IMAP_HOST: 'imap.example.com', PROCUREMENT_IMAP_USER: 'inbox@example.com', PROCUREMENT_IMAP_ACCESS_TOKEN: 'token', PROCUREMENT_IMAP_ORGANIZATION_ID: 'tenant-1' }), {
    host: 'imap.example.com', port: 993, secure: true, user: 'inbox@example.com', password: undefined, accessToken: 'token', mailbox: 'INBOX', organizationId: 'tenant-1', pollMs: 60000,
  });
});

test('parses immutable inbound mail metadata and attachments', async () => {
  const raw = Buffer.from([
    'From: Lieferant <RECHNUNG@EXAMPLE.COM>',
    'To: eingang@example.com',
    'Message-ID: <invoice-17@example.com>',
    'Date: Tue, 15 Sep 2026 10:00:00 +0200',
    'Subject: Rechnung 17',
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="b"', '',
    '--b', 'Content-Type: application/xml; name="rechnung.xml"', 'Content-Disposition: attachment; filename="rechnung.xml"', 'Content-Transfer-Encoding: base64', '',
    Buffer.from('<Invoice><ID>17</ID></Invoice>').toString('base64'), '--b--', '',
  ].join('\r\n'));
  const parsed = await parseInboundEmail(raw);
  assert.equal(parsed.messageId, '<invoice-17@example.com>');
  assert.equal(parsed.senderEmail, 'rechnung@example.com');
  assert.equal(parsed.subject, 'Rechnung 17');
  assert.equal(parsed.attachments.length, 1);
  assert.equal(parsed.attachments[0].fileName, 'rechnung.xml');
  assert.equal(parsed.attachments[0].contentDisposition, 'attachment');
  assert.equal(parsed.attachments[0].content.toString(), '<Invoice><ID>17</ID></Invoice>');
  assert.match(parsed.rawSha256, /^[a-f0-9]{64}$/);
});

test('uses the immutable raw hash when Message-ID is absent', async () => {
  const parsed = await parseInboundEmail(Buffer.from('From: sender@example.com\r\nSubject: no id\r\n\r\nBody'));
  assert.equal(parsed.messageId, `sha256:${parsed.rawSha256}`);
});

test('imports invoice attachments but ignores inline email signature images', () => {
  assert.equal(shouldImportInboundAttachment({ mimeType: 'application/pdf', contentDisposition: 'attachment' }), true);
  assert.equal(shouldImportInboundAttachment({ mimeType: 'image/jpeg', contentDisposition: 'attachment' }), true);
  assert.equal(shouldImportInboundAttachment({ mimeType: 'image/png', contentDisposition: 'inline' }), false);
  assert.equal(shouldImportInboundAttachment({ mimeType: 'text/plain', contentDisposition: 'attachment' }), false);
});

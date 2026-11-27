import { createHash } from 'node:crypto';
import { simpleParser } from 'mailparser';

export const MAX_INBOUND_EMAIL_BYTES = 50 * 1024 * 1024;
export const MAX_INBOUND_ATTACHMENTS = 30;

export type ParsedInboundEmail = {
  messageId: string;
  senderEmail: string | null;
  subject: string | null;
  receivedAt: Date;
  rawSha256: string;
  rawByteSize: number;
  attachments: Array<{ attachmentId: string; fileName: string; mimeType: string; contentDisposition: string | null; content: Buffer }>;
};

export const parseInboundEmail = async (rawMime: Buffer): Promise<ParsedInboundEmail> => {
  if (!Buffer.isBuffer(rawMime) || rawMime.length < 1 || rawMime.length > MAX_INBOUND_EMAIL_BYTES) throw new Error('inbound_email_size_invalid');
  const rawSha256 = createHash('sha256').update(rawMime).digest('hex');
  const parsed = await simpleParser(rawMime, { skipHtmlToText: true, skipTextToHtml: true, maxHtmlLengthToParse: 0 });
  const rawMessageId = parsed.messageId?.trim();
  const messageId = rawMessageId && rawMessageId.length <= 998 ? rawMessageId : `sha256:${rawSha256}`;
  const senderEmail = parsed.from?.value[0]?.address?.trim().toLowerCase() ?? null;
  const subject = parsed.subject?.trim().slice(0, 998) || null;
  const receivedAt = parsed.date && !Number.isNaN(parsed.date.getTime()) ? parsed.date : new Date();
  if (parsed.attachments.length > MAX_INBOUND_ATTACHMENTS) throw new Error('inbound_email_attachment_count_invalid');
  const attachments = parsed.attachments.map((attachment, index) => ({
    attachmentId: attachment.contentId?.trim().slice(0, 255) || `${index + 1}:${attachment.checksum || createHash('sha256').update(attachment.content).digest('hex')}`,
    fileName: (attachment.filename || `Anlage-${index + 1}`).slice(0, 255),
    mimeType: attachment.contentType.toLowerCase(),
    contentDisposition: attachment.contentDisposition?.toLowerCase() || null,
    content: attachment.content,
  }));
  return { messageId, senderEmail, subject, receivedAt, rawSha256, rawByteSize: rawMime.length, attachments };
};

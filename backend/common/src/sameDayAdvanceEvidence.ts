export type SameDayAdvanceEvidence = { latestReceiptTime: string; completionTime: string; reference: string };

const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function parseSameDayAdvanceEvidence(value: unknown): SameDayAdvanceEvidence | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !['latestReceiptTime', 'completionTime', 'reference'].includes(key))) return null;
  const { latestReceiptTime, completionTime, reference } = value as Record<string, unknown>;
  if (typeof latestReceiptTime !== 'string' || !clockTime.test(latestReceiptTime) || typeof completionTime !== 'string' || !clockTime.test(completionTime) || typeof reference !== 'string') return null;
  if (reference.trim().length < 5 || reference.trim().length > 300 || /[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(reference)) return null;
  return { latestReceiptTime, completionTime, reference: reference.trim() };
}

const berlinClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function uniqueBerlinTime(day: string, time: string) {
  const nominal = Date.parse(`${day}T${time}:00Z`);
  if (!Number.isFinite(nominal)) return null;
  const possible = [nominal - 3600000, nominal - 7200000].filter(instant => {
    const parts = Object.fromEntries(berlinClock.formatToParts(instant).map(part => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}` === `${day}T${time}`;
  });
  return possible.length === 1 ? possible[0] : null;
}

export function sameDayAdvanceEvidenceInOrder(day: string, evidence: SameDayAdvanceEvidence): boolean {
  const receipt = uniqueBerlinTime(day, evidence.latestReceiptTime);
  const completion = uniqueBerlinTime(day, evidence.completionTime);
  return receipt !== null && completion !== null && receipt < completion;
}

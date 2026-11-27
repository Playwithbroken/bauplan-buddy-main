export type LaborExperienceSelection = { id: string; fingerprint: string };
export type LaborExperienceCandidate = {
  projectNumber: string; quoteNumber: string; position: number; title: string; unit: string;
  quantity: string; bookedMinutes: number; bookingCount: number; hoursPerUnit: string; fingerprint: string;
};
export type LaborExperienceReference = LaborExperienceCandidate & { id: string; approvedAt: string; description?: string };

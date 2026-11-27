export type MaterialExperienceSelection = { id: string; fingerprint: string };
export type MaterialExperienceCandidate = {
  projectNumber: string; quoteNumber: string; position: number; title: string; unit: string; quantity: string;
  materialNet: string; materialPerUnit: string; fingerprint: string; evidenceCount: number;
};
export type MaterialExperienceReference = MaterialExperienceCandidate & { id: string; approvedAt: string; description?: string };

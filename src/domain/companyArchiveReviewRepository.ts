import {
  normalizeCompanyArchiveLearningReview,
  type CompanyArchiveLearningReview,
} from "@/domain/companyArchiveZip";

export const companyArchiveReviewStorageKey =
  "bauplan_buddy_company_archive_reviews_v2";
export const legacyCompanyArchiveReviewStorageKey =
  "bauplan_buddy_company_archive_reviews_v1";

export function loadCompanyArchiveLearningReviews(storage: Storage) {
  const parse = (key: string) => {
    try {
      const value = JSON.parse(storage.getItem(key) ?? "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  };

  const reviews = [...parse(companyArchiveReviewStorageKey), ...parse(legacyCompanyArchiveReviewStorageKey)]
    .map(normalizeCompanyArchiveLearningReview)
    .filter((review): review is CompanyArchiveLearningReview => review !== null);
  const unique = Array.from(
    new Map(reviews.map((review) => [review.id, review])).values(),
  ).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));

  if (storage.getItem(legacyCompanyArchiveReviewStorageKey) !== null) {
    storage.setItem(companyArchiveReviewStorageKey, JSON.stringify(unique));
    storage.removeItem(legacyCompanyArchiveReviewStorageKey);
  }
  return unique;
}

export function saveCompanyArchiveLearningReview(
  storage: Storage,
  review: CompanyArchiveLearningReview,
) {
  const normalized = normalizeCompanyArchiveLearningReview(review);
  if (!normalized) throw new Error("Die Lernprüfung ist ungültig.");
  const current = loadCompanyArchiveLearningReviews(storage);
  const next = [
    normalized,
    ...current.filter((item) => item.id !== normalized.id),
  ].slice(0, 100);
  storage.setItem(companyArchiveReviewStorageKey, JSON.stringify(next));
  return next;
}

export function normalizeCompanyArchiveLearningReviewList(value: unknown) {
  if (!Array.isArray(value) || value.length > 100) return null;
  const normalized = value.map(normalizeCompanyArchiveLearningReview);
  if (normalized.some((review) => review === null)) return null;
  return Array.from(
    new Map(
      normalized.map((review) => [
        (review as CompanyArchiveLearningReview).id,
        review as CompanyArchiveLearningReview,
      ]),
    ).values(),
  ).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

export function replaceCompanyArchiveLearningReviews(
  storage: Storage,
  value: unknown,
) {
  const normalized = normalizeCompanyArchiveLearningReviewList(value);
  if (!normalized) throw new Error("invalid company archive reviews");
  storage.setItem(companyArchiveReviewStorageKey, JSON.stringify(normalized));
  storage.removeItem(legacyCompanyArchiveReviewStorageKey);
  return normalized;
}

export function deleteCompanyArchiveLearningReview(
  storage: Storage,
  id: string,
) {
  const next = loadCompanyArchiveLearningReviews(storage).filter(
    (review) => review.id !== id,
  );
  storage.setItem(companyArchiveReviewStorageKey, JSON.stringify(next));
  return next;
}

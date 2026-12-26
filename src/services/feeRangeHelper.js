// =====================================================
// FEE RANGE HELPER
//
// Direct JavaScript port of the group member's
// `fee_range_helper.dart` (Admin + Tutor subject flow).
//
// Shared rules for the course hourly fee ranges:
//   - Legacy range        -> minRate / maxRate
//   - Visiting range      -> visitingMinRate / visitingMaxRate
//   - Non-Visiting range  -> nonVisitingMinRate / nonVisitingMaxRate
//
// Used by:
//   - AdminSubjectScreen  (validateAdminFeeRanges before save)
//   - TutorAddSubject     (resolveApplicableFeeRange for the tutor's
//                          teaching mode)
//
// The error strings intentionally mirror the backend's
// FeeRangeHelper.cs so the same input always produces the same
// message on every platform.
// =====================================================

// =====================================================
// NORMALIZE A TUTOR'S TEACHING MODE
//
// Accepts every reasonable backend spelling:
//   "Visiting", "visiting", "NON_VISITING", "Non Visiting", ...
// and returns one canonical value:
//   "Visiting" | "Non-Visiting" | ""
// =====================================================

export const normalizeTeachingMode = value => {
  if (value === null || value === undefined) {
    return "";
  }

  const mode = String(value)
    .trim()
    .toLowerCase()
    .replace(/_/g, "-")
    .replace(/\s+/g, "");

  if (mode === "visiting") {
    return "Visiting";
  }

  if (mode === "non-visiting") {
    return "Non-Visiting";
  }

  return "";
};

// =====================================================
// MODE CHECKS + DISPLAY LABELS
// =====================================================

export const isVisitingMode = teachingMode =>
  normalizeTeachingMode(teachingMode) === "Visiting";

export const isNonVisitingMode = teachingMode =>
  normalizeTeachingMode(teachingMode) === "Non-Visiting";

// Human-readable label for messages and UI hints.
// Unknown / empty mode -> "Tutor" (matches the Flutter helper).
export const teachingModeLabel = teachingMode => {
  const mode = normalizeTeachingMode(teachingMode);

  if (mode === "Visiting") {
    return "Visiting";
  }

  if (mode === "Non-Visiting") {
    return "Non-Visiting";
  }

  return "Tutor";
};

// =====================================================
// FEE RANGE SHAPE (plain object, mirrors the Dart class)
//
// { min, max, isConfigured }
// isConfigured === min > 0 && max >= min
// =====================================================

const buildFeeRange = (min, max) => {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) ? max : 0;

  return {
    min: safeMin,
    max: safeMax,
    isConfigured: safeMin > 0 && safeMax >= safeMin,
  };
};

// =====================================================
// RESOLVE THE FEE RANGE THAT APPLIES TO A TUTOR
//
// Priority (same as the Flutter helper):
//   1. Visiting pair      -> when the mode is Visiting AND configured
//   2. Non-Visiting pair  -> when the mode is Non-Visiting AND configured
//   3. Legacy pair        -> everything else (unknown mode, or the
//                            mode-specific pair is not configured)
//
// A rate of 0 / missing pair means "not configured", which is what
// the current backend returns (it only stores the legacy pair).
// =====================================================

export const resolveApplicableFeeRange = ({
  teachingMode,
  legacyMin = 0,
  legacyMax = 0,
  visitingMin = 0,
  visitingMax = 0,
  nonVisitingMin = 0,
  nonVisitingMax = 0,
}) => {
  const normalized = normalizeTeachingMode(teachingMode);

  if (
    normalized === "Visiting" &&
    visitingMin > 0 &&
    visitingMax >= visitingMin
  ) {
    return buildFeeRange(visitingMin, visitingMax);
  }

  if (
    normalized === "Non-Visiting" &&
    nonVisitingMin > 0 &&
    nonVisitingMax >= nonVisitingMin
  ) {
    return buildFeeRange(nonVisitingMin, nonVisitingMax);
  }

  return buildFeeRange(legacyMin, legacyMax);
};

// =====================================================
// ADMIN VALIDATION
//
// Every bound is optional on its own, but a range must be complete:
// a pair with one value supplied is invalid ("Both ... must be
// provided together"). When both pairs are supplied, the Visiting
// range must be strictly higher than the Non-Visiting range.
//
// Returns an error string, or null when everything is valid.
// =====================================================

const LEGACY_MIN_KEY = "legacyMin";
const LEGACY_MAX_KEY = "legacyMax";

const validatePair = (minKey, maxKey, min, max) => {
  const pairSupplied =
    (min !== null && min !== undefined) ||
    (max !== null && max !== undefined);

  if (!pairSupplied) {
    return null; // range not supplied at all -> allowed
  }

  if (
    min === null ||
    min === undefined ||
    max === null ||
    max === undefined
  ) {
    if (minKey === LEGACY_MIN_KEY && maxKey === LEGACY_MAX_KEY) {
      return "Both legacy minimum and maximum rates must be provided together.";
    }

    if (minKey === "visitingMin" && maxKey === "visitingMax") {
      return "Both Visiting minimum and maximum rates must be provided together.";
    }

    if (
      minKey === "nonVisitingMin" &&
      maxKey === "nonVisitingMax"
    ) {
      return "Both Non-Visiting minimum and maximum rates must be provided together.";
    }
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return "Rates must be greater than zero.";
  }

  if (min < 0 || max < 0) {
    return "Rates cannot be negative.";
  }

  if (min <= 0 || max <= 0) {
    return "Rates must be greater than zero.";
  }

  if (min > max) {
    return "Minimum rate cannot be greater than maximum rate.";
  }

  return null;
};

export const validateAdminFeeRanges = ({
  legacyMin = null,
  legacyMax = null,
  visitingMin = null,
  visitingMax = null,
  nonVisitingMin = null,
  nonVisitingMax = null,
}) => {
  const legacyError = validatePair(
    LEGACY_MIN_KEY,
    LEGACY_MAX_KEY,
    legacyMin,
    legacyMax,
  );

  if (legacyError) {
    return legacyError;
  }

  const visitingError = validatePair(
    "visitingMin",
    "visitingMax",
    visitingMin,
    visitingMax,
  );

  if (visitingError) {
    return visitingError;
  }

  const nonVisitingError = validatePair(
    "nonVisitingMin",
    "nonVisitingMax",
    nonVisitingMin,
    nonVisitingMax,
  );

  if (nonVisitingError) {
    return nonVisitingError;
  }

  // Visiting must be strictly higher than Non-Visiting when both
  // pairs are fully supplied.
  if (
    visitingMin !== null &&
    visitingMin !== undefined &&
    visitingMax !== null &&
    visitingMax !== undefined &&
    nonVisitingMin !== null &&
    nonVisitingMin !== undefined &&
    nonVisitingMax !== null &&
    nonVisitingMax !== undefined
  ) {
    // Same rule as the backend: Visiting must be higher, not lower or equal.
    if (
      visitingMin < nonVisitingMin ||
      visitingMax < nonVisitingMax ||
      (visitingMin === nonVisitingMin && visitingMax === nonVisitingMax)
    ) {
      return "Visiting tutor fee range must be higher than the Non-Visiting tutor fee range.";
    }
  }

  return null;
};

export default {
  normalizeTeachingMode,
  isVisitingMode,
  isNonVisitingMode,
  teachingModeLabel,
  resolveApplicableFeeRange,
  validateAdminFeeRanges,
};

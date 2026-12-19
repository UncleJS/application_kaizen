/**
 * Shared checks for the benefit create and edit forms.
 * Baseline, target and actual are optional numbers (the API answers 422
 * otherwise); the unit field carries what they are measured in.
 */

const DECIMAL = /^-?\d+(\.\d+)?$/

const VALUE_LABELS = {
  baselineValue: 'Baseline',
  targetValue:   'Target',
  actualValue:   'Actual',
} as const

export type BenefitValueKey = keyof typeof VALUE_LABELS
export const BENEFIT_VALUE_KEYS = Object.keys(VALUE_LABELS) as BenefitValueKey[]

/** True for '' or a plain decimal such as 12 or -3.5. */
export function isBenefitNumber(value: string): boolean {
  const trimmed = value.trim()
  return trimmed === '' || DECIMAL.test(trimmed)
}

/**
 * The first problem with the numeric fields, or null when they are all empty or numbers.
 * Pass `only` to check just those fields (the edit form checks only the ones the user changed,
 * so a value saved as text before values had to be numbers does not block other edits).
 */
export function benefitValueError(
  form: Record<BenefitValueKey, string>,
  only: readonly BenefitValueKey[] = BENEFIT_VALUE_KEYS,
): string | null {
  for (const key of only) {
    if (!isBenefitNumber(form[key])) {
      return `${VALUE_LABELS[key]} must be a number such as 12 or 12.5 (put the unit in the Unit field).`
    }
  }
  return null
}

/**
 * Display labels for role codes. The codes match lkp_role.code and ROLE in
 * @kaizen/shared; the labels match lkp_role.label from the seed data.
 */
export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  admin:       'Admin',
  manager:     'Manager',
  contributor: 'Contributor',
  viewer:      'Viewer',
}

/**
 * The label for a role code. An unknown code is shown in title case
 * (`some_role` → `Some Role`) instead of as a raw code.
 */
export function roleLabel(code: string | null | undefined): string {
  if (!code) return ''
  const known = ROLE_LABELS[code]
  if (known) return known
  return code
    .split('_')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

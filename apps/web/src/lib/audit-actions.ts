/**
 * Display labels for audit-log action codes (AUDIT_ACTION in @kaizen/shared),
 * used by the dashboard's recent activity and the item history panel.
 * Records are archived, never deleted, so DELETE reads as "Archived".
 */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  INSERT:        'Created',
  UPDATE:        'Updated',
  STATUS_CHANGE: 'Status changed',
  ASSIGN:        'Reassigned',
  DELETE:        'Archived',
  RESTORE:       'Restored',
  APPROVE:       'Approved',
  UNAPPROVE:     'Unapproved',
  VERIFY:        'Verified',
  UNVERIFY:      'Unverified',
}

/** The label for an audit action code; unknown codes show as stored. */
export function auditActionLabel(code: unknown): string {
  const key = String(code ?? '')
  return AUDIT_ACTION_LABELS[key] ?? key
}

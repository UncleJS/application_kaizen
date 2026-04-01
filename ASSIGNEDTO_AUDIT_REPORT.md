# AssignedTo/Assigned Field Audit Report
**Project:** Kaizen Web App  
**Directory:** `/home/jacos/0_opencode/kaizen/apps/web/src/app/(app)`  
**Date:** 2024  
**Status:** Identified 2 pages requiring fixes

---

## PAGES REQUIRING FIXES (2 Total)

### 1. Items - New Page
**File Path:** `/home/jacos/0_opencode/kaizen/apps/web/src/app/(app)/items/new/page.tsx`

**Current Implementation (Lines 129-137):**
```
Label (Line 129): <Field label="Assigned to (user ID) *">
Component Type: Input (type="number")
Form State: assignedToId (Line 42)
```

**Issue:**
- Uses plain `<Input type="number">` instead of `<Select>` dropdown
- Field name is `assignedToId` (inconsistent with other modules)
- Users lookup is NOT queried: no `api.lookups.users()`
- Only loads: itemTypes, categories, statuses, priorities, impacts

**Lines to Fix:**
- Line 19: No `api.lookups.users()` import/query
- Lines 129-137: Replace Input with Select component
- Lines 130-137: Display user full names instead of asking for ID

**Expected Fix Pattern** (from kaizen/new/page.tsx):
```javascript
// Line 32 pattern:
const { data: userData } = useQuery(() => api.lookups.users(), [])
const users = (userData as any)?.data ?? []

// Lines 95-101 pattern:
<Field label="Assigned To *">
  <Select onValueChange={v => set('assignedTo', v)}>
    <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
    <SelectContent>
      {users.map((u: any) => <SelectItem key={u.id} value={String(u.id)}>{u.firstName} {u.lastName}</SelectItem>)}
    </SelectContent>
  </Select>
</Field>
```

---

### 2. Items - Edit Page
**File Path:** `/home/jacos/0_opencode/kaizen/apps/web/src/app/(app)/items/[id]/edit/page.tsx`

**Current Implementation (Lines 159-167):**
```
Label (Line 159): <Field label="Assigned to (user ID) *">
Component Type: Input (type="number")
Form State: assignedTo (Line 48)
```

**Issue:**
- Uses plain `<Input type="number">` instead of `<Select>` dropdown
- Field name is `assignedTo` (correct, but items/new uses `assignedToId`)
- Users lookup is NOT queried: no `api.lookups.users()`
- Only loads: itemTypes, categories, statuses, priorities, impacts

**Lines to Fix:**
- Line 23: No `api.lookups.users()` import/query
- Lines 159-167: Replace Input with Select component
- Lines 160-167: Display user full names instead of asking for ID

**Note on Inconsistency:**
- items/new uses `assignedToId` (renamed to `assignedTo` on submit, Lines 57-59)
- items/edit uses `assignedTo` directly
- Both should be aligned for consistency

---

## PAGES ALREADY COMPLIANT (5 Total - NO CHANGES NEEDED)

### ✓ Kaizen - New Page
**File:** `/home/jacos/0_opencode/kaizen/apps/web/src/app/(app)/kaizen/new/page.tsx`
- **Line 32:** Imports users with `useQuery(() => api.lookups.users(), [])`
- **Lines 95-101:** Uses `<Select>` with user display as `{u.firstName} {u.lastName}`
- **Line 45:** Form state uses correct field name `assignedTo`
- **Status:** ✓ COMPLIANT

### ✓ Kaizen - Edit Page
**File:** `/home/jacos/0_opencode/kaizen/apps/web/src/app/(app)/kaizen/[id]/edit/page.tsx`
- **Line 32:** Imports users with `useQuery(() => api.lookups.users(), [])`
- **Lines 113-119:** Uses `<Select>` with user full names
- **Line 48:** Form state uses correct field name `assignedTo`
- **Status:** ✓ COMPLIANT

### ✓ KPIs - New Page
**File:** `/home/jacos/0_opencode/kaizen/apps/web/src/app/(app)/kpis/new/page.tsx`
- **Line 31:** Imports users with `useQuery(() => api.lookups.users(), [])`
- **Lines 88-93:** Uses `<Select>` for "Assigned To"
- **Line 43:** Form state uses field name `assignedTo`
- **Status:** ✓ COMPLIANT

### ✓ KPIs - Edit Page
**File:** `/home/jacos/0_opencode/kaizen/apps/web/src/app/(app)/kpis/[id]/edit/page.tsx`
- **Line 31:** Imports users with `useQuery(() => api.lookups.users(), [])`
- **Lines 107-112:** Uses `<Select>` for "Assigned To"
- **Line 46:** Form state uses field name `assignedTo`
- **Status:** ✓ COMPLIANT

### ✓ VSM - New Page
**File:** `/home/jacos/0_opencode/kaizen/apps/web/src/app/(app)/vsm/new/page.tsx`
- **Line 32:** Imports users with `useQuery(() => api.lookups.users(), [])`
- **Lines 89-98:** Uses `<Select>` for "Assigned To"
- **Line 43:** Form state uses field name `assignedTo`
- **Status:** ✓ COMPLIANT

---

## PAGES WITHOUT ASSIGNED FIELD (5 Total)

### Audit - Templates New
**File:** `/home/jacos/0_opencode/kaizen/apps/web/src/app/(app)/audit/templates/new/page.tsx`
- No `assigned` field used
- Form fields: name, description, areaId, checklist items (sPillarId, question, guidance, maxScore)

### Audit - Templates Edit
**File:** `/home/jacos/0_opencode/kaizen/apps/web/src/app/(app)/audit/templates/[id]/edit/page.tsx`
- No `assigned` field used
- Form fields: name, description, areaId

### Actions - Listing
**File:** `/home/jacos/0_opencode/kaizen/apps/web/src/app/(app)/actions/page.tsx`
- List page only, no form fields

### RCA - Listing
**File:** `/home/jacos/0_opencode/kaizen/apps/web/src/app/(app)/rca/page.tsx`
- List page only, no form fields

### A3 - Listing
**File:** `/home/jacos/0_opencode/kaizen/apps/web/src/app/(app)/a3/page.tsx`
- List page only, no form fields

---

## SUMMARY

| Status | Count | Pages |
|--------|-------|-------|
| **Needs Fix** | 2 | items/new, items/edit |
| **Compliant** | 5 | kaizen/new, kaizen/edit, kpis/new, kpis/edit, vsm/new |
| **No Field** | 5 | audit/new, audit/edit, actions, rca, a3 |
| **TOTAL CHECKED** | **12** | |

---

## RECOMMENDED FIX CHECKLIST

**For items/new/page.tsx:**
- [ ] Line 19: Add `const { data: userData } = useQuery(() => api.lookups.users(), [])`
- [ ] Line 24: Add `const users = (userData as any)?.data ?? []`
- [ ] Consider: Rename `assignedToId` to `assignedTo` in form state for consistency
- [ ] Lines 129-137: Replace Input with Select (copy pattern from kaizen/new)
- [ ] Update submission logic if field name changes

**For items/[id]/edit/page.tsx:**
- [ ] Line 23: Add `const { data: userData } = useQuery(() => api.lookups.users(), [])`
- [ ] Line 24: Add `const users = (userData as any)?.data ?? []`
- [ ] Lines 159-167: Replace Input with Select (copy pattern from kaizen/edit)

**Naming Consistency Decision:**
- Decide: Should all modules use `assignedTo` or mixed naming?
- Current state: items inconsistent, kaizen/kpis/vsm all use `assignedTo`
- Recommendation: Standardize to `assignedTo` across all modules

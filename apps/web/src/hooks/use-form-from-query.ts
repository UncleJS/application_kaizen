/**
 * useFormFromQuery — seed a form's state once when an entity finishes loading.
 *
 * Every edit page in apps/web/src/app/(app)/**/edit/page.tsx repeats the same
 * "fetch entity → useState for form fields → useEffect that copies fetched
 * data into the form" pattern. This hook captures just that boilerplate
 * (state + seed-on-load), so each page only writes its form shape once.
 *
 * Field-level rendering still lives in each page — the hook is intentionally
 * tiny. A full useEditEntity hook (load + lookups + save) is deferred because
 * React's rules of hooks prevent looping over a dynamic list of lookups, and
 * fixing the number of lookups in the hook would harm more than it helps.
 *
 * Usage:
 *   const { data: itemData } = useQuery(() => api.items.get(Number(id)), [id])
 *   const item = unwrapRecord(itemData)
 *   const [form, setForm] = useFormFromQuery(item, (e) => ({
 *     title:   String(e.title ?? ''),
 *     dueDate: fmtDateForInput(e.dueDate as string | null),
 *   }))
 */

import { Dispatch, SetStateAction, useEffect, useState } from 'react'

export function useFormFromQuery<TEntity extends object, TForm>(
  entity: TEntity | undefined | null,
  toForm: (entity: TEntity) => TForm,
): [TForm, Dispatch<SetStateAction<TForm>>] {
  const [form, setForm] = useState<TForm>(() => toForm((entity ?? {}) as TEntity))

  // Re-seed when the entity arrives. We deliberately depend only on `entity`
  // identity, not `toForm` — the caller defines `toForm` inline and we don't
  // want it to retrigger on every render.
  useEffect(() => {
    if (entity && Object.keys(entity).length > 0) {
      setForm(toForm(entity))
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entity])

  return [form, setForm]
}

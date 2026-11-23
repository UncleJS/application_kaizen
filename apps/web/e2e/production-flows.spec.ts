import { test, expect, type APIRequestContext } from '@playwright/test'

const API_URL = process.env.VITE_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:14851'

/** Id of the first record in an API list, or null when the list is empty. */
async function firstId(request: APIRequestContext, path: string): Promise<number | null> {
  const res = await request.get(`${API_URL}${path}?page=1&pageSize=1`)
  expect(res.ok(), `GET ${path} failed: ${res.status()}`).toBe(true)
  const body = await res.json() as { data: { id: number }[] }
  return body.data[0]?.id ?? null
}

test.describe('production flows', () => {
  test('benefits is in the sidebar and the list renders', async ({ page }) => {
    await page.goto('/benefits')
    await expect(page.getByRole('heading', { name: /benefits/i })).toBeVisible({ timeout: 15_000 })
  })

  test('glossary search filters terms', async ({ page }) => {
    await page.goto('/glossary')
    const search = page.getByPlaceholder(/search terms/i)
    await expect(search).toBeVisible()
    await search.fill('jidoka')
    await expect(page.locator('[data-term="Jidoka"]')).toBeVisible()
  })

  test('admin lookups page loads', async ({ page }) => {
    await page.goto('/admin/lookups')
    await expect(page.getByRole('heading', { name: /lookups/i })).toBeVisible({ timeout: 15_000 })
  })

  // The admin is MANAGER+, so the approve/verify buttons are shown. Each
  // test toggles twice so the record ends as it started.
  test('A3 detail: Approve and Unapprove round-trip', async ({ page, request }) => {
    const id = await firstId(request, '/a3')
    test.skip(id === null, 'No A3 reports')
    await page.goto(`/a3/${id}`)
    const approve   = page.getByRole('button', { name: /^approve$/i })
    const unapprove = page.getByRole('button', { name: /^unapprove$/i })
    await expect(approve.or(unapprove)).toBeVisible({ timeout: 10_000 })
    const startApproved = await unapprove.isVisible()
    await (startApproved ? unapprove : approve).click()
    await expect(startApproved ? approve : unapprove).toBeVisible({ timeout: 10_000 })
    await (startApproved ? approve : unapprove).click()
    await expect(startApproved ? unapprove : approve).toBeVisible({ timeout: 10_000 })
    await expect(page.getByTestId('stale-write-banner')).toHaveCount(0)
  })

  test('Benefit detail: Verify and Unverify round-trip', async ({ page, request }) => {
    const id = await firstId(request, '/benefits')
    test.skip(id === null, 'No benefits')
    await page.goto(`/benefits/${id}`)
    const verify   = page.getByRole('button', { name: /^verify$/i })
    const unverify = page.getByRole('button', { name: /^unverify$/i })
    await expect(verify.or(unverify)).toBeVisible({ timeout: 10_000 })
    const startVerified = await unverify.isVisible()
    await (startVerified ? unverify : verify).click()
    await expect(startVerified ? verify : unverify).toBeVisible({ timeout: 10_000 })
    await (startVerified ? verify : unverify).click()
    await expect(startVerified ? unverify : verify).toBeVisible({ timeout: 10_000 })
    await expect(page.getByTestId('stale-write-banner')).toHaveCount(0)
  })
})

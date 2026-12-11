// @vitest-environment jsdom
/**
 * Renders the real app in a simulated browser and walks the main journeys:
 * first run, recording a sale by typing a sentence, the customer page, reminders
 * and settings.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AppProvider } from '../src/state/AppContext'
import { App } from '../src/App'
import { db } from '../src/db/db'
import { setMeta, saveProfile } from '../src/db/repo'
import { seedDemo } from '../src/lib/demo'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppProvider>
        <App />
      </AppProvider>
    </MemoryRouter>,
  )
}

beforeEach(async () => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
  await db.customers.clear()
  await db.entries.clear()
  await db.meta.clear()
})

afterEach(() => cleanup())

describe('Kasuwa app', () => {
  it('shows onboarding on first run and starts the book', async () => {
    renderAt('/')
    const shop = await screen.findByLabelText(/what is your shop called/i)
    fireEvent.change(shop, { target: { value: 'Ada Provisions' } })
    fireEvent.click(screen.getByRole('button', { name: /start my book/i }))
    expect(await screen.findByText(/your book is empty/i)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: /ada provisions/i })).toBeTruthy()
  })

  it('records a credit sale from a typed sentence', async () => {
    await setMeta('onboarded', true)
    renderAt('/add')
    const box = await screen.findByLabelText(/say or type: mama ngozi/i)
    fireEvent.change(box, { target: { value: 'I give Mama Ngozi 3 bags of rice on credit, 45k' } })
    expect(await screen.findByText(/here is what i understood/i)).toBeTruthy()
    expect((screen.getByLabelText(/^customer$/i) as HTMLInputElement).value).toBe('Mama Ngozi')
    expect((screen.getByLabelText(/^amount/i) as HTMLInputElement).value).toBe('45000')
    expect(screen.getByRole('button', { name: /credit sale/i }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: /save to book/i }))

    await waitFor(async () => expect(await db.entries.count()).toBe(1))
    const entry = (await db.entries.toArray())[0]
    expect(entry.kind).toBe('credit')
    expect(entry.amountMinor).toBe(4_500_000)
    expect(entry.source).toBe('text')
    // Lands on the customer page with the new balance.
    expect(await screen.findByRole('heading', { level: 1, name: 'Mama Ngozi' })).toBeTruthy()
    expect(await screen.findByText('₦45,000', { selector: '.balance-big' })).toBeTruthy()
  })

  it('asks for what is missing instead of saving a half entry', async () => {
    await setMeta('onboarded', true)
    renderAt('/add')
    fireEvent.change(await screen.findByLabelText(/say or type: mama ngozi/i), { target: { value: 'Emeka' } })
    fireEvent.click(await screen.findByRole('button', { name: /save to book/i }))
    expect(await screen.findByText(/how much\?/i)).toBeTruthy()
    expect(await db.entries.count()).toBe(0)
  })

  it('shows the dashboard, customers, reminders and settings with sample data', async () => {
    await setMeta('onboarded', true)
    await saveProfile({ businessName: 'Ada Provisions', payNote: 'Transfer to Opay 0803 000 0000' })
    await seedDemo(db, new Date())

    const home = renderAt('/')
    expect(await screen.findByText(/money owed to you/i)).toBeTruthy()
    expect(await screen.findByText(/needs your attention/i)).toBeTruthy()
    home.unmount()

    const list = renderAt('/customers')
    expect(await screen.findByText('Mama Ngozi')).toBeTruthy()
    fireEvent.change(screen.getByLabelText(/search customers/i), { target: { value: 'emeka' } })
    await waitFor(() => expect(screen.queryByText('Mama Ngozi')).toBeNull())
    expect(screen.getByText('Emeka Obi')).toBeTruthy()
    list.unmount()

    const remind = renderAt('/remind')
    const first = (await screen.findAllByRole('button', { expanded: false }))[0]
    fireEvent.click(first)
    const preview = await screen.findByText(/transfer to opay/i)
    expect(preview.textContent).toMatch(/Ada Provisions/)
    expect(
      within(preview.closest('li')!)
        .getByRole('link', { name: /whatsapp/i })
        .getAttribute('href'),
    ).toMatch(/^https:\/\/wa\.me\//)
    remind.unmount()

    renderAt('/settings')
    expect(await screen.findByLabelText(/shop name/i)).toBeTruthy()
    expect(screen.getByText(/backup is not set up/i)).toBeTruthy()
  })

  it('shows a friendly page for an unknown address', async () => {
    await setMeta('onboarded', true)
    renderAt('/nowhere')
    expect(await screen.findByText(/this page does not exist/i)).toBeTruthy()
  })
})

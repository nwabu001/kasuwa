import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { parseEntry } from '../lib/parser'
import { formatMoney, parseAmountInput } from '../lib/money'
import { trustFor } from '../lib/trust'
import { useSpeech } from '../lib/speech'
import { LANGUAGES } from '../i18n/strings'
import { addEntry, deleteCustomer, deleteEntry, findOrCreateCustomer } from '../db/repo'
import { Icon } from '../components/Icon'
import { Notice, TopBar } from '../components/ui'
import type { EntryKind, EntrySource } from '../lib/types'

interface Overrides {
  kind?: EntryKind
  customerName?: string
  amount?: string
  goods?: string
  due?: string
  phone?: string
}

const EXAMPLES = {
  en: [
    'Mama Ngozi took 3 bags of rice on credit, 45k, she will pay Friday',
    'Emeka paid 20,000',
    'Alhaji Musa owes me 150k for 2 cartons of noodles, by month end',
  ],
  pcm: ['Mama Ngozi carry 3 bags rice for credit, 45k, she go pay Friday', 'Emeka don pay me 20k', 'Iya Bisi bring 5k come today'],
}

export function CapturePage() {
  const { t, lang, profile, customers, summaries, now, toast } = useApp()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const presetCustomer = customers.find((c) => c.id === params.get('customer'))
  const presetKind = params.get('kind')

  const [text, setText] = useState(params.get('text') ?? '')
  const [source, setSource] = useState<EntrySource>(params.get('text') ? 'text' : 'manual')
  const [manual, setManual] = useState(Boolean(presetCustomer || presetKind))
  const [ov, setOv] = useState<Overrides>(() => ({
    customerName: presetCustomer?.name,
    kind: presetKind === 'credit' || presetKind === 'payment' ? presetKind : undefined,
  }))
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)

  const speechLang = LANGUAGES.find((l) => l.code === lang)?.speech ?? 'en-NG'
  const speech = useSpeech(speechLang)
  const autoStarted = useRef(false)

  const knownNames = useMemo(() => customers.map((c) => c.name), [customers])
  const parsed = useMemo(() => (text.trim() ? parseEntry(text, { now, knownCustomers: knownNames }) : null), [text, now, knownNames])

  const onHeard = (heard: string) => {
    setText(heard)
    setSource('voice')
    // A new sentence replaces what was understood before, except fields set from the customer page.
    setOv((o) => ({ customerName: presetCustomer ? o.customerName : undefined, kind: presetKind ? o.kind : undefined }))
  }

  useEffect(() => {
    if (params.get('voice') === '1' && speech.supported && !autoStarted.current) {
      autoStarted.current = true
      speech.start(onHeard)
    }
    // Start listening once, when the page opens from the microphone button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const kind: EntryKind | null = ov.kind ?? parsed?.kind ?? null
  const customerName = ov.customerName ?? parsed?.customerName ?? ''
  const amountStr = ov.amount ?? (parsed?.amountMinor ? String(parsed.amountMinor / 100) : '')
  const amountMinor = parseAmountInput(amountStr)
  const goods = ov.goods ?? parsed?.items ?? ''
  const due = kind === 'credit' ? (ov.due ?? parsed?.dueDate ?? '') : ''
  const existing = customers.find((c) => c.name.trim().toLowerCase() === customerName.trim().toLowerCase())
  const summary = existing ? summaries.get(existing.id) : undefined
  const trust = summary ? trustFor(summary) : null
  const balance = summary?.balanceMinor ?? 0
  const balanceAfter = amountMinor && kind ? balance + (kind === 'credit' ? amountMinor : -amountMinor) : null
  const showForm = manual || Boolean(text.trim())

  const missing: string[] = []
  if (!kind) missing.push(t('capture.missingKind'))
  if (!customerName.trim()) missing.push(t('capture.missingCustomer'))
  if (!amountMinor) missing.push(t('capture.missingAmount'))

  const set = (patch: Overrides) => setOv((o) => ({ ...o, ...patch }))

  const save = async () => {
    setTried(true)
    if (missing.length || !kind || !amountMinor) return
    setSaving(true)
    try {
      const before = new Set(customers.map((c) => c.id))
      const customer = await findOrCreateCustomer(customerName.trim(), ov.phone?.trim() || null)
      const created = !before.has(customer.id)
      const entry = await addEntry({
        customerId: customer.id,
        kind,
        amountMinor,
        description: goods.trim() || null,
        dueDate: kind === 'credit' ? due || null : null,
        source: text.trim() ? source : 'manual',
        rawText: text.trim() || null,
      })
      const summaryText = `${customer.name} ${kind === 'credit' ? t('common.took') : t('common.paid')} ${formatMoney(amountMinor, profile.currency)}`
      toast(t('capture.saved', { summary: summaryText }), {
        label: t('capture.undo'),
        onAction: () => {
          void deleteEntry(entry.id).then(() => (created ? deleteCustomer(customer.id) : undefined))
        },
      })
      navigate(`/customers/${customer.id}`, { replace: true })
    } catch (e) {
      toast(t('common.error', { msg: e instanceof Error ? e.message : String(e) }))
    } finally {
      setSaving(false)
    }
  }

  const speechMessage =
    speech.error === 'not-supported'
      ? t('capture.noSpeech')
      : speech.error === 'denied'
        ? t('capture.micDenied')
        : speech.error
          ? t('capture.speechError')
          : null

  return (
    <>
      <TopBar title={t('capture.title')} back />
      <div className="page">
        <section className="card capture-voice" aria-labelledby="speak-status">
          {speech.supported ? (
            <>
              <button
                type="button"
                className={`mic-btn big${speech.listening ? ' listening' : ''}`}
                aria-pressed={speech.listening}
                aria-label={speech.listening ? t('capture.stop') : t('capture.tapToSpeak')}
                onClick={() => (speech.listening ? speech.stop() : speech.start(onHeard))}
              >
                <Icon name={speech.listening ? 'stop' : 'mic'} size={36} />
              </button>
              <p className="status" id="speak-status" aria-live="polite">
                {speech.listening ? t('capture.listening') : t('capture.tapToSpeak')}
              </p>
              {speech.listening && speech.interim && <p className="transcript">“{speech.interim}”</p>}
            </>
          ) : (
            <p className="status" id="speak-status">
              <Icon name="keyboard" size={18} /> {t('capture.writeFirst')}
            </p>
          )}
          {speechMessage && speech.supported && <Notice tone="warn">{speechMessage}</Notice>}
          <div className="field" style={{ width: '100%', textAlign: 'left' }}>
            <label htmlFor="sentence" className="visually-hidden">
              {t('capture.placeholder')}
            </label>
            <textarea
              id="sentence"
              className="textarea"
              value={text}
              placeholder={t('capture.placeholder')}
              onChange={(e) => {
                setText(e.target.value)
                setSource('text')
              }}
              rows={3}
            />
          </div>
          {!text.trim() && (
            <div style={{ width: '100%', textAlign: 'left' }} className="stack">
              <span className="small muted">{t('capture.examples')}</span>
              <div className="chips" style={{ flexWrap: 'wrap' }}>
                {EXAMPLES[lang].map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    className="chip example"
                    style={{ whiteSpace: 'normal', height: 'auto', padding: '8px 14px' }}
                    onClick={() => {
                      setText(ex)
                      setSource('text')
                    }}
                  >
                    “{ex}”
                  </button>
                ))}
              </div>
              {!manual && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setManual(true)}>
                  <Icon name="edit" size={16} /> {t('capture.manual')}
                </button>
              )}
            </div>
          )}
        </section>

        {showForm && (
          <form
            className="card parse-card form"
            aria-labelledby="understood"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
            noValidate
          >
            <div className="parse-head">
              <h2 id="understood">{text.trim() ? t('capture.understood') : t('capture.manualTitle')}</h2>
              {parsed && (
                <span className="confidence" title="confidence">
                  {Math.round(parsed.confidence * 100)}%
                </span>
              )}
            </div>
            {text.trim() && <p className="small muted">{t('capture.check')}</p>}

            <div className="field">
              <span className="label" id="kind-label">
                {t('capture.kind')}
              </span>
              <div className="segmented" role="group" aria-labelledby="kind-label">
                <button type="button" className="credit" aria-pressed={kind === 'credit'} onClick={() => set({ kind: 'credit' })}>
                  {t('capture.credit')}
                </button>
                <button type="button" className="payment" aria-pressed={kind === 'payment'} onClick={() => set({ kind: 'payment' })}>
                  {t('capture.payment')}
                </button>
              </div>
            </div>

            <div className="field">
              <label htmlFor="cust">{t('capture.customer')}</label>
              <input
                id="cust"
                className="input"
                list="customer-names"
                value={customerName}
                onChange={(e) => set({ customerName: e.target.value })}
                placeholder={t('capture.customerPlaceholder')}
                autoComplete="off"
                aria-invalid={tried && !customerName.trim()}
              />
              <datalist id="customer-names">
                {customers.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
              {customerName.trim() && (
                <span className="hint">
                  {existing ? (
                    <>
                      <Icon name="check" size={14} /> {t('capture.knownCustomer')} · {t('customer.owes')} {formatMoney(balance, profile.currency)}
                    </>
                  ) : (
                    <>
                      <Icon name="plus" size={14} /> {t('capture.newCustomer')}
                    </>
                  )}
                </span>
              )}
            </div>

            {customerName.trim() && !existing && (
              <div className="field">
                <label htmlFor="phone">{t('capture.phone')}</label>
                <input
                  id="phone"
                  className="input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  value={ov.phone ?? ''}
                  onChange={(e) => set({ phone: e.target.value })}
                  placeholder="0803 000 0000"
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="amount">
                {t('capture.amount')} ({profile.currency})
              </label>
              <input
                id="amount"
                className="input amount"
                inputMode="decimal"
                autoComplete="off"
                value={amountStr}
                onChange={(e) => set({ amount: e.target.value })}
                placeholder="0"
                aria-invalid={tried && !amountMinor}
                aria-describedby="amount-preview"
              />
              <span className="hint" id="amount-preview">
                {amountMinor ? formatMoney(amountMinor, profile.currency) : ' '}
              </span>
            </div>

            <div className="field">
              <label htmlFor="goods">{t('capture.goods')}</label>
              <input
                id="goods"
                className="input"
                value={goods}
                onChange={(e) => set({ goods: e.target.value })}
                placeholder={t('capture.goodsPlaceholder')}
                maxLength={200}
              />
            </div>

            {kind === 'credit' && (
              <div className="field">
                <label htmlFor="due">{t('capture.due')}</label>
                <input id="due" className="input" type="date" value={due} onChange={(e) => set({ due: e.target.value })} />
              </div>
            )}

            {existing && kind === 'credit' && amountMinor && existing.creditLimitMinor && balance + amountMinor > existing.creditLimitMinor ? (
              <Notice tone="danger">{t('capture.overLimit', { name: existing.name, limit: formatMoney(existing.creditLimitMinor, profile.currency) })}</Notice>
            ) : null}
            {existing && kind === 'credit' && trust?.level === 'watch' && (
              <Notice tone="warn">{t('capture.trustWatch', { name: existing.name, amount: formatMoney(balance, profile.currency) })}</Notice>
            )}
            {balanceAfter != null && existing && (
              <Notice tone="info">{t('capture.balanceAfter', { amount: formatMoney(balanceAfter, profile.currency) })}</Notice>
            )}
            {tried && missing.length > 0 && <Notice tone="warn">{missing.join(' ')}</Notice>}

            <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
              <Icon name="check" /> {t('capture.save')}
            </button>
          </form>
        )}
      </div>
    </>
  )
}

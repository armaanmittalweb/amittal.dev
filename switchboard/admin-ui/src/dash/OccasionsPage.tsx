import { useEffect, useState } from 'preact/hooks'
import { api, SignedOut, type LookConfig, type LookPart, type LookReply, type LookSite, type Occasion } from '../api'
import { Toggle } from './AdsPage'
import type { Shared } from './Dash'
import { Card } from './pages'

// Occasions: the site dressed up for a while, like a doodle (games repo src/look.ts). New Year first: snow piling up
// on the cards, a party logo whose tail is a fuse, a countdown to midnight with fireworks, party hats on the faces,
// the 24 Game turned into the year's number and the home page's own big line. Each piece switches on and off here.
// A look goes to the test copy first (games-preprod.amittal.dev), is checked there, then to the live site.

const SITES: { id: LookSite; label: string; url: string }[] = [
  { id: 'test', label: 'Test copy', url: 'https://games-preprod.amittal.dev' },
  { id: 'live', label: 'Live site', url: 'https://chaotictails.com' },
]
const MODES: { id: LookConfig['mode']; label: string; help: string }[] = [
  { id: 'auto', label: 'By its dates', help: 'Shows by itself between the dates below, and goes by itself after.' },
  { id: 'on', label: 'On now', help: 'Shows now, whatever the date, until you change it.' },
  { id: 'off', label: 'Off', help: 'Does not show.' },
]
const PART_NAMES: Record<LookPart, string> = {
  fall: 'Snow piling up', logo: 'Party logo', countdown: 'Countdown and fireworks', hats: 'Party hats on faces', numbers: 'The year\'s number game', line: 'Home page line',
}
const FALLS: { id: LookConfig['fall']; label: string }[] = [{ id: 'snow', label: 'Snow' }, { id: 'confetti', label: 'Confetti' }, { id: 'both', label: 'Both' }]

const day = (ms: number) => new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
/** A time for an <input type="datetime-local">, in India's time. */
const forInput = (ms: number | null) => (ms ? new Date(ms + 5.5 * 3_600_000).toISOString().slice(0, 16) : '')
const fromInput = (v: string) => (v ? Date.parse(`${v}:00+05:30`) : null)

export function OccasionsPage(s: Shared) {
  const [site, setSite] = useState<LookSite>(() => (localStorage.getItem('ct-look-site') === 'live' ? 'live' : 'test'))
  const [reply, setReply] = useState<LookReply | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [draft, setDraft] = useState<LookConfig | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async (to: LookSite) => {
    setReply(null); setDraft(null); setErr(null)
    try {
      const r = await api.look(to)
      if (!r.occasions || !r.look) { setErr(to === 'live' ? 'The live site does not have occasions yet: they arrive with the next release. Use the test copy for now.' : 'The test copy does not have occasions yet.'); return }
      setReply(r); setDraft(r.look)
    } catch (e) {
      if (e instanceof SignedOut) return s.signedOut()
      setErr(e instanceof Error ? e.message : 'Could not read it')
    }
  }
  useEffect(() => { localStorage.setItem('ct-look-site', site); void load(site) }, [site])

  const save = async (next: LookConfig, done: string) => {
    setBusy(true)
    try {
      const r = await api.setLook(site, next)
      setReply(r); setDraft(r.look ?? next)
      s.toast(done)
    } catch (e) { s.toast(e instanceof Error ? e.message : 'Could not save', 'err') } finally { setBusy(false) }
  }

  const where = SITES.find(x => x.id === site)!
  const head = (
    <section class="d-card is-wide" aria-labelledby="occ-h">
      <header class="d-card-head">
        <div><h2 id="occ-h">Occasions</h2><p>Dress the site up for a while: New Year now, and Diwali, Holi, Independence Day or the IPL the same way later. Try a look on the test copy, then put it on the live site.</p></div>
        <div class="d-seg" role="group" aria-label="Which site">
          {SITES.map(x => <button key={x.id} type="button" class={site === x.id ? 'is-on' : ''} aria-pressed={site === x.id} onClick={() => setSite(x.id)}>{x.label}</button>)}
        </div>
      </header>
      {err && <p class="d-note is-err">{err}</p>}
      {reply && draft && <Status reply={reply} url={where.url} label={where.label} />}
    </section>
  )
  if (!reply || !draft) return <div class="d-grid">{head}{!err && <div class="d-card is-wide d-ghost" aria-busy="true" />}</div>

  const list = reply.occasions ?? []
  const occ: Occasion | undefined = list.find(o => o.id === draft.id)
  const changed = JSON.stringify({ ...draft, updated: 0 }) !== JSON.stringify({ ...reply.look, updated: 0 })
  const set = (p: Partial<LookConfig>) => setDraft({ ...draft, ...p })
  const partOn = (p: LookPart) => !draft.off.includes(p)
  const flip = (p: LookPart, on: boolean) => set({ off: on ? draft.off.filter(x => x !== p) : [...draft.off, p] })

  return (
    <div class="d-grid">
      {head}

      <Card title="Which occasion" sub="Each has its own pieces and dates." wide>
        <div class="d-seg" role="group" aria-label="Occasion">
          {list.map(o => <button key={o.id} type="button" class={draft.id === o.id ? 'is-on' : ''} aria-pressed={draft.id === o.id} onClick={() => set({ id: o.id, off: [], line: '', target: 0, from: null, until: null, fall: o.fall })}>{o.name}</button>)}
          <button type="button" class={draft.id === '' ? 'is-on' : ''} aria-pressed={draft.id === ''} onClick={() => set({ id: '' })}>None</button>
        </div>
        {occ && <p class="d-fine">{occ.what}</p>}
      </Card>

      {occ && <>
        <Card title="When" sub={MODES.find(m => m.id === draft.mode)?.help}>
          <div class="d-seg" role="group" aria-label="When it shows">
            {MODES.map(m => <button key={m.id} type="button" class={draft.mode === m.id ? 'is-on' : ''} aria-pressed={draft.mode === m.id} onClick={() => set({ mode: m.id })}>{m.label}</button>)}
          </div>
          {draft.mode === 'auto' && <div class="d-form" style="margin-top:14px">
            <div class="d-row">
              <label class="d-field"><span>From (India time)</span><input type="datetime-local" value={forInput(draft.from ?? occ.from)} onInput={e => set({ from: fromInput((e.target as HTMLInputElement).value) })} /></label>
              <label class="d-field"><span>Until</span><input type="datetime-local" value={forInput(draft.until ?? occ.until)} onInput={e => set({ until: fromInput((e.target as HTMLInputElement).value) })} /></label>
            </div>
            <p class="d-fine">Its own dates: {day(occ.from)} to {day(occ.until)}.{(draft.from || draft.until) && <> <button type="button" class="d-btn is-ghost is-sm" onClick={() => set({ from: null, until: null })}>Use its own dates</button></>}</p>
          </div>}
        </Card>

        <Card title="Pieces" sub="Switch off any piece you do not want this time.">
          <ul class="d-toggles">
            {(Object.keys(occ.parts) as LookPart[]).map(p => (
              <li key={p}>
                <span>{PART_NAMES[p]}<small>{occ.parts[p]}</small>
                  {p === 'fall' && partOn('fall') && <span class="d-seg" role="group" aria-label="What falls" style="margin-top:8px">
                    {FALLS.map(f => <button key={f.id} type="button" class={draft.fall === f.id ? 'is-on' : ''} aria-pressed={draft.fall === f.id} onClick={() => set({ fall: f.id })}>{f.label}</button>)}
                  </span>}
                  {p === 'line' && partOn('line') && <label class="d-field" style="margin-top:8px">
                    <input aria-label="The home page line" value={draft.line} maxLength={80} placeholder={occ.line} onInput={e => set({ line: (e.target as HTMLInputElement).value })} />
                    <small>The last word is in red. Empty: "{occ.line}"</small></label>}
                </span>
                <Toggle on={partOn(p)} label={PART_NAMES[p]} onChange={v => flip(p, v)} />
              </li>
            ))}
          </ul>
        </Card>
      </>}

      <section class="d-card is-wide">
        <div class="d-row">
          <button type="button" class="d-btn d-btn-big" disabled={busy || !changed} onClick={() => void save(draft, `Saved on the ${where.label.toLowerCase()}. Pages show it within 30 seconds.`)}>Save to the {where.label.toLowerCase()}</button>
          {changed && <button type="button" class="d-btn is-ghost" disabled={busy} onClick={() => setDraft(reply.look!)}>Undo changes</button>}
          {occ && <a class="d-btn is-ghost" href={`${where.url}/?look=${occ.id}`} target="_blank" rel="noopener">Preview every piece</a>}
          <a class="d-btn is-ghost" href={where.url} target="_blank" rel="noopener">Open the {where.label.toLowerCase()}</a>
        </div>
        <p class="d-fine">Preview shows the occasion with all its pieces in your browser only, whatever is saved. Rooms pick up the number game when their next game starts.</p>
      </section>
    </div>
  )
}

function Status({ reply, url, label }: { reply: LookReply; url: string; label: string }) {
  const look = reply.look!
  const occ = reply.occasions?.find(o => o.id === look.id)
  const now = reply.lookNow
  const host = url.replace('https://', '')
  const text = !occ || look.mode === 'off' ? `Nothing is showing on ${host}.`
    : now?.on ? `${occ.name} is showing on ${host}${now.until ? ` until ${day(now.until)}` : ' until you switch it off'}.`
    : now?.from && now.from > Date.now() ? `${occ.name} starts on ${host} on ${day(now.from)}.`
    : `${occ.name} has ended on ${host}.`
  return <p class="d-fine" role="status"><b>{label}:</b> {text}</p>
}

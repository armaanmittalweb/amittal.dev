import { useEffect, useState } from 'preact/hooks'
import { api, SignedOut, type LookChoices, type LookConfig, type LookCustom, type LookEdit, type LookPart, type LookReply, type LookSite, type LookStyle, type OccasionRow } from '../api'
import { Toggle } from './AdsPage'
import type { Shared } from './Dash'

// Occasions: the site dressed up through the year, like a doodle (games repo src/content/occasions.ts has the calendar:
// New Year, kite days, Holi, the monsoon, Diwali and the rest; src/look.ts picks what is on by itself). Here every
// occasion can be changed (its dates, words, costume, effects, the states it is for, its words in the games), switched
// off, previewed, or deleted if it was made here; new ones can be added; and Pause all switches every one off at once.
// Changes go to the test copy first (games-preprod.amittal.dev), are checked there, then to the live site.

const SITES: { id: LookSite; label: string; url: string }[] = [
  { id: 'test', label: 'Test copy', url: 'https://games-preprod.amittal.dev' },
  { id: 'live', label: 'Live site', url: 'https://chaotictails.com' },
]
const LEVELS: Record<string, [string, string]> = {
  big: ['Big day', 'Everything: a countdown, things on the cards, the number game. Beats any day.'],
  day: ['Day', 'A logo costume and one thing in the sky or falling. Beats any season.'],
  season: ['Season', 'Words, a line and a costume for weeks. Loses to any day.'],
  moment: ['Moment', 'A sticker and a countdown on top of whatever else is on (a match, a final).'],
  quiet: ['Quiet day', 'Nothing festive anywhere while it is on.'],
}
const STATUS: Record<OccasionRow['status'], string> = { showing: 'Showing now', under: 'On, under another', next: 'Coming', past: 'Over', off: 'Off', paused: 'Paused', quiet: 'On (quiet day)' }
const PARTS: Record<LookPart, string> = {
  line: 'Home page line', logo: 'Logo costume and tab icon', chip: 'Sticker by the line', accent: 'Its colour', countdown: 'Countdown and fireworks', fall: 'Falling things',
  sky: 'Kites', hang: 'Hanging from the top bar', dress: 'On the cards (colour, diyas)', pattern: 'Rangoli or pookalam', hats: 'What the critters wear', numbers: 'The number game', play: 'Its game on the home page',
}
const NAMES: Record<string, Record<string, string>> = {
  fall: { none: 'Nothing', snow: 'Snow', confetti: 'Confetti', both: 'Snow and confetti', hearts: 'Hearts', petals: 'Marigold petals', rain: 'Rain and puddles' },
  sky: { none: 'Nothing', kites: 'Kites', tricolour: 'Saffron, white and green kites' },
  hang: { none: 'Nothing', lanterns: 'Lanterns and a moon', mango: 'Toran of mango leaves', marigold: 'Marigold garlands', lights: 'Fairy lights and lanterns' },
  dress: { none: 'Nothing', colour: 'Holi colour (tap to throw)', diyas: 'Diyas to light' },
  pattern: { none: 'None', rangoli: 'Rangoli', pookalam: 'Pookalam' },
  hats: { none: 'Nothing', party: 'Party hats', santa: 'Santa hats', smudge: 'Holi colour', cape: 'Capes', flower: 'Flowers', crown: 'Crowns' },
}
const PACKS: Record<string, string> = { draw: 'Draw & Guess words', imposter: 'Imposter pairs (word / other word)', codewords: 'Code Words words', mostlikely: 'Most Likely To prompts', mindmeld: 'Mind Meld prompts' }
const C_PATH = 'M238 196C214 168 128 172 118 252C108 332 192 360 238 320'
const T_PATH = 'M310 110V318C310 384 384 396 404 346C420 306 372 290 360 320C346 356 406 386 460 336M262 200H368'
const STYLE_KEYS: (keyof LookStyle)[] = ['name', 'level', 'what', 'line', 'chip', 'till', 'done', 'costume', 'fall', 'sky', 'hang', 'dress', 'pattern', 'hats', 'accent', 'target', 'regions', 'elsewhere', 'regionLines', 'days', 'weekends', 'weekdays', 'scope', 'fools', 'parade', 'yearTag', 'minor', 'packs', 'launches', 'play', 'night']

const DAY = 86_400_000
const IST = 5.5 * 3_600_000
const dayOnly = (ms: number) => new Date(ms).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
const when = (ms: number) => new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
const span = (from: number | null, until: number | null) => (from && until ? (until - from <= DAY ? dayOnly(from) : `${dayOnly(from)} to ${dayOnly(until - 1)}`) : 'No dates set')
/** A time for an <input type="datetime-local">, in India's time. */
const forInput = (ms: number | null | undefined) => (ms ? new Date(ms + IST).toISOString().slice(0, 16) : '')
const fromInput = (v: string) => (v ? Date.parse(`${v}:00+05:30`) : null)
const istMidnight = (ms: number) => Math.floor((ms + IST) / DAY) * DAY - IST
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** The logo wearing a costume (the games repo's src/look-art.ts drawings). */
function Mark({ costume, choices }: { costume?: string; choices: LookChoices }) {
  const c = choices.costumes.find(x => x.id === costume)
  const mark = `<g fill="none" stroke-width="48" stroke-linecap="round" stroke-linejoin="round"${costume === 'mirror' ? ' transform="matrix(-1 0 0 1 512 0)"' : ''}><path d="${C_PATH}" stroke="currentColor"/><path d="${T_PATH}" stroke="#ff5a3c"/></g>`
  return <svg viewBox="-100 -230 760 760" aria-hidden="true" dangerouslySetInnerHTML={{ __html: mark + (c?.svg ?? '') }} />
}

export function OccasionsPage(s: Shared) {
  const [site, setSite] = useState<LookSite>(() => (localStorage.getItem('ct-look-site') === 'live' ? 'live' : 'test'))
  const [reply, setReply] = useState<LookReply | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<OccasionRow | null>(null)
  const [filter, setFilter] = useState<'coming' | 'all' | 'changed' | 'off'>('coming')
  const [q, setQ] = useState('')

  const load = async (to: LookSite) => {
    setReply(null); setErr(null); setOpen(null)
    try {
      const r = await api.look(to)
      if (!r.look || (r.look as { v?: number }).v !== 2 || !r.occasions || !r.lookChoices) { setErr(to === 'live' ? 'The live site does not have the year\'s calendar yet: it arrives with the next release. Use the test copy for now.' : 'The test copy does not have the year\'s calendar yet.'); return }
      setReply(r)
    } catch (e) {
      if (e instanceof SignedOut) return s.signedOut()
      setErr(e instanceof Error ? e.message : 'Could not read it')
    }
  }
  useEffect(() => { localStorage.setItem('ct-look-site', site); void load(site) }, [site])

  const where = SITES.find(x => x.id === site)!
  const host = where.url.replace('https://', '')
  const save = async (next: LookConfig, done: string) => {
    setBusy(true)
    try { const r = await api.setLook(site, next); setReply(r); s.toast(`${done} Pages show it within 30 seconds.`); return true } catch (e) { if (e instanceof SignedOut) s.signedOut(); else s.toast(e instanceof Error ? e.message : 'Could not save', 'err'); return false } finally { setBusy(false) }
  }

  const head = (
    <section class="d-card is-wide" aria-labelledby="occ-h">
      <header class="d-card-head">
        <div><h2 id="occ-h">Occasions</h2><p>The site dresses itself up through the year: each occasion below shows by itself on its dates. Change anything about one, switch it off, or add your own. Try changes on the test copy, then on the live site.</p></div>
        <div class="d-seg" role="group" aria-label="Which site">
          {SITES.map(x => <button key={x.id} type="button" class={site === x.id ? 'is-on' : ''} aria-pressed={site === x.id} onClick={() => setSite(x.id)}>{x.label}</button>)}
        </div>
      </header>
      {err && <p class="d-note is-err">{err}</p>}
      {reply?.look && reply.occasions && <Status reply={reply} host={host} label={where.label} />}
    </section>
  )
  if (!reply?.look || !reply.occasions || !reply.lookChoices) return <div class="d-grid">{head}{!err && <div class="d-card is-wide d-ghost" aria-busy="true" />}</div>

  const look = reply.look
  const choices = reply.lookChoices
  const now = Date.now()
  const rows = reply.occasions.list.filter(r => {
    if (q && !r.style.name.toLowerCase().includes(q.toLowerCase())) return false
    if (filter === 'coming') return r.mode === 'on' || (r.until ?? 0) > now
    if (filter === 'changed') return r.edited || !r.builtIn
    if (filter === 'off') return r.mode === 'off'
    return true
  })
  const setEdit = (id: string, edit: LookEdit | null, done: string) => { const edits = { ...look.edits }; if (edit && Object.keys(edit).length) edits[id] = edit; else delete edits[id]; return save({ ...look, edits }, done) }
  const setCustom = (id: string, c: LookCustom | null, done: string) => save({ ...look, custom: [...look.custom.filter(x => x.id !== id), ...(c ? [c] : [])] }, done)
  const flip = (r: OccasionRow, on: boolean) => r.builtIn
    ? setEdit(r.id, { ...(look.edits[r.id] ?? {}), mode: on ? 'auto' : 'off' }, `${r.style.name} is ${on ? 'on by its dates' : 'off'} on the ${where.label.toLowerCase()}.`)
    : setCustom(r.id, { ...(look.custom.find(x => x.id === r.id)!), mode: on ? 'auto' : 'off' }, `${r.style.name} is ${on ? 'on by its dates' : 'off'}.`)
  const add = () => {
    const from = istMidnight(now) + DAY
    const style: LookStyle = { name: 'New occasion', level: 'day', line: '', costume: '', fall: 'none', sky: 'none', hang: 'none', dress: 'none', pattern: 'none', hats: 'none' }
    setOpen({ id: `c-${Math.random().toString(36).slice(2, 10)}`, builtIn: false, edited: false, mode: 'auto', from, until: from + DAY, moment: null, off: [], style, base: style, baseFrom: from, baseUntil: from + DAY, baseMoment: null, status: 'next' })
  }

  return (
    <div class="d-grid">
      {head}
      <section class="d-card is-wide" aria-labelledby="occ-pause-h">
        <div class="oc-top">
          <div class="oc-pause"><Toggle on={!look.pause} label="Occasions on" disabled={busy} onChange={v => { if (v || confirm('Switch every occasion off on the ' + where.label.toLowerCase() + '? Use this for a day of mourning or if something looks wrong. Switch it back on here.')) void save({ ...look, pause: !v }, v ? 'Occasions are back on.' : 'Every occasion is off.') }} />
            <div><h2 id="occ-pause-h" style="margin:0;font-size:1rem">{look.pause ? 'Every occasion is paused' : 'Occasions are on'}</h2><p class="d-fine" style="margin:2px 0 0">{look.pause ? 'Nothing dresses the site up until you switch this back on.' : 'Off pauses all of them at once (a day of mourning, something gone wrong). No deploy needed.'}</p></div>
          </div>
          <button type="button" class="d-btn" onClick={add}>Add an occasion</button>
        </div>
      </section>

      {open && !reply.occasions.list.some(r => r.id === open.id) && (
        <section class="d-card is-wide"><ul class="oc-list"><li class="oc-row is-open">
          <span class="oc-logo"><Mark costume={open.style.costume} choices={choices} /></span>
          <div class="oc-main"><span class="oc-name">{open.style.name} <span class="oc-tag">Not saved yet</span></span></div><span />
          <Editor key={open.id} row={open} choices={choices} busy={busy} url={where.url} siteLabel={where.label}
            onSave={(c) => void setCustom(open.id, c as LookCustom, `${c.name ?? 'It'} is added to the ${where.label.toLowerCase()}.`).then(ok => ok && setOpen(null))} onClose={() => setOpen(null)} />
        </li></ul></section>
      )}

      <section class="d-card is-wide" aria-label="Every occasion">
        <div class="oc-filters">
          <div class="d-seg" role="group" aria-label="Which occasions">
            {([['coming', 'On now and coming'], ['all', 'All'], ['changed', 'Changed here'], ['off', 'Off']] as const).map(([id, label]) => <button key={id} type="button" class={filter === id ? 'is-on' : ''} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
          </div>
          <input type="search" aria-label="Find an occasion" placeholder="Find an occasion" value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} />
        </div>
        {!rows.length && <p class="d-fine">No occasions here.</p>}
        <ul class="oc-list">
          {rows.map(r => {
            const isOpen = open?.id === r.id
            return (
              <li key={r.id} class={`oc-row${isOpen ? ' is-open' : ''}`}>
                <span class="oc-logo"><Mark costume={r.style.costume} choices={choices} /></span>
                <div class="oc-main">
                  <span class="oc-name">{r.style.name}<span class={`oc-tag lv-${r.style.level}`}>{LEVELS[r.style.level]?.[0]}</span><span class={`oc-tag is-${r.status}`}>{STATUS[r.status]}</span>{!r.builtIn && <span class="oc-tag">Made here</span>}{r.builtIn && r.edited && <span class="oc-tag">Changed</span>}</span>
                  <span class="oc-when">{r.mode === 'on' ? 'On now, whatever the date' : span(r.from, r.until)}{r.moment ? ` · countdown to ${when(r.moment)}` : ''}{r.style.regions?.length ? ` · ${r.style.regions.join(', ')}${r.style.elsewhere === 'none' ? ' only' : ''}` : ''}</span>
                  {r.style.line && <span class="oc-line">{r.style.line.replace('|', '')}</span>}
                </div>
                <div class="oc-acts">
                  <Toggle on={r.mode !== 'off'} label={`${r.style.name} on`} disabled={busy} onChange={v => void flip(r, v)} />
                  <button type="button" class="d-btn is-ghost" onClick={() => setOpen(isOpen ? null : r)}>{isOpen ? 'Close' : 'Change'}</button>
                </div>
                {isOpen && <Editor key={r.id} row={r} choices={choices} busy={busy} url={where.url} siteLabel={where.label} onClose={() => setOpen(null)}
                  onSave={x => void (r.builtIn ? setEdit(r.id, x, `${r.style.name} is saved on the ${where.label.toLowerCase()}.`) : setCustom(r.id, x as LookCustom, `${x.name ?? r.style.name} is saved.`)).then(ok => ok && setOpen(null))}
                  onReset={r.builtIn && r.edited ? () => void setEdit(r.id, null, `${r.base.name} is back to how it was built.`).then(ok => ok && setOpen(null)) : undefined}
                  onDelete={!r.builtIn ? () => { if (confirm(`Delete ${r.style.name}?`)) void setCustom(r.id, null, `${r.style.name} is deleted.`).then(ok => ok && setOpen(null)) } : undefined}
                  onCopy={(c) => { setOpen({ ...r, id: `c-${Math.random().toString(36).slice(2, 10)}`, builtIn: false, edited: false, style: c, base: c, status: 'next' }) }} />}
              </li>
            )
          })}
        </ul>
        <p class="d-fine">Each occasion shows by itself between its dates. When two are on, a big day beats a day and a day beats a season; moments sit on top; a quiet day switches everything off. Regional ones show more in their own states. Rooms pick up words and the number game when their next game starts.</p>
      </section>
    </div>
  )
}

function Status({ reply, host, label }: { reply: LookReply; host: string; label: string }) {
  const look = reply.look!, oc = reply.occasions!
  const row = oc.list.find(r => r.id === oc.showing)
  const next = oc.list.filter(r => r.status === 'next').sort((a, b) => (a.from ?? 0) - (b.from ?? 0))[0]
  const text = look.pause ? `Every occasion is paused on ${host}.`
    : oc.quiet ? `Today is a quiet day on ${host}: nothing festive.`
    : row ? `${row.style.name} is showing on ${host}${row.until && row.mode !== 'on' ? ` until ${when(row.until)}` : ''}.` : `Nothing is showing on ${host} now.`
  return <p class="d-fine" role="status"><b>{label}:</b> {text}{!look.pause && next ? ` Next: ${next.style.name} on ${dayOnly(next.from!)}.` : ''}</p>
}

/** Changing one occasion: every field, then Save. */
function Editor({ row, choices, busy, url, siteLabel, onSave, onClose, onReset, onDelete, onCopy }: {
  row: OccasionRow; choices: LookChoices; busy: boolean; url: string; siteLabel: string
  onSave: (x: LookEdit) => void; onClose: () => void; onReset?: () => void; onDelete?: () => void; onCopy?: (s: LookStyle) => void
}) {
  const [st, setSt] = useState<LookStyle>(() => JSON.parse(JSON.stringify(row.style)))
  const [mode, setMode] = useState(row.mode)
  const [from, setFrom] = useState(row.from)
  const [until, setUntil] = useState(row.until)
  const [moment, setMoment] = useState(row.moment)
  const [off, setOff] = useState<LookPart[]>(row.off)
  const set = (p: Partial<LookStyle>) => setSt({ ...st, ...p })
  const val = (e: Event) => (e.target as HTMLInputElement).value

  const submit = () => {
    if (!row.builtIn) {
      if (!st.name.trim()) return alert('Give it a name.')
      if (!from || !until || until <= from) return alert('Give it dates: the end after the start.')
      return onSave({ ...st, id: row.id, mode, from, until, moment, off } as LookCustom as LookEdit)
    }
    const diff: LookEdit = {}
    for (const k of STYLE_KEYS) if (!same(st[k], row.base[k])) (diff as Record<string, unknown>)[k] = st[k] ?? (typeof row.base[k] === 'string' ? '' : Array.isArray(row.base[k]) ? [] : typeof row.base[k] === 'boolean' ? false : row.base[k] && typeof row.base[k] === 'object' ? {} : null)
    if (mode !== row.mode || row.edited) diff.mode = mode
    if (from !== row.baseFrom || until !== row.baseUntil) { diff.from = from; diff.until = until }
    if (moment !== row.baseMoment) diff.moment = moment
    if (off.length) diff.off = off
    onSave(diff)
  }
  const select = (key: 'fall' | 'sky' | 'hang' | 'dress' | 'pattern' | 'hats', label: string, list: string[]) => (
    <label class="d-field"><span>{label}</span><select value={st[key] ?? 'none'} onChange={e => set({ [key]: val(e) } as Partial<LookStyle>)}>{list.map(v => <option key={v} value={v}>{NAMES[key][v] ?? v}</option>)}</select></label>
  )
  const days = st.days ?? []
  const lines = st.regionLines ?? []
  const preview = `${url}/?look=${row.id}`

  return (
    <div class="oc-ed">
      {row.style.what && <p class="d-fine" style="margin:0">{row.style.what}</p>}

      <div class="oc-sec">
        <h3>Name, how loud, and when</h3>
        <div class="oc-grid2">
          <label class="d-field"><span>Name</span><input value={st.name} maxLength={50} onInput={e => set({ name: val(e) })} /></label>
        </div>
        <div class="d-seg" role="group" aria-label="How loud">{choices.levels.map(l => <button key={l} type="button" class={st.level === l ? 'is-on' : ''} aria-pressed={st.level === l} onClick={() => set({ level: l })}>{LEVELS[l]?.[0] ?? l}</button>)}</div>
        <p class="d-fine" style="margin:0">{LEVELS[st.level]?.[1]}</p>
        <div class="d-seg" role="group" aria-label="When it shows">
          {([['auto', 'By its dates'], ['on', 'On now'], ['off', 'Off']] as const).map(([m, l]) => <button key={m} type="button" class={mode === m ? 'is-on' : ''} aria-pressed={mode === m} onClick={() => setMode(m)}>{l}</button>)}
        </div>
        <div class="oc-grid2">
          <label class="d-field"><span>From (India time)</span><input type="datetime-local" value={forInput(from)} onInput={e => setFrom(fromInput(val(e)))} /></label>
          <label class="d-field"><span>Until (it ends at this time)</span><input type="datetime-local" value={forInput(until)} onInput={e => setUntil(fromInput(val(e)))} /></label>
        </div>
        {row.builtIn && (from !== row.baseFrom || until !== row.baseUntil) && <p class="d-fine" style="margin:0">Its own dates: {span(row.baseFrom, row.baseUntil)}. <button type="button" class="d-link" onClick={() => { setFrom(row.baseFrom); setUntil(row.baseUntil) }}>Use its own dates</button></p>}
        <div class="oc-grid2">
          <label class="d-field"><span>Countdown to (optional)</span><input type="datetime-local" value={forInput(moment)} onInput={e => setMoment(fromInput(val(e)))} /></label>
          <label class="d-field"><span>Words before it: "till …"</span><input value={st.till ?? ''} maxLength={30} placeholder={st.name} onInput={e => set({ till: val(e) })} /></label>
          <label class="d-field"><span>Words once it comes</span><input value={st.done ?? ''} maxLength={34} placeholder={`Happy ${st.name}!`} onInput={e => set({ done: val(e) })} /></label>
        </div>
      </div>

      <div class="oc-sec">
        <h3>Words and colour</h3>
        <label class="d-field"><span>Home page line</span><input value={st.line} maxLength={90} onInput={e => set({ line: val(e) })} /><small>Put a | before the words to colour (Bura na mano. |Holi hai!). Without one, the last word is coloured.</small></label>
        <div class="oc-grid2">
          <label class="d-field"><span>Sticker by the line (optional)</span><input value={st.chip ?? ''} maxLength={48} onInput={e => set({ chip: val(e) })} /></label>
          <div class="d-field"><span>Its colour</span><span class="oc-swatch"><input type="color" aria-label="Its colour" value={st.accent || '#ff5a3c'} onInput={e => set({ accent: val(e) })} />{st.accent ? <button type="button" class="d-link" onClick={() => set({ accent: '' })}>No colour</button> : <small>None: the usual red</small>}</span></div>
          <label class="d-field"><span>The 24 Game becomes</span><select value={String(st.target ?? 24)} onChange={e => set({ target: Number(val(e)) })}>{choices.targets.map(t => <option key={t} value={t}>{t === 24 ? '24 (no change)' : `${t} Game`}</option>)}</select></label>
        </div>
      </div>

      <div class="oc-sec">
        <h3>The look</h3>
        <p>The logo's costume, then what moves.</p>
        <div class="oc-costumes" role="group" aria-label="Logo costume">
          <button type="button" class={!st.costume ? 'is-on' : ''} aria-pressed={!st.costume} onClick={() => set({ costume: '' })}><Mark choices={choices} />No costume</button>
          {choices.costumes.map(c => <button key={c.id} type="button" class={st.costume === c.id ? 'is-on' : ''} aria-pressed={st.costume === c.id} onClick={() => set({ costume: c.id })}><Mark costume={c.id} choices={choices} />{c.name}</button>)}
        </div>
        <div class="oc-grid2">
          {select('fall', 'Falling', choices.falls)}
          {select('sky', 'In the sky', choices.skies)}
          {select('hang', 'Hanging from the top bar', choices.hangs)}
          {select('dress', 'On the cards', choices.dresses)}
          {select('pattern', 'Behind the Start card', choices.patterns)}
          {select('hats', 'The critters wear', choices.hats)}
        </div>
        <ul class="d-toggles">
          <li><span>Moving parts only on Saturdays and Sundays</span><Toggle on={!!st.weekends} label="Only on weekends" onChange={v => set({ weekends: v })} /></li>
          <li><span>Shows only Monday to Friday</span><Toggle on={!!st.weekdays} label="Only on weekdays" onChange={v => set({ weekdays: v })} /></li>
          <li><span>April Fools: the logo mirrored and the games' names swapped</span><Toggle on={!!st.fools} label="April Fools" onChange={v => set({ fools: v })} /></li>
          <li><span>The critters parade across the home page</span><Toggle on={!!st.parade} label="Critter parade" onChange={v => set({ parade: v })} /></li>
          <li><span>Only in the chess corner</span><Toggle on={st.scope === 'chess'} label="Only in the chess corner" onChange={v => set({ scope: v ? 'chess' : 'site' })} /></li>
        </ul>
      </div>

      <details class="oc-sec">
        <summary><b>States</b> {st.regions?.length ? `(${st.regions.length} chosen)` : '(everyone)'}</summary>
        <p class="d-fine">For a regional festival: pick its states. Visitors there see everything and their own line; the rest see what you pick below. A phone's state is a guess from its network, so keep something for everyone where you can.</p>
        <div class="oc-states" role="group" aria-label="States">
          {choices.regions.map(([code, name]) => { const on = !!st.regions?.includes(code); return <button key={code} type="button" class={on ? 'is-on' : ''} aria-pressed={on} title={name} onClick={() => set({ regions: on ? (st.regions ?? []).filter(x => x !== code) : [...(st.regions ?? []), code] })}>{name}</button> })}
        </div>
        {!!st.regions?.length && <>
          <div class="d-seg" role="group" aria-label="Everyone else sees">{(['all', 'light', 'none'] as const).map(v => <button key={v} type="button" class={(st.elsewhere ?? 'all') === v ? 'is-on' : ''} aria-pressed={(st.elsewhere ?? 'all') === v} onClick={() => set({ elsewhere: v })}>{v === 'all' ? 'Everyone sees all of it' : v === 'light' ? 'Others: line and logo only' : 'Others see nothing'}</button>)}</div>
          <div class="oc-days">
            {lines.map((r, i) => (
              <div key={i} class="oc-day" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr) auto">
                <input type="text" aria-label="States for this line" value={r.codes.join(', ')} placeholder="PB, HR, DL" onInput={e => { const v = [...lines]; v[i] = { ...r, codes: val(e).toUpperCase().split(/[\s,]+/).filter(Boolean) }; set({ regionLines: v }) }} />
                <input type="text" aria-label="Their line" value={r.line} maxLength={90} placeholder="Their own home page line" onInput={e => { const v = [...lines]; v[i] = { ...r, line: val(e) }; set({ regionLines: v }) }} />
                <button type="button" class="d-link" onClick={() => set({ regionLines: lines.filter((_, j) => j !== i) })}>Remove</button>
              </div>
            ))}
            <button type="button" class="d-btn is-ghost" style="align-self:flex-start" onClick={() => set({ regionLines: [...lines, { codes: [], line: '' }] })}>Add a line for some states</button>
          </div>
        </>}
      </details>

      <details class="oc-sec">
        <summary><b>Day by day</b> {days.length ? `(${days.length} days)` : '(the same every day)'}</summary>
        <p class="d-fine">For an occasion of several days (Navratri's colours, Diwali's five days): what changes each day, counted from its first day. Empty boxes keep the occasion's own.</p>
        <div class="oc-days">
          {days.map((d, i) => (
            <div key={i} class="oc-day">
              <span>Day {i + 1}{from ? `, ${new Date(from + i * DAY).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })}` : ''}</span>
              <input type="color" aria-label={`Day ${i + 1} colour`} value={d.accent || '#ff5a3c'} onInput={e => { const v = [...days]; v[i] = { ...d, accent: val(e) }; set({ days: v }) }} />
              <input type="text" aria-label={`Day ${i + 1} sticker`} value={d.chip ?? ''} maxLength={48} placeholder="Sticker" onInput={e => { const v = [...days]; v[i] = { ...d, chip: val(e) }; set({ days: v }) }} />
              <input type="text" aria-label={`Day ${i + 1} line`} value={d.line ?? ''} maxLength={90} placeholder="Line for this day" onInput={e => { const v = [...days]; v[i] = { ...d, line: val(e) }; set({ days: v }) }} />
              <button type="button" class="d-link" onClick={() => set({ days: days.filter((_, j) => j !== i) })}>Remove</button>
            </div>
          ))}
          <button type="button" class="d-btn is-ghost" style="align-self:flex-start" onClick={() => set({ days: [...days, {}] })}>Add a day</button>
        </div>
      </details>

      <details class="oc-sec">
        <summary><b>Pieces</b> {off.length ? `(${off.length} switched off)` : '(all on)'}</summary>
        <ul class="d-toggles">
          {choices.parts.map(p => <li key={p}><span>{PARTS[p]}</span><Toggle on={!off.includes(p)} label={PARTS[p]} onChange={v => setOff(v ? off.filter(x => x !== p) : [...off, p])} /></li>)}
        </ul>
      </details>

      {!!choices.games?.length && <details class="oc-sec">
        <summary><b>Its games: the night, new games, the home page button</b> {st.night?.games?.length ? `(${st.night.label})` : ''}</summary>
        <p class="d-fine">A game night of its own shows first among the themed nights while it is on, with its words mixed into the games. Games it brings out stay hidden until its first day, then stay.</p>
        <div class="oc-grid2">
          <label class="d-field"><span>Night's name</span><input value={st.night?.label ?? ''} maxLength={40} placeholder="Holi night" onInput={e => set({ night: { ...(st.night ?? { games: [] }), label: val(e) } })} /></label>
          <label class="d-field"><span>What it is, in a line</span><input value={st.night?.what ?? ''} maxLength={200} onInput={e => set({ night: { ...(st.night ?? { label: '', games: [] }), what: val(e) } })} /></label>
        </div>
        <span class="d-fine" style="margin:0">Its games, in order (tap to add or take out):</span>
        <div class="oc-states" role="group" aria-label="The night's games">
          {choices.games.map(([id, name]) => { const list = st.night?.games ?? []; const at = list.indexOf(id); return <button key={id} type="button" class={at >= 0 ? 'is-on' : ''} aria-pressed={at >= 0} onClick={() => set({ night: { ...(st.night ?? { label: '' }), games: at >= 0 ? list.filter(x => x !== id) : [...list, id] } })}>{at >= 0 ? `${at + 1}. ` : ''}{name}</button> })}
        </div>
        {!!st.night?.games?.length && <button type="button" class="d-link" style="align-self:flex-start" onClick={() => set({ night: undefined })}>No game night</button>}
        <span class="d-fine" style="margin:0">Games it brings out:</span>
        <div class="oc-states" role="group" aria-label="Games it brings out">
          {choices.games.map(([id, name]) => { const on = !!st.launches?.includes(id); return <button key={id} type="button" class={on ? 'is-on' : ''} aria-pressed={on} onClick={() => set({ launches: on ? (st.launches ?? []).filter(x => x !== id) : [...(st.launches ?? []), id] })}>{name}</button> })}
        </div>
        <label class="d-field"><span>A game to start from the home page, under Start a game night</span>
          <select value={st.play ?? ''} onChange={e => set({ play: (e.currentTarget as HTMLSelectElement).value })}>
            <option value="">None</option>
            <option value="critters">Which critter are you? (the quiz)</option>
            {choices.games.map(([id, name]) => <option key={id} value={id}>Start {name}</option>)}
          </select>
        </label>
      </details>}

      <details class="oc-sec">
        <summary><b>Words in the games</b></summary>
        <p class="d-fine">Mixed in with the usual ones while it is on. One per line.</p>
        <div class="oc-grid2">
          {choices.packs.map(k => <label key={k} class="d-field"><span>{PACKS[k]}</span><textarea rows={6} value={(st.packs?.[k] ?? []).join('\n')} onInput={e => set({ packs: { ...(st.packs ?? {}), [k]: val(e).split('\n').map(x => x.trim()).filter(Boolean) } })} /></label>)}
        </div>
      </details>

      <div class="oc-save">
        <button type="button" class="d-btn" disabled={busy} onClick={submit}>Save to the {siteLabel.toLowerCase()}</button>
        <button type="button" class="d-btn is-ghost" onClick={onClose}>Cancel</button>
        <a class="d-btn is-ghost" href={preview} target="_blank" rel="noopener">Preview</a>
        {!!days.length && <a class="d-btn is-ghost" href={`${preview}:${Math.max(0, days.length - 1)}`} target="_blank" rel="noopener">Preview its last day</a>}
        {onCopy && <button type="button" class="d-btn is-ghost" onClick={() => onCopy({ ...st, name: `${st.name} (copy)` })}>Copy as a new one</button>}
        {onReset && <button type="button" class="d-btn is-ghost" disabled={busy} onClick={onReset}>Back to how it was built</button>}
        {onDelete && <button type="button" class="d-btn is-danger" disabled={busy} onClick={onDelete}>Delete</button>}
      </div>
      <p class="d-fine" style="margin:0">Preview shows the saved occasion with every piece in your browser only. Save first to preview your changes.</p>
    </div>
  )
}

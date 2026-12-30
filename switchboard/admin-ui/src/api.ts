// The dashboard's view of the Worker's /api. The shapes mirror src/admin/*.ts and src/traffic.ts.

export type Level = 'warn' | 'critical'

export interface Check { at: number; ok: number; ms: number | null; code: number | null }
export interface Day { day: string; up: number; total: number; avgMs: number | null }

export interface Line {
  id: string
  name: string
  hosts: string[]
  origin: string
  live: boolean
  recent: Check[]
  days: Day[]
  today: { views: number; visitors: number }
}

export interface Alert { key: string; level: Level; message: string; openedAt: number; resolvedAt: number | null }

export interface Meter {
  id: string
  group: string
  label: string
  used: number
  limit: number
  unit: 'bytes' | 'count' | 'hours' | 'usd'
  period: 'now' | 'today' | 'month'
  detail?: string
}

export interface Connection { id: 'bindings' | 'cloudflare' | 'neon' | 'vercel' | 'modal' | 'ntfy'; label: string; state: 'connected' | 'missing' | 'error'; detail: string }
export interface Deployment { site: string; project: string; state: string; at: number; commit: string | null; sha: string | null; url: string }

export interface Resources {
  at: number
  meters: Meter[]
  connections: Connection[]
  deployments: Deployment[]
  projects: Record<string, Record<string, number> | { error: string }>
  workers: { script: string; requests: number; errors: number }[]
  modal?: { at: number; cycleStart: string; metered: number; billed: number; apps: Record<string, number> } | null
}

export interface Overview {
  now: number
  services: Line[]
  alerts: Alert[]
  resources: Resources | null
  week: { totals: { views: number; visitors: number }; series: { day: string; views: number; visitors: number }[] }
}

export interface Count { label: string; n: number }
export interface Traffic {
  site: string | null
  days: number
  from: string
  to: string
  totals: { views: number; visitors: number }
  series: { day: string; views: number; visitors: number }[]
  sites: { site: string; views: number; visitors: number }[]
  pages: { site: string; path: string; n: number }[]
  refs: Count[]
  countries: Count[]
  devices: Count[]
}

// Game Night (games.amittal.dev): the shape of /internal/analytics there (src/analytics.ts in the games repo).
export type Ratio = number | null
export interface Retention { n: number; back: number; pct: Ratio; within: Ratio }
export interface Text { text: string; n: number; last: number; game: string }
export interface GameRow { id: string; started: number; done: number; completion: Ratio; avgPlayers: number; medianMin: number; replay: Ratio; rating: number | null; ratings: number; again: Ratio }
export interface GamesReport {
  now: number; today: string; since: string; from: string; days: number; tz: string
  names: Record<string, string>
  /** Right now. games/players: games under way and their seats; the rest: people connected to a room (online), the
   * rooms they are in, and how many of them are in a game (playing) or a lobby or results screen (waiting). */
  live: { games: number; players: number; online?: number; rooms?: number; playing?: number; waiting?: number }
  acquisition: {
    dau: number; wau: number; mau: number; dauPlayers: number; wauPlayers: number; mauPlayers: number; avgDau: number; avgDauPlayers: number
    visitors: number; newVisitors: number; sessions: number; viewsPerSession: number | null
    sources: (Count & { played: number })[]; referrers: Count[]; landings: Count[]; countries: Count[]; devices: Count[]
  }
  funnel: { newVisitors: number; played: number; twoRooms: number; returned: number }
  activation: { created: number; started: number; rate: Ratio; avgPlayers: number | null; medianPlayers: number; avgSeats: number | null; sizes: Count[] }
  engagement: {
    games: number; done: number; gamesPerRoom: number | null; medianGamesPerNight: number; medianNightMin: number; avgNightMin: number | null
    completed: Ratio; second: Ratio; third: Ratio; nightPlanner: Ratio; medianGameMin: number; playerHours: number
    rulesSkipped: Ratio; medianRulesSec: number; peakPlayers: number; peakAt: number | null; hours: number[]; byGame: GameRow[]; multiRoom: Ratio
  }
  retention: { d1: Retention; d7: Retention; d14: Retention; d30: Retention; cohort: number }
  virality: {
    shares: number; sharesNative: number; inviteOpens: number; newFromInvites: number; newFromInvitesPlayed: number; shareOfNew: Ratio
    playersPerRoom: number | null; roomsByReferred: number; roomsStarted: number; perHost: number | null
  }
  quality: {
    completion: Ratio; aborted: Ratio; unfinished: Ratio; dropRate: Ratio; dropped: number; seats: number; reconnect: Ratio; rejoined: number
    errorSessions: Ratio; errorGames: Ratio; actions: number; serverErrors: number; topErrors: Count[]
    /** What the security policy blocked (directive and host), from 9 Nov 2026. */
    csp?: Count[]
  }
  feedback: { responses: number; responseRate?: Ratio; ratings: number; avgRating: number | null; stars: number[]; againVotes: number; again: Ratio; complaints: Text[]; ideas: Text[]; reports?: Text[] }
  /** Added 18 Oct 2026: hosts who host again, how rooms fill, where joins fail, safety, what is shared, and return rates. */
  growth?: Growth
  series: { day: string; visitors: number; players: number; newVisitors: number; rooms: number; games: number }[]
  /** Each content pool: items in it, how far the site has dealt, and how many times round (from 9 Nov 2026). */
  packs?: { key: string; dealt: number; size: number | null; laps: number | null }[]
}

export interface Rate { n: number; again?: number; back?: number; pct: Ratio }
export interface Growth {
  rehost7: Rate; rehost14: Rate; hosts: number
  cohorts: { week: string; hosts: number; back: Ratio[] }[]
  medianMinTo3rd: number | null; neverThree: Ratio; startedRooms: number
  joinFails: { missing: number; full: number; locked: number; banned: number; badid: number }
  safety: { bans: number; removals: number; namesRefused: number; per100: { bans: number | null; removals: number | null; namesRefused: number | null } }
  tvScreens: number; tvPer100: number | null
  shared: { invite: number; game: number; night: number; daily: number }
  dailyD1: Rate; dailyD7: Rate; playedD7: Rate; playedD14: Rate
}

/** The session ended (or never started): the app shows the sign-in screen. */
export class SignedOut extends Error {}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, { ...init, credentials: 'same-origin', headers: { 'content-type': 'application/json', ...init.headers } })
  if (res.status === 401 && path !== '/api/login') throw new SignedOut()
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new Error(body.error ?? `The server answered ${res.status}`)
  return body as T
}

const post = <T>(path: string, body: unknown = {}) => call<T>(path, { method: 'POST', body: JSON.stringify(body) })

// Game Night's box ads (src/ads.ts in the games repo, src/admin/adsense.ts here).
export interface AdsConfig {
  mode: 'off' | 'test' | 'live'; client: string; units: { box: string; large: string; tall: string }; off: string[]
  split: number; rooms?: boolean; firstNightFree: boolean; ecpm: { in: number; other: number }; updated: number
}
export interface AdTot { req: number; fill: number; empty: number; view: number; click: number; usd: number }
interface SplitSide { rooms: number; started: number; gamesPerRoom: number | null; second: number | null }
export interface AdsReport {
  from: string
  today: string
  series: { day: string; visitors: number; players: number }[]
  ads: {
    config: AdsConfig
    places: Record<string, { label: string; phase: 1 | 2 }>
    total: AdTot
    series: (AdTot & { day: string })[]
    byPlace: (AdTot & { key: string; label: string })[]
    byDevice: (AdTot & { key: string; label: string })[]
    byGeo: (AdTot & { key: string; label: string })[]
    split: { pct: number; withAds: SplitSide; without: SplitSide | null }
  }
  adsense:
    | { connected: false; missing: string[] }
    | { connected: true; error: string }
    | { connected: true; currency: string; days: { day: string; earnings: number; impressions: number; clicks: number; pageViews: number; rpm: number }[]; units: { unit: string; earnings: number; impressions: number; clicks: number }[]; total: { earnings: number; impressions: number; clicks: number; pageViews: number } }
}

/** A button under a message from the console (games repo src/rich.ts). */
export interface Btn { label: string; href: string; style: 'main' | 'soft' }
/** A message from the console: plain text, or HTML the site cleans, and up to four buttons. */
export interface Msg { text: string; html?: boolean; buttons?: Btn[] }

// Chaotic Tails' switches (src/site.ts in the games repo) and the launch checks (src/admin/chaotic.ts).
export type NoticePage = 'home' | 'chess' | 'rooms'
export interface ShortLink { path: string; to: string; tag: string; at?: number }
export interface SiteConfig {
  /** `pages`: where it shows (the home page only, unless picked). In rooms its links open in a new tab. */
  notice: { text: string; tone: 'info' | 'warn' | 'good'; until: number | null; html?: boolean; buttons?: Btn[]; pages?: NoticePage[] }
  paused: { on: boolean; message: string; html?: boolean; buttons?: Btn[] }
  gamesOff: string[]
  /** The chess corner (chaotictails.com/chess), chess rooms and the chess games. */
  chess?: boolean
  /** The World Championship match is over: /chess stops saying what is on today and talks about chess, not the match;
   *  the daily's chess bonus stops. After 12 December the site does this by itself. */
  chessOver?: boolean
  /** Short links for reels (chaotictails.com/<path> → a page, counted under utm_source=<tag>). */
  links?: ShortLink[]
  /** New rooms start with "Ask to join" on (hosts can still switch it per room). */
  askToJoin?: boolean
  /** Browsers kept out of every room, from the Live and Logs pages. */
  blocked?: { vid: string; name: string; note: string; at: number }[]
  updated: number
}
// Occasions (games repo src/look.ts and src/content/occasions.ts): the year's calendar of looks, through /api/ct/look.
export type LookLevel = 'big' | 'day' | 'season' | 'moment' | 'quiet'
export type LookPart = 'line' | 'logo' | 'chip' | 'accent' | 'countdown' | 'fall' | 'sky' | 'hang' | 'dress' | 'pattern' | 'hats' | 'numbers' | 'play'
export interface LookPacks { draw?: string[]; imposter?: string[]; codewords?: string[]; mostlikely?: string[]; mindmeld?: string[] }
export interface LookDay { accent?: string; chip?: string; line?: string }
/** How an occasion looks and what it adds: every field the console can change. */
export interface LookStyle {
  name: string; level: LookLevel; what?: string; line: string; chip?: string; till?: string; done?: string
  costume?: string; fall?: string; sky?: string; hang?: string; dress?: string; pattern?: string; hats?: string
  accent?: string; target?: number; regions?: string[]; elsewhere?: 'all' | 'light' | 'none'; regionLines?: { codes: string[]; line: string }[]
  days?: LookDay[]; weekends?: boolean; weekdays?: boolean; scope?: 'site' | 'chess'; fools?: boolean; parade?: boolean
  yearTag?: boolean; minor?: boolean; packs?: LookPacks; favicon?: string
  /** Games that first come out on its first day. */
  launches?: string[]
  /** A game the home page offers to start while it is on ("Start Secret Santa"); '' for none. */
  play?: string
  /** Its own game night while it is on. */
  night?: { label: string; what?: string; games: string[]; configs?: Record<string, Record<string, string | number>> }
}
/** A change to a built-in occasion: any of its fields, its own dates, off. */
export interface LookEdit extends Partial<LookStyle> { mode?: 'auto' | 'on' | 'off'; from?: number | null; until?: number | null; moment?: number | null; off?: LookPart[] }
/** An occasion made here. */
export interface LookCustom extends LookEdit { id: string; name: string; level: LookLevel; line: string; from: number; until: number }
export interface LookConfig { v: 2; pause: boolean; edits: Record<string, LookEdit>; custom: LookCustom[]; updated: number }
/** One occasion as the site has it now: its look with the changes made here, its built-in look, its dates. */
export interface OccasionRow {
  id: string; builtIn: boolean; edited: boolean; mode: 'auto' | 'on' | 'off'; from: number | null; until: number | null; moment: number | null; off: LookPart[]
  style: LookStyle; base: LookStyle; baseFrom: number | null; baseUntil: number | null; baseMoment: number | null
  status: 'showing' | 'under' | 'next' | 'past' | 'off' | 'paused' | 'quiet'
}
export interface LookChoices {
  levels: LookLevel[]; falls: string[]; skies: string[]; hangs: string[]; dresses: string[]; patterns: string[]; hats: string[]; elsewhere: string[]
  targets: number[]; parts: LookPart[]; packs: (keyof LookPacks)[]; costumes: { id: string; name: string; svg: string }[]; regions: [string, string][]
  games?: [string, string][]
}
/** /internal/site with the occasions: the saved calendar changes, every occasion, and what each field can be. */
export interface LookReply { look?: LookConfig; occasions?: { list: OccasionRow[]; showing: string | null; quiet: boolean }; lookChoices?: LookChoices; updated: number }
export type LookSite = 'live' | 'test'

/** The live strip (games repo src/analytics.ts liveNow), asked for every few seconds. */
export interface LiveNow {
  now: number; today: string
  live: { games: number; players: number; online: number; rooms: number; playing: number; waiting: number; onSite: number }
  todaySoFar: { visitors: number; players: number; newVisitors: number; rooms: number; games: number; done: number }
  running: { game: string; name: string; players: number; since: number | null }[]
  /** Browsers marked as test ones (?me=1, test tools): left out of every number. */
  testBrowsers?: number
  events: { at: number; kind: 'visit' | 'room' | 'start' | 'end' | 'rating' | 'idea' | 'report'; text: string }[]
}
export interface LaunchCheck { id: string; group: 'search' | 'ads' | 'site'; label: string; ok: boolean | null; detail: string }

// The Live and Logs pages (games repo src/logs.ts, through /api/ct/*).
export type LogKind = 'room' | 'join' | 'line' | 'game' | 'mod' | 'visit' | 'feedback' | 'error' | 'share' | 'daily' | 'admin'
export type LogLevel = 'info' | 'good' | 'warn' | 'error'
export interface LogLine {
  id: number; at: number; kind: LogKind; level: LogLevel; code: string | null; rid: string | null; vid: string | null
  who: string | null; game: string | null; text: string; /** JSON, as stored. */ data: string | null; x: boolean
}
export interface LogPage {
  lines: LogLine[]; latest: number; more: boolean
  kinds?: Partial<Record<LogKind, number>>; levels?: Partial<Record<LogLevel, number>>
  hist?: { from: number; to: number; size: number; buckets: { at: number; info: number; good: number; warn: number; error: number }[] }
}
export interface RoomMember { id: string; name: string; face: string | null; vid: string | null; online: boolean; host: boolean; playing: boolean; pts: number; games: number; x: boolean; joined: number }
export interface RoomInfo {
  code: string; host: string | null; phase: 'lobby' | 'game' | 'results'; game: string | null; gameN: number; began: number | null
  night: { at: number; of: number; kind: string } | null; ask: boolean; locked: boolean; screens: number
  waiting: { name: string; at: number }[]; members: RoomMember[]
}
export interface LiveRoom { rid: string; phase: string; at: number; created: number | null; x: boolean; games: number; done: number; info: RoomInfo | null }
export interface Browser { country: string; device: string; x: boolean }
export interface LiveRooms { now: number; rooms: LiveRoom[]; browsers: Record<string, Browser>; names: Record<string, string> }
export interface RoomDetail extends RoomInfo {
  rid: string | null; touched: number; quick: boolean; relaxed: boolean; watch: boolean; adFree: boolean; custom?: CustomSettings | null; chess?: boolean
  history: { id: string; at: number; winners: string[] }[]
  plan: { kind: string; games: string[]; at: number; done: boolean; table: { name: string; pts: number }[] } | null
  inst: { id: string; n: number; players: string[]; intro: boolean; paused: boolean; startedAt: number | null; chosen: number | null; moves: number } | null
  bans: { name: string; at: number }[]; chatLines: number
}
/** One browser, last 7 days only: the names it used, its rooms and lines (games repo src/logs.ts person). */
export interface Person {
  vid: string; now: number; x: boolean
  rooms: { rid: string; joined: number; code: string | null; made: number; games: number }[]
  names: string[]
  lines: LogLine[]
  blocked: { vid: string; name: string; note: string; at: number } | null
}
/** A custom room's settings (games repo src/custom.ts). */
export interface CustomSettings { title: string; note: string; noteHtml?: boolean; buttons?: Btn[]; max: number; games: string[]; clean: boolean; adFree: boolean; days: number; key: string; label: string; made: number }
/** How a room's switches start (or are set to) along with its custom settings. */
export interface RoomSwitches { locked?: boolean; ask?: boolean; relaxed?: boolean; quick?: boolean; watch?: boolean; chess?: boolean }
export interface CustomRow extends Partial<CustomSettings> {
  code: string; made: number; last: number; open: boolean
  room: { phase: string; game: string | null; touched: number | null; here: number; members: number; host: string | null } | null
}
export type RoomAction = ({ a: 'notice' } & Msg) | { a: 'kick' | 'ban' | 'block' | 'host'; id: string; note?: string } | { a: 'end' | 'close' } | { a: 'lock' | 'ask'; on: boolean }
  | { a: 'custom'; custom: (Partial<CustomSettings> & { newKey?: boolean }) | null; switches?: RoomSwitches }

export const api = {
  session: () => call<{ authed: boolean; configured: boolean }>('/api/session'),
  login: (password: string) => post<{ ok: true }>('/api/login', { password }),
  logout: () => post<{ ok: true }>('/api/logout'),
  overview: () => call<Overview>('/api/overview'),
  traffic: (site: string | null, days: number) => call<Traffic>(`/api/traffic?days=${days}${site ? `&site=${site}` : ''}`),
  resources: (fresh = false) => call<Resources | null>('/api/resources' + (fresh ? '?fresh=1' : '')),
  games: (days: number) => call<GamesReport>(`/api/games?days=${days}`),
  ads: (days: number) => call<AdsReport>(`/api/ads?days=${days}`),
  adsConfig: (c: AdsConfig) => post<AdsConfig>('/api/ads/config', c),
  forgetBrowser: (vid: string) => post<{ deleted: number }>('/api/games/forget', { vid }),
  alerts: () => call<Alert[]>('/api/alerts'),
  action: (name: string, body: Record<string, unknown> = {}) => post<{ ok: true; message: string }>(`/api/actions/${name}`, body),
  adsSettings: () => call<AdsConfig>('/api/ads/config'),
  site: () => call<SiteConfig>('/api/site'),
  setSite: (c: Partial<SiteConfig>) => post<SiteConfig>('/api/site', c),
  launch: () => call<{ at: number; checks: LaunchCheck[] }>('/api/launch'),
  live: () => call<LiveNow>('/api/live'),
  rooms: () => call<LiveRooms>('/api/ct/rooms'),
  room: (code: string) => call<{ room: RoomDetail; lines: LogLine[] }>(`/api/ct/room/${code}`),
  roomAct: (code: string, a: RoomAction) => post<{ ok: true; room?: RoomDetail; closed?: boolean }>(`/api/ct/room/${code}`, a),
  logs: (q: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== '') p.set(k, String(v))
    return call<LogPage>(`/api/ct/logs?${p}`)
  },
  person: (vid: string) => call<Person>(`/api/ct/person/${vid}`),
  personAct: (vid: string, a: 'test' | 'untest' | 'block' | 'unblock', extra: { name?: string; note?: string } = {}) => post<Person>(`/api/ct/person/${vid}`, { a, ...extra }),
  broadcast: (msg: Msg) => post<{ sent: number; rooms: number }>('/api/ct/broadcast', msg),
  look: (site: LookSite) => call<LookReply>(`/api/ct/look?site=${site}`),
  setLook: (site: LookSite, look: LookConfig) => post<LookReply>(`/api/ct/look?site=${site}`, { look }),
  customs: () => call<{ site: string; rooms: CustomRow[]; games?: { id: string; name: string; min: number; max: number }[] }>('/api/ct/custom'),
  customMake: (body: { code?: string; custom: Partial<CustomSettings>; switches: RoomSwitches }) => post<{ code: string; key: string; site: string; custom: CustomSettings }>('/api/ct/custom', body),
  customDrop: (code: string) => post<{ ok: true }>('/api/ct/custom', { a: 'drop', code }),
}

import Dexie, {type Transaction} from 'dexie'
import {calculateRound, validBankruptcy, validOrder, validRuleSet, type Bankruptcy, type Preset, type RuleSet, type TableSize, tableLabel} from './rules'

export interface Player { id: string; name: string; color: string; createdAt: string; updatedAt?: string; isSelf?: boolean }
export interface Session { rules?: RuleSet; uma?: 10|20; id: string; name: string; startedAt: string; endedAt: string | null; chips: number[] | null; playerIds?: string[]; createdAt?: string; updatedAt?: string }
export interface RoundSettings { rules: RuleSet; seatOrder: number[]; dealer: number; displayOrder: number[]; bankruptcy?: Bankruptcy }
export interface Game { roundSettings?: RoundSettings; uma?: 10|20; id: string; sessionId: string; playedAt: string; scores: number[]; mode?: 'raw'|'direct'; points?: number[]; ranks?: number[]; rankOrder?: number[]; createdAt?: string; updatedAt?: string }
export interface State { presets?: Preset[]; players: Player[]; sessions: Session[]; games: Game[] }
export const sessionSize = (session: Session): TableSize => session.playerIds?.length === 3 ? 3 : 4

export function sessionPlayers(state: State, session: Session): Player[] {
  return (session.playerIds ?? []).map(id => {
    const player = state.players.find(p => p.id === id)
    if (!player) throw new Error('参加者の登録情報を確認してください。')
    return player
  })
}


const four = () => [0, 0, 0, 0]
const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0)
const safeRaw = (value: number) => Number.isSafeInteger(value) && value % 100 === 0 && Math.abs(value) <= Number.MAX_SAFE_INTEGER / 4

export function parseScore(value: string): number | null {
  const normalized = value.replace(/^−/, '-')
  if (!/^-?\d+$/.test(normalized)) return null
  const raw = Number(normalized) * 100
  return safeRaw(raw) ? raw : null
}
export function validScores(values: number[], start = 25000, size = 4): boolean {
  return values.length === size && values.every(safeRaw) && total(values) === start * size
}
export function remainingScore(inputs: string[], start = 25000, size = 4): number | null {
  if (inputs.length !== size || inputs.filter(value => value === '').length !== 1) return null
  const other = inputs.filter(value => value !== '').map(parseScore)
  if (other.some(value => value === null)) return null
  const remainder = start * size - total(other as number[])
  return safeRaw(remainder) ? remainder : null
}
export function formatPoints(n: number): string {
  const rounded = n.toFixed(1)
  return rounded === '-0.0' ? '0.0' : rounded
}

export function score(scores: number[], rankOrder?: number[], middle:10|20=10) {
  const umaByRank=[30,middle,-middle,-30]
  return scores.map((raw,seat) => {
    const start = rankOrder ? rankOrder.indexOf(seat) : scores.filter(s => s > raw).length
    const tied = rankOrder ? 1 : scores.filter(s => s === raw).length
    const counts = four().map((_, i) => i >= start && i < start + tied ? 1 / tied : 0)
    const uma = total(umaByRank.slice(start, start + tied)) / tied
    const oka = start === 0 ? 20 / tied : 0
    // 1/60 point units represent all legal raw score increments and tie bonuses exactly.
    const units = (raw - 30000) / 100 * 6 + (total(umaByRank.slice(start, start + tied)) + (start === 0 ? 20 : 0)) * 60 / tied
    return {rank: start + (tied + 1) / 2, uma, oka, counts, points: units / 60, units}
  })
}

export function validRanks(ranks: number[], size = 4): boolean {
  return ranks.length === size && ranks.every(rank => Number.isInteger(rank) && rank >= 1 && rank <= size && ranks.filter(other => other < rank).length + 1 === rank)
}
export function validPoints(points: number[], size = 4): boolean {
  return points.length === size && points.every(p => Number.isSafeInteger(p * 10) && Math.abs(p * 60) < Number.MAX_SAFE_INTEGER / 4)
}
export function gameResults(game: Game) {
  const config = game.roundSettings
  if (config) {
    const direct = game.mode === 'direct'
    return calculateRound(direct ? game.points! : game.scores, direct, config.rules, config.seatOrder, config.dealer, config.bankruptcy)
  }
  if (game.mode !== 'direct') return score(game.scores, game.rankOrder, game.uma)
  return game.ranks!.map((rank, seat) => {
    const tied = game.ranks!.filter(other => other === rank).length
    const counts = four().map((_, i) => i >= rank - 1 && i < rank - 1 + tied ? 1 / tied : 0)
    const points = game.points![seat]
    return {rank: rank + (tied - 1) / 2, counts, points, units: Math.round(points * 10) * 6, uma: 0, oka: 0}
  })
}

export function stats(games: Game[], size = games[0]?.roundSettings?.rules.uma.length ?? 4) {
  const sums = Array.from({length:size}, () => ({units: 0, ranks: 0, raw: 0, counts12: Array<number>(size).fill(0)}))
  let rawGames = 0
  for (const game of games) {
    if (game.mode !== 'direct') rawGames++
    gameResults(game).forEach((result, i) => {
      const sum = sums[i]
      sum.units += result.units
      sum.ranks += result.rank
      if (game.mode !== 'direct') sum.raw += game.scores[i]
      result.counts.forEach((v, j) => { sum.counts12[j] += v * 12 })
    })
  }
  const divisor = games.length || 1
  return sums.map(v => ({
    points: v.units / 60, avgRank: v.ranks / divisor, avgRaw: v.raw / (rawGames || 1), rawGames,
    avgPoints: v.units / 60 / divisor, counts: v.counts12.map(c => c / 12),
    rates: v.counts12.map(c => c / 12 / divisor * 100)
  }))
}

const dateOk = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && Number.isFinite(Date.parse(v))
const named = (v: unknown): v is string => typeof v === 'string' && !!v.trim()
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const idsOk = (rows: unknown[]) => rows.every(x => object(x) && named(x.id)) && new Set(rows.map(x => (x as {id:string}).id)).size === rows.length
export function validate(value: unknown): asserts value is State {
  const fail = (reason: string): never => { throw new Error(reason) }
  if (!object(value)) throw new Error('保存データの形式を確認してください。')
  const {players, sessions, games, presets} = value
  if (!Array.isArray(players) || !Array.isArray(sessions) || !Array.isArray(games)) throw new Error('プレイヤー・対局会・半荘の情報が必要です。')
  if (![players,sessions,games].every(idsOk)) fail('データのIDが重複または欠落しています。')
  if (players.some(p => p.isSelf !== undefined && typeof p.isSelf !== 'boolean') || players.filter(p=>p.isSelf).length > 1) fail('「自分」に指定できるプレイヤーは1人です。')
  if (players.some(p => !named(p.name) || !/^#[0-9a-f]{6}$/i.test(p.color) || !dateOk(p.createdAt))) fail('名前・色・登録日時を確認してください。')
  if (new Set(players.map(p => p.name.trim())).size !== players.length) fail('プレイヤーには別々の名前を入力してください。')
  if (sessions.filter(s => s.endedAt === null).length > 1) fail('開催中の対局会は1件までです。')
  if (sessions.some(s => !named(s.name) || !dateOk(s.startedAt) || (s.endedAt !== null && !dateOk(s.endedAt)))) fail('対局会の名前と日時を確認してください。')
  if (sessions.some(s => s.chips === null ? s.endedAt !== null : !Array.isArray(s.chips) || s.chips.length !== sessionSize(s) || !s.chips.every(Number.isSafeInteger) || total(s.chips) !== 0)) fail('参加者全員のチップ増減を整数で入力し、合計を0枚にしてください。')
  if (sessions.some(s=>s.uma!==undefined && s.uma!==10 && s.uma!==20)) fail('ウマの設定を確認してください。')
  const rules=new Map(sessions.map(s=>[s.id,s.uma??10]))
  const sizes = new Map(sessions.map(s => [s.id, sessionSize(s)]))
  const memberIds = new Set(players.map(p => p.id))
  if (sessions.some(s => !Array.isArray(s.playerIds) || s.playerIds.length !== sessionSize(s) || new Set(s.playerIds).size !== sessionSize(s) || s.playerIds.some((id: unknown) => !memberIds.has(id)))) fail('対局会の人数に合わせ、登録済みの異なる参加者を選んでください。')
  if (presets !== undefined && (!Array.isArray(presets) || !idsOk(presets) ||
    presets.some(p => !named(p.name) || !validRuleSet(p.rules)))) fail('ルールプリセットを確認してください。')
  if (sessions.some(s => s.rules !== undefined && !validRuleSet(s.rules, sessionSize(s)))) fail('対局会のルールを確認してください。')
  for (const g of games) {
    const size = sizes.get(g.sessionId)
    if (!size) throw new Error('半荘の対局会が見つかりません。')
    const round = g.roundSettings
    if (size === 3 && !round) fail('三麻の半荘には保存時のルールが必要です。')
    if (round !== undefined && (!object(round) || !validRuleSet(round.rules, size) ||
      !validOrder(round.seatOrder, size) || !validOrder(round.displayOrder, size) ||
      typeof round.dealer !== 'number' || !round.seatOrder.includes(round.dealer))) fail('半荘のルール・座席・起家を確認してください。')
    if (!g.roundSettings && (g.uma??10)!==rules.get(g.sessionId)) fail('半荘と対局会のウマが一致しません。')
    if (!dateOk(g.playedAt) || !Array.isArray(g.scores)) fail('各半荘の対局会・日時・入力内容を確認してください。')
    if (g.mode === 'direct') {
      if (g.scores.length || g.rankOrder !== undefined || !Array.isArray(g.ranks) || !validRanks(g.ranks, size) || !Array.isArray(g.points) || !validPoints(g.points, size)) fail('直接入力の順位とポイントを確認してください。同点の次は人数分だけ順位を繰り下げます。')
      if (round && Math.round(total(g.points.map((p: number) => Math.round(p*10)))) !== 0) fail('参加者全員のポイント合計を0にしてください。')
      if (round?.bankruptcy !== undefined && !validBankruptcy(round.bankruptcy, round.rules, null)) fail('飛び賞の受取人を確認してください。')
      continue
    }
    if ((g.mode !== undefined && g.mode !== 'raw') || g.points !== undefined || g.ranks !== undefined || !validScores(g.scores, round?.rules.start, size)) fail('素点の合計を開始時持ち点の人数分と一致させてください。')
    if (round?.bankruptcy !== undefined && !validBankruptcy(round.bankruptcy, round.rules, g.scores)) fail('飛び賞の支払人と受取人を確認してください。')
    const order = g.rankOrder
    if (order === undefined) continue
    if (!Array.isArray(order) || order.length !== size || new Set(order).size !== size ||
      order.some((seat,i) => !Number.isInteger(seat) || seat < 0 || seat >= size ||
        (i > 0 && g.scores[seat] > g.scores[order[i-1]]))) fail('保存された順位と素点を確認してください。')
  }
}

export function backup(state: State): string {
  validate(state)
  return JSON.stringify({schemaVersion: 4, backedUpAt: new Date().toISOString(), settings: {initialized: !!state.players.length}, ...state}, null, 2)
}
export function restore(text: string): State {
  let parsed: unknown
  try { parsed = JSON.parse(text.replace(/^\uFEFF/, '')) } catch { throw new Error('JSONファイルを読み取れません。保存したバックアップを選んでください。') }
  if (!object(parsed) || (parsed.schemaVersion !== 1 && parsed.schemaVersion !== 2 && parsed.schemaVersion !== 3 && parsed.schemaVersion !== 4) || !dateOk(parsed.backedUpAt) || !object(parsed.settings) || !Array.isArray(parsed.players) || parsed.settings.initialized !== !!parsed.players.length) throw new Error('対応する麻雀成績バックアップ（バージョン1〜4）を選んでください。')
  if (parsed.schemaVersion === 1) {
    if (parsed.players.length !== 0 && parsed.players.length !== 4 || !idsOk(parsed.players) || !Array.isArray(parsed.sessions) || !Array.isArray(parsed.games) || !idsOk(parsed.sessions) || !idsOk(parsed.games)) throw new Error('以前の形式のプレイヤーと対局会の記録を確認してください。')
    const ids = parsed.players.map(p => p.id)
    parsed.sessions = parsed.sessions.map(s => ({...s, playerIds: ids.slice()}))
    parsed.games = parsed.games.map(g => ({...g, mode:'raw'}))
  }
  validate(parsed)
  return {players: parsed.players, sessions: parsed.sessions, games: parsed.games, ...(parsed.presets === undefined ? {} : {presets: parsed.presets})}
}

const db = new Dexie('mahjong-score')
const schema = {
  players: 'id,seat', sessions: 'id,startedAt', games: 'id,sessionId,sequence',
  gameResults: '[gameId+playerId],gameId', bonusRecords: '[sessionId+playerId],sessionId', settings: 'id'
}
db.version(1).stores(schema)
db.version(2).stores(schema).upgrade(async tx => {
  const legacy = await readState(tx, true)
  const {state} = legacy
  validate(state)
  if (state.players.length) {
    const original = {
      schemaVersion: 1, backedUpAt: new Date().toISOString(), settings: {initialized:true},
      players: state.players,
      sessions: state.sessions.map(({playerIds: _ids, ...s}) => s),
      games: state.games.map(({mode: _mode, ...g}) => g)
    }
    await tx.table('settings').put({id:'migration-v1', json:JSON.stringify(original,null,2)})
  }
  const ids = state.players.map(p=>p.id)
  await tx.table('sessions').toCollection().modify({playerIds:ids})
  await tx.table('games').toCollection().modify({mode:'raw'})
  if (legacy.metadata) await tx.table('settings').put({...legacy.metadata, schemaVersion:2})
})
let revision: number | undefined

export async function migrationBackup(): Promise<string|null> {
  return (await db.table('settings').get('migration-v1'))?.json ?? null
}

async function readState(tx: Transaction, legacy = false) {
    const [players, sessions, games, results, bonuses, metadata] = await Promise.all([
      tx.table('players').orderBy('seat').toArray(), tx.table('sessions').toArray(),
      tx.table('games').orderBy('sequence').toArray(), tx.table('gameResults').toArray(),
      tx.table('bonusRecords').toArray(), tx.table('settings').get('app')
    ])
    const grouped = (rows: Record<string, any>[], key: string, field: string) => {
      const map = new Map<string, Map<string, number>>()
      for (const row of rows) {
        const values = map.get(row[key]) ?? new Map<string, number>()
        values.set(row.playerId, row[field])
        map.set(row[key], values)
      }
      return map
    }
    const raw = grouped(results, 'gameId', 'rawScore')
    const points = grouped(results, 'gameId', 'points')
    const ranks = grouped(results, 'gameId', 'rank')
    const chips = grouped(bonuses, 'sessionId', 'chipDifference')
    const roster = new Map<string,string[]>(sessions.map(s => [s.id, legacy ? players.map(p=>p.id) : s.playerIds]))
    const state = {
      ...(metadata?.presets === undefined ? {} : {presets: metadata.presets}),
      players: players.map(({seat: _seat, ...p}) => p as Player),
      sessions: sessions.map(s => ({...s, playerIds:roster.get(s.id), chips: chips.has(s.id) ? roster.get(s.id)?.map(id => chips.get(s.id)?.get(id)) : null} as Session)),
      games: games.map(({sequence: _seq, ...g}) => {
        const ids = roster.get(g.sessionId) ?? []
        if (g.mode === 'direct') return {...g, scores:[], points:ids.map(id=>points.get(g.id)?.get(id)), ranks:ids.map(id=>ranks.get(g.id)?.get(id))} as Game
        return {...g, mode:'raw', scores:ids.map(id => raw.get(g.id)?.get(id))} as Game
      })
    }
    return {state, metadata}
}

export async function load(): Promise<State> {
  return db.transaction('r', db.tables, async tx => {
    const {state, metadata} = await readState(tx)
    validate(state)
    revision = metadata?.revision ?? 0
    return state
  })
}

export async function save(state: State): Promise<void> {
  validate(state)
  const expected = revision
  const next = (expected ?? 0) + 1
  await db.transaction('rw', db.tables, async () => {
    const metadata = await db.table('settings').get('app')
    if (expected === undefined || (metadata?.revision ?? 0) !== expected) throw new Error('別の画面で更新されました。再読み込みしてから、もう一度入力してください。')
    const now = new Date().toISOString()
    const {players, sessions, games} = state
    const rosters = new Map(sessions.map(s => [s.id, s.playerIds!]))
    const ordinals = new Map<string, number>()
    const gameRows = games.map(({scores: _scores, points: _points, ranks: _ranks, ...game}, sequence) => {
      const number = (ordinals.get(game.sessionId) ?? 0) + 1
      ordinals.set(game.sessionId, number)
      return {...game, mode:game.mode ?? 'raw', sequence, gameNumber: number, createdAt: game.createdAt ?? game.playedAt}
    })
    const rows: Record<string, Record<string, unknown>[]> = {
      players: players.map((p, seat) => ({...p, seat})),
      sessions: sessions.map(({chips: _chips, ...s}) => ({...s, status: s.endedAt ? 'ended' : 'active', createdAt: s.createdAt ?? s.startedAt})),
      games: gameRows,
      gameResults: games.flatMap(g => rosters.get(g.sessionId)!.map((playerId, seat) => ({
        gameId:g.id, playerId, ...(g.mode==='direct' ? {points:g.points![seat],rank:g.ranks![seat]} : {rawScore:g.scores[seat]})
      }))),
      bonusRecords: sessions.flatMap(s => s.chips ? s.playerIds!.map((playerId, seat) => ({sessionId:s.id, playerId, chipDifference:s.chips![seat], createdAt:s.endedAt ?? now})) : [])
    }
    for (const [name, records] of Object.entries(rows)) {
      const table = db.table(name)
      const keyPath = table.schema.primKey.keyPath as string | string[]
      const key = (row: Record<string, unknown>) => Array.isArray(keyPath) ? keyPath.map(k => String(row[k])) : String(row[keyPath])
      const existing = new Map<string, Record<string, unknown>>((await table.toArray()).map(row => [JSON.stringify(key(row)), row]))
      const changed: Record<string, unknown>[] = []
      for (const record of records) {
        const id = JSON.stringify(key(record))
        const previous = existing.get(id)
        existing.delete(id)
        // Ignore timestamp differences when comparing the fields represented in the form.
        if (!previous || [...new Set([...Object.keys(previous),...Object.keys(record)])].some(k => k !== 'updatedAt' && JSON.stringify(record[k]) !== JSON.stringify(previous[k]))) {
          changed.push({...record, updatedAt: previous ? now : record.updatedAt ?? now})
        }
      }
      await table.bulkDelete([...existing.values()].map(key))
      await table.bulkPut(changed)
    }
    await db.table('settings').put({id:'app', revision:next, schemaVersion:4, presets:state.presets, initialized: !!players.length, updatedAt:now})
    if (!players.length) await db.table('settings').delete('migration-v1')
  })
  revision = next
}

function csv(rows: (number | string)[][]) {
  const escape = (value: string | number) => {
    let text = String(value)
    if (typeof value === 'string' && /^[\s]*[=+@-]/.test(text)) text = "'" + text
    return '"' + text.replace(/"/g, '""') + '"'
  }
  return '\uFEFF' + rows.map(r => r.map(escape).join(',')).join('\r\n') + '\r\n'
}
export function resultsCsv(state: State, sessionId?: string): string {
  const rows: (string|number)[][] = [['対局会','開催日時','半荘','登録日時','名前','素点','順位','獲得ポイント','対局会累計ポイント','入力方式','プレイヤーID','自分','対局形式']]
  for (const s of state.sessions.filter(s => !sessionId || s.id === sessionId)) {
    const units = four()
    const members = sessionPlayers(state,s)
    state.games.filter(g => g.sessionId === s.id).forEach((g, index) => {
      gameResults(g).forEach((r, i) => {
        units[i] += r.units
        rows.push([s.name,s.startedAt,index+1,g.playedAt,members[i].name,g.scores[i] ?? '',g.roundSettings ? r.rank : g.ranks?.[i] ?? r.rank,r.points,units[i]/60,g.mode==='direct'?'ポイント直接':'素点',members[i].id,members[i].isSelf?'自分':'',tableLabel(sessionSize(s))])
      })
    })
  }
  return csv(rows)
}
export function statsCsv(state: State, size: TableSize = 4): string {
  const rows: (string|number)[][] = [['名前','累計ポイント','対局数','平均順位','平均素点','平均ポイント',...Array.from({length:size},(_,i)=>(i+1)+'位回数'),...Array.from({length:size},(_,i)=>i===0?'トップ率(%)':i===size-1?'ラス率(%)':(i+1)+'位率(%)'),'チップ増減']]
  const totals = new Map(state.players.map(p=>[p.id,{units:0, ranks:0, games:0, raw:0, rawGames:0, counts12:Array<number>(size).fill(0), chips:0, chipDays:0}]))
  const sessions = state.sessions.filter(s=>sessionSize(s)===size)
  const rosters = new Map(sessions.map(s=>[s.id,s.playerIds!]))
  for (const g of state.games) {
    if (!rosters.has(g.sessionId)) continue
    gameResults(g).forEach((r,i)=>{
      const a = totals.get(rosters.get(g.sessionId)![i])!
      a.units += r.units
      a.games++
      a.ranks += r.rank
      if (g.mode !== 'direct') {
        a.raw += g.scores[i]
        a.rawGames++
      }
      r.counts.forEach((n,j)=>{ a.counts12[j] += n * 12 })
    })
  }
  for (const session of sessions) {
    session.chips?.forEach((chip,i)=>{
      const a = totals.get(session.playerIds![i])!
      a.chips += chip
      a.chipDays++
    })
  }
  state.players.forEach(p => {
    const a = totals.get(p.id)!
    const counts = a.counts12.map(n=>n/12)
    rows.push([p.name,a.units/60,a.games,a.games?a.ranks/a.games:'—',a.rawGames?a.raw/a.rawGames:'—',a.games?a.units/60/a.games:'—',...counts,...counts.map(n => a.games?n/a.games*100:'—'),a.chipDays?a.chips:'—'])
  })
  return csv(rows)
}

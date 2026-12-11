export const calculationLabels = {
  decimal: '小数第1位',
  integer: '整数（五捨六入）',
  ceiling: '小数点切り上げ',
} as const
export type CalculationMode = keyof typeof calculationLabels

export type RuleSet = {
  start: number
  returnScore: number
  uma: number[]
  oka: number
  belowZero: 'actual' | 'zero'
  bankruptcy: boolean
  bankruptcyPoints: number
  calculation: CalculationMode
  chipPoints: number
}
export type Preset = { id: string; name: string; rules: RuleSet }
export type Bankruptcy = { payer: number; receivers: number[]; method: 'ron' | 'tsumo' | 'draw' }

export type TableSize = 3 | 4
export const tableSizes = [4, 3] as const
export const tableLabel = (size: TableSize) => size === 3 ? '三麻' : '四麻'
export const seatIndices = (size: number) => Array.from({length:size}, (_, i) => i)
export const seats = seatIndices(4)
export function defaultRules(middle: 10|20 = 10, size: TableSize = 4): RuleSet {
  const start = size === 3 ? 35000 : 25000
  const returnScore = size === 3 ? 40000 : 30000
  const uma = size === 3 ? [0,0,0] : [30,middle,-middle,-30]
  return {start, returnScore, uma, oka:(returnScore-start)*size/1000,
    belowZero:'actual', bankruptcy:false, bankruptcyPoints:30, calculation:'decimal', chipPoints:2}
}
export const builtInPresets: Preset[] = [
  {id:'three-player',name:'三麻・初期設定',rules:defaultRules(10,3)},
  {id:'10-30',name:'10–30',rules:defaultRules()},
  {id:'20-30',name:'20–30',rules:defaultRules(20)},
]
export const validOrder = (value: unknown, size = 4): value is number[] =>
  Array.isArray(value) && value.length === size && seatIndices(size).every(i => value.includes(i))
const boundedInt = (n: unknown, min: number, max: number) =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max
const validTenths = (n: unknown, min: number) =>
  typeof n === 'number' && boundedInt(n * 10, min * 10, 10000000)

export function validRuleSet(value: unknown, size?: TableSize): value is RuleSet {
  if (!value || typeof value !== 'object') return false
  const r = value as RuleSet
  return boundedInt(r.start, 100, 1000000) && r.start % 100 === 0 &&
    boundedInt(r.returnScore, 0, 1000000) && r.returnScore % 100 === 0 &&
    Array.isArray(r.uma) && (size === undefined ? r.uma.length === 3 || r.uma.length === 4 : r.uma.length === size) && r.uma.every(n => validTenths(n, -1000000)) &&
    validTenths(r.oka, -1000000) && (r.belowZero === 'actual' || r.belowZero === 'zero') &&
    typeof r.bankruptcy === 'boolean' && validTenths(r.bankruptcyPoints, 0) &&
    typeof r.calculation === 'string' && Object.hasOwn(calculationLabels,r.calculation) &&
    (r.calculation !== 'integer' || (r.returnScore % 1000 === 0 && r.uma.every(Number.isInteger))) &&
    validTenths(r.chipPoints, 0)
}

export function orderedRanks(values: number[], seatOrder: number[], dealer: number): number[] {
  const start = seatOrder.indexOf(dealer)
  const priority = [...seatOrder.slice(start), ...seatOrder.slice(0,start)]
  return priority.sort((a,b) => values[b] - values[a])
}
export function roundRaw(value: number): number {
  const magnitude = Math.abs(value)
  return Math.sign(value) * (Math.floor(magnitude / 1000) + Number(magnitude % 1000 >= 600)) * 1000
}
const sum = (values: number[]) => values.reduce((a,b) => a+b,0)

export function validBankruptcy(event: Bankruptcy, rules: RuleSet, scores: number[] | null) {
  const seats = seatIndices(rules.uma.length)
  return rules.bankruptcy && event && typeof event === 'object' && seats.includes(event.payer) &&
    (!scores || scores[event.payer] < 0) && Array.isArray(event.receivers) &&
    event.receivers.length >= 1 && event.receivers.length <= (event.method === 'tsumo' ? 1 : seats.length - 1) &&
    (event.method === 'ron' || event.method === 'tsumo' || event.method === 'draw') &&
    new Set(event.receivers).size === event.receivers.length &&
    event.receivers.every(i => seats.includes(i) && i !== event.payer)
}

export function calculateRound(values: number[], direct: boolean, rules: RuleSet, seatOrder: number[], dealer: number, event?: Bankruptcy) {
  const seats = seatIndices(values.length)
  const order = orderedRanks(values, seatOrder, dealer)
  // Units of 1/60 pt preserve tenths and equal splits among two or three recipients.
  const bonus = seats.map(i => !event ? 0 : i === event.payer ? -Math.round(rules.bankruptcyPoints * 10) * 6 :
    event.receivers.includes(i) ? Math.round(rules.bankruptcyPoints * 10) * 6 / event.receivers.length : 0)
  const base = values.map((raw,i) => {
    if (direct) return Math.round(raw * 10) * 6
    const rank = order.indexOf(i)
    const settled = rules.belowZero === 'zero' ? Math.max(raw,0) : raw
    const adjusted = rules.calculation === 'integer' && rank > 0 ? roundRaw(settled) : settled
    const units = (adjusted - rules.returnScore) / 100 * 6 + Math.round(rules.uma[rank] * 10) * 6 +
      (rank === 0 ? Math.round(rules.oka * 10) * 6 : 0)
    return rules.calculation === 'ceiling' && rank > 0 ? Math.ceil(units / 60) * 60 : units
  })
  if (!direct && rules.calculation !== 'decimal') {
    base[order[0]] = -sum(base.filter((_,i) => i !== order[0]))
  } else if (!direct && rules.belowZero === 'zero') {
    // Charge the points forgiven by the floor to the top finisher.
    base[order[0]] -= sum(values.map(raw => Math.max(-raw,0))) / 100 * 6
  }
  return seats.map(i => {
    const rank = order.indexOf(i)
    return {rank:rank+1, counts:seats.map(j => Number(j === rank)), units:base[i]+bonus[i],
      points:(base[i]+bonus[i])/60, basePoints:base[i]/60, bonusPoints:bonus[i]/60,
      uma:direct ? 0 : rules.uma[rank], oka:!direct && rank === 0 ? rules.oka : 0}
  })
}


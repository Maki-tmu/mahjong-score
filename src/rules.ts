export type RuleSet = {
  start: number
  returnScore: number
  uma: number[]
  oka: number
  belowZero: 'actual' | 'zero'
  bankruptcy: boolean
  bankruptcyPoints: number
  calculation: 'decimal' | 'integer'
  chipPoints: number
}
export type Preset = { id: string; name: string; rules: RuleSet }
export type Bankruptcy = { payer: number; receivers: number[]; method: 'ron' | 'tsumo' | 'draw' }

export const seats = [0, 1, 2, 3]
export function defaultRules(middle: 10|20 = 10): RuleSet {
  return {start:25000, returnScore:30000, uma:[30,middle,-middle,-30], oka:20,
    belowZero:'actual', bankruptcy:false, bankruptcyPoints:30, calculation:'decimal', chipPoints:2}
}
export const builtInPresets: Preset[] = [
  {id:'10-30',name:'10–30',rules:defaultRules()},
  {id:'20-30',name:'20–30',rules:defaultRules(20)},
]
export const validOrder = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length === 4 && seats.every(i => value.includes(i))
const boundedInt = (n: unknown, min: number, max: number) =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max
const validTenths = (n: unknown, min: number) =>
  typeof n === 'number' && boundedInt(n * 10, min * 10, 10000000)

export function validRuleSet(value: unknown): value is RuleSet {
  if (!value || typeof value !== 'object') return false
  const r = value as RuleSet
  return boundedInt(r.start, 100, 1000000) && r.start % 100 === 0 &&
    boundedInt(r.returnScore, 0, 1000000) && r.returnScore % 100 === 0 &&
    Array.isArray(r.uma) && r.uma.length === 4 && r.uma.every(n => validTenths(n, -1000000)) &&
    validTenths(r.oka, -1000000) && (r.belowZero === 'actual' || r.belowZero === 'zero') &&
    typeof r.bankruptcy === 'boolean' && validTenths(r.bankruptcyPoints, 0) &&
    (r.calculation === 'decimal' || r.calculation === 'integer') &&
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
  return rules.bankruptcy && event && typeof event === 'object' && seats.includes(event.payer) &&
    (!scores || scores[event.payer] < 0) && Array.isArray(event.receivers) &&
    event.receivers.length >= 1 && event.receivers.length <= (event.method === 'tsumo' ? 1 : 3) &&
    (event.method === 'ron' || event.method === 'tsumo' || event.method === 'draw') &&
    new Set(event.receivers).size === event.receivers.length &&
    event.receivers.every(i => seats.includes(i) && i !== event.payer)
}

export function calculateRound(values: number[], direct: boolean, rules: RuleSet, seatOrder: number[], dealer: number, event?: Bankruptcy) {
  const order = orderedRanks(values, seatOrder, dealer)
  // Units of 1/60 pt preserve tenths and equal splits among two or three recipients.
  const bonus = seats.map(i => !event ? 0 : i === event.payer ? -Math.round(rules.bankruptcyPoints * 10) * 6 :
    event.receivers.includes(i) ? Math.round(rules.bankruptcyPoints * 10) * 6 / event.receivers.length : 0)
  const base = values.map((raw,i) => {
    if (direct) return Math.round(raw * 10) * 6
    const rank = order.indexOf(i)
    const settled = rules.belowZero === 'zero' ? Math.max(raw,0) : raw
    const adjusted = rules.calculation === 'integer' && rank > 0 ? roundRaw(settled) : settled
    return (adjusted - rules.returnScore) / 100 * 6 + Math.round(rules.uma[rank] * 10) * 6 +
      (rank === 0 ? Math.round(rules.oka * 10) * 6 : 0)
  })
  if (!direct && rules.calculation === 'integer') {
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
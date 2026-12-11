import 'fake-indexeddb/auto'
import {describe, expect, it} from 'vitest'
import {backup, gameResults, restore, score, type Game, type State} from '../src/core'
import {calculateRound, defaultRules, orderedRanks, roundRaw, seats, validBankruptcy, validRuleSet, type RuleSet} from '../src/rules'

const rules = defaultRules()
const active = {...rules,bankruptcy:true}
const points = (rows: {points:number}[]) => rows.map(r=>r.points)

describe('半荘のルール',()=>{
  it('丸め前の点数順で、同点は実際の座席順を起家から比較する',()=>{
    expect(orderedRanks([30,30,-30,-30],[0,3,2,1],2)).toEqual([1,0,2,3])
    expect(calculateRound([30000,30000,20000,20000],false,rules,seats,1).map(r=>r.rank)).toEqual([2,1,3,4])
    expect(calculateRound([30,30,-30,-30],true,rules,seats,1).map(r=>r.rank)).toEqual([2,1,3,4])
  })
  it('五捨六入はマイナスにも適用し、トップを差額で計算する',()=>{
    expect([14500,25600,-1500,-1600].map(roundRaw)).toEqual([14000,26000,-1000,-2000])
    const rows=calculateRound([61500,25600,14500,-1600],false,{...rules,calculation:'integer'},seats,0)
    expect(points(rows)).toEqual([82,6,-26,-62])
    expect(rows.reduce((sum,r)=>sum+r.units,0)).toBe(0)
    expect(calculateRound([41000,19700,19600,19700],false,{...rules,calculation:'integer'},seats,3).map(r=>r.rank)).toEqual([1,3,4,2])
    expect(validRuleSet({...rules,calculation:'integer',returnScore:30500})).toBe(false)
  })
  it('開始時持ち点、返し点、ウマ・オカと箱下0点の精算を反映する',()=>{
    const custom={...rules,start:30000,returnScore:35000,uma:[25,15,-15,-25],oka:20}
    const scores=[55000,45000,22000,-2000]
    expect(points(calculateRound(scores,false,custom,seats,0))).toEqual([65,25,-28,-62])
    expect(points(calculateRound(scores,false,{...custom,belowZero:'zero'},seats,0))).toEqual([63,25,-28,-60])
  })
  it('小数点切り上げはウマ込みの2位以下に適用し、1位で合計を0にする',()=>{
    const ceiling:RuleSet={...rules,calculation:'ceiling'}
    expect(validRuleSet(ceiling)).toBe(true)
    expect(points(calculateRound([50000,33200,15800,1000],false,ceiling,seats,0))).toEqual([69,14,-24,-59])
    const custom={...ceiling,uma:[30,40,-40,-30]}
    expect(points(calculateRound([48800,35800,14800,600],false,custom,seats,0))).toEqual([68,46,-55,-59])
    const tied=calculateRound([30000,30000,20000,20000],false,ceiling,seats,1)
    expect(tied.map(r=>r.rank)).toEqual([2,1,3,4])
    expect(tied.reduce((sum,r)=>sum+r.units,0)).toBe(0)
    expect(points(calculateRound([45.8,13.2,-13.2,-45.8],true,ceiling,seats,0))).toEqual([45.8,13.2,-13.2,-45.8])
  })
  it('三麻でも切り上げ後に飛び賞を加えて合計0を維持する',()=>{
    const ceiling:RuleSet={...defaultRules(10,3),calculation:'ceiling',bankruptcy:true}
    const rows=calculateRound([55000,51600,-1600],false,ceiling,[0,1,2],0,{method:'ron',payer:2,receivers:[0,1]})
    expect(rows.map(r=>r.basePoints)).toEqual([29,12,-41])
    expect(points(rows)).toEqual([44,27,-71])
    expect(rows.reduce((sum,r)=>sum+r.units,0)).toBe(0)
  })
  it('飛び賞は一人から移し、複数和了・流局では均等に分け、順位を保持する',()=>{
    const raw=[60000,30000,15000,-5000]
    const normal=calculateRound(raw,false,active,seats,0)
    for (const [method,receivers,expected] of [
      ['ron',[0],[30,0,0,-30]],['tsumo',[1],[0,30,0,-30]],['ron',[0,2],[15,0,15,-30]],
      ['ron',[0,1,2],[10,10,10,-30]],['draw',[1,2],[0,15,15,-30]],
    ] as const) {
      const event={method,payer:3,receivers:[...receivers]}
      expect(validBankruptcy(event,active,raw)).toBe(true)
      const rows=calculateRound(raw,false,active,seats,0,event)
      expect(rows.map(r=>r.bonusPoints)).toEqual(expected)
      expect(rows.map(r=>r.rank)).toEqual(normal.map(r=>r.rank))
      expect(rows.reduce((sum,r)=>sum+r.units,0)).toBe(0)
    }
    expect(validBankruptcy({method:'ron',payer:1,receivers:[0]},active,raw)).toBe(false)
    expect(validBankruptcy({method:'ron',payer:3,receivers:[0]},rules,raw)).toBe(false)
    expect(points(calculateRound(raw,false,active,seats,0))).toEqual(points(normal))
  })
  it('既存の同点結果を維持し、プリセット変更後も保存時点の半荘ルールで集計する',()=>{
    const ts='2026-11-30T00:00:00Z'
    const game: Game={id:'old',sessionId:'s',playedAt:ts,scores:[40000,40000,18000,2000]}
    const players=seats.map(i=>({id:String(i),name:'人'+i,color:'#123456',createdAt:ts,isSelf:i===0}))
    const state: State={players,sessions:[{id:'s',name:'会',startedAt:ts,endedAt:null,chips:null,playerIds:players.map(p=>p.id)}],games:[game]}
    const v2=JSON.stringify({schemaVersion:2,backedUpAt:ts,settings:{initialized:true},...state})
    const restored=restore(v2)
    expect(gameResults(restored.games[0])).toEqual(score(game.scores))
    const edited={...restored,
      presets:[{id:'custom',name:'新ルール',rules:defaultRules(20)}],
      sessions:[{...restored.sessions[0],rules:defaultRules(20)}],
      games:[game,{...game,id:'new',roundSettings:{rules,seatOrder:seats,displayOrder:[2,1,0,3],dealer:0}}]}
    const reopened=restore(backup(edited))
    expect(reopened.presets).toEqual(edited.presets)
    expect(gameResults(reopened.games[0])).toEqual(score(game.scores))
    expect(points(gameResults(reopened.games[1]))).toEqual([60,20,-22,-58])
  })
})

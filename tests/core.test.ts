import {describe, it, expect, beforeEach, vi} from 'vitest'
import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import sample from '../sample/mahjong-backup-example.json'
import {score, stats, validScores, parseScore, remainingScore, formatPoints, backup, restore, resultsCsv, statsCsv, gameResults, validRanks, validPoints, sessionPlayers, type Game} from '../src/core'

const fixture = () => restore(JSON.stringify(sample))

describe('素点・得点', () => {
  it.each([['452',45200],['85',8500],['5',500],['0',0],['−52',-5200],['1052',105200],['',null],['+',null],['1.1',null],['a',null],['1e2',null]] as const)('%s → %s', (input, expected) => expect(parseScore(input)).toBe(expected))
  it('入力と再編集', () => {
    expect(remainingScore(['452','321','185',''])).toBe(4200)
    expect(remainingScore(['452','','','0'])).toBeNull()
    expect(remainingScore(['1052','0','0',''])).toBe(-5200)
    expect(remainingScore(['2x','0','0',''])).toBeNull()
    expect(parseScore(String(-5200 / 100))).toBe(-5200)
    expect(validScores([105200,0,0,-5200])).toBe(true)
    for(const scores of [[25000], [25100,25000,25000,25000], [24999,25001,25000,25000], [NaN,0,0,100000]]) expect(validScores(scores)).toBe(false)
  })
  it('通常の順位点・オカ', () => {
    const r = score([45200,32100,18500,4200])
    expect(r.map(x=>x.points)).toEqual([65.2,12.1,-21.5,-55.8])
    expect(r.map(x=>x.uma)).toEqual([30,10,-10,-30])
    expect(r.map(x=>x.oka)).toEqual([20,0,0,0])
  })
  it.each([[35000,35000,18000,12000],[30000,30000,30000,10000],[25000,25000,25000,25000],[31000,23000,23000,23000],[105200,0,0,-5200]])('同点・負の素点でも合計ゼロ (%s)', (...scores) => {
    const results=score(scores)
    expect(results.reduce((n,r)=>n+r.units,0)).toBe(0)
    results.forEach(r=>expect(r.counts.reduce((a,b)=>a+b,0)).toBeCloseTo(1,12))
  })
  it('順位の分配', () => {
    const r=score([35000,35000,18000,12000])[0]
    expect(r).toMatchObject({rank:1.5,counts:[.5,.5,0,0],uma:20,oka:10,points:35})
    expect(score([30000,30000,30000,10000])[0].points).toBeCloseTo(50/3)
    expect(score([25000,25000,25000,25000]).every(r=>r.rank===2.5 && r.points===0)).toBe(true)
    expect(formatPoints(-0.01)).toBe('0.0')
  })
})
describe('集計・出力', () => {
  it('開催中も含めて集計し、編集・削除・期間の選択に追従', () => {
    const s=fixture(), first=stats(s.games)[0]
    expect(first).toMatchObject({points:100.2,avgRank:1.25,avgRaw:40100,avgPoints:50.1,counts:[1.5,.5,0,0],rates:[75,25,0,0]})
    expect(stats(s.games).map(r=>r.points)).toEqual([100.2,47.1,-43.5,-103.8])
    s.games[0].scores=[25000,25000,25000,25000]
    expect(stats(s.games)[0].points).toBe(35)
    expect(stats(s.games.slice(0,1))[0].points).toBe(0)
    expect(stats([])[0].avgRank).toBe(0)
  })
  it('反復しても分配の端数を保持', () => {
    const g={...fixture().games[0],scores:[30000,30000,30000,10000]}
    const r=stats(Array(3000).fill(g))[0]
    expect(r.points).toBe(50000)
    expect(r.counts).toEqual([1000,1000,1000,0])
    expect(r.rates.reduce((a,b)=>a+b,0)).toBeCloseTo(100,10)
  })
  it('バックアップ復元と不正なファイル拒否', () => {
    const s=fixture()
    expect(restore(backup(s))).toEqual(s)
    expect(()=>restore('{}')).toThrow()
    for(const edit of [
      (x:typeof s)=>{x.players[1].id=x.players[0].id},
      (x:typeof s)=>{x.games[0].sessionId='unknown'},
      (x:typeof s)=>{x.sessions[0].chips=[1,0,0,0]},
      (x:typeof s)=>{x.games[0].scores[0]=100}
    ]) {
      const damaged=JSON.parse(backup(s))
      edit(damaged)
      expect(()=>restore(JSON.stringify(damaged))).toThrow()
    }
  })
  it('CSVのBOM・引用・対象期間',()=>{
    const s=fixture()
    s.players[0].name='松,"東"'
    expect(resultsCsv(s)).toContain('"松,""東"""')
    expect(resultsCsv(s,'unknown').trim().split('\r\n')).toHaveLength(1)
    expect(statsCsv(s).charCodeAt(0)).toBe(0xFEFF)
  })
})
describe('端末保存',()=>{
  beforeEach(async()=>{ await Dexie.delete('mahjong-score'); vi.resetModules() })
  it('旧DBの席順と上家取りを使って移行し、移行前JSONも保存する',async()=>{
    const v1 = new Dexie('mahjong-score')
    v1.version(1).stores({players:'id,seat',sessions:'id,startedAt',games:'id,sessionId,sequence',gameResults:'[gameId+playerId],gameId',bonusRecords:'[sessionId+playerId],sessionId',settings:'id'})
    const s=fixture()
    const players = [...s.players].reverse()
    await v1.table('players').bulkAdd(players.map((p,seat)=>({...p,seat})))
    const {playerIds:_ids, chips, ...session}=s.sessions[0]
    await v1.table('sessions').put(session)
    const {mode:_mode,scores,...game}=s.games[1]
    const rankOrder=[1,0,2,3]
    await v1.table('games').put({...game,sequence:0,gameNumber:1,rankOrder})
    await v1.table('gameResults').bulkAdd(players.map((p,i)=>({gameId:game.id,playerId:p.id,rawScore:scores[i]})))
    await v1.table('bonusRecords').bulkAdd(players.map((p,i)=>({sessionId:session.id,playerId:p.id,chipDifference:chips![i]})))
    await v1.table('settings').put({id:'app',schemaVersion:1,revision:6,initialized:true})
    v1.close()
    const a=await import('../src/core')
    const loaded=await a.load()
    expect(loaded.sessions[0].playerIds).toEqual(players.map(p=>p.id))
    expect(loaded.sessions[0].chips).toEqual(chips)
    expect(a.gameResults(loaded.games[0])).toEqual(score(scores,rankOrder))
    const snapshot=await a.migrationBackup()
    expect(JSON.parse(snapshot!).schemaVersion).toBe(1)
    expect(a.restore(snapshot!).games[0]).toEqual(loaded.games[0])
    expect(a.restore(a.backup(loaded))).toEqual(loaded)
  })
  it('直接入力・素点を入れ替えて、参加者ID単位で再読込する',async()=>{
    const a=await import('../src/core')
    await a.load()
    const s=fixture()
    s.players.push({...s.players[0],id:'extra',name:'追加'})
    s.players[4].isSelf=true
    s.sessions[0].playerIds=[s.players[4].id,s.players[1].id,s.players[2].id,s.players[0].id]
    const direct: Game={...s.games[1],mode:'direct',scores:[],ranks:[1,1,3,4],points:[41.2,30.1,-18.5,-48.5]}
    s.games[1]=direct
    await a.save(s)
    const read=await a.load()
    expect(read.games[1]).toMatchObject(direct)
    expect(sessionPlayers(read,read.sessions[0])[0].isSelf).toBe(true)
    expect(stats(read.games)[0]).toMatchObject({points:106.4,avgRaw:45200,rawGames:1,avgRank:1.25})
    expect(resultsCsv(read)).toContain('"追加","","1",')
    expect(statsCsv(read)).toContain('"追加","106.4","2"')
    read.games[1]={...s.games[0],id:direct.id}
    await a.save(read)
    expect((await a.load()).games[1].points).toBeUndefined()
  })
  it('再起動後も開催中の対局会と前日の結果を復元する',async()=>{
    const a=await import('../src/core')
    expect((await a.load()).players).toHaveLength(0)
    const s=fixture()
    s.sessions[0].endedAt=null
    s.sessions[0].chips=null
    s.sessions[0].startedAt='2026-11-22T12:00:00.000Z'
    await a.save(s)
    vi.resetModules()
    const b=await import('../src/core')
    const loaded=await b.load()
    expect(loaded.games.map(g=>g.scores)).toEqual(s.games.map(g=>g.scores))
    expect(loaded.sessions[0].endedAt).toBeNull()
    expect(loaded.players.map(p=>p.id)).toEqual(s.players.map(p=>p.id))
    const corrupt={...loaded,games:[{...loaded.games[0],scores:[0,0,0,0]}]}
    await expect(b.save(corrupt)).rejects.toThrow()
    expect((await b.load()).games).toEqual(loaded.games)
  })
  it('ほかの画面からの古い上書きを拒否',async()=>{
    const a=await import('../src/core')
    await a.load()
    vi.resetModules()
    const b=await import('../src/core')
    const stale=await b.load()
    await a.save(fixture())
    await expect(b.save(stale)).rejects.toThrow('再読み込み')
    expect((await b.load()).games.length).toBe(2)
  })
  it('名前の変更・半荘の削除・チップの再編集・全復元',async()=>{
    const a=await import('../src/core')
    await a.load()
    const s=fixture()
    await a.save(s)
    const saved=a.backup(await a.load())
    s.players[0].name='新しい名前'
    s.games.shift()
    s.sessions[0].chips=[3,-3,0,0]
    await a.save(s)
    const changed=await a.load()
    expect(changed.players[0].name).toBe('新しい名前')
    expect(changed.games).toHaveLength(1)
    expect(changed.sessions[0].chips).toEqual([3,-3,0,0])
    expect(stats(changed.games)[0].points).toBe(35)
    await a.save({players:[],sessions:[],games:[]})
    expect((await a.load()).players).toHaveLength(0)
    await a.save(a.restore(saved))
    expect((await a.load()).games).toHaveLength(2)
  })
})
it('直接入力の順位・小数を検証し、手計算結果を保持する',()=>{
  const g:Game={...fixture().games[0],mode:'direct',points:[0.1,0.2,-0.1,-0.1],scores:[],ranks:[1,2,2,4]}
  expect(validRanks(g.ranks!)).toBe(true)
  expect(validRanks([1,1,2,3])).toBe(false)
  expect(validPoints(g.points!)).toBe(true)
  expect(validPoints([1.11,2,3,4])).toBe(false)
  expect(gameResults(g).map(r=>r.points)).toEqual(g.points)
  expect(gameResults(g)[1].counts).toEqual([0,.5,.5,0])
  const s=fixture()
  s.games=[g]
  expect(restore(backup(s)).games).toEqual([g])
  s.sessions[0].playerIds=['bogus','bogus','bogus','bogus']
  expect(()=>backup(s)).toThrow()
})
it('上家取りの同点トップは選択順位にウマとオカを付ける',()=>{
  const results=score([25000,25000,25000,25000],[2,0,3,1])
  expect(results.map(r=>r.rank)).toEqual([2,4,1,3])
  expect(results.map(r=>r.points)).toEqual([5,-35,45,-15])
  expect(results[2].counts).toEqual([1,0,0,0])
})
it('20–30は2位と3位のウマを変更し、同点は均等配分する',()=>{
  expect(score([40000,30000,20000,10000],undefined,20).map(r=>r.points)).toEqual([60,20,-30,-50])
  expect(score([35000,35000,20000,10000],undefined,20)[0].points).toBe(40)
})

// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import {expect,it,vi} from 'vitest'
import {backup,gameResults,load,remainingScore,restore,save,statsCsv,type Game,type State} from '../src/core'
import {meetings,opponents,periodSummary} from '../src/careerStats'
import {calculateRound,defaultRules,seatIndices,type RuleSet} from '../src/rules'

const date='2026-11-30T10:00:00Z'
const players=['東野','南田','西山','北村'].map((name,i)=>({id:String(i),name,color:'#124563',createdAt:date,isSelf:i===0}))
const ids=players.map(p=>p.id)
const fourGame:Game={id:'four',sessionId:'four-table',playedAt:date,scores:[45200,25000,20000,9800]}
const original:State={players,sessions:[{id:'four-table',name:'四麻の会 A',startedAt:date,endedAt:date,chips:[0,0,0,0],playerIds:ids}],games:[fourGame]}

it('三麻の素点、同点、五捨六入、飛び賞を3人分で計算する',()=>{
  const seats=seatIndices(3)
  const rules:RuleSet={...defaultRules(10,3),returnScore:38000,oka:9,uma:[15,0,-15],bankruptcy:true}
  expect(remainingScore(['452','350',''],rules.start,3)).toBe(24800)
  expect(calculateRound([45200,35000,24800],false,rules,seats,0).map(r=>r.points)).toEqual([31.2,-3,-28.2])
  expect(calculateRound([10,10,-20],true,rules,seats,1).map(r=>r.rank)).toEqual([2,1,3])
  const integer=calculateRound([96500,10100,-1600],false,{...rules,calculation:'integer'},seats,0,{method:'draw',payer:2,receivers:[0,1]})
  expect(integer.map(r=>r.points)).toEqual([98, -13, -85])
  expect(integer.map(r=>r.rank)).toEqual([1,2,3])
})

it('3人と4人を混在させても形式別のラス率・CSV・バックアップが一貫する',()=>{
  const settings={rules:defaultRules(10,3),seatOrder:[0,1,2],displayOrder:[0,1,2],dealer:0}
  const direct:Game={id:'three',sessionId:'three-table',playedAt:date,scores:[],mode:'direct',points:[-15,25,-10],ranks:[3,1,2],roundSettings:settings}
  const state:State={...original,sessions:[...original.sessions,{id:'three-table',name:'三麻の会 B',startedAt:date,endedAt:date,chips:[-1,2,-1],playerIds:ids.slice(0,3),rules:settings.rules}],games:[fourGame,direct]}
  const restored=restore(backup(state))
  expect(restored).toEqual(state)
  const three=meetings(restored,3)
  const four=meetings(restored,4)
  expect(periodSummary(three,'0','',3)).toMatchObject({n:1,points:-15,rates:[0,0,100]})
  expect(periodSummary(four,'0')).toMatchObject({n:1,points:65.2})
  expect(opponents(three,'0').get('1')?.last).toBe(100)
  expect(opponents(three,'0').has('3')).toBe(false)
  expect(statsCsv(restored,3)).toContain('"東野","-15","1"')
  expect(statsCsv(restored,3)).not.toContain('4位回数')
  expect(statsCsv(restored,4)).toContain('"東野","65.2","1"')
  expect(gameResults(restored.games[0])).toEqual(gameResults(fourGame))
})

it('三麻の対局を開始し、素点と直接ポイントとチップを入力し、過去の記録を切り替える', async()=>{
  vi.stubGlobal('scrollTo',()=>{})
  vi.stubGlobal('ResizeObserver',class {observe(){} disconnect(){} unobserve(){}})
  vi.stubGlobal('confirm',()=>true)
  await load()
  await save(original)
  document.body.innerHTML='<div id="root"></div>'
  await import('../src/main')
  const tick=()=>new Promise(resolve=>setTimeout(resolve,10))
  async function click(label:string) {
    const b=await vi.waitFor(()=>{
      const button=Array.from(document.querySelectorAll('button')).find(el=>el.textContent?.trim()===label)
      expect(button, label + ' / ' + document.querySelector('main')?.textContent?.slice(0,450)).toBeTruthy()
      expect(button?.matches(':disabled'), label).toBe(false)
      return button!
    }, {timeout:5000})
    b.click()
    await tick()
  }
  async function fill(input:HTMLInputElement,value:string) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value)
    input.dispatchEvent(new Event('input',{bubbles:true}))
    await tick()
  }
  await click('新規対局会を開始')
  const format=document.querySelector<HTMLSelectElement>('form select')!
  format.value='3'
  format.dispatchEvent(new Event('change',{bubbles:true}))
  await vi.waitFor(()=>expect(document.body.textContent).toContain('3/3人'))
  await click('保存して開始')
  await click('＋　対局結果を登録')
  const inputs=()=>Array.from(document.querySelectorAll<HTMLInputElement>('.scoreRow input'))
  expect(inputs()).toHaveLength(3)
  await fill(inputs()[0],'450')
  await fill(inputs()[1],'300')
  expect(inputs()[2].value).toBe('300')
  await click('対局結果を登録')
  await click('＋　対局結果を登録')
  await click('ポイント直接入力')
  await fill(inputs()[0],'12.4')
  await fill(inputs()[1],'-2.1')
  expect(inputs()[2].value).toBe('-10.3')
  await click('対局結果を登録')
  await click('対局会を終了')
  const chips=Array.from(document.querySelectorAll<HTMLInputElement>('form input'))
  expect(chips).toHaveLength(3)
  await fill(chips[0],'1')
  await fill(chips[1],'2')
  expect(chips[2].value).toBe('-3')
  await click('成績を確認して終了')
  await vi.waitFor(()=>expect(document.body.textContent).toContain('終了済み · 三麻'))
  const state=await load()
  expect(state.games.map(g=>g.mode)).toEqual(['raw','raw','direct'])
  expect(state.sessions.find(s=>s.id!=='four-table')?.chips).toEqual([1,2,-3])
  const archive=Array.from(document.querySelectorAll<HTMLButtonElement>('nav button')).find(b=>b.textContent?.includes('過去の記録'))!
  archive.click()
  await tick()
  expect(document.querySelector('.an-list')?.textContent).not.toContain('四麻の会 A')
  await click('四麻')
  expect(document.querySelector('.an-list')?.textContent).toContain('四麻の会 A')
  expect(document.querySelectorAll('.an-meeting')).toHaveLength(1)
},20000)

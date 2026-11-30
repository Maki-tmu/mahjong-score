import {expect,it} from 'vitest'
import {meetings,periodSummary,opponents,sessionSummary,annualSeries} from '../src/careerStats'
import type {State} from '../src/core'

const when='2026-11-30T15:00:00Z'
const players=['a','b','c','d','e'].map(id=>({id,name:id,color:'#334455',createdAt:when,isSelf:id==='a'}))
const state:State={players,sessions:[
  {id:'nov',name:'11月',startedAt:'2026-11-30T14:59:00Z',endedAt:when,playerIds:['a','b','c','d'],chips:[0,1,-1,0]},
  {id:'dec',name:'12月',startedAt:when,endedAt:null,playerIds:['e','c','a','b'],chips:null},
],games:[
  {id:'r',sessionId:'nov',playedAt:when,scores:[40000,30000,20000,10000]},
  {id:'d',sessionId:'dec',playedAt:when,scores:[],mode:'direct',points:[5,10,-7,-8],ranks:[2,1,3,3]},
]}

it('月境界を日本時間の開始日時で分け、席が変わっても同じ人に集計する',()=>{
  const all=meetings(state)
  expect(periodSummary(all,'a','2026-11')).toMatchObject({n:1,points:60,chips:0})
  expect(periodSummary(all,'a','2026-12-01')).toMatchObject({n:1,points:-7,chips:null,missing:1})
  expect(periodSummary(all,'a','2026')).toMatchObject({n:2,points:53,bestStreak:1,avgRank:2.25,maxPlus:60,maxMinus:-7})
  expect(annualSeries(all,'a','2026').at(-1)?.points).toBe(53)
  expect(sessionSummary(all[1],'a')).toMatchObject({rank:3,chips:null})
})
it('直接入力の同順位を引き分けとして勝率の分母から除く',()=>{
  const rows=opponents(meetings(state),'a')
  expect(rows.get('b')).toMatchObject({wins:1,losses:0,draws:1,n:2,winRate:100})
  expect(rows.get('c')).toMatchObject({wins:1,losses:1,draws:0,winRate:50})
  expect(rows.get('e')).toMatchObject({n:1,wins:0,losses:1,winRate:0})
  expect(opponents(meetings(state).slice(1),'a').get('b')?.winRate).toBeNull()
})

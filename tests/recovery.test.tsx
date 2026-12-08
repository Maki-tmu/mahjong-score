// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import {expect,it,vi} from 'vitest'
import {backup,load,type State} from '../src/core'

it('初回のプレイヤー登録画面で、保存前に件数を確認してバックアップを復元できる',async()=>{
  const date='2026-11-30T10:00:00Z'
  const original:State={
    players:['東野','南田','西山','北村'].map((name,i)=>({id:String(i),name,color:'#123456',createdAt:date,isSelf:i===0})),
    sessions:[{id:'old',name:'以前の対局会',startedAt:date,endedAt:date,chips:[0,0,0,0],playerIds:['0','1','2','3']}],
    games:[{id:'round',sessionId:'old',playedAt:date,scores:[45200,25000,20000,9800]}],
  }
  document.body.innerHTML='<div id="root"></div>'
  vi.stubGlobal('scrollTo',()=>{})
  vi.stubGlobal('ResizeObserver',class {observe(){} disconnect(){} unobserve(){}})
  await import('../src/main')
  const file=new File([], 'mahjong-backup.json', {type:'application/json'})
  Object.defineProperty(file,'text',{value:async()=>backup(original)})
  const input=await vi.waitFor(()=>{
    const picker=document.querySelector('input[type=file]')
    expect(picker).toBeTruthy()
    return picker!
  })
  expect(document.body.textContent).toContain('プレイヤーを登録')
  Object.defineProperty(input,'files',{value:[file]})
  input.dispatchEvent(new Event('change',{bubbles:true}))
  await vi.waitFor(()=>expect(document.querySelector('[role=status]')?.textContent).toContain('対局会 1 件・半荘 1 件'))
  expect((await load()).games).toHaveLength(0)
  const restoreButton=[...document.querySelectorAll('button')].find(b=>b.textContent==='このバックアップを復元')
  restoreButton?.click()
  await vi.waitFor(()=>expect(document.body.textContent).toContain('バックアップを復元しました。'))
  expect((await load()).games[0].scores).toEqual(original.games[0].scores)
})

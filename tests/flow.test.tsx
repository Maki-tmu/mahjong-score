// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { gameResults, load } from '../src/core'

it('初回登録から負の素点の自動入力、保存、簡易共有まで操作できる', async () => {
  document.body.innerHTML='<div id="root"></div>'
  vi.stubGlobal('scrollTo',()=>{})
  vi.stubGlobal('ResizeObserver',class {observe(){} disconnect(){} unobserve(){}})
  await import('../src/main')
  const click=async(text:string, label=false)=>{
    const button=await vi.waitFor(()=>{
      const b=Array.from(document.querySelectorAll('button')).find(x=>label?x.getAttribute('aria-label')===text:x.textContent?.trim()===text)
      expect(b).toBeTruthy()
      expect(b?.disabled).toBe(false)
      return b!
    })
    button.click()
    await new Promise(resolve=>setTimeout(resolve,10))
  }
  function fill(input:HTMLInputElement,value:string){
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value)
    input.dispatchEvent(new Event('input',{bubbles:true}))
  }
  await vi.waitFor(()=>expect(document.querySelector('.member input[placeholder]')).toBeTruthy())
  fill(document.querySelector<HTMLInputElement>('.member input[placeholder]')!,'東野')
  await click('設定を完了')
  await click('新規対局会を開始')
  for(const name of ['南田','西山','北村']){
    const field=Array.from(document.querySelectorAll('label')).find(el=>el.textContent?.includes('新しいメンバーの名前'))!.querySelector('input')!
    fill(field,name)
    await click('メンバーを追加')
  }
  const mode=Array.from(document.querySelectorAll('select')).find(select=>
    Array.from(select.options).some(option=>option.textContent==='小数点切り上げ'))!
  mode.value='ceiling'
  mode.dispatchEvent(new Event('change',{bubbles:true}))
  await click('保存して開始')
  await click('＋　対局結果を登録')
  for(const [i,value] of ['1052','0','0'].entries()){
    fill(document.querySelector<HTMLInputElement>('#p'+i)!,value)
    await new Promise(resolve=>setTimeout(resolve,1))
  }
  await vi.waitFor(()=>expect(document.querySelector<HTMLInputElement>('#p3')!.value).toBe('-52'))
  expect(document.querySelector<HTMLInputElement>('#p3')!.value).toBe('-52')
  await click('対局結果を登録')
  const saved=(await load()).games[0]
  expect(saved.rankOrder).toBeUndefined()
  expect(saved.roundSettings?.rules.calculation).toBe('ceiling')
  expect(gameResults(saved).map(r=>r.points)).toEqual([125,-20,-40,-65])
  await click('＋　対局結果を登録')
  await click('ポイント直接入力')
  for(const [i,value] of ['54.2','12.8','-18.5'].entries()){
    fill(document.querySelector<HTMLInputElement>('#p'+i)!,value)
    await new Promise(resolve=>setTimeout(resolve,1))
  }
  expect(document.querySelector<HTMLInputElement>('#p3')!.value).toBe('-48.5')
  const firstRun=document.querySelector<HTMLSelectElement>('label select')!
  firstRun.value='1'
  firstRun.dispatchEvent(new Event('change',{bubbles:true}))
  await click('南田を上へ',true)
  expect(document.querySelector('[data-entry-seat]')?.getAttribute('data-entry-seat')).toBe('1')
  expect(document.querySelector<HTMLInputElement>('#p1')!.value).toBe('12.8')
  await click('対局結果を登録')
  const direct=(await load()).games[1]
  expect(direct.points).toEqual([54.2,12.8,-18.5,-48.5])
  expect(direct.ranks).toEqual([1,2,3,4])
  expect(direct.roundSettings).toMatchObject({dealer:1,displayOrder:[1,0,2,3]})
  await click('＋　対局結果を登録')
  expect(document.querySelector('[data-entry-seat]')?.getAttribute('data-entry-seat')).toBe('1')
  await click('キャンセル')
  await click('開催中の対局会へ')
  await click('結果共有')
  expect(document.querySelector('.rp-sheet')?.textContent).toContain('全2半荘')
  expect((await load()).games[0].scores).toEqual([105200,0,0,-5200])
  await click('戻る')
  await click('対局会を終了')
  const chips=document.querySelectorAll<HTMLInputElement>('form input')
  async function enterChip(index:number,value:string){
    fill(chips[index],value)
    await new Promise(resolve=>setTimeout(resolve,1))
  }
  await enterChip(3,'0')
  await enterChip(1,'-2')
  await enterChip(2,'5')
  expect(chips[0].value).toBe('-3')
  await enterChip(2,'15')
  expect(chips[0].value).toBe('-13')
  vi.stubGlobal('confirm',()=>true)
  await click('成績を確認して終了')
  expect((await load()).sessions[0].chips).toEqual([-13,-2,15,0])
},20000)


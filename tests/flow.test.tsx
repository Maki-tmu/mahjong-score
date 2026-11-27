// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { load } from '../src/core'

it('初回登録から負の素点の自動入力、保存、簡易共有まで操作できる', async () => {
  document.body.innerHTML='<div id="root"></div>'
  vi.stubGlobal('scrollTo',()=>{})
  vi.stubGlobal('ResizeObserver',class {observe(){} disconnect(){} unobserve(){}})
  await import('../src/main')
  const click=async(text:string)=>{
    const button=await vi.waitFor(()=>{
      const b=Array.from(document.querySelectorAll('button')).find(x=>x.textContent?.trim()===text)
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
  await vi.waitFor(()=>expect(document.querySelectorAll('.member label input')).toHaveLength(4))
  for(const [i,input] of Array.from(document.querySelectorAll<HTMLInputElement>('.member label input')).entries()){
    fill(input,['東野','南田','西山','北村'][i])
    await new Promise(resolve=>setTimeout(resolve,1))
  }
  await click('設定を完了')
  await click('新規対局会を開始')
  await click('保存して開始')
  await click('＋　対局結果を登録')
  for(const [i,value] of ['1052','0','0'].entries()){
    fill(document.querySelector<HTMLInputElement>('#p'+i)!,value)
    await new Promise(resolve=>setTimeout(resolve,1))
  }
  await vi.waitFor(()=>expect(document.querySelector<HTMLInputElement>('#p3')!.value).toBe('-52'))
  expect(document.querySelector<HTMLInputElement>('#p3')!.value).toBe('-52')
  await click('同点の順位を確認')
  expect((await load()).games).toHaveLength(0)
  await click('西山')
  await click('この順位で保存')
  expect((await load()).games[0].rankOrder).toEqual([0,2,1,3])
  await click('結果共有')
  expect(document.querySelector('.rp-sheet')?.textContent).toContain('全1半荘')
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
})


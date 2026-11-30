import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Analysis, Distribution, RoundTable, History, FinalRanking, Share } from '../src/Reports'
import type { Game, Player, Session } from '../src/core'

const when = '2026-11-23T08:00:00.000Z'
const players: Player[] = ['東家','南家','西家','北家'].map((name, i) => ({
  id: String(i), name, createdAt: when, color: '#335577'
}))
const session: Session = { id: 's', name: '秋の対局会', startedAt: when, endedAt: null, chips: null }
const game: Game = { id: 'g', sessionId: 's', playedAt: when, scores: [45200,32100,18500,4200] }
const props = { players, games: [game] }

describe('日本語の成績画面', () => {
  it('同点の4人を同順位にする', () => {
    const html = renderToStaticMarkup(<FinalRanking players={players} games={[{...game,scores:[25000,25000,25000,25000]}]}/>)
    expect(html.match(/<tr><td>1<\/td>/g)).toHaveLength(4)
  })
  it('未登録の平均値をダッシュで表示する', () => {
    const html = renderToStaticMarkup(<Analysis players={players} games={[]}/>)
    expect(html).toContain('まだ半荘の記録がありません。')
    expect(html).toContain('—')
    expect(html).not.toMatch(/NaN|Infinity/)
  })
  it('素点、獲得ポイントと累計を履歴に表示する', () => {
    const html = renderToStaticMarkup(<History players={players} games={[game,{...game,id:'g2'}]}/>)
    expect(html).toContain('45,200')
    expect(html).toContain('+65.2')
    expect(html).toContain('+130.4')
    expect(html.indexOf('第2半荘')).toBeLessThan(html.indexOf('第1半荘'))
  })
  it('共有する成績表には画像操作を含めない', () => {
    const html = renderToStaticMarkup(<Share {...props} session={session} onBack={()=>{}}/>)
    const sheet = html.split('class="rp-sheet"')[1].split('class="rp-actions"')[0]
    expect(sheet).toContain('秋の対局会')
    expect(sheet).toContain('順位獲得回数')
    expect(sheet).not.toContain('<button')
  })
})
it('麻雀ポイント順位を優先しチップ込み成績を別に表示する',()=>{
  const html=renderToStaticMarkup(<Share {...props} session={{...session,endedAt:when,chips:[-20,20,0,0]}} onBack={()=>{}}/>)
  expect(html.indexOf('東家')).toBeLessThan(html.indexOf('南家'))
  expect(html).toContain('+20枚')
  expect(html).toContain('-20枚')
  expect(html).toContain('+52.1')
  expect(html).toContain('+25.2')
})
it('半荘を順に並べて最下段に各人のチップ込み合計を表示する',()=>{
  const games=[game,{...game,id:'g2',scores:game.scores.slice().reverse()}]
  const html=renderToStaticMarkup(<RoundTable players={players} games={games} chips={[2,0,0,-2]}/>)
  expect(html.indexOf('第1戦')).toBeLessThan(html.indexOf('第2戦'))
  const total=html.split('>チップ込み計</th>')[1]
  expect(total.match(/[+-]\d+\.\d/g)).toEqual(['+13.4','-9.4','-9.4','+5.4'])
})
it('4人同点の半荘は各順位0.25回として1位から4位の順で表示する',()=>{
  const games=[{...game,scores:[25000,25000,25000,25000]}]
  const html=renderToStaticMarkup(<Distribution players={players} games={games}/>)
  expect(html).toContain('1位 0.25回、2位 0.25回、3位 0.25回、4位 0.25回')
  expect(html.match(/height:25%/g)).toHaveLength(16)
})

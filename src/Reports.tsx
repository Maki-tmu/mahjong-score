import { useEffect, useMemo, useRef, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toBlob } from 'html-to-image'
import { formatPoints, gameResults, sessionSize, stats, type Game, type Player, type Session } from './core'
import {tableLabel} from './rules'
import './reports.css'

type Results = { players: Player[]; games: Game[] }
const placeColors = ['#c28a23', '#437db1', '#388164', '#b95056']
const date = (s: string) => new Date(s).toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo'})
const count = (n: number) => Number(n.toFixed(2)).toString()
function pts(n: number) {
  const rounded = Number(n.toFixed(1))
  return (rounded > 0 ? '+' : '') + rounded.toFixed(1)
}
function Points({ value }: { value: number }) {
  return <span className={value > 0.00001 ? 'rp-pos' : value < -0.00001 ? 'rp-neg' : ''}>{pts(value)}</span>
}
function Name({ player }: { player: Player }) {
  return <span className="rp-name"><i style={{ backgroundColor: player.color }} />{player.name}</span>
}
function Empty() {
  return <p className="rp-empty">まだ半荘の記録がありません。</p>
}
function ChipCount({value}:{value:number}) {
  return <span className={value>0?'rp-pos':value<0?'rp-neg':''}>{value>0?'+':''}{value}枚</span>
}
export function FinalRanking({players,games,chips,chipPoints=2}:Results & {chips?:number[]|null;chipPoints?:number}) {
  const totals=stats(games,players.length)
  const rows=players.map((player,i)=>({player,points:totals[i].points,chips:chips?.[i]})).sort((a,b)=>b.points-a.points)
  return <section className="rp-card"><h2>対局会の結果</h2>
    <table aria-label="麻雀ポイントによる順位" className="rp-table rp-final"><colgroup><col style={{width:'13%'}}/><col style={{width:'35%'}}/><col style={{width:'30%'}}/><col style={{width:'22%'}}/></colgroup>
    <thead><tr>{['順位','名前','麻雀 pt','チップ'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.map(row=><tr key={row.player.id} className={row.player.isSelf?'self-row':undefined}><td>{games.length?1+rows.findIndex(other=>other.points===row.points):'—'}</td><th scope="row"><Name player={row.player}/>{row.player.isSelf&&<small> 自分</small>}</th><td className="rp-big">{games.length?<Points value={row.points}/>:'—'}</td><td>{row.chips===undefined?'—':<ChipCount value={row.chips}/>}</td></tr>)}</tbody></table>
    {chips&&<div className="bonus-summary"><h3>チップ込み総合（1枚＝{formatPoints(chipPoints)} pt）</h3>{[...rows].sort((a,b)=>(b.points+b.chips!*chipPoints)-(a.points+a.chips!*chipPoints)).map(r=><span key={r.player.id}>{r.player.name} <Points value={r.points+r.chips!*chipPoints}/></span>)}</div>}
  </section>
}
function cumulative(games: Game[], size: number) {
  const units = Array<number>(size).fill(0)
  return [{ n: 0, values: units.slice() }, ...games.map((g, i) => {
    gameResults(g).forEach((s, j) => { units[j] += s.units })
    return { n: i + 1, values: units.map(value => value / 60) }
  })]
}
export function Trend({ players, games }: Results) {
  const data = useMemo(() => cumulative(games,players.length), [games,players.length])
  return <section className="rp-card"><h2>累計ポイント推移</h2>
    {games.length === 0 ? <Empty/> : <><div className="rp-chart"><ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 10, right: 12, bottom: 8, left: 0 }}>
        <CartesianGrid stroke="#e1e6e2" vertical={false}/><XAxis dataKey="n" tick={{fontSize:12}} minTickGap={18} /><YAxis width={48} tick={{fontSize:12}}/>
        <ReferenceLine y={0} stroke="#88948e"/><Tooltip labelFormatter={n => Number(n) ? '第' + n + '半荘' : '開始時'} formatter={v => pts(Number(v))}/>
        {players.map((p,i) => <Line key={p.id} dataKey={'values['+i+']'} name={p.name} type="linear" stroke={p.color} strokeWidth={2.5} dot={games.length < 15} isAnimationActive={false}/>)}
      </LineChart></ResponsiveContainer></div><div className="rp-legend">{players.map(p => <Name key={p.id} player={p}/>)}<small>横軸は半荘番号</small></div></>}
  </section>
}
export function Distribution({players,games}:Results) {
  const [selected,setSelected]=useState<string|null>(null)
  const totals=stats(games,players.length)
  return <section className="rp-card"><h2>順位獲得回数</h2>
    {!games.length ? <Empty/> : <>
      <div className="rp-legend">{placeColors.slice(0,players.length).map((color,rank)=><span className="rp-name" key={color}><i style={{background:color}}/>{rank+1}位</span>)}</div>
      <p className="rp-scale">各プレイヤー　全{games.length}半荘</p>
      <div className="rp-columns">{players.map((p,i)=><div key={p.id} className="rp-column">
        <button type="button" className="rp-stack" aria-pressed={selected===p.id} onClick={()=>setSelected(selected===p.id?null:p.id)} aria-label={p.name+'、'+totals[i].counts.map((n,j)=>(j+1)+'位 '+count(n)+'回').join('、')}>
          {totals[i].counts.map((n,j)=>n>0 && <span className="rp-segment" key={j} style={{height:(100*n/games.length)+'%',background:placeColors[j]}}>
            {n/games.length>=0.13 && <span>{count(n)}回</span>}
          </span>)}
        </button><strong>{p.name}</strong>
      </div>)}</div>

      {players.map((p,i)=>selected===p.id && <p key={p.id} role="status">{p.name}　{totals[i].counts.map((n,j)=>(j+1)+'位 '+count(n)+'回').join(' ／ ')}</p>)}
    </>}
  </section>
}
function Personal({ players, games, index, chips }: Results & {index:number; chips?:number[]|null}) {
  const s = stats(games,players.length)[index]
  const values = [
    ['累計ポイント', games.length ? pts(s.points) : '—'], ['平均順位', games.length ? s.avgRank.toFixed(2) : '—'],
    ['平均素点', s.rawGames ? Math.round(s.avgRaw).toLocaleString('ja-JP')+' 点' : '—'], ['平均獲得 pt', games.length ? pts(s.avgPoints) : '—'],
    ['トップ率', games.length ? s.rates[0].toFixed(1)+'%' : '—'], ['ラス率', games.length ? s.rates[players.length-1].toFixed(1)+'%' : '—'],
    ['対局数', games.length+' 半荘'], ['チップ増減', chips ? (chips[index]>0?'+':'')+chips[index]+' 枚' : '未記録'],
  ]
  return <section className="rp-card"><h2><Name player={players[index]}/>の成績</h2><dl className="rp-metrics">{values.map(([k,v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <table className="rp-table rp-dis-table"><thead><tr><th>順位</th>{placeColors.slice(0,players.length).map((c,i) => <th key={c}>{i+1}位</th>)}</tr></thead>
    <tbody><tr><th>回数</th>{s.counts.map((n,i) => <td key={i}>{games.length ? count(n) : '—'}</td>)}</tr>
    <tr><th>割合</th>{s.rates.map((n,i) => <td key={i}>{games.length ? n.toFixed(1)+'%' : '—'}</td>)}</tr></tbody></table></section>
}
export function Analysis({ players, games, chips }: Results & {chips?:number[]|null}) {
  const [index, setIndex] = useState(0)
  return <><FinalRanking {...{players,games,chips}}/><label className="rp-select">個人成績<select value={index} onChange={e => setIndex(Number(e.target.value))}>{players.map((p,i) => <option key={p.id} value={i}>{p.name}</option>)}</select></label>
    <Personal {...{players,games,index,chips}}/><Distribution {...{players,games}}/><Trend {...{players,games}}/></>
}
export function RoundTable({players,games,chips,chipPoints=2}:Results & {chips?:number[]|null;chipPoints?:number}) {
  const base=stats(games,players.length).map(player=>player.points)
  const converted=chips?.map(n=>n*chipPoints)
  function pointRow(label:string, values:number[], key:string){
    return <tr key={key}><th scope="row">{label}</th>{values.map((value,i)=><td key={players[i].id}><Points value={value}/></td>)}</tr>
  }
  return <section className="rp-card"><h2>半荘別ポイント表</h2>
    {!games.length && !converted ? <Empty/> : <table aria-label="半荘別ポイント表" className="rp-table rp-rounds">
      <thead><tr><th scope="col">半荘</th>{players.map(p=><th scope="col" key={p.id}>{p.name}</th>)}</tr></thead>
      <tbody>{games.map((g,i)=>pointRow('第'+(i+1)+'戦',gameResults(g).map(r=>r.points),g.id))}</tbody>
      <tfoot>{converted && <>{pointRow('半荘計',base,'base')}<tr><th scope="row">チップ</th>{chips!.map((n,i)=><td key={players[i].id}><ChipCount value={n}/></td>)}</tr></>}
        {pointRow(chips?'チップ込み計':'合計',base.map((n,i)=>n+(converted?.[i]??0)),'total')}</tfoot>
    </table>}
  </section>
}
export function History({players,games,onEdit,onDelete}:Results & {onEdit?:(g:Game)=>void;onDelete?:(g:Game)=>void}) {
  const running = cumulative(games,players.length)
  if (!games.length) return <Empty/>
  return <div className="rp-history">{games.map((g,i) => {
    const rows = gameResults(g)
    return <section className="rp-card" key={g.id}><header className="rp-history-title"><h3>第{i+1}半荘　{g.mode==='direct'?'ポイント入力':'素点入力'}</h3><time>{new Date(g.playedAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}</time></header>
      <table className="rp-table"><thead><tr><th>名前</th><th>順位</th><th>素点</th><th>獲得 pt</th><th>累計 pt</th></tr></thead>
      <tbody>{players.map((p,j) => <tr key={p.id}><th scope="row"><Name player={p}/></th><td>{count(g.roundSettings ? rows[j].rank : g.ranks?.[j] ?? rows[j].rank)}</td><td>{g.mode==='direct'?'—':g.scores[j].toLocaleString('ja-JP')}</td>
        <td><Points value={rows[j].points}/></td><td><Points value={running[i+1].values[j]}/></td></tr>)}</tbody></table>
      {(onEdit || onDelete) && <div className="rp-actions">{onEdit && <button onClick={()=>onEdit(g)}>編集</button>}{onDelete && <button onClick={()=>onDelete(g)}>削除</button>}</div>}</section>
  }).reverse()}</div>
}
function Places({players,games}:Results) {
  const totals = stats(games,players.length)
  return <section className="rp-card"><h2>順位獲得回数</h2><table className="rp-table"><thead><tr><th>名前</th>{placeColors.slice(0,players.length).map((c,i)=><th key={c}>{i+1}位</th>)}</tr></thead><tbody>
    {players.map((p,i)=><tr key={p.id}><th><Name player={p}/></th>{totals[i].counts.map((n,j)=><td key={j}>{count(n)}</td>)}</tr>)}</tbody></table></section>
}
export function Share({players,games,session,onBack}:Results & {session:Session;onBack:()=>void}) {
  const [detailed,setDetailed] = useState(false)
  const [busy,setBusy] = useState(false)
  const [file,setFile] = useState<File|null>(null)
  const [url,setUrl] = useState('')
  const [error,setError] = useState('')
  const sheet = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!file) {setUrl('');return}
    const link = URL.createObjectURL(file)
    setUrl(link)
    return () => URL.revokeObjectURL(link)
  },[file])
  async function makeImage() {
    if (!sheet.current || busy) return
    const node = sheet.current
    setBusy(true); setError('')
    try {
      await document.fonts.ready
      const ratio = Math.min(3, Math.sqrt(16000000/(node.offsetWidth*node.scrollHeight)), 16000/node.scrollHeight)
      const blob = await toBlob(node,{backgroundColor:'#fff',pixelRatio:ratio,skipFonts:true,width:node.offsetWidth,height:node.scrollHeight})
      if (!blob || !blob.size) throw Error()
      const stamp = new Date(session.startedAt).toLocaleDateString('sv-SE').replaceAll('-','')
      setFile(new File([blob], 'mahjong-result-'+stamp+'.png', {type:'image/png'}))
    } catch {setError('画像を作成できませんでした。簡易版で再度お試しいただくか、成績表のスクリーンショットを保存してください。')}
    finally {setBusy(false)}
  }
  const supportsShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({files:[file]})
  return <div className="rp-share"><div className="rp-actions"><button onClick={onBack}>戻る</button>
    <button disabled={busy} aria-pressed={!detailed} onClick={()=>{setDetailed(false);setFile(null)}}>簡易版</button><button disabled={busy} aria-pressed={detailed} onClick={()=>{setDetailed(true);setFile(null)}}>詳細版</button></div>
    <div className="rp-sheet" ref={sheet}><header><span>麻雀成績帳</span><h1>{session.name}</h1><p>{date(session.startedAt)}　{tableLabel(sessionSize(session))}　全{games.length}半荘　{session.endedAt?'最終成績':'途中成績'}</p></header>
      <FinalRanking {...{players,games}} chips={session.chips} chipPoints={session.rules?.chipPoints}/>{!detailed&&<Places {...{players,games}}/>}
      {detailed && <><RoundTable {...{players,games}} chips={session.chips} chipPoints={session.rules?.chipPoints}/><Trend {...{players,games}}/><Distribution {...{players,games}}/>{players.map((p,i)=><Personal key={p.id} {...{players,games}} index={i} chips={session.chips}/>)}<h2>全対局の結果</h2><History {...{players,games}}/></>}
    </div><div className="rp-actions"><button disabled={busy} onClick={makeImage}>{busy?'画像を作成中…':'PNG画像を作成'}</button>
    {url && file && <a href={url} download={file.name}>画像を保存</a>}
    {supportsShare && file && <button onClick={async()=>{try {await navigator.share({files:[file]})} catch(e) {if (!(e instanceof Error && e.name==='AbortError')) setError('共有できませんでした。「画像を保存」をお試しください。')}}}>画像を共有</button>}</div>
    {error && <p role="alert">{error}</p>}</div>
}

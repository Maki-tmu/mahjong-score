import { useState } from 'react'
import { validRanks as ranksAreValid, formatPoints, parseScore, remainingScore, score, stats, validScores } from './core'
import type { Player, Game, Session } from './core'
import './forms.css'

export const localDate = (date: Date) => new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 16)
const colors = ['#14745e', '#3868a4', '#ac563f', '#8b5991', '#86672c', '#23677b']
const blankInputs = () => ['', '', '', '']
function newPlayer(index: number, name = ''): Player {
  return {id: crypto.randomUUID(), color: colors[index % colors.length], name, createdAt: new Date().toISOString()}
}
type MemberProps = {players: Player[], onSave: (players: Player[]) => void}
export function Members({players, onSave}: MemberProps) {
  const [rows, setRows] = useState<Player[]>(() => players.length ? players : [newPlayer(0)])
  const [self, setSelf] = useState(() => players.find(p => p.isSelf)?.id ?? rows[0].id)
  const names = rows.map(p => p.name.trim())
  const duplicate = names.some((name, index) => name && names.indexOf(name) !== index)
  const valid = !duplicate && names.every(Boolean)
  function update(id: string, patch: Partial<Player>) {
    setRows(rows.map(p => p.id === id ? {...p, ...patch} : p))
  }
  return <form onSubmit={event => {
    event.preventDefault()
    if (valid) onSave(rows.map((p, i) => ({...p, name: names[i], isSelf: p.id === self})))
  }}>
    <h2>{players.length ? 'プレイヤー設定' : 'プレイヤーを登録'}</h2>
    <p>{players.length?'ご自身の名前の横にある「自分」を選び、変更を保存してください。':'ご自分の名前を登録してください。対戦相手は対局会を作るときにも追加できます。'}</p>
    {rows.map((p, i) => <div className="member" key={p.id}>
      <input aria-label={`プレイヤー${i + 1}の色`} type="color" value={p.color} onChange={e => update(p.id, {color: e.target.value})}/>
      <label>プレイヤー {i + 1}<input required maxLength={32} placeholder="名前を入力" value={p.name} onChange={e => update(p.id, {name: e.target.value})}/></label>
      <label className="selfPick"><input type="radio" name="self" checked={p.id === self} onChange={() => setSelf(p.id)}/>自分</label>
      {i > 0 && !players.some(person => person.id === p.id) && <button type="button" aria-label={`プレイヤー${i + 1}の追加を取り消す`} onClick={() => {
        setRows(rows.filter(person => person.id !== p.id))
        if (p.id === self) setSelf(rows[0].id)
      }}>×</button>}
    </div>)}
    <button type="button" onClick={() => setRows([...rows, newPlayer(rows.length)])}>プレイヤーを追加</button>
    {duplicate && <p role="alert">同じ名前があります。区別できる名前を入力してください。</p>}
    <details><summary>固定ルール</summary><p>四人半荘戦・25,000点持ち・30,000点返し。オカは20。ウマは対局会ごとに10–30または20–30を選択します。同点は該当順位のウマを均等に分け、トップが同点ならオカも分けます。</p></details>
    <button className="primary" disabled={!valid}>{players.length ? '変更を保存' : '設定を完了'}</button>
  </form>
}

type SessionProps = {players: Player[], session?: Session, onSave: (name: string, date: string, ids: string[], players: Player[], uma:10|20) => void, back: () => void}
export function SessionForm({players, session, onSave, back}: SessionProps) {
  const [uma,setUma]=useState<10|20>(session?.uma??10)
  const [date, setDate] = useState(localDate(session ? new Date(session.startedAt) : new Date()))
  const [name, setName] = useState(session?.name ?? '')
  const [people, setPeople] = useState(players)
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  const [selected, select] = useState<string[]>(() => {
    if (session) return session.playerIds ?? players.slice(0, 4).map(p => p.id)
    if (players.length === 4) return players.map(p => p.id)
    return players.filter(p => p.isSelf).map(p => p.id)
  })
  const clean = draft.trim()
  const duplicate = people.some(p => p.name === clean)
  const valid = selected.length === 4 && Boolean(date) && Number.isFinite(Date.parse(date + '+09:00'))
  function toggle(id: string) {
    if (selected.includes(id)) select(selected.filter(x => x !== id))
    else if (selected.length < 4) select([...selected, id])
  }
  function addPlayer() {
    if (!clean || duplicate) return
    const person = newPlayer(people.length, clean)
    setPeople([...people, person])
    if (selected.length < 4) select([...selected, person.id])
    setQuery('')
    setDraft('')
  }
  return <form onSubmit={e => {
    e.preventDefault()
    if (valid) onSave(name.trim() || date.slice(0, 10), new Date(date + '+09:00').toISOString(), selected, people, uma)
  }}>
    <h2>{session ? '対局会を編集' : '対局会を始める'}</h2>
    <label>開催日時（日本時間）<input required type="datetime-local" value={date} onChange={e => setDate(e.target.value)}/></label>
    <label>対局会の名前<input placeholder={date.slice(0, 10)} value={name} onChange={e => setName(e.target.value)}/></label>
    <label>ウマ（オカは20 pt）<select disabled={!!session} value={uma} onChange={e=>setUma(e.target.value==='20'?20:10)}><option value="10">10–30（+30 / +10 / −10 / −30）</option><option value="20">20–30（+30 / +20 / −20 / −30）</option></select></label>
    <h3>参加メンバー（{selected.length}/4人）</h3>
    <p aria-live="polite">{selected.map(id => people.find(p => p.id === id)?.name).join('・') || 'メンバーを選んでください。'}</p>
    {!session && <>
      <label>登録メンバーを検索<input type="search" value={query} onChange={e => setQuery(e.target.value)}/></label>
      <div className="segment" aria-label="登録メンバー">{people.filter(p => p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).map(p =>
        <button type="button" key={p.id} aria-pressed={selected.includes(p.id)} disabled={!selected.includes(p.id) && selected.length >= 4} onClick={() => toggle(p.id)}>{p.name}{p.isSelf && '（自分）'}</button>
      )}</div>
      <label>新しいメンバーの名前<input maxLength={32} value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => {if (e.key === 'Enter') {e.preventDefault(); addPlayer()}}}/></label>
      {clean && duplicate && <p>同じ名前のメンバーが登録されています。</p>}
      <button type="button" disabled={!clean || duplicate} onClick={addPlayer}>メンバーを追加</button>
    </>}
    <button className="primary" disabled={!valid || Boolean(clean)}>{session ? '保存' : '保存して開始'}</button>
    <button type="button" onClick={back}>キャンセル</button>
  </form>
}

type EntryProps = {uma:10|20; players: Player[], games: Game[], game?: Game, onSave: (scores: number[], rankOrder?: number[], points?: number[], ranks?: number[]) => void, back: () => void}
const changeSign = (value: string) => value.startsWith('-') ? value.slice(1) : '-' + value.replace(/^\+/, '')
export function Entry({uma,players, games, game, onSave, back}: EntryProps) {
  const [mode, setMode] = useState<'raw'|'direct'>(game?.mode ?? 'raw')
  const [inputs, setInputs] = useState<string[]>(() => game && game.mode !== 'direct' ? game.scores.map(n => String(n / 100)) : blankInputs())
  const [pointInputs, setPoints] = useState<string[]>(() => game?.points?.map(String) ?? blankInputs())
  const [ranks, setRanks] = useState<string[]>(() => game?.ranks?.map(String) ?? blankInputs())
  const [autoSeat, setAutoSeat] = useState<number|null>(null)
  const remainder = remainingScore(inputs)
  const values = inputs.map((v, i) => i === autoSeat && remainder !== null ? String(remainder / 100) : v)
  function update(i: number, value: string) {
    const editingAuto = i === autoSeat
    const next = (editingAuto ? values : inputs).map((old, j) => i === j ? value : old)
    setInputs(next)
    if (editingAuto) setAutoSeat(null)
    else if (autoSeat === null && value && remainingScore(next) !== null) setAutoSeat(next.indexOf(''))
  }
  const parsed = values.map(parseScore)
  const raw = parsed.map(value => value ?? 0)
  const total = raw.reduce((a, b) => a + b, 0)
  const rawValid = parsed.every(v => v !== null) && validScores(raw)
  const legacyOrder = game?.rankOrder && raw.every((n, i) => n === game.scores[i]) ? game.rankOrder : undefined
  const results = rawValid ? score(raw, legacyOrder, uma) : null
  const gameIndex = game ? games.findIndex(g => g.id === game.id) : games.length
  const previous = stats(games.slice(0, gameIndex))
  const [pointSeat,setPointSeat]=useState<number|null>(null)
  const isPoint=(v:string)=>/^[+-]?(?:\d+(?:\.\d?)?|\.\d)$/.test(v) && Number.isSafeInteger(Math.round(Number(v)*10)*6)
  const others=pointInputs.filter((_,i)=>i!==pointSeat)
  const autoPoint=pointSeat!==null && others.every(isPoint)
    ? -others.reduce((sum,v)=>sum+Math.round(Number(v)*10),0)/10 : null
  const points=pointInputs.map((v,i)=>i===pointSeat && autoPoint!==null ? String(autoPoint) : v)
  const tenths = points.map(v => Math.round(Number(v) * 10))
  const directTotal = tenths.reduce((a, b) => a + b, 0) / 10
  const validPoints = points.every((v, i) => /^[+-]?(?:\d+(?:\.\d?)?|\.\d)$/.test(v) && Number.isSafeInteger(tenths[i] * 6))
  const validRanks = ranksAreValid(ranks.map(Number))
  const direct = mode === 'direct'
  const valid = direct ? validPoints && validRanks : rawValid
  function changePoints(i: number, value: string) {
    if (!/^[+-]?\d*(?:\.\d?)?$/.test(value)) return
    const manual=i===pointSeat
    const next=(manual?points:pointInputs).map((p,j)=>j===i?value:p)
    setPoints(next)
    if(manual)setPointSeat(null)
    else if(pointSeat===null && value && next.includes('') && next.filter(isPoint).length===3)setPointSeat(next.indexOf(''))
  }
  return <form onSubmit={event => {
    event.preventDefault()
    if (!valid) return
    if (!direct) onSave(raw, legacyOrder)
    else if (directTotal === 0 || confirm('ポイント合計は ' + formatPoints(directTotal) + ' pt です。0 pt と異なりますが、この内容で保存しますか？')) onSave([], undefined, points.map(Number), ranks.map(Number))
  }}>
    <h2>第{gameIndex + 1}半荘　対局結果入力</h2>
    <div className="segment" aria-label="入力方式">
      <button type="button" aria-pressed={!direct} onClick={() => setMode('raw')}>素点入力</button>
      <button type="button" aria-pressed={direct} onClick={() => setMode('direct')}>ポイント直接入力</button>
    </div>
    <p>{direct ? '各人の順位と計算済みのポイントを入力します。3人分を入力すると残りは合計0 ptになるよう自動計算します。同点は同じ順位を選びます。例：1位・1位・3位・4位。' : '下2桁の「00」を省略します。45,200点なら「452」です。3人分を入力すると、残り1人を自動計算します。'}</p>
    {players.map((p, i) => <div className="scoreRow" key={p.id}>
      <label htmlFor={'p' + i}><i style={{background: p.color}}/>{p.name}</label>
      <div className="number">
        {direct && <select className="rankPick" aria-label={p.name + 'の順位'} value={ranks[i]} onChange={e => setRanks(ranks.map((v, j) => j === i ? e.target.value : v))}>
          <option value="">順位</option>{[1,2,3,4].map(n => <option key={n} value={n}>{n}位</option>)}
        </select>}
        <button type="button" aria-label={p.name + 'の符号切替'} onClick={() => direct ? changePoints(i, changeSign(points[i])) : update(i, changeSign(values[i]))}>±</button>
        <input id={'p' + i} autoComplete="off" inputMode={direct ? 'decimal' : 'numeric'} enterKeyHint={i === 3 ? 'done' : 'next'} placeholder="0" value={direct ? points[i] : values[i]} onFocus={e => e.target.select()}
          onKeyDown={e => {if (e.key === 'Enter') {e.preventDefault(); if (i < 3) document.getElementById('p' + (i + 1))?.focus(); else e.currentTarget.blur()}}}
          onChange={e => {const value = e.target.value.replace(/^−/, '-'); if (direct) changePoints(i, value); else if (/^-?\d*$/.test(value)) update(i, value)}}/>
        <b>{direct ? 'pt' : '00 点'}</b>
      </div>
      {!direct && <small>{parsed[i] === null ? '未入力' : raw[i].toLocaleString() + ' 点'}{results && ` ／ ${results[i].rank}位　ウマ ${formatPoints(results[i].uma)}　オカ ${formatPoints(results[i].oka)}　獲得 ${formatPoints(results[i].points)}　累計 ${formatPoints(previous[i].points + results[i].points)}`}</small>}
    </div>)}
    {!direct && autoSeat !== null && remainder !== null && <p>{players[autoSeat].name}の素点を自動計算しました。</p>}
    {!direct && <div className="total"><strong>合計 {total.toLocaleString()} 点</strong><span>{total === 100000 ? '合計一致' : Math.abs(100000 - total).toLocaleString() + '点' + (total < 100000 ? '不足' : '超過')}</span></div>}
    {direct && pointSeat!==null && autoPoint!==null && <p>{players[pointSeat].name}のポイントを自動計算しました。</p>}
    {direct && validPoints && <p aria-live="polite">合計 {formatPoints(directTotal)} pt{directTotal !== 0 && '（合計が0 ptと異なります。確認後に保存できます。）'}</p>}
    <button className="primary" disabled={!valid}>{game ? '対局結果を更新' : '対局結果を登録'}</button>
    <button type="button" onClick={back}>キャンセル</button>
  </form>
}
export function Chips({session,players,onSave,back}:{session:Session,players:Player[],onSave:(n:number[])=>void,back:()=>void}){
 const [inputs,setInputs]=useState<string[]>(session.chips?.map(String)??['','','',''])
 const [manual,setManual]=useState(false)
 const blank=inputs.indexOf('')
 const entered=inputs.filter(v=>v!=='')
 const remaining=-entered.reduce((sum,v)=>sum+Number(v),0)
 const auto=!manual && entered.length===3 && entered.every(v=>/^-?\d+$/.test(v)&&Number.isSafeInteger(Number(v))) && Number.isSafeInteger(remaining)
 const values=inputs.map((v,i)=>auto && i===blank ? String(remaining) : v)
 function update(index:number,value:string){
   if(!/^-?\d*$/.test(value))return
   if(auto && index===blank)setManual(true)
   setInputs((auto && index===blank ? values : inputs).map((old,i)=>i===index?value:old))
 }
 const numbers=values.map(Number),sum=numbers.reduce((a,b)=>a+b,0)
 const valid=values.every((v,i)=>/^-?\d+$/.test(v)&&Number.isSafeInteger(numbers[i]))&&sum===0
 return <form onSubmit={e=>{e.preventDefault();if(valid&&confirm(session.endedAt?'チップ記録を更新しますか？':'この成績で対局会を終了しますか？'))onSave(numbers)}}><h2>ゲーム内チップ</h2><p>赤ドラ・一発・裏ドラにつき各1枚。開始時からの増減を入力してください。増減なしは「0」です。3人分を入力すると、残り1人の枚数を自動計算します。</p>{players.map((p,i)=><label key={p.id}>{p.name}<div className="number"><button type="button" aria-label={p.name+'の符号切替'} onClick={()=>update(i,values[i].startsWith('-')?values[i].slice(1):'-'+values[i])}>±</button><input inputMode="numeric" value={values[i]} onFocus={e=>e.target.select()} onChange={e=>update(i,e.target.value)}/> 枚</div></label>)}{auto&&<small>{players[blank].name}の枚数を自動計算しました。</small>}<p>合計 {Number.isFinite(sum)?sum:'—'} 枚（4人で0枚）</p><button disabled={!valid} className="primary">{session.endedAt?'チップを更新':'成績を確認して終了'}</button><button type="button" onClick={back}>戻る</button></form>
}


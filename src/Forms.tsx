import { useRef, useState } from 'react'
import { formatPoints, parseScore, remainingScore, stats, validScores, sessionSize } from './core'
import type { Player, Game, Session, RoundSettings } from './core'
import {builtInPresets, calculateRound, defaultRules, seatIndices, tableLabel, tableSizes, validBankruptcy, validRuleSet, type Bankruptcy, type Preset, type RuleSet, type TableSize} from './rules'
import {RuleFields} from './RuleSettings'
import './forms.css'

export const localDate = (date: Date) => new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 16)
const colors = ['#14745e', '#3868a4', '#ac563f', '#8b5991', '#86672c', '#23677b']
const blankInputs = (size: number) => Array<string>(size).fill('')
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
    <button className="primary" disabled={!valid}>{players.length ? '変更を保存' : '設定を完了'}</button>
  </form>
}

type SessionProps = {players: Player[], session?: Session, initialSize?: TableSize, presets: Preset[], onSave: (name: string, date: string, ids: string[], players: Player[], rules: RuleSet) => void, back: () => void}
export function SessionForm({players, session, initialSize=4, presets, onSave, back}: SessionProps) {
  const [size,setSize]=useState<TableSize>(session ? sessionSize(session) : initialSize)
  const [rules,setRules]=useState(() => session?.rules ?? defaultRules(session?.uma,size))
  const [preset,setPreset]=useState(session ? '' : size===3?'three-player':'10-30')
  const sources=[...builtInPresets,...presets].filter(p=>p.rules.uma.length===size)
  const [date, setDate] = useState(localDate(session ? new Date(session.startedAt) : new Date()))
  const [name, setName] = useState(session?.name ?? '')
  const [people, setPeople] = useState(players)
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  const [selected, select] = useState<string[]>(() => {
    if (session) return session.playerIds ?? players.slice(0, 4).map(p => p.id)
    if (players.length === size) return players.map(p => p.id)
    return players.filter(p => p.isSelf).map(p => p.id)
  })
  const clean = draft.trim()
  const duplicate = people.some(p => p.name === clean)
  const valid = validRuleSet(rules,size) && selected.length === size && Boolean(date) && Number.isFinite(Date.parse(date + '+09:00'))
  function toggle(id: string) {
    if (selected.includes(id)) select(selected.filter(x => x !== id))
    else if (selected.length < size) select([...selected, id])
  }
  function addPlayer() {
    if (!clean || duplicate) return
    const person = newPlayer(people.length, clean)
    setPeople([...people, person])
    if (selected.length < size) select([...selected, person.id])
    setQuery('')
    setDraft('')
  }
  return <form onSubmit={e => {
    e.preventDefault()
    if (valid) onSave(name.trim() || date.slice(0, 10), new Date(date + '+09:00').toISOString(), selected, people, rules)
  }}>
    <h2>{session ? '対局会を編集' : '対局会を始める'}</h2>
    {session ? <p>対局形式　{tableLabel(size)}</p> : <label>対局形式<select value={size} onChange={e=>{
      const next=e.target.value==='3'?3:4
      setSize(next)
      setRules(defaultRules(10,next))
      setPreset(next===3?'three-player':'10-30')
      select(ids=>{
        const own=people.find(p=>p.isSelf)?.id
        const kept=ids.slice(0,next)
        if (own && ids.includes(own) && !kept.includes(own)) kept[next-1]=own
        return kept
      })
    }}>{tableSizes.map(n=><option key={n} value={n}>{tableLabel(n)}</option>)}</select></label>}
    <label>開催日時（日本時間）<input required type="datetime-local" value={date} onChange={e => setDate(e.target.value)}/></label>
    <label>対局会の名前<input placeholder={date.slice(0, 10)} value={name} onChange={e => setName(e.target.value)}/></label>
    {!session?.endedAt&&<><label>ルールプリセット<select value={preset} onChange={e=>{
      setPreset(e.target.value)
      const option=sources.find(p=>p.id===e.target.value)
      if(option) setRules(option.rules)
    }}><option value="">カスタム</option>{sources.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <details open={size===3&&!session}><summary>対局会のルールを調整</summary>
      {session&&<p>半荘の記録済みポイントは保存時のルールで集計します。</p>}
      <RuleFields rules={rules} onChange={r=>{setPreset('');setRules(r)}}/>
    </details></>}
    <h3>参加メンバー（{selected.length}/{size}人）</h3>
    <p aria-live="polite">{selected.map(id => people.find(p => p.id === id)?.name).join('・') || 'メンバーを選んでください。'}</p>
    {!session && <>
      <label>登録メンバーを検索<input type="search" value={query} onChange={e => setQuery(e.target.value)}/></label>
      <div className="segment" aria-label="登録メンバー">{people.filter(p => p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).map(p =>
        <button type="button" key={p.id} aria-pressed={selected.includes(p.id)} disabled={!selected.includes(p.id) && selected.length >= size} onClick={() => toggle(p.id)}>{p.name}{p.isSelf && '（自分）'}</button>
      )}</div>
      <label>新しいメンバーの名前<input maxLength={32} value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => {if (e.key === 'Enter') {e.preventDefault(); addPlayer()}}}/></label>
      {clean && duplicate && <p>同じ名前のメンバーが登録されています。</p>}
      <button type="button" disabled={!clean || duplicate} onClick={addPlayer}>メンバーを追加</button>
    </>}
    <button className="primary" disabled={!valid || Boolean(clean)}>{session ? '保存' : '保存して開始'}</button>
    <button type="button" onClick={back}>キャンセル</button>
  </form>
}

type EntryProps = {
  rules: RuleSet
  players: Player[]
  games: Game[]
  game?: Game
  onSave: (result: Pick<Game,'mode'|'scores'|'points'|'ranks'|'roundSettings'|'rankOrder'>) => void
  back: () => void
}
const changeSign = (value: string) => value.startsWith('-') ? value.slice(1) : '-' + value.replace(/^\+/, '')
const pointValid = (v:string) => /^[+-]?(?:\d+(?:\.\d?)?|\.\d)$/.test(v) &&
  Number.isSafeInteger(Math.round(Number(v)*10)) && Math.abs(Number(v)) < Number.MAX_SAFE_INTEGER / 240

export function Entry({rules: current, players, games, game, onSave, back}: EntryProps) {
  const size = players.length
  const seats = seatIndices(size)
  const saved = game?.roundSettings
  const rules = saved?.rules ?? (game ? defaultRules(game.uma) : current)
  const last = games.at(-1)?.roundSettings
  const [mode, setMode] = useState<'raw'|'direct'>(game?.mode ?? 'raw')
  const [inputs, setInputs] = useState(() => game && game.mode !== 'direct' ? game.scores.map(n => String(n/100)) : blankInputs(size))
  const [pointInputs, setPoints] = useState(() => game?.points?.map(String) ?? blankInputs(size))
  const [displayOrder, setDisplayOrder] = useState(() => saved?.displayOrder ?? last?.displayOrder ?? seats)
  const [seatOrder, setSeatOrder] = useState(() => saved?.seatOrder ?? last?.seatOrder ?? seats)
  const [dealer, setDealer] = useState(() => saved?.dealer ?? seatOrder[0])
  const [method, setMethod] = useState<Bankruptcy['method']|''>(saved?.bankruptcy?.method ?? '')
  const [payer, setPayer] = useState(saved?.bankruptcy?.payer ?? -1)
  const [receivers, setReceivers] = useState(saved?.bankruptcy?.receivers ?? [])
  const drag = useRef<number|null>(null)
  const [target,setTarget] = useState<number|null>(null)
  const direct = mode === 'direct'
  const rawAuto = inputs.indexOf('')
  const remainder = remainingScore(inputs,rules.start,size)
  const values = inputs.map((v,i)=>i===rawAuto && remainder!==null ? String(remainder/100) : v)
  const parsed = values.map(parseScore)
  const raw = parsed.map(value=>value??0)
  const total = raw.reduce((a,b)=>a+b,0)
  const rawValid = parsed.every(v=>v!==null) && validScores(raw,rules.start,size)
  const pointAuto = pointInputs.indexOf('')
  const entered = pointInputs.filter(v=>v!=='')
  const autoPoint = entered.length===size-1 && entered.every(pointValid) ?
    -entered.reduce((a,v)=>a+Math.round(Number(v)*10),0)/10 : null
  const points = pointInputs.map((v,i)=>i===pointAuto && autoPoint!==null?String(autoPoint):v)
  const directTotal = points.reduce((a,v)=>a+Math.round(Number(v)*10),0)
  const directValid = points.every(pointValid) && directTotal===0
  const payers = seats.filter(i=>direct || (parsed[i]!==null && raw[i]<0))
  const askedForBonus = rules.bankruptcy && !!method
  const bankruptcy = method ? {payer,receivers,method} : undefined
  const bonusValid = !askedForBonus || !!bankruptcy && validBankruptcy(bankruptcy,rules,direct?null:raw)
  const roundSettings:RoundSettings={rules,seatOrder,dealer,displayOrder,...(askedForBonus && bonusValid?{bankruptcy}:{})}
  const results = (direct?directValid:rawValid) && bonusValid ?
    calculateRound(direct?points.map(Number):raw,direct,rules,seatOrder,dealer,roundSettings.bankruptcy) : null
  const gameIndex = game ? games.findIndex(g=>g.id===game.id) : games.length
  const previous = stats(games.slice(0, gameIndex),size)

  function move(from: number, to: number) {
    setDisplayOrder(order=>{
      const next=order.filter(i=>i!==from)
      next.splice(order.indexOf(to),0,from)
      return next
    })
  }
  function dragSeat(x:number,y:number) {
    const hit=document.elementFromPoint?.(x,y)?.closest<HTMLElement>('[data-entry-seat]')
    return hit ? Number(hit.dataset.entrySeat) : null
  }

  return <form onSubmit={event=>{
    event.preventDefault()
    if (!results) return
    if (direct) onSave({mode,scores:[],points:points.map(Number),ranks:results.map(r=>r.rank),rankOrder:undefined,roundSettings})
    else onSave({mode,scores:raw,points:undefined,ranks:undefined,rankOrder:undefined,roundSettings})
  }}>
    <h2>第{gameIndex+1}半荘　対局結果入力</h2>
    <div className="segment" aria-label="入力方式">
      <button type="button" aria-pressed={!direct} onClick={()=>setMode('raw')}>素点入力</button>
      <button type="button" aria-pressed={direct} onClick={()=>setMode('direct')}>ポイント直接入力</button>
    </div>
    <label>起家<select value={dealer} onChange={e=>setDealer(Number(e.target.value))}>
      {seatOrder.map(i=><option key={i} value={i}>{players[i].name}</option>)}
    </select></label>
    <details><summary>実際の座席順（反時計回り）</summary><p>同点時は起家からこの順に優先します。</p>
      {seatOrder.map((seat,index)=><label key={index}>席 {index+1}
        <select value={seat} onChange={e=>{
          const next=Number(e.target.value)
          setSeatOrder(order=>order.map((v,i)=>i===index?next:v===next?seat:v))
        }}>{players.map((p,i)=><option key={p.id} value={i}>{p.name}</option>)}</select>
      </label>)}
    </details>
    <p>{direct?(size-1)+'人分を入力すると残りは合計0 ptになるよう補完します。順位は飛び賞を加える前に決まります。':'下2桁の「00」を省略します。45,200点なら「452」です。'+(size-1)+'人分を入力すると残りを補完します。'}</p>
    <button type="button" onClick={()=>{
      const self=players.findIndex(p=>p.isSelf)
      const pivot=seatOrder.indexOf(self)
      setDisplayOrder(pivot<0?seatOrder:[...seatOrder.slice(pivot),...seatOrder.slice(0,pivot)])
    }}>自分から反時計回りに表示</button>
    {displayOrder.map((i,index)=>{
      const player=players[i]
      const result=results?.[i]
      const wholePoints=!direct&&rules.calculation==='ceiling'&&Number.isInteger(result?.points)
      return <div className={'scoreRow'+(target===i?' drop-target':'')} key={player.id} data-entry-seat={i}>
        <div className="score-row-title">
          <label htmlFor={'p'+i}><i style={{background:player.color}}/>{player.name}</label>
          <div className="reorder">
            <button type="button" className="drag-handle" aria-label={player.name+'をドラッグで並べ替え'}
              onPointerDown={e=>{if(e.button!==0)return;drag.current=i;e.currentTarget.setPointerCapture?.(e.pointerId);setTarget(i)}}
              onPointerMove={e=>{if(drag.current===i)setTarget(dragSeat(e.clientX,e.clientY))}}
              onPointerUp={e=>{const drop=dragSeat(e.clientX,e.clientY);if(drag.current===i&&drop!==null&&drop!==i)move(i,drop);drag.current=null;setTarget(null)}}
              onPointerCancel={()=>{drag.current=null;setTarget(null)}}>☰</button>
            <button type="button" aria-label={player.name+'を上へ'} disabled={index===0} onClick={()=>move(i,displayOrder[index-1])}>↑</button>
            <button type="button" aria-label={player.name+'を下へ'} disabled={index===size-1} onClick={()=>move(i,displayOrder[index+1])}>↓</button>
          </div>
        </div>
        <div className="number">
          <button type="button" aria-label={player.name+'の符号切替'} onClick={()=>{
            if(direct)setPoints(points.map((v,j)=>j===i?changeSign(v):pointInputs[j]))
            else setInputs(values.map((v,j)=>j===i?changeSign(v):inputs[j]))
          }}>±</button>
          <input id={'p'+i} autoComplete="off" inputMode={direct?'decimal':'numeric'} enterKeyHint={index===size-1?'done':'next'}
            placeholder="0" value={direct?points[i]:values[i]} onFocus={e=>e.currentTarget.select()}
            onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(index<size-1)document.getElementById('p'+displayOrder[index+1])?.focus();else e.currentTarget.blur()}}}
            onChange={e=>{
              const value=e.target.value.replace(/^−/,'-')
              if(direct && /^[+-]?\d*(?:\.\d?)?$/.test(value))setPoints(pointInputs.map((v,j)=>j===i?value:v))
              if(!direct && /^-?\d*$/.test(value))setInputs(inputs.map((v,j)=>j===i?value:v))
            }}/>
          <b>{direct?'pt':'00 点'}</b>
        </div>
        <small>{!direct&&(parsed[i]===null?'未入力':raw[i].toLocaleString()+' 点')}
          {result&&` ／ ${result.rank}位　獲得 ${wholePoints?result.points:formatPoints(result.points)} pt${result.bonusPoints?'（飛び賞 '+formatPoints(result.bonusPoints)+' pt）':''}　累計 ${formatPoints(previous[i].points+result.points)} pt`}</small>
      </div>
    })}
    {!direct&&remainder!==null&&<p>{players[rawAuto].name}の素点を自動計算しました。</p>}
    {direct&&autoPoint!==null&&<p>{players[pointAuto].name}のポイントを自動計算しました。</p>}
    <div className="total"><strong>合計 {direct?formatPoints(directTotal/10)+' pt':total.toLocaleString()+' 点'}</strong>
      <span>{direct?(directTotal===0?'合計一致':'合計を0 ptにしてください'):(total===rules.start*size?'合計一致':(rules.start*size).toLocaleString()+'点が必要です')}</span></div>
    {rules.bankruptcy&&<div className="bankruptcy-entry">
      <label>飛び賞<select value={method} onChange={e=>{setMethod(e.target.value as typeof method);setReceivers([])}}>
        <option value="">なし</option><option value="ron">ロン（ダブロン・トリロン含む）</option><option value="tsumo">ツモ</option><option value="draw">流局</option>
      </select></label>
      {method&&<>
        <label>箱下になった人<select value={payer} onChange={e=>{const next=Number(e.target.value);setPayer(next);setReceivers(receivers.filter(i=>i!==next))}}>
          <option value="-1">選択</option>{payers.map(i=><option key={i} value={i}>{players[i].name}</option>)}
        </select></label>
        <p>{direct?'箱下になった人を指定してください。':'箱下になった人から選択してください。'}</p>
        <div role="group" aria-label={method==='draw'?'テンパイ者':'和了者'}>
          <p>{method==='draw'?'テンパイ者':'和了者'}</p>
          {seats.filter(i=>i!==payer).map(i=><label className="check-label" key={i}>
            <input type="checkbox" checked={receivers.includes(i)} onChange={e=>setReceivers(e.target.checked?(method==='tsumo'?[i]:[...receivers,i]):receivers.filter(n=>n!==i))}/>{players[i].name}
          </label>)}
        </div>
        {!bonusValid&&<p>箱下になった人と受取人を指定してください。</p>}
      </>}
    </div>}
    <button className="primary" disabled={!results}>{game?'対局結果を更新':'対局結果を登録'}</button>
    <button type="button" onClick={back}>キャンセル</button>
  </form>
}
export function Chips({session,players,onSave,back}:{session:Session,players:Player[],onSave:(n:number[])=>void,back:()=>void}){
 const size=players.length
 const [inputs,setInputs]=useState<string[]>(session.chips?.map(String)??blankInputs(size))
 const [manual,setManual]=useState(false)
 const blank=inputs.indexOf('')
 const entered=inputs.filter(v=>v!=='')
 const remaining=-entered.reduce((sum,v)=>sum+Number(v),0)
 const auto=!manual && entered.length===size-1 && entered.every(v=>/^-?\d+$/.test(v)&&Number.isSafeInteger(Number(v))) && Number.isSafeInteger(remaining)
 const values=inputs.map((v,i)=>auto && i===blank ? String(remaining) : v)
 function update(index:number,value:string){
   if(!/^-?\d*$/.test(value))return
   if(auto && index===blank)setManual(true)
   setInputs((auto && index===blank ? values : inputs).map((old,i)=>i===index?value:old))
 }
 const numbers=values.map(Number),sum=numbers.reduce((a,b)=>a+b,0)
 const valid=values.every((v,i)=>/^-?\d+$/.test(v)&&Number.isSafeInteger(numbers[i]))&&sum===0
 return <form onSubmit={e=>{e.preventDefault();if(valid&&confirm(session.endedAt?'チップ記録を更新しますか？':'この成績で対局会を終了しますか？'))onSave(numbers)}}><h2>ゲーム内チップ</h2><p>赤ドラ・一発・裏ドラにつき各1枚。開始時からの増減を入力してください。増減なしは「0」です。{size-1}人分を入力すると、残り1人の枚数を自動計算します。</p>{players.map((p,i)=><label key={p.id}>{p.name}<div className="number"><button type="button" aria-label={p.name+'の符号切替'} onClick={()=>update(i,values[i].startsWith('-')?values[i].slice(1):'-'+values[i])}>±</button><input inputMode="numeric" value={values[i]} onFocus={e=>e.target.select()} onChange={e=>update(i,e.target.value)}/> 枚</div></label>)}{auto&&<small>{players[blank].name}の枚数を自動計算しました。</small>}<p>合計 {Number.isFinite(sum)?sum:'—'} 枚（{size}人で0枚）</p><button disabled={!valid} className="primary">{session.endedAt?'チップを更新':'成績を確認して終了'}</button><button type="button" onClick={back}>戻る</button></form>
}



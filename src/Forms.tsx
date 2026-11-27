import { useState } from 'react'
import { formatPoints, parseScore, remainingScore, score, stats, validScores } from './core'
import type { Player, Game, Session } from './core'

export const localDate = (d:Date) => new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)
const colors=['#14745e','#3868a4','#ac563f','#8b5991']
export function Members({players,onSave}:{players:Player[],onSave:(p:Player[])=>void}) {
  const [rows,set]=useState<Player[]>(()=>players.length?players:colors.map(color=>({id:crypto.randomUUID(),color,name:'',createdAt:new Date().toISOString()})))
  const names=rows.map(p=>p.name.trim())
  const duplicate=names.some((n,i)=>n && names.indexOf(n)!==i)
  return <form onSubmit={e=>{e.preventDefault();onSave(rows.map((p,i)=>({...p,name:names[i]})))}}>
    <h2>{players.length?'プレイヤー設定':'4人のプレイヤーを登録'}</h2><p>名前と識別色を設定してください。あとから変更できます。</p>
    {rows.map((p,i)=><div className="member" key={p.id}><input aria-label={`席${i+1}の色`} type="color" value={p.color} onChange={e=>set(rows.map((a,j)=>j===i?{...a,color:e.target.value}:a))}/><label>プレイヤー {i+1}<input required maxLength={32} placeholder="名前を入力" value={p.name} onChange={e=>set(rows.map((a,j)=>j===i?{...a,name:e.target.value}:a))}/></label></div>)}
    {duplicate&&<p role="alert">同じ名前があります。区別できる名前を入力してください。</p>}
    <details><summary>固定ルール</summary><p>四人半荘戦・25,000点持ち・30,000点返し。オカは20、ウマは +30 / +10 / −10 / −30。同点は上家取りです。登録前に上位になる人を選びます。</p></details>
    <button className="primary" disabled={duplicate||names.includes('')}>{players.length?'変更を保存':'設定を完了'}</button></form>
}
export function SessionForm({session,onSave,back}:{session?:Session,onSave:(name:string,date:string)=>void,back:()=>void}){
  const [date,setDate]=useState(localDate(session?new Date(session.startedAt):new Date()))
  const [name,setName]=useState(session?.name??'')
  return <form onSubmit={e=>{e.preventDefault();onSave(name.trim()||date.slice(0,10),new Date(date).toISOString())}}><h2>{session?'対局会を編集':'対局会を始める'}</h2><label>開催日時<input required type="datetime-local" value={date} onChange={e=>setDate(e.target.value)}/></label><label>対局会の名前<input placeholder={date.slice(0,10)} value={name} onChange={e=>setName(e.target.value)}/></label><button className="primary">保存{session?'':'して開始'}</button><button type="button" onClick={back}>キャンセル</button></form>
}
export function Entry({players,games,game,onSave,back}:{players:Player[],games:Game[],game?:Game,onSave:(scores:number[],rankOrder?:number[])=>void,back:()=>void}){
 const [inputs,setInputs]=useState<string[]>(game?game.scores.map(n=>String(n/100)):['','','',''])
 const [autoSeat,setAutoSeat]=useState<number|null>(null)
 const remainder=remainingScore(inputs)
 const values=inputs.map((v,i)=>i===autoSeat && remainder!==null ? String(remainder/100) : v)
 function update(i:number,v:string){
   const editingAuto=i===autoSeat
   const next=(editingAuto?values:inputs).map((old,j)=>i===j?v:old)
   setInputs(next)
   if(editingAuto)setAutoSeat(null)
   else if(autoSeat===null && !game && v!=='' && remainingScore(next)!==null)setAutoSeat(next.indexOf(''))
 }
 const raw=values.map(parseScore), sum=raw.reduce<number>((n,v)=>n+(v??0),0)
 const ok=raw.every((n):n is number=>n!==null)&&validScores(raw)
 const [checking,setChecking]=useState(false)
 const hasTies=ok && new Set(raw).size<4
 const results=ok&&!hasTies?score(raw as number[]):null
 const previous=stats(game?games.slice(0,games.findIndex(g=>g.id===game.id)):games)

 if(checking)return <TieOrder players={players} scores={raw as number[]} back={()=>setChecking(false)} save={order=>onSave(raw as number[],order)}/>
 return <form onSubmit={e=>{e.preventDefault();if(ok){if(hasTies)setChecking(true);else onSave(raw as number[])}}}><h2>第{game?games.findIndex(g=>g.id===game.id)+1:games.length+1}半荘　素点入力</h2><p>下2桁の「00」を省略します。45,200点なら「452」です。3人分を入力すると、残りの1人は自動で計算されます。</p>
 {players.map((p,i)=><div className="scoreRow" key={p.id}><label htmlFor={'p'+i}><i style={{background:p.color}}/>{p.name}</label><div className="number"><button type="button" aria-label={p.name+'の符号切替'} onClick={()=>update(i,values[i].startsWith('-')?values[i].slice(1):'-'+values[i])}>±</button><input id={'p'+i} autoComplete="off" inputMode="numeric" enterKeyHint={i===3?'done':'next'} placeholder="0" value={values[i]} onFocus={e=>e.target.select()} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(i<3)document.getElementById('p'+(i+1))?.focus();else e.currentTarget.blur()}}} onChange={e=>{if(/^-?\d*$/.test(e.target.value))update(i,e.target.value)}}/><b>00 点</b></div><small>{raw[i]===null?'未入力':raw[i]?.toLocaleString()+' 点'}{results&&` ／ ${results[i].rank}位　ウマ ${formatPoints(results[i].uma)}　オカ ${formatPoints(results[i].oka)}　獲得 ${formatPoints(results[i].points)}　累計 ${formatPoints(previous[i].points+results[i].points)}`}</small></div>)}
 {autoSeat!==null&&remainder!==null&&<p>{players[autoSeat].name}の素点を自動計算しました。</p>}<div className="total"><strong>合計 {sum.toLocaleString()} 点</strong><span>{sum===100000?'合計一致':Math.abs(100000-sum).toLocaleString()+'点'+(sum<100000?'不足':'超過')}</span></div><button className="primary" disabled={!ok}>{hasTies?'同点の順位を確認':game?'対局結果を更新':'対局結果を登録'}</button><button type="button" onClick={back}>キャンセル</button></form>
}
function TieOrder({players,scores,back,save}:{players:Player[],scores:number[],back:()=>void,save:(order:number[])=>void}){
 const groups=[...new Set(scores)].sort((a,b)=>b-a).map(value=>scores.flatMap((v,i)=>v===value?[i]:[]))
 const [chosen,setChosen]=useState<number[]>([])
 const ordered:number[]=[]
 for(const group of groups){
   ordered.push(...chosen.filter(i=>group.includes(i)))
   const remaining=group.filter(i=>!chosen.includes(i))
   if(remaining.length>1)return <section><h2>同点の順位を確認</h2><p>{scores[group[0]].toLocaleString()}点で並んでいます。上家取りで<strong>{ordered.length+1}位</strong>になる人を選んでください。</p>
     <div className="actions">{remaining.map(i=><button type="button" key={players[i].id} onClick={()=>setChosen([...chosen,i])}>{players[i].name}</button>)}</div>
     <button onClick={chosen.length?()=>setChosen(chosen.slice(0,-1)):back}>戻る</button></section>
   ordered.push(...remaining)
 }
 const results=score(scores,ordered)
 return <section><h2>順位の最終確認</h2><table className="rp-table"><thead><tr><th>順位</th><th>名前</th><th>素点</th><th>獲得 pt</th></tr></thead><tbody>
   {ordered.map((i,rank)=><tr key={players[i].id}><td>{rank+1}位</td><th>{players[i].name}</th><td>{scores[i].toLocaleString()}</td><td>{formatPoints(results[i].points)}</td></tr>)}</tbody></table>
   <button className="primary" onClick={()=>save(ordered)}>この順位で保存</button><button onClick={()=>setChosen(chosen.slice(0,-1))}>順位を選び直す</button><button onClick={back}>素点に戻る</button></section>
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

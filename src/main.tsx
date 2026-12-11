import { useEffect, useRef, useState } from 'react'
import {createRoot} from 'react-dom/client'
import {load,save,backup,migrationBackup,restore,resultsCsv,statsCsv,sessionSize} from './core'
import type {State,Game,Session} from './core'
import {calculationLabels,defaultRules,tableLabel,type TableSize} from './rules'
import {PresetSettings} from './RuleSettings'
import {RoundTable,FinalRanking,Distribution,Trend,History,Share} from './Reports'
import {Members,SessionForm,Entry,Chips,localDate} from './Forms'
import {Dashboard,Archive,LongAnalysis,TableFilter} from './Analytics'
import './app.css'

const tabs=['ホーム','対局会','過去の記録','成績分析','設定']
const icons=['⌂','▤','▥','▦','⚙']
const empty:State={players:[],sessions:[],games:[]}
function download(data:string,file:string){
 const url=URL.createObjectURL(new Blob([data],{type:file.endsWith('.csv')?'text/csv;charset=utf-8':'application/json'}))
 const link=document.createElement('a');link.href=url;link.download=file;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function BackupPanel({state, onRestore, onNotice}: {
  state: State
  onRestore: (state: State) => Promise<boolean>
  onNotice: (message: string) => void
}) {
  const [candidate, setCandidate] = useState<State|null>(null)
  const [checking, setChecking] = useState(false)
  const [failure, setFailure] = useState('')
  const currentHasData = state.players.length > 0 || state.sessions.length > 0 || state.games.length > 0 || !!state.presets?.length
  const stamp = localDate(new Date()).slice(0,10).replaceAll('-','')
  return <section>
    <h2>バックアップと復元</h2>
    <p>この画面で読み込めた記録は、プレイヤー {state.players.length} 人・対局会 {state.sessions.length} 件・半荘 {state.games.length} 件です。</p>
    {currentHasData
      ? <button onClick={()=>download(backup(state),'mahjong-backup-'+stamp+'.json')}>バックアップを保存</button>
      : <p>以前に保存したバックアップがあれば、プレイヤー登録の前に復元できます。</p>}
    <button onClick={async()=>{
      try {
        const old = await migrationBackup()
        if (old) download(old,'mahjong-before-upgrade.json')
        else onNotice('この画面の保存領域に移行前のバックアップはありません。')
      } catch {
        onNotice('移行前のバックアップを読み出せませんでした。')
      }
    }}>移行前のバックアップを保存</button>
    <label>JSONから全記録を復元<input type="file" accept=".json,application/json" disabled={checking} onChange={async e=>{
      const file=e.target.files?.[0]
      e.target.value=''
      if (!file) return
      setCandidate(null)
      setFailure('')
      setChecking(true)
      try { setCandidate(restore(await file.text())) }
      catch { setFailure('復元できません。麻雀成績帳で保存したJSONファイルを選んでください。') }
      finally { setChecking(false) }
    }}/></label>
    {failure&&<p role="alert">{failure}</p>}
    {candidate&&<div>
      <p role="status">選んだバックアップには、プレイヤー {candidate.players.length} 人・対局会 {candidate.sessions.length} 件・半荘 {candidate.games.length} 件があります。</p>
      {currentHasData&&<p>復元すると、この画面の既存の記録をバックアップの内容で上書きします。必要な記録は先に保存してください。</p>}
      <button className="primary" onClick={async()=>{if (await onRestore(candidate)) setCandidate(null)}}>{currentHasData?'上書きして復元':'このバックアップを復元'}</button>
      <button onClick={()=>setCandidate(null)}>キャンセル</button>
    </div>}
  </section>
}
function App(){
 const [state,setState]=useState<State|null>(null),[page,go]=useState('ホーム'),[id,select]=useState(''),[gameId,edit]=useState('')
 const [preferredSize,setSize]=useState<TableSize|null>(null)
 const [msg,notice]=useState(''),[busy,setBusy]=useState(false), lock=useRef(false)
 useEffect(()=>{load().then(setState).catch(()=>notice('端末の保存領域を開けません。Safariの空き容量と設定を確認し、再読み込みしてください。'))},[])
 function navigate(p:string){notice('');go(p);window.scrollTo(0,0)}
 async function commit(next:State,then:()=>void){
   if(lock.current)return false
   lock.current=true;setBusy(true)
   try{await save(next);setState(next);then();return true}catch(e){notice('保存できませんでした。'+(e instanceof Error?e.message:'空き容量を確認してください。')+' 最新の状態は再読み込みで確認できます。');return false}finally{lock.current=false;setBusy(false)}
 }
 if(!state)return <main><h1>麻雀成績帳</h1><p>{msg||'記録を読み込み中…'}</p>{msg&&<button onClick={()=>location.reload()}>再読み込み</button>}</main>
 const {players:roster,sessions,games}=state
 const sorted=[...sessions].sort((a,b)=>Date.parse(b.startedAt)-Date.parse(a.startedAt))
 const active=sorted.find(s=>!s.endedAt),session=sessions.find(s=>s.id===id)??active??sorted[0]
 const rounds=games.filter(g=>g.sessionId===session?.id)
 const players=session?(session.playerIds??roster.map(p=>p.id)).map(id=>roster.find(p=>p.id===id)!):[]
 const size=preferredSize??(active ? sessionSize(active) : sorted[0] ? sessionSize(sorted[0]) : 4)
 const rules=session?.rules??defaultRules(session?.uma,session ? sessionSize(session) : size)
 const sizeFilter=<TableFilter size={size} onChange={setSize}/>
 const self=roster.find(p=>p.isSelf)
 const stamp=localDate(new Date()).slice(0,10).replaceAll('-','')
 const backupFile=()=>download(backup(state),'mahjong-backup-'+stamp+'.json')
 const changeSession=(s:Session)=>({...state,sessions:sessions.map(x=>x.id===s.id?s:x)})
 const openSession=(s:Session)=>{select(s.id);setSize(sessionSize(s));navigate('詳細')}
 const sessionPicker=<label>対局会<select value={session?.id??''} onChange={e=>select(e.target.value)}>{sorted.map(s=><option key={s.id} value={s.id}>{tableLabel(sessionSize(s))} · {s.name}</option>)}</select></label>
 const editGame=(g:Game)=>{edit(g.id);navigate('入力')}
 const delGame=(g:Game)=>{if(confirm('この半荘を削除しますか？ 以降の成績も再計算します。'))void commit({...state,games:games.filter(x=>x.id!==g.id)},()=>notice('半荘を削除しました。'))}
 const missing=<section><h2>対局会がありません</h2><button onClick={()=>navigate('新規')}>新規対局会を開始</button></section>
 const nav=(p:string)=>{if(p==='ホーム'||p==='対局会')select(active?.id??'');navigate(p)}
 const sessionSummary=session&&<section className="sessionTitle"><span className="status">{session.endedAt?'終了済み':'開催中'} · {tableLabel(sessionSize(session))}</span><h2>{session.name}</h2><p>{new Date(session.startedAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})}　·　{rounds.length} 半荘　·　{calculationLabels[rules.calculation]}</p><p>{players.map(p=>p.name).join('・')}</p></section>
 const share=page==='共有'&&session
 const backupPanel=<BackupPanel state={state} onNotice={notice} onRestore={next=>commit(next,()=>{select('');navigate('ホーム');notice('バックアップを復元しました。')})}/>
 return <><header><span className="tile" aria-hidden="true">中</span><strong>麻雀成績帳</strong></header><main>
 {msg&&<p className="message" role="alert">{msg}</p>}
 <fieldset disabled={busy}>
 {!self?<><Members players={roster} onSave={p=>void commit({...state,players:p},()=>navigate('ホーム'))}/>{backupPanel}</>:
 share?<Share players={players} games={rounds} session={session} onBack={()=>navigate('詳細')}/>:
 page==='新規'||page==='会編集'?<SessionForm players={roster} initialSize={size} presets={state.presets??[]} session={page==='会編集'?session:undefined} back={()=>navigate('ホーム')} onSave={(name,startedAt,playerIds,updatedPlayers,chosenRules)=>{
 if(page==='会編集'&&session){void commit(changeSession({...session,name,startedAt,rules:chosenRules}),()=>openSession(session));return}
 if(active){notice('開催中の対局会を終了してから開始してください。');return}
 const s:Session={id:crypto.randomUUID(),name,startedAt,playerIds,rules:chosenRules,endedAt:null,chips:null}
 void commit({...state,players:updatedPlayers,sessions:[...sessions,s]},()=>openSession(s))}}/>:
 page==='入力'&&session?<Entry rules={rules} players={players} games={rounds} game={rounds.find(g=>g.id===gameId)} back={()=>navigate(gameId?'履歴':'ホーム')} onSave={result=>{
 if(gameId&&!rounds.some(g=>g.id===gameId)){notice('編集する半荘が見つかりません。履歴を開き直してください。');return}
 const next=gameId?games.map(g=>g.id===gameId?{...g,...result}:g):[...games,{id:crypto.randomUUID(),sessionId:session.id,playedAt:new Date().toISOString(),...result}]
 void commit({...state,games:next},()=>openSession(session))}}/>:
 page==='終了'&&session?<>{sessionSummary}<FinalRanking players={players} games={rounds} chips={session.chips} chipPoints={rules.chipPoints}/><Chips session={session} players={players} onSave={chips=>void commit(changeSession({...session,chips,endedAt:session.endedAt??new Date().toISOString()}),()=>navigate('詳細'))} back={()=>navigate('詳細')}/><button onClick={()=>navigate('共有')}>結果共有</button></>:
 page==='履歴'?<><h1>対局履歴</h1>{session?<>{sessionPicker}<RoundTable players={players} games={rounds} chips={session.chips} chipPoints={rules.chipPoints}/><History players={players} games={rounds} onEdit={editGame} onDelete={delGame}/></>:missing}</>:
 page==='成績分析'?<>{sizeFilter}<LongAnalysis state={state} size={size}/></>:
 page==='過去の記録'?<>{sizeFilter}<Archive state={state} size={size} onOpen={openSession}/></>:
 page==='ホーム'?<><h1>ホーム</h1>{active?<section><span className="status">開催中</span><h2>{active.name}</h2><button className="primary" onClick={()=>openSession(active)}>開催中の対局会へ</button></section>:<button className="primary" onClick={()=>navigate('新規')}>新規対局会を開始</button>}{sizeFilter}<Dashboard state={state} size={size} onOpen={openSession}/></>:
 page==='設定'?<><h1>設定</h1><Members players={roster} onSave={p=>void commit({...state,players:p},()=>notice('プレイヤー設定を保存しました。'))}/><PresetSettings presets={state.presets??[]} onSave={presets=>void commit({...state,presets},()=>notice('ルールプリセットを保存しました。'))}/>{backupPanel}<section><h2>CSV出力</h2>{session&&<>{sessionPicker}<button onClick={()=>download(resultsCsv(state,session.id),'mahjong-session.csv')}>選んだ対局会の結果</button></>}<button onClick={()=>download(resultsCsv(state),'mahjong-games.csv')}>全期間の対局結果</button><button onClick={()=>download(statsCsv(state,4),'mahjong-players-4.csv')}>四麻の通算成績</button><button onClick={()=>download(statsCsv(state,3),'mahjong-players-3.csv')}>三麻の通算成績</button></section><section><h2>アプリ情報</h2><p>麻雀成績帳　四麻・三麻</p><button className="danger" onClick={()=>{if(confirm('すべての対局会とプレイヤーを削除しますか？')&&confirm('削除すると元に戻せません。全データを削除しますか？'))void commit(empty,()=>{select('');navigate('ホーム')})}}>全データを削除</button></section></>:
 <><h1>{page==='詳細'?'対局会の詳細':'対局会'}</h1>{(!active&&page==='対局会')&&<section><h2>新しい対局会</h2><p>対局形式と参加者を選んで、その日の記録を始めましょう。</p><button className="primary" onClick={()=>navigate('新規')}>新規対局会を開始</button></section>}{session&&<>{sessionSummary}{!session.endedAt&&<button className="primary" onClick={()=>{edit('');navigate('入力')}}>＋　対局結果を登録</button>}<FinalRanking games={rounds} players={players} chips={session.chips} chipPoints={rules.chipPoints}/><RoundTable players={players} games={rounds} chips={session.chips} chipPoints={rules.chipPoints}/><Trend games={rounds} players={players}/><Distribution games={rounds} players={players}/><section className="actions"><button onClick={()=>navigate('共有')}>結果共有</button><button onClick={()=>navigate('履歴')}>対局履歴</button><button onClick={()=>{navigate('成績分析')}}>成績分析</button><button onClick={()=>navigate('終了')}>{session.endedAt?'チップを編集':'対局会を終了'}</button><button onClick={()=>navigate('会編集')}>{session.endedAt?'名前・日時を編集':'名前・日時・ルールを編集'}</button>{session.endedAt&&<button onClick={backupFile}>バックアップを保存</button>}<button className="danger" onClick={()=>{if(confirm('「'+session.name+'」と、この対局会の全半荘を削除しますか？'))void commit({...state,sessions:sessions.filter(s=>s.id!==session.id),games:games.filter(g=>g.sessionId!==session.id)},()=>{select('');navigate('過去の記録')})}}>対局会を削除</button></section></>}</>}
 </fieldset></main>{self&&!share&&page!=='入力'&&<nav aria-label="メインメニュー">{tabs.map((t,i)=><button key={t} aria-current={(page==='詳細'||page==='履歴'?'対局会':page)===t?'page':undefined} onClick={()=>nav(t)}><span aria-hidden="true">{icons[i]}</span>{t}</button>)}</nav>}</>
}
createRoot(document.getElementById('root')!).render(<App/>)



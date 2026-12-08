import {useMemo, useState, type ReactNode} from 'react'
import {Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts'
import type {State, Session} from './core'
import {annualSeries, japanDay, meetings, opponents, periodSummary, sessionSummary, type Meeting} from './careerStats'
import {tableLabel,tableSizes,type TableSize} from './rules'
import './analytics.css'

type Props={state:State;size:TableSize}
export function TableFilter({size,onChange}:{size:TableSize;onChange:(value:TableSize)=>void}) {
  return <div className="segment" role="group" aria-label="対局形式">{tableSizes.map(n=><button type="button" key={n} aria-pressed={size===n} onClick={()=>onChange(n)}>{tableLabel(n)}</button>)}</div>
}
type ListProps=Props & {onOpen:(s:Session)=>void}
const fixed=(v:number|null|undefined,digits:number)=>v==null?'—':v.toFixed(digits)
const signed=(v:number|null|undefined,digits=1)=>v==null?'—':(v>0?'+':'')+Number(v.toFixed(digits)).toFixed(digits)
const pct=(v:number|null|undefined)=>v==null?'—':fixed(v,1)+'%'
const colorClass=(v:number|null|undefined)=>v==null?'':v>0?'rp-pos':v<0?'rp-neg':''
function Point({value}:{value:number|null|undefined}) {return <span className={colorClass(value)}>{signed(value)}{value!=null?' pt':''}</span>}
function MetricGrid({items}:{items:[string,ReactNode][]}) {
  return <dl className="rp-metrics an-metrics">{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}
const sessionTime=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',dateStyle:'medium',timeStyle:'short'})
function MeetingList({rows,self,onOpen}:{rows:Meeting[];self:string;onOpen:ListProps['onOpen']}) {
  if(!rows.length) return <p>対局会の記録はまだありません。</p>
  return <div className="an-list">{rows.map(m=>{
    const own=sessionSummary(m,self)
    return <button type="button" className="an-meeting" onClick={()=>onOpen(m.session)} key={m.session.id}>
      <span className="an-datetime">{sessionTime.format(new Date(m.session.startedAt))}　{own.n}半荘</span>
      <strong>{m.session.name}</strong>
      <span>{m.seats.includes(self)?<>自分　<Point value={own.points}/> ／ {own.rank==null?'—':own.rank+'位'} ／ {own.chips==null?'—':signed(own.chips,0)+'枚'}</>:'自分の参加なし'}</span>
    </button>
  })}</div>
}
type PlotRow={label:string;points:number|null}
function Plot({rows,title,bar=false,axis}:{rows:PlotRow[];title:string;bar?:boolean;axis:string}) {
  const common=<><CartesianGrid stroke="#e1e6e2" vertical={false}/><XAxis dataKey="label" tick={{fontSize:12}} minTickGap={24}/>
    <YAxis width={54} tick={{fontSize:12}}/><Tooltip formatter={v=>[signed(Number(v))+' pt','ポイント']} labelFormatter={v=>axis+' '+v}/><ReferenceLine y={0} stroke="#87978c"/></>
  return <section className="rp-card"><h2>{title}</h2>{!rows.some(r=>r.points!=null) ? <p className="rp-empty">この期間の半荘はありません。</p> :
    <><div className="an-plot" aria-label={title}><ResponsiveContainer width="100%" height="100%">{bar ?
      <BarChart data={rows}>{common}<Bar dataKey="points" isAnimationActive={false}>{rows.map(r=><Cell key={r.label} fill={(r.points??0)<0?'#b34a56':'#247655'}/>)}</Bar></BarChart>:
      <LineChart data={rows}>{common}<Line dataKey="points" type="linear" stroke="#176b50" strokeWidth={2.5} dot={rows.length<18} isAnimationActive={false}/></LineChart>
    }</ResponsiveContainer></div><small>横軸　{axis}　／　縦軸　ポイント</small></>}</section>
}
export function Dashboard({state,size,onOpen}:ListProps) {
  const all=useMemo(()=>meetings(state,size),[state,size])
  const self=state.players.find(p=>p.isSelf)?.id??''
  const today=japanDay(new Date()), month=today.slice(0,7)
  const m=periodSummary(all,self,month,size), year=periodSummary(all,self,today.slice(0,4),size), full=periodSummary(all,self,'',size)
  return <><section className="rp-card"><h2>自分の成績</h2><p>{month.replace('-','年')}月</p><MetricGrid items={[
    ['月間ポイント',<Point value={m.n?m.points:null}/>],['年間ポイント',<Point value={year.n?year.points:null}/>],
    ['通算ポイント',<Point value={full.n?full.points:null}/>],['月間半荘数',m.n+' 半荘'],
    ['月間平均順位',fixed(m.avgRank,2)],['月間トップ率',pct(m.n?m.rates[0]:null)],
  ]}/></section><Plot rows={m.n?m.trend:[]} title="今月の累計ポイント推移" axis="半荘"/>
  <section className="rp-card"><h2>最近の対局会</h2><MeetingList rows={all.slice(-3).reverse()} {...{self,onOpen}}/></section></>
}
export function Archive({state,size,onOpen}:ListProps) {
  const all=useMemo(()=>meetings(state,size),[state,size])
  const self=state.players.find(p=>p.isSelf)?.id??''
  return <section className="rp-card"><h2>過去の対局会</h2><MeetingList rows={all.filter(m=>m.session.endedAt).reverse()} {...{self,onOpen}}/></section>
}
function OpponentAnalysis({state,all,self}:{state:State;all:Meeting[];self:string}) {
  const rows=useMemo(()=>opponents(all,self),[all,self])
  const roster=state.players.filter(p=>p.id!==self).sort((a,b)=>(rows.get(b.id)?.n??0)-(rows.get(a.id)?.n??0))
  const [selected,select]=useState('')
  const id=roster.find(p=>p.id===selected)?.id??roster[0]?.id??''
  const r=rows.get(id)
  return <><section className="rp-card"><h2>対戦相手との相性</h2><label>対戦相手<select value={id} onChange={e=>select(e.target.value)}>{roster.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <MetricGrid items={[
      ['同卓半荘数',(r?.n??0)+' 半荘'],['自分の累計ポイント',<Point value={r?.points}/>],['自分の平均順位',fixed(r?.avgRank,2)],
      ['自分のトップ率',pct(r?.top)],['自分のラス率',pct(r?.last)],['順位比較の勝率',pct(r?.winRate)],
      ['自分が上位',(r?.wins??0)+' 回'],['自分が下位',(r?.losses??0)+' 回'],['同順位',(r?.draws??0)+' 回'],
    ]}/><small>勝率は、同順位を除いた半荘のうち、自分が上位だった割合です。</small></section>
    <section className="rp-card"><h2>相性一覧</h2><table className="rp-table"><thead><tr><th>相手</th><th>同卓数</th><th>平均順位</th><th>累計 pt</th><th>勝率</th></tr></thead><tbody>{roster.map(p=>{
      const r=rows.get(p.id)
      return <tr key={p.id}><th scope="row">{p.name}</th><td>{r?.n??0}</td><td>{fixed(r?.avgRank,2)}</td><td className={colorClass(r?.points)}>{signed(r?.points)}</td><td>{pct(r?.winRate)}</td></tr>
    })}</tbody></table></section></>
}
export function LongAnalysis({state,size}:Props) {
  const all=useMemo(()=>meetings(state,size),[state,size])
  const self=state.players.find(p=>p.isSelf)
  const today=japanDay(new Date())
  const [view,setView]=useState('期間別'),[period,setPeriod]=useState('月間')
  const [day,setDay]=useState(today),[month,setMonth]=useState(today.slice(0,7)),[year,setYear]=useState(today.slice(0,4))
  const prefix=period==='日別'?day:period==='月間'?month:period==='年間'?year:''
  const id=self?.id??''
  const s=useMemo(()=>periodSummary(all,id,prefix|| (period==='通算'?'':'?'),size),[all,id,prefix,period,size])
  const years=Array.from(new Set([today.slice(0,4),...all.map(m=>m.day.slice(0,4))])).sort().reverse()
  const [chartYear,setChartYear]=useState(today.slice(0,4))
  const activeYear=period==='通算'?chartYear:prefix.slice(0,4)
  return <><div className="segment">{['期間別','対戦相手別'].map(v=><button type="button" key={v} aria-pressed={view===v} onClick={()=>setView(v)}>{v}</button>)}</div>
    {view==='対戦相手別'?<OpponentAnalysis {...{state,all,self:id}}/>:<>
      <section className="rp-card"><h2>{self?.name}の成績</h2><div className="segment">{['日別','月間','年間','通算'].map(p=><button type="button" key={p} onClick={()=>setPeriod(p)} aria-pressed={p===period}>{p}</button>)}</div>
        {period==='日別'&&<label>対象日<input type="date" value={day} onChange={e=>setDay(e.target.value)}/></label>}
        {period==='月間'&&<label>対象年月<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>}
        {period==='年間'&&<label>対象年<select value={year} onChange={e=>setYear(e.target.value)}>{years.map(y=><option key={y}>{y}</option>)}</select></label>}
        <MetricGrid items={[
          ['累計ポイント',<Point value={s.n?s.points:null}/>],['総半荘数',s.n+' 半荘'],['平均順位',fixed(s.avgRank,2)],['平均獲得ポイント',<Point value={s.avgPoints}/>],
          ['トップ率',pct(s.n?s.rates[0]:null)],['ラス率',pct(s.n?s.rates[size-1]:null)],['最大連続トップ',s.n?s.bestStreak+' 回':'—'],
          ['最大プラス',<Point value={s.maxPlus}/>],['最大マイナス',<Point value={s.maxMinus}/>],['チップ増減',s.chips==null?'—':signed(s.chips,0)+' 枚'],
        ]}/>{s.missing>0&&<small>チップ未入力の対局会が {s.missing} 件あります。</small>}
      </section>
      <section className="rp-card"><h2>順位分布</h2><div className="an-distribution">{s.counts.map((c,i)=><div key={i}>
        <span>{i+1}位</span><div className="an-track"><i style={{width:s.rates[i]+'%',background:['#c28a23','#437db1','#388164','#b95056'][i]}}/></div><small>{Number(c.toFixed(2))}回 ／ {pct(s.n?s.rates[i]:null)}</small>
      </div>)}</div><small>旧方式で記録した同点は、該当順位へ均等に配分します。連続トップには旧方式の同点トップも含みます。</small></section>
      <Plot rows={s.n?s.trend:[]} title="半荘ごとの累計ポイント" axis="半荘"/>
      <Plot rows={s.months} title="月別ポイント" bar axis="年月"/>
      {period==='通算'&&<label>年間グラフの年<select value={chartYear} onChange={e=>setChartYear(e.target.value)}>{years.map(y=><option key={y}>{y}</option>)}</select></label>}
      <Plot rows={activeYear?annualSeries(all,id,activeYear,size):[]} title={activeYear+'年の累計ポイント推移'} axis="月"/>
    </>}
  </>
}

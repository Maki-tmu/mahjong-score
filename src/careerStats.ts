import {gameResults, sessionSize, type State, type Session} from './core'
import type {TableSize} from './rules'

type Round = ReturnType<typeof gameResults>
export interface Meeting {
  session:Session
  day:string
  seats:string[]
  rounds:Round[]
}

export function japanDay(value: string | Date): string {
  return new Date(new Date(value).getTime() + 9 * 3600000).toISOString().slice(0,10)
}

export function meetings(state:State, size?: TableSize): Meeting[] {
  const legacySeats = state.players.slice(0,4).map(p=>p.id)
  const byId = new Map(state.sessions.filter(session=>size===undefined || sessionSize(session)===size).map(session => [session.id,{
    session, day:japanDay(session.startedAt), seats:session.playerIds ?? legacySeats, rounds:[] as Round[],
  }]))
  for (const game of state.games) byId.get(game.sessionId)?.rounds.push(gameResults(game))
  return Array.from(byId.values()).sort((a,b)=>Date.parse(a.session.startedAt)-Date.parse(b.session.startedAt))
}

export function periodSummary(all:Meeting[], self:string, prefix='', size: TableSize = 4) {
  let units=0, ranks=0, streak=0, bestStreak=0, n=0, chipTotal=0, recorded=0, missing=0
  let maxPlus:number|null=null, maxMinus:number|null=null
  const counts12=Array<number>(size).fill(0)
  const trend=[{label:'開始',points:0}]
  const months=new Map<string,number>()
  for (const m of all) {
    const seat=m.seats.indexOf(self)
    if (seat<0 || !m.day.startsWith(prefix)) continue
    if (m.session.chips) {chipTotal+=m.session.chips[seat];recorded++}
    else missing++
    for(const round of m.rounds) {
      const result=round[seat]
      units+=result.units
      ranks+=result.rank
      n++
      result.counts.slice(0,size).forEach((v,i)=>counts12[i]+=Math.round(v*12))
      // A tie for first still counts as a top finish for this streak.
      streak=result.counts[0]>0 ? streak+1 : 0
      bestStreak=Math.max(streak,bestStreak)
      if(result.points>0) maxPlus=Math.max(maxPlus??0,result.points)
      if(result.points<0) maxMinus=Math.min(maxMinus??0,result.points)
      trend.push({label:String(n),points:units/60})
      const month=m.day.slice(0,7)
      months.set(month,(months.get(month)??0)+result.units)
    }
  }
  const counts=counts12.map(x=>x/12)
  return {n,points:units/60,avgRank:n?ranks/n:null,avgPoints:n?units/60/n:null,counts,
    rates:counts.map(x=>n?x/n*100:0),bestStreak,maxPlus,maxMinus,chips:recorded?chipTotal:null,missing,trend,
    months:Array.from(months,([label,value])=>({label,points:value/60}))}
}

export function annualSeries(all:Meeting[],self:string,year:string,size:TableSize=4) {
  const summary=periodSummary(all,self,year,size)
  const monthly=new Map(summary.months.map(m=>[m.label,m.points]))
  const recorded=summary.months.at(-1)?.label
  let totalUnits=0
  return Array.from({length:12},(_,i)=>{
    const key=year+'-'+String(i+1).padStart(2,'0')
    totalUnits+=Math.round((monthly.get(key)??0)*60)
    return {label:(i+1)+'月',points:recorded && key<=recorded ? totalUnits/60 : null}
  })
}

export function sessionSummary(m:Meeting,self:string) {
  const seat=m.seats.indexOf(self)
  const units=m.seats.map((_,i)=>m.rounds.reduce((sum,r)=>sum+r[i].units,0))
  return {n:m.rounds.length, points:seat>=0 && m.rounds.length?units[seat]/60:null,
    rank:seat>=0 && m.rounds.length?1+units.filter(total=>total>units[seat]).length:null,
    chips:seat<0?null:m.session.chips?.[seat]??null}
}

export function opponents(all:Meeting[],self:string) {
  const rows=new Map<string,{n:number;units:number;ranks:number;tops12:number;lasts12:number;wins:number;losses:number;draws:number}>()
  for(const m of all) {
    const own=m.seats.indexOf(self)
    if(own<0) continue
    for(const r of m.rounds) {
      const me=r[own]
      m.seats.forEach((id,i)=>{
        if(id===self) return
        const row=rows.get(id)??{n:0,units:0,ranks:0,tops12:0,lasts12:0,wins:0,losses:0,draws:0}
        row.n++;row.units+=me.units;row.ranks+=me.rank
        row.tops12+=Math.round(me.counts[0]*12);row.lasts12+=Math.round(me.counts[m.seats.length-1]*12)
        if(me.rank<r[i].rank) row.wins++
        else if(me.rank>r[i].rank) row.losses++
        else row.draws++
        rows.set(id,row)
      })
    }
  }
  return new Map(Array.from(rows,([id,r])=>[id,{n:r.n,points:r.units/60,avgRank:r.ranks/r.n,
    top:r.tops12/12/r.n*100,last:r.lasts12/12/r.n*100,wins:r.wins,losses:r.losses,draws:r.draws,
    winRate:r.wins+r.losses?r.wins/(r.wins+r.losses)*100:null}]))
}

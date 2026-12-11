import {useState} from 'react'
import {builtInPresets, calculationLabels, defaultRules, validRuleSet, tableLabel, tableSizes, type CalculationMode, type Preset, type RuleSet, type TableSize} from './rules'

export function RuleFields({rules,onChange}: {rules:RuleSet; onChange:(r:RuleSet)=>void}) {
  return <div className="rule-fields">
    {([
      ['start','開始時持ち点（点）',100], ['returnScore','返し点（点）',100],
      ['oka','オカ（pt）',0.1], ['chipPoints','チップ1枚の換算（pt）',0.1],
    ] as const).map(([key,label,step]) => <label key={key}>{label}<input required type="number" step={step}
      value={Number.isFinite(rules[key]) ? rules[key] : ''} onChange={e=>onChange({...rules,[key]:e.target.valueAsNumber})}/></label>)}
    <fieldset className="uma-fields"><legend>順位ウマ（pt）</legend>{rules.uma.map((value,i)=><label key={i}>{i+1}位
      <input required type="number" step={0.1} value={Number.isFinite(value) ? value : ''}
        onChange={e=>onChange({...rules,uma:rules.uma.map((v,j)=>j===i?e.target.valueAsNumber:v)})}/></label>)}</fieldset>
    <label>箱下の精算<select value={rules.belowZero} onChange={e=>onChange({...rules,belowZero:e.target.value==='zero'?'zero':'actual'})}>
      <option value="actual">マイナス点精算</option><option value="zero">0点打ち切り</option>
    </select></label>
    <label>ポイント計算方式<select value={rules.calculation} onChange={e=>onChange({...rules,calculation:e.target.value as CalculationMode})}>
      {Object.entries(calculationLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select></label>
    {rules.calculation==='ceiling'&&<p className="rule-note">2位以下のポイントを切り上げます（−13.2 pt → −13 pt）。1位は合計が0 ptになるよう調整します。</p>}
    <label className="check-label"><input type="checkbox" checked={rules.bankruptcy} onChange={e=>onChange({...rules,bankruptcy:e.target.checked})}/>飛び賞を有効にする</label>
    {rules.bankruptcy&&<label>飛び賞（pt）<input required type="number" min="0" step="0.1" value={Number.isFinite(rules.bankruptcyPoints)?rules.bankruptcyPoints:''}
      onChange={e=>onChange({...rules,bankruptcyPoints:e.target.valueAsNumber})}/></label>}
    {!validRuleSet(rules)&&<p className="rule-note">点数とポイントの範囲を確認してください。五捨六入では返し点を1,000点単位、ウマを整数で入力します。</p>}
  </div>
}

export function PresetSettings({presets,onSave}: {presets:Preset[]; onSave:(p:Preset[])=>void}) {
  const [size,setSize] = useState<TableSize>(4)
  const [id,setId] = useState('')
  const [name,setName] = useState('')
  const [rules,setRules] = useState(defaultRules)
  const options = [...builtInPresets,...presets].filter(p=>p.rules.uma.length===size)
  return <form onSubmit={e=>{
    e.preventDefault()
    if (!name.trim() || !validRuleSet(rules)) return
    const previous=presets.find(p=>p.id===id)
    const preset={id:previous?.id??crypto.randomUUID(),name:name.trim(),rules}
    setId(preset.id)
    onSave(previous?presets.map(p=>p.id===id?preset:p):[...presets,preset])
  }}>
    <h2>ルールプリセット</h2>
    <label>対局形式<select value={size} onChange={e=>{
      const next=e.target.value==='3'?3:4
      setSize(next)
      setId('')
      setName('')
      setRules(defaultRules(10,next))
    }}>{tableSizes.map(n=><option key={n} value={n}>{tableLabel(n)}</option>)}</select></label>
    <label>編集するプリセット<select value={id} onChange={e=>{
      const next=options.find(p=>p.id===e.target.value)
      setId(next?.id??'')
      setName(next?.name??'')
      setRules(next?.rules??defaultRules(10,size))
    }}><option value="">新規作成</option>{options.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <label>プリセット名<input required maxLength={60} value={name} onChange={e=>setName(e.target.value)}/></label>
    <RuleFields rules={rules} onChange={setRules}/>
    <button className="primary" disabled={!name.trim()||!validRuleSet(rules)}>プリセットを保存</button>
  </form>
}



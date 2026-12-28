import PpmWeekSchedule from '../components/PpmWeekSchedule'
import {isoWeek,weeksInYear,scheduleInPeriod} from '../lib/ppmWeekCalendar'
import CompanyField from '../components/CompanyField'
import {useEffect,useMemo,useRef,useState} from 'react'
import {Link,useLocation,useNavigate,useOutletContext} from 'react-router-dom'
import {useAuth} from '../context/AuthContext'
import {useLanguage} from '../i18n/LanguageContext'
import {loadPPM,ppmAction,frequencies} from '../lib/ppm'
import {Field,Select,Dialog,Notice,Status,FormActions} from '../components/FacilityFields'
import DataTable from '../components/DataTable'
import {focusNextField} from '../lib/smartLanguage'
import PreventiveAssetDesk from '../components/PreventiveAssetDesk'
import GuidedDevicePPM from '../components/GuidedDevicePPM'
import MedicalOemProcedure from '../components/MedicalOemProcedure'
const blankProcedure={organization_id:'',name_ar:'',name_en:'',category_id:'',manufacturer:'',model:'',frequency:'monthly',reference:'',estimated_minutes:60}
const blankPlan={organization_id:'',asset_id:'',procedure_id:'',contract_id:'',start_date:'',interval_count:1}
const workflowSteps=[
 ['ppmGuideProcedure','ppmGuideProcedureHelp'],
 ['ppmGuideApprove','ppmGuideApproveHelp','procedures','ppmProcedures'],
 ['ppmGuidePlan','ppmGuidePlanHelp','plans','ppmPlans'],
 ['ppmGuideSchedule','ppmGuideScheduleHelp','jobs','ppmSchedule']
]
export default function PPM(){
 const {can}=useAuth(),{t,lang}=useLanguage(),navigate=useNavigate()
 const location=useLocation()
 const scheduleParams=new URLSearchParams(location.search)
 const deskAsset=scheduleParams.get('asset')||''
 const saving=useRef(false)
 const [deskForm,setDeskForm]=useState(false)
 const openDeskAsset=(id,{replace=false}={})=>{
  const params=new URLSearchParams()
  if(id)params.set('asset',id)
  navigate({pathname:'/ppm',search:params.toString()},{replace})
  setTab('desk')
 }
 const L=(ar,en)=>lang==='ar'?ar:en
 const {companyId}=useOutletContext()||{}
 const createForAsset=useLocation().state?.createForAsset
 const initializedAsset=useRef(null)
 const [showOem,setShowOem]=useState(false)
 const [data,setData]=useState(null),[error,setError]=useState(''),[success,setSuccess]=useState(''),[busy,setBusy]=useState(false)
 const currentYear=Number(new Intl.DateTimeFormat('en',{timeZone:'Asia/Riyadh',year:'numeric'}).format(new Date()))
 const [year,setYear]=useState(()=>{
  const value=Number(scheduleParams.get('year'))
  return Number.isInteger(value)&&value>=1900&&value<=2200?value:currentYear
 })
 const [month,setMonth]=useState(()=>Math.min(12,Math.max(0,Math.trunc(Number(scheduleParams.get('month')))||0)))
 const [week,setWeek]=useState(()=>Math.min(weeksInYear(year).length,Math.max(0,Math.trunc(Number(scheduleParams.get('week')))||0)))
 const [scheduleMode,setScheduleMode]=useState(scheduleParams.get('mode')==='month'?'month':'week')
 const [tab,setTab]=useState(scheduleParams.get('tab')==='jobs'?'jobs':'desk'),[form,setForm]=useState(blankProcedure),[open,setOpen]=useState(false),[query,setQuery]=useState(''),[filter,setFilter]=useState('')
 useEffect(()=>{
  if(new URLSearchParams(location.search).get('tab')!=='plans')return
  setTab('plans');setQuery('');setFilter('')
 },[location.key,location.search])
 const load=async()=>{setError('');try{setData(await loadPPM())}catch(e){setError(e.message)}}
 useEffect(()=>{load()},[])
 const contextAsset=data?.assets.find(asset=>asset.id===createForAsset&&asset.organization_id===companyId)
 const contextAllowed=!!contextAsset&&can('ppm.manage',companyId)
 const assetReturn=createForAsset?'/medical-asset-cockpit?ppmAsset='+encodeURIComponent(createForAsset):null
 useEffect(()=>{
  if(!contextAllowed||initializedAsset.current===createForAsset)return
  initializedAsset.current=createForAsset
  setTab('procedures')
  const category=data.categories.find(row=>row.id===contextAsset.category_id&&row.organization_id===companyId)
  setForm({...blankProcedure,organization_id:companyId,category_id:category?.id||'',
   manufacturer:contextAsset.manufacturer||'',model:contextAsset.model||''})
  setOpen(true)
 },[contextAllowed,contextAsset,companyId,createForAsset,data])
 const closeForm=()=>{
  if(busy)return
  if(assetReturn)navigate(assetReturn)
  else{setOpen(false);if(deskForm)setTab('desk')}
 }
 const name=x=>lang==='ar'?x?.name_ar||x?.name_en||x?.name:x?.name_en||x?.name_ar||x?.name
 const options=(rows,label)=>[{value:'',label:t('select')},...(rows||[]).map(x=>({value:x.id,label:label(x)}))]
 const procedures=data?.procedures||[],plans=data?.plans||[],jobs=data?.jobs||[]
 const norm=v=>(v||'').toLowerCase()
 const matchRank=(p,a,org)=>{
  if(!a||p.organization_id!==org||!['approved','draft'].includes(p.status))return -1
  if(p.category_id&&p.category_id!==a.category_id)return -1
  if(p.manufacturer&&norm(p.manufacturer)!==norm(a.manufacturer))return -1
  if(p.model&&norm(p.model)!==norm(a.model))return -1
  if(p.model)return 40
  if(p.manufacturer)return 30
  if(p.category_id)return 20
  return 10
 }
 const matchingProcedures=(assetId=form.asset_id,org=form.organization_id)=>{
  const a=data?.assets.find(x=>x.id===assetId)
  if(!a||a.status!=='active'||a.organization_id!==org)return[]
  return procedures.map(p=>({p,rank:matchRank(p,a,org)})).filter(x=>x.rank>=0).sort((a,b)=>Number(b.p.status==='approved')-Number(a.p.status==='approved')||b.rank-a.rank||(Number(b.p.version||1)-Number(a.p.version||1))).map(x=>x.p)
 }
 const selectedAsset=data?.assets.find(a=>a.id===form.asset_id)
 const suggestedProcedures=matchingProcedures()
 const canSubmitPlan=can('ppm.manage',form.organization_id)&&suggestedProcedures.some(procedure=>procedure.id===form.procedure_id)
 const change=(key,value)=>setForm(f=>{
  if(key==='organization_id')return {...f,organization_id:value,asset_id:'',procedure_id:'',contract_id:'',category_id:''}
  if(key==='asset_id'){const matches=matchingProcedures(value,f.organization_id);return {...f,asset_id:value,procedure_id:matches.find(p=>p.status==='approved')?.id||'',contract_id:''}}
  return {...f,[key]:value}
 })
 const rows=useMemo(()=>{
  if(['desk','device'].includes(tab))return []
  const source=tab==='procedures'?procedures:tab==='plans'?plans:jobs.filter(job=>!companyId||job.organization_id===companyId)
  return source.filter(x=>(tab!=='jobs'||scheduleInPeriod(x.due_date,year,scheduleMode,scheduleMode==='week'?week:month))&&(!filter||x.status===filter)&&(!query||Object.values(x).some(v=>typeof v==='string'&&v.toLowerCase().includes(query.toLowerCase()))))
 },[data,tab,query,filter,year,month,week,scheduleMode,companyId])
 const startDeskPlan=(asset,procedureId,values={})=>{
  setDeskForm(true)
  setShowOem(false)
  setError('')
  setSuccess('')
  setTab('plans')
  const siteContract=data.sites.find(site=>site.id===asset.site_id)?.contract_id
  const contract=data.contracts.find(row=>row.id===siteContract&&row.status==='active'&&
   row.organization_id===asset.organization_id&&row.client_id===asset.client_id)
  setForm({...blankPlan,start_date:new Date().toISOString().slice(0,10),contract_id:contract?.id||'',...values,
   organization_id:asset.organization_id,asset_id:asset.id,procedure_id:procedureId||''})
  setOpen(true)
 }
 const start=()=>{setDeskForm(false);setShowOem(false);setForm(tab==='procedures'?blankProcedure:{...blankPlan,start_date:new Date().toISOString().slice(0,10)});setOpen(true);setError('')}
 const resume=location.state?.resumePlan
 useEffect(()=>{
  if(!resume||!data||initializedAsset.current===resume)return
  const asset=data.assets.find(row=>row.id===resume.asset_id&&row.organization_id===resume.organization_id
   &&row.status==='active'&&(!companyId||row.organization_id===companyId))
  if(!asset||!can('ppm.manage',asset.organization_id))return
  initializedAsset.current=resume
  startDeskPlan(asset,resume.procedure_id,resume)
 },[data,resume,companyId])
 const submit=async e=>{
  e.preventDefault()
  if(saving.current||busy||(tab==='plans'&&!canSubmitPlan))return
  saving.current=true
  setBusy(true);setError('');setSuccess('')
  try{
   const kind=tab==='procedures'?'procedure':'plan'
   const procedure=suggestedProcedures.find(p=>p.id===form.procedure_id)
   const payload=kind==='plan'&&procedure?.status==='draft'?{...form,allow_draft_procedure:true}:form
   const id=await ppmAction(kind,null,'create',payload)
   setOpen(false)
   if(kind==='plan'){
    setDeskForm(false)
    openDeskAsset(form.asset_id,{replace:true})
    setSuccess(L('تم حفظ الخطة لهذه المعدة.','Plan saved for this asset.'))
    await load()
    return
   }
   navigate('/ppm/procedure/'+id,{state:contextAllowed?{ppmAssetId:createForAsset}:null})
  }
  catch(e){setError(e.message)}finally{saving.current=false;setBusy(false)}
 }
 const run=async(kind,id,command,payload={})=>{
  if(!confirm(t('confirmAction')))return
  setBusy(true);setError('')
  try{await ppmAction(kind,id,command,payload);await load();setSuccess(t('saved'))}catch(e){setError(e.message)}finally{setBusy(false)}
 }
 const selectTab=next=>{setTab(next);setFilter('');setQuery('')}
 const canManage=can('ppm.manage')
 const scheduleReturn='/ppm?'+new URLSearchParams({tab:'jobs',year:String(year),mode:scheduleMode,week:String(week),month:String(month)}).toString()
 const columns=[
  {key:'code',label:t(tab==='jobs'?'jobNumber':tab==='plans'?'planCode':'procedureCode'),render:x=><Link state={tab==='jobs'?{scheduleReturn}:undefined} to={'/ppm/'+(tab==='procedures'?'procedure':tab==='plans'?'plan':'job')+'/'+x.id}>{x.code||x.job_number}</Link>},
  {key:'name',label:t(tab==='procedures'?'procedure':tab==='plans'?'asset':'plan'),render:x=>tab==='procedures'?name(x):tab==='plans'?(data?.assets.find(a=>a.id===x.asset_id)?.asset_tag||'—'):(data?.plans.find(p=>p.id===x.plan_id)?.code||'—')},
  {key:'frequency',label:t(tab==='jobs'?'dueDate':'frequency'),render:x=>tab==='jobs'?x.due_date:t(x.frequency)},
  ...(tab==='jobs'?[{key:'week',label:L('الأسبوع','Week'),render:x=>{
   const item=isoWeek(x.due_date)
   return item?<bdi>{item.year} · {item.label}</bdi>:'—'
  }}]:[]),
  {key:'status',label:t('status'),render:x=><Status value={x.status}/>},

  {key:'actions',label:t('actions'),render:x=><div className="row-actions"><Link className="btn xs secondary" state={tab==='jobs'?{scheduleReturn}:undefined} to={'/ppm/'+(tab==='procedures'?'procedure':tab==='plans'?'plan':'job')+'/'+x.id}>{t('details')}</Link>
   {tab==='plans'&&can('ppm.manage',x.organization_id)&&x.status==='draft'&&procedures.some(p=>p.id===x.procedure_id&&p.status==='approved')&&<button className="btn xs primary" disabled={busy} onClick={()=>run('plan',x.id,'activate')}>{t('activate')}</button>}
   </div>}
 ]
 const today=new Date().toISOString().slice(0,10)
 const scopedJobs=jobs.filter(job=>!companyId||job.organization_id===companyId)
 const annual=scopedJobs.filter(job=>scheduleInPeriod(job.due_date,year,scheduleMode))
 const weeks=weeksInYear(year)
 const monthName=(index,format='long')=>new Intl.DateTimeFormat(lang,{month:format,timeZone:'UTC'}).format(new Date(Date.UTC(year,index,1)))
 return <section className="facility-module">
  <div className="page-head"><h1>{t('ppm')}</h1><div className="row-actions"><button className="btn secondary" onClick={load}>{t('refresh')}</button>{canManage&&['procedures','plans'].includes(tab)&&<button className="btn primary" onClick={start}>{t(tab==='procedures'?'newProcedure':'newPlan')}</button>}</div></div>
  <Notice error={open?'':error} success={success}/>
  <details className="facility-panel">
   <summary><strong>{t('ppmGuideTitle')}</strong></summary>
   <ol className="form-grid" style={{paddingInlineStart:24,marginBlockEnd:0}}>
    {workflowSteps.map(([title,help,key,label])=><li key={title}>
     <strong>{t(title)}</strong>
     <p className="muted">{t(help)}</p>
     {title==='ppmGuideProcedure'&&can('assets.view')&&<Link className="btn xs secondary" to="/asset-library">{t('ppmGuideLibrary')}</Link>}
     {key&&tab!==key&&<button type="button" className="btn xs secondary" onClick={()=>selectTab(key)}>{t(label)}</button>}
    </li>)}
   </ol>
  </details>
  {assetReturn&&<Link to={assetReturn}>{lang==='ar'?'العودة إلى صيانة الجهاز':'Back to device maintenance'}</Link>}
  {data&&createForAsset&&!contextAllowed&&<p role="alert">{lang==='ar'?'يتطلب إنشاء الإجراء صلاحية إدارة الصيانة الوقائية للجهاز في الشركة الحالية.':'Creating this procedure requires preventive maintenance permission for the device in the current company.'}</p>}
  <div className="row-actions module-tabs" role="group" aria-label={t('ppm')}>
   {[['desk',L('حسب المعدة','By asset')],['jobs',t('ppmSchedule')],['procedures',t('ppmProcedures')],['plans',t('ppmPlans')],['device',L('تنفيذ المهام','Task execution')]].map(([key,label])=>
    <button type="button" key={key} className={'btn '+(tab===key?'primary':'secondary')} aria-pressed={tab===key} onClick={()=>selectTab(key)}>{label}</button>)}
  </div>
  {tab==='desk'&&(data?<PreventiveAssetDesk data={data} companyId={companyId} assetId={deskAsset}
   onAsset={openDeskAsset} canPlan={asset=>can('ppm.manage',asset.organization_id)} matchingProcedures={matchingProcedures} onCreatePlan={startDeskPlan}/>:!error&&<p role="status">{t('loading')}</p>)}
  {tab==='jobs'&&<div className="facility-panel">
   <div className="filter-grid">
    <Field label={t('year')}><Select value={String(year)} onChange={v=>{setYear(Number(v));setMonth(0);setWeek(0)}} options={[year-1,year,year+1].map(v=>({value:String(v),label:String(v)}))}/></Field>
    <Field label={L('طريقة عرض الجدول','Schedule view')}><Select value={scheduleMode} onChange={v=>{setScheduleMode(v);setWeek(0);setMonth(0)}} options={[{value:'week',label:L('الأسابيع','Weeks')},{value:'month',label:L('الشهور','Months')}]}/></Field>
    {scheduleMode==='week'?<Field label={L('الأسبوع','Week')}><Select value={String(week)} onChange={v=>setWeek(Number(v))} options={[{value:'0',label:t('all')},...weeks.map(w=>({value:String(w.week),label:w.label+' · '+w.start+' — '+w.end}))]}/></Field>:<Field label={t('month')}><Select value={String(month)} onChange={v=>setMonth(Number(v))} options={[{value:'0',label:t('all')},...Array.from({length:12},(_,i)=>({value:String(i+1),label:monthName(i)}))]}/></Field>}
   </div>
   {scheduleMode==='week'
    ?<PpmWeekSchedule year={year} week={week} onSelect={setWeek} jobs={scopedJobs}
      visibleJobs={rows} scheduleReturn={scheduleReturn} loaded={!!data}/>
    :<div className="stats-grid facility-stats">{Array.from({length:12},(_,i)=><button type="button" key={i} className={'stat-card '+(month===i+1?'active':'')} aria-pressed={month===i+1} onClick={()=>setMonth(month===i+1?0:i+1)}><span>{monthName(i,'short')}</span><strong>{annual.filter(j=>Number(j.due_date.slice(5,7))===i+1).length}</strong></button>)}</div>}
  </div>}
  {tab==='jobs'&&<div className="stats-grid facility-stats">{[['ppmJobs',annual.length],['scheduled',annual.filter(x=>x.status==='scheduled').length],['completed',annual.filter(x=>['completed','approved','closed'].includes(x.status)).length],['closed',annual.filter(x=>x.status==='closed').length]].map(([key,value])=><div className="stat-card" key={key}><span>{t(key)}</span><strong>{value}</strong></div>)}</div>}
  {tab==='device'?(data?<GuidedDevicePPM data={data} lang={lang}/>:!error&&<p>{t('loading')}</p>):tab!=='desk'&&<>
   <div className="facility-panel filter-grid"><Field label={t('search')}><input value={query} onChange={e=>setQuery(e.target.value)}/></Field><Field label={t('status')}><Select value={filter} onChange={setFilter} options={[{value:'',label:t('all')},...(tab==='procedures'?['draft','approved','archived']:tab==='plans'?['draft','active','paused','archived']:['scheduled','assigned','in_progress','completed','approved','closed','cancelled']).map(v=>({value:v,label:t(v)}))]}/></Field></div>
   {!data?<p>{t('loading')}</p>:<DataTable rows={rows} columns={columns} emptyText={t('noData')}/>}
  </>}
  {tab==='jobs'&&data&&<div className="facility-panel"><h3>{t('ppmSchedule')}</h3><div className="form-grid"><Field label={t('frequency')}><p>{t('scheduleNotice')}</p></Field><Field label={t('dueDate')}><p>{annual.length} {t('ppmJobs')}</p></Field></div></div>}
  <Dialog open={open} title={showOem?(lang==='ar'?'إضافة إجراء من دليل المصنع':'Add a manufacturer procedure'):t(tab==='procedures'?'newProcedure':'newPlan')} onClose={showOem?()=>!busy&&setShowOem(false):closeForm}>
   {showOem?<MedicalOemProcedure organizationId={form.organization_id||companyId} asset={tab==='plans'?selectedAsset:contextAsset} busy={busy} setBusy={setBusy}
    onCancel={()=>setShowOem(false)} onSave={id=>navigate('/ppm/procedure/'+id,{state:tab==='plans'?{pendingPlan:form,ppmDeskAsset:form.asset_id}:contextAllowed?{ppmAssetId:createForAsset}:null})}/>:<>

   <form className="facility-form" onSubmit={submit}>
   <Notice error={error}/>
   <div className="form-grid">
    {contextAllowed&&<p className="muted span-2">{t('asset')} · {contextAsset.asset_tag} · {name(contextAsset)}</p>}
    {!deskForm&&!contextAllowed&&<CompanyField label={t('organization')} required><Select required value={form.organization_id} onChange={v=>change('organization_id',v)} options={options(data?.organizations.filter(x=>x.status==='active'&&can('ppm.manage',x.id)),name)}/></CompanyField>}
    {tab==='procedures'?<>
     {['name_ar','name_en'].map(key=><Field key={key} label={t(key==='name_ar'?'nameAr':'nameEn')} required><input name={key} required value={form[key]} onChange={e=>change(key,e.target.value)} onBlur={e=>e.target.value&&focusNextField(e.target)}/></Field>)}
     <Field label={t('category')}><Select value={form.category_id} onChange={v=>change('category_id',v)} options={options(data?.categories.filter(x=>x.organization_id===form.organization_id),name)}/></Field>
     {['manufacturer','model','reference'].map(key=><Field key={key} label={t(key)}><input value={form[key]} onChange={e=>change(key,e.target.value)}/></Field>)}
     <Field label={t('frequency')}><Select value={form.frequency} onChange={v=>change('frequency',v)} options={frequencies.map(v=>({value:v,label:t(v)}))}/></Field>
     <Field label={t('estimatedMinutes')}><input required type="number" min="1" value={form.estimated_minutes} onChange={e=>change('estimated_minutes',e.target.value)}/></Field>
     <div className="span-2">
      <button type="button" className="btn secondary" disabled={busy||!(form.organization_id||companyId)} onClick={()=>setShowOem(true)}>
       {lang==='ar'?'إضافة إجراء من دليل المصنع':'Add a manufacturer procedure'}
      </button>
     </div>
     <p className="muted span-2">{t('ppmManualReferenceHelp')}</p>
     <p className="muted span-2">{t('procedureNotice')}</p>
    </>:<>
     {deskForm&&selectedAsset?<p className="span-2"><strong>{name(selectedAsset)} · <bdi>{selectedAsset.asset_tag}</bdi></strong></p>:
     <Field label={t('asset')} required><Select required value={form.asset_id} onChange={v=>change('asset_id',v)} options={options(data?.assets.filter(x=>x.organization_id===form.organization_id&&x.status==='active'),x=>x.asset_tag+' · '+name(x))}/></Field>}
     <Field label={t('procedure')} required><Select required disabled={!suggestedProcedures.length} value={form.procedure_id} onChange={v=>change('procedure_id',v)} options={suggestedProcedures.map(x=>({value:x.id,label:x.code+' · '+name(x)+' · '+t(x.frequency)+' · '+t(x.status)}))}/></Field>
     {suggestedProcedures.some(p=>p.id===form.procedure_id&&p.status==='draft')&&<p className="muted span-2">{t('ppmPlanApprovalWait')}</p>}
     {selectedAsset&&!suggestedProcedures.length&&<div className="span-2">
      <p className="muted">{t('ppmProcedureMissing')}</p>
      <button type="button" className="btn secondary" onClick={()=>setShowOem(true)}>{L('إضافة إجراء من دليل المصنع','Add a manufacturer procedure')}</button>
     </div>}
     <Field label={t('startDate')} required><input type="date" required value={form.start_date} onChange={e=>change('start_date',e.target.value)}/></Field>
     <details className="span-2 ppm-plan-options">
      <summary>{L('العقد وخيارات التكرار','Contract and interval options')}{form.contract_id&&' · '+(data?.contracts.find(row=>row.id===form.contract_id)?.contract_number||'')}</summary>
      <div className="form-grid">
       <Field label={t('contractNumber')}><Select value={form.contract_id} onChange={v=>change('contract_id',v)}
        options={options(data?.contracts.filter(x=>x.organization_id===form.organization_id&&x.client_id===selectedAsset?.client_id),x=>x.contract_number)}/></Field>
       <Field label={t('intervalCount')}><input type="number" min="1" max="100" value={form.interval_count} onChange={e=>change('interval_count',e.target.value)}/></Field>
      </div>
     </details>
    </>}
   </div><FormActions busy={busy} disabled={tab==='plans'&&!canSubmitPlan} onCancel={closeForm}/></form>
   </>}
  </Dialog>
 </section>
}


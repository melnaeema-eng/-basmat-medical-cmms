import MedicalWorkJourney from '../components/MedicalWorkJourney'
import {medicalWorkflowError} from '../lib/medicalJourney'
import {NextActionCard,StageSection} from '../components/MaintenanceFocus'
import {maintenanceAction,checklistFocus} from '../lib/maintenanceFocus'
import OwnerBrand,{useOwnerIdentity} from '../components/OwnerBrand'
import {useEffect,useState} from 'react'
import {Link,useLocation,useNavigate,useParams} from 'react-router-dom'
import {useAuth} from '../context/AuthContext'
import {useLanguage} from '../i18n/LanguageContext'
import {loadPPM,loadPPMDirectory,loadPPMHistory,ppmAction,frequencies} from '../lib/ppm'
import {loadMyExecutionPackages,loadExecutionAttachments,uploadExecutionEvidence,openExecutionEvidence} from '../lib/maintenanceExecution'
import {medicalOemAction} from '../components/MedicalOemProcedure'
import {emitNotificationRefresh} from '../lib/notifications'
import {Field,Select,Notice,Status} from '../components/FacilityFields'
const blankStep={title_ar:'',title_en:'',instructions_ar:'',instructions_en:'',task_type:'inspection',response_type:'pass_fail',required:true,unit:'',min_value:'',max_value:'',safety_notes:'',tools:'',materials:'',reference:''}
export default function PPMDetails(){
 const {kind,id}=useParams(),navigate=useNavigate(),{can,user}=useAuth(),{t,lang}=useLanguage()
 const routeState=useLocation().state
 const ppmDeskAsset=routeState?.ppmDeskAsset
 const ppmAssetId=routeState?.ppmAssetId
 const pendingPlan=routeState?.pendingPlan
 const [oemReference,setOem]=useState(null),[reviewComment,setReviewComment]=useState(''),[oemChecked,setOemChecked]=useState(false)
 const [data,setData]=useState(null),[directory,setDirectory]=useState([]),[history,setHistory]=useState([]),[error,setError]=useState(''),[success,setSuccess]=useState(''),[busy,setBusy]=useState(false)
 const [editingStep,setEditingStep]=useState(null),[step,setStep]=useState(blankStep),[inputs,setInputs]=useState({}),[assignee,setAssignee]=useState(''),[through,setThrough]=useState(new Date(new Date().getFullYear(),11,31).toISOString().slice(0,10)),[reason,setReason]=useState(''),[executionPkg,setExecutionPkg]=useState(null),[executionEvidence,setExecutionEvidence]=useState([]),[uploadingEvidence,setUploadingEvidence]=useState(false),[reviewStep,setReviewStep]=useState(null)
 const load=async()=>{
  setError('')
  try{
   const [bundle,people,events]=await Promise.all([loadPPM(),loadPPMDirectory(),loadPPMHistory(kind,id)])
   setData(bundle);setDirectory(people);setHistory(events)
  }catch(e){setError(e.message)}
 }
 useEffect(()=>{setReviewStep(null);load()},[kind,id])
 const row=(kind==='procedure'?data?.procedures:kind==='plan'?data?.plans:data?.jobs)?.find(x=>x.id===id)
 const ownerIdentity=useOwnerIdentity({organizationId:row?.organization_id,clientId:row?.client_id,contractId:row?.contract_id,assetId:row?.asset_id})
 const oem=oemReference?.procedure_id===id?oemReference:null
 const importedOem=kind==='procedure'&&row?.source_type==='oem'&&!row.master_template_id
 useEffect(()=>{
  if(!importedOem)return
  let active=true
  medicalOemAction('reference',{p_procedure:id}).then(value=>{if(active)setOem(value)},e=>{if(active)setError(e.message)})
  return()=>{active=false}
 },[importedOem,id])
 const planProcedure=kind==='plan'?data?.procedures.find(p=>p.id===row?.procedure_id):null
 const linkedPlan=kind==='procedure'?data?.plans.find(p=>p.id===routeState?.linkedPlanId&&p.procedure_id===id):null
 const deskAsset=ppmDeskAsset||row?.asset_id||linkedPlan?.asset_id
 const scheduleReturn=kind==='job'&&typeof routeState?.scheduleReturn==='string'
  &&routeState.scheduleReturn.startsWith('/ppm?tab=jobs&')?routeState.scheduleReturn:null
 const backToDesk=scheduleReturn||(deskAsset?'/ppm?asset='+encodeURIComponent(deskAsset):'/ppm')

 const manager=row&&can('ppm.manage',row.organization_id),approver=row&&can('ppm.approve',row.organization_id)
 const executor=row&&can('ppm.execute',row.organization_id)&&row.assigned_to===user?.id
 const name=x=>lang==='ar'?x?.name_ar||x?.name_en||x?.name:x?.name_en||x?.name_ar||x?.name
 const options=(rows,label)=>[{value:'',label:t('select')},...(rows||[]).map(x=>({value:x.id,label:label(x)}))]
 const run=async(command,payload={},target=kind)=>{
  if(busy)return
  if(['archive','approve','close','reject','generate','activate'].includes(command)&&!confirm(t('confirmAction')))return
  setBusy(true);setError('');setSuccess('')
  try{
   const result=await ppmAction(target,id,command,payload)
   if(command==='revise'){navigate('/ppm/procedure/'+result);return}
   await load();setSuccess(t('saved'))
   if(['add_step','update_step','delete_step'].includes(command)){setStep(blankStep);setEditingStep(null)}
  }catch(e){
   if(e.message==='Invalid job transition'){
    await load()
    setError(lang==='ar'?'تغيّرت حالة المهمة منذ فتح الصفحة. تم تحديثها؛ اتبع الإجراء المتاح للحالة الحالية.':'The job status changed after this page opened. It has been refreshed; use the action available for its current status.')
   }else setError(medicalWorkflowError(e,lang))
  }finally{setBusy(false)}
 }
 const reviewOem=async decision=>{
  if(busy||!oem||reviewComment.trim().length<5||(decision==='approve'&&!oemChecked))return
  setBusy(true);setError('');setSuccess('')
  try{
   await medicalOemAction('review',{p_procedure:id,p_decision:decision,p_comment:reviewComment,
    p_attestations:{original:oemChecked,model:oemChecked,steps:oemChecked}})
   emitNotificationRefresh()
   setOem(await medicalOemAction('reference',{p_procedure:id}))
   await load()
   setSuccess(t('saved'))
   setReviewComment('');setOemChecked(false)
  }catch(e){
   const message=lang==='ar'?{
    OEM_INDEPENDENT:'اعتماد دليل المصنع يتطلب مراجعًا مخوّلًا غير منشئ الإجراء.',
    OEM_STEP_SOURCE:'أكمل تعليمات الخطوات ومراجعها من دليل المصنع.',
    OEM_REVIEW_REQUIRED:'أضف ملاحظات المراجعة وأكّد مطابقة الدليل للموديل والخطوات.'
   }[e.message]:null
   setError(message||e.message)
  }finally{setBusy(false)}
 }
 const button=(command,enabled,payload={},primary=false)=>enabled?<button type="button" disabled={busy} className={'btn '+(primary?'primary':'secondary')} onClick={()=>run(command,payload)}>{t(command)}</button>:null
 const details=(items)=><div className="form-grid">{items.map(([key,value])=><div key={key}><span className="muted">{t(key)}</span><p>{value??'—'}</p></div>)}</div>
 const steps=kind==='procedure'?data?.steps.filter(x=>x.procedure_id===id).sort((a,b)=>a.seq-b.seq)||[]:kind==='job'?(row?.procedure_snapshot?.steps||[]):[]
 const results=data?.results.filter(x=>x.job_id===id)||[]
 const resultFor=stepId=>results.find(x=>x.step_id===stepId)
 const focus=checklistFocus(steps,results)
 const nextAction=kind==='job'&&row?maintenanceAction({kind:'ppm',status:row.status,assigned:!!row.assigned_to,technician:directory.find(x=>x.id===row.assigned_to)?.full_name,lang,integrated:false,steps,results}):null
 const showApprovalJourney=kind==='job'&&['approved','closed'].includes(row?.status)
 const journeyAsset=row?{...data?.assets.find(a=>a.id===row.asset_id),asset_id:row.asset_id,organization_id:row.organization_id,client_id:row.client_id||data?.assets.find(a=>a.id===row.asset_id)?.client_id}:null
 const update=(stepId,key,value)=>setInputs(old=>({...old,[stepId]:{...old[stepId],[key]:value}}))
 const resultField=(s,key)=>inputs[s.id]?.[key]??resultFor(s.id)?.[key]??''
 const completedStepCount=steps.filter(s=>!!resultFor(s.id)).length
 const activeJobStep=kind==='job'?(reviewStep?steps.find(s=>s.id===reviewStep):focus.next):null
 const loadPpmExecutionEvidence=async()=>{
  if(kind!=='job'||!row?.work_order_id){
   setExecutionPkg(null);setExecutionEvidence([]);return
  }
  const packages=await loadMyExecutionPackages()
  const pkg=(packages||[]).find(x=>
   (x.source_job_type==='facility_ppm'&&x.source_job_id===row.id)||
   x.source_job_id===row.id
  )||null
  setExecutionPkg(pkg)
  if(pkg){
   const rows=await loadExecutionAttachments(pkg.id)
   setExecutionEvidence(rows||[])
  }else setExecutionEvidence([])
 }
 useEffect(()=>{
  if(kind==='job'&&row?.work_order_id)loadPpmExecutionEvidence().catch(e=>setError(e.message))
 },[kind,row?.id,row?.work_order_id])

 const uploadPpmPhoto=async(file)=>{
  if(!file||!activeJobStep)return
  if(!executionPkg){
   setError('PPM execution package is not available for this work order.')
   return
  }
  if(!String(file.type||'').startsWith('image/')){
   setError('Photo evidence must be an image file.')
   return
  }
  setUploadingEvidence(true);setError('');setSuccess('')
  try{
   await uploadExecutionEvidence(executionPkg,activeJobStep.seq,file)
   await loadPpmExecutionEvidence()
   setSuccess(lang==='ar'?'تم رفع صورة الإثبات بنجاح.':'Photo evidence uploaded successfully.')
  }catch(e){
   setError(e.message)
  }finally{
   setUploadingEvidence(false)
  }
 }
 const stepEvidence=s=>executionEvidence.filter(x=>Number(x.step_seq)===Number(s?.seq))
 const saveResult=async s=>{
  if(busy)return
  const result=resultField(s,'result')
  if(!result)return
  setBusy(true);setError('');setSuccess('')
  try{
   await ppmAction('job',id,'result',{
    step_id:s.id,
    result,
    reading:resultField(s,'reading'),
    comment:resultField(s,'comment')
   })

   await load()
   setReviewStep(null)
   setSuccess(t('saved'))
  }catch(e){
   setError(e.message)
  }finally{
   setBusy(false)
  }
 }
 const followup=async s=>{
  if(!confirm(t('confirmAction')))return
  setBusy(true);setError('')
  try{const requestId=await ppmAction('job',id,'followup',{step_id:s.id});await load();setSuccess(t('saved'))}
  catch(e){setError(e.message)}finally{setBusy(false)}
 }
 const stepForm=async e=>{e.preventDefault();await run(editingStep?'update_step':'add_step',{...step,...(editingStep?{step_id:editingStep}:{})})}
 const editStep=s=>{setEditingStep(s.id);setStep({...blankStep,...s,min_value:s.min_value??'',max_value:s.max_value??''})}
 const deleteStep=s=>{if(confirm(t('confirmAction')))run('delete_step',{step_id:s.id})}
 return <section className="facility-module">
  <div className="page-head"><div><Link to={ppmAssetId?'/medical-asset-cockpit?ppmAsset='+encodeURIComponent(ppmAssetId):backToDesk}>← {ppmAssetId?(lang==='ar'?'العودة إلى صيانة الجهاز':'Back to device maintenance'):t('ppm')}</Link><h1>{row?.code||row?.job_number||t('loading')}</h1><p className="muted">{row&&t(row.frequency||'')}{row?.version?' · '+t('version')+' '+row.version:''}</p></div><button className="btn secondary" onClick={load}>{t('refresh')}</button></div>
  <Notice error={error} success={success}/>
  <OwnerBrand identity={ownerIdentity} lang={lang}/>
  {!row?data?<p>{t('noData')}</p>:<p>{t('loading')}</p>:<>
   <div className="facility-panel">
    <h3>{t(kind)}</h3>
    {kind==='procedure'?details([['nameAr',row.name_ar],['nameEn',row.name_en],['frequency',t(row.frequency)],['category',name(data.categories.find(x=>x.id===row.category_id))],['manufacturer',row.manufacturer],['model',row.model],['reference',row.reference],['estimatedMinutes',row.estimated_minutes],['status',t(row.status)]]):
    kind==='plan'?details([['asset',data.assets.find(x=>x.id===row.asset_id)?.asset_tag],['procedure',data.procedures.find(x=>x.id===row.procedure_id)?.code],['frequency',t(row.frequency)],['startDate',row.start_date],['nextDue',row.next_due],['intervalCount',row.interval_count],['status',t(row.status)]]):
    details([['asset',data.assets.find(x=>x.id===row.asset_id)?.asset_tag],['plan',data.plans.find(x=>x.id===row.plan_id)?.code],['dueDate',row.due_date],['status',t(row.status)],['assignedTo',directory.find(x=>x.id===row.assigned_to)?.full_name||t('noAssignee')],['workOrder',row.work_order_id?<Link to={'/corrective/work_order/'+row.work_order_id}>{data.workOrders?.find(x=>x.id===row.work_order_id)?.work_order_number||row.work_order_id}</Link>:'—'],['version',row.procedure_snapshot?.version]])}
    {kind==='procedure'&&<p className="muted">{t('procedureNotice')}</p>}
    {linkedPlan&&<Link className="btn secondary" to={'/ppm/plan/'+linkedPlan.id}>{lang==='ar'?'العودة إلى الخطة المرتبطة':'Return to linked plan'} · {linkedPlan.code}</Link>}
    {kind==='procedure'&&manager&&pendingPlan?.organization_id===row.organization_id&&['draft','approved'].includes(row.status)&&
     <Link className="btn primary" to={backToDesk} state={{resumePlan:{...pendingPlan,procedure_id:row.id}}}>{lang==='ar'?'متابعة خطة المعدة':'Continue asset plan'}</Link>}
    {kind==='procedure'&&!pendingPlan&&importedOem&&manager&&!linkedPlan&&<Link className="btn secondary" to="/ppm?tab=plans">
      {t('ppmPlans')}
    </Link>}
    {kind==='procedure'&&row.status==='approved'&&ppmAssetId&&manager&&<Link className="btn primary" to={'/medical-asset-cockpit?ppmAsset='+encodeURIComponent(ppmAssetId)}>
      {lang==='ar'?'متابعة إعداد خطة الجهاز':'Continue to device plan setup'}
    </Link>}
   </div>
   {kind==='procedure'&&<>
    {oem&&<div className="facility-panel">
     <h3>{lang==='ar'?'مرجع المصنع ومراجعته':'Manufacturer reference and review'}</h3>
     <p>{oem.document_title} · {oem.document_revision} · {oem.frequency_reference}</p>
     {oem.source_url?.startsWith('https://')&&<a href={oem.source_url} target="_blank" rel="noopener noreferrer">{lang==='ar'?'فتح دليل المصنع':'Open manufacturer manual'}</a>}
     {oem.review_comment&&<p>{oem.review_comment}</p>}
     {row.status==='draft'&&oem.review_status==='pending'&&oem.created_by===user?.id&&<p>{lang==='ar'?'يتولى المراجعة مستخدم مخوّل آخر.':'Another authorized user must review this source.'}</p>}
     {row.status==='draft'&&oem.review_status==='pending'&&oem.created_by!==user?.id&&approver&&<div className="form-grid">
      <Field label={lang==='ar'?'ملاحظات المراجعة':'Review comments'}><textarea value={reviewComment} onChange={e=>setReviewComment(e.target.value)}/></Field>
      <label><input type="checkbox" checked={oemChecked} onChange={e=>setOemChecked(e.target.checked)}/>{lang==='ar'?'راجعت أصالة دليل المصنع ومطابقته للموديل وصحة الخطوات.':'I verified the original manufacturer manual, the model match, and the procedure steps.'}</label>
      <div className="row-actions">
       <button type="button" className="btn primary" disabled={busy||!steps.length||!oemChecked||reviewComment.trim().length<5} onClick={()=>reviewOem('approve')}>{t('approve')}</button>
       <button type="button" className="btn secondary" disabled={busy||reviewComment.trim().length<5} onClick={()=>reviewOem('reject')}>{t('reject')}</button>
      </div>
     </div>}
    </div>}

    <div className="facility-panel"><h3>{t('checklist')}</h3>
     {steps.map(s=><div key={s.id} className="facility-panel" style={{marginBlock:'12px'}}><strong>{s.seq}. {name({name_ar:s.title_ar,name_en:s.title_en})}</strong><p>{lang==='ar'?s.instructions_ar:s.instructions_en}</p>{details([['taskType',t(s.task_type)],['responseType',t(s.response_type)],['required',s.required?'✓':'—'],['unit',s.unit],['minValue',s.min_value],['maxValue',s.max_value],['safetyNotes',s.safety_notes],['tools',s.tools],['materials',s.materials],['reference',s.reference]])}{manager&&row.status==='draft'&&<div className="row-actions"><button className="btn xs secondary" onClick={()=>editStep(s)}>{t('editStep')}</button><button className="btn xs danger-soft" onClick={()=>deleteStep(s)}>{t('deleteStep')}</button></div>}</div>)}
     {!steps.length&&<p>{t('noData')}</p>}
     {manager&&row.status==='draft'&&<form className="facility-form" onSubmit={stepForm}><h3>{t(editingStep?'editStep':'addStep')}</h3><div className="form-grid">
      {['title_ar','title_en','instructions_ar','instructions_en','safety_notes','tools','materials','reference'].map(key=><Field key={key} label={t(({title_ar:'nameAr',title_en:'nameEn',instructions_ar:'instructionsAr',instructions_en:'instructionsEn',safety_notes:'safetyNotes'})[key]||key)} required={['title_ar','title_en'].includes(key)||(importedOem&&key==='reference')}><textarea required={['title_ar','title_en'].includes(key)||(importedOem&&key==='reference')} value={step[key]} onChange={e=>setStep(f=>({...f,[key]:e.target.value}))}/></Field>)}
      <Field label={t('taskType')}><Select value={step.task_type} onChange={v=>setStep(f=>({...f,task_type:v}))} options={['inspection','cleaning','lubrication','adjustment','test','replacement','safety','other'].map(x=>({value:x,label:t(x)}))}/></Field>
      <Field label={t('responseType')}><Select value={step.response_type} onChange={v=>setStep(f=>({...f,response_type:v}))} options={['pass_fail','reading','text'].map(x=>({value:x,label:t(x)}))}/></Field>
      <Field label={t('unit')}><input value={step.unit} onChange={e=>setStep(f=>({...f,unit:e.target.value}))}/></Field>
      <Field label={t('minValue')}><input type="number" step="any" value={step.min_value} onChange={e=>setStep(f=>({...f,min_value:e.target.value}))}/></Field>
      <Field label={t('maxValue')}><input type="number" step="any" value={step.max_value} onChange={e=>setStep(f=>({...f,max_value:e.target.value}))}/></Field>
      <label><input type="checkbox" checked={step.required} onChange={e=>setStep(f=>({...f,required:e.target.checked}))}/>{t('required')}</label>
     </div><div className="row-actions"><button disabled={busy} className="btn primary" type="submit">{t(editingStep?'save':'addStep')}</button>{editingStep&&<button type="button" className="btn secondary" onClick={()=>{setEditingStep(null);setStep(blankStep)}}>{t('cancel')}</button>}</div></form>}
     {manager&&<div className="row-actions">{button('approve',!importedOem&&row.status==='draft'&&steps.length>0,{},true)}{button('revise',row.status==='approved')}{button('archive',['draft','approved'].includes(row.status))}</div>}
    </div>
   </>}
   {kind==='plan'&&<>
    {planProcedure&&planProcedure.status!=='approved'&&['draft','paused'].includes(row.status)&&<div className="facility-panel">
     <p>{t('ppmPlanApprovalWait')}</p>
     <Link className="btn secondary" to={'/ppm/procedure/'+planProcedure.id} state={{linkedPlanId:row.id}}>{t('ppmOpenProcedure')} · {planProcedure.code}</Link>
    </div>}
    <div className="facility-panel"><h3>{t('actions')}</h3><div className="row-actions">{button('activate',manager&&planProcedure?.status==='approved'&&['draft','paused'].includes(row.status),{},true)}{button('pause',manager&&row.status==='active')}{button('archive',manager&&['draft','paused'].includes(row.status))}</div></div>
    {manager&&row.status==='active'&&<div className="facility-panel"><h3>{t('generate')}</h3><p className="muted">{t('scheduleNotice')}</p><Field label={t('throughDate')}><input type="date" value={through} onChange={e=>setThrough(e.target.value)}/></Field><div className="row-actions">{button('generate',true,{through_date:through},true)}</div></div>}
    <div className="facility-panel"><h3>{t('ppmJobs')}</h3>{data.jobs.filter(x=>x.plan_id===id).sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(j=><div key={j.id} className="row-actions" style={{padding:'8px 0'}}><Link to={'/ppm/job/'+j.id}>{j.job_number}</Link><span>{j.due_date}</span><Status value={j.status}/></div>)}</div>
   </>}
   {kind==='job'&&<>
    {showApprovalJourney?<MedicalWorkJourney compact refreshKey={data} asset={journeyAsset} jobs={[row]} onRefresh={load}/>:<NextActionCard action={nextAction} lang={lang}/>}
    <div className="facility-panel"><h3>{t('actions')}</h3>
     <StageSection completed={!!row.assigned_to} label={lang==='ar'?'الإسناد وتغيير الفني':'Assignment and technician changes'}>     {manager&&['scheduled','assigned'].includes(row.status)&&<div className="form-grid"><Field label={t('assignedTo')}><Select value={assignee} onChange={setAssignee} options={options(directory.filter(x=>x.organization_id===row.organization_id),x=>x.full_name||x.email)}/></Field><div className="row-actions">{button('assign',!!assignee,{user_id:assignee},true)}</div></div>}</StageSection>
     <div className="row-actions">{button('start',executor&&row.status==='assigned',{},true)}{button('complete',executor&&row.status==='in_progress'&&steps.filter(s=>s.required).every(s=>resultFor(s.id)),{},true)}{button('approve',approver&&row.status==='completed',{},true)}</div>
     {manager&&row.status==='completed'&&<><Field label={t('reason')}><textarea value={reason} onChange={e=>setReason(e.target.value)}/></Field>{button('reject',reason.trim().length>=5,{reason})}</>}
     <p className="muted">{t('executionNotice')}</p>
    </div>
    <StageSection completed={row.status!=='in_progress'} label={lang==='ar'?'إجراءات الصيانة ونتائجها':'Maintenance steps and results'}>    <div className="facility-panel"><h3>{lang==='ar'?'إجراء الصيانة الحالي':'Current maintenance step'}</h3>
     {!steps.length?<p>{t('noData')}</p>:<>
      <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap',marginBottom:12}}>
       <strong>{lang==='ar'?'الخطوات المسجلة':'Recorded steps'}: {completedStepCount} / {steps.length}</strong>
       <span className="muted">{lang==='ar'?'يظهر الإجراء التالي بعد الحفظ':'The next step appears after saving'}</span>
      </div>
      <div style={{height:8,borderRadius:99,background:'#e8edf3',overflow:'hidden',marginBottom:14}}>
       <div style={{height:'100%',width:`${steps.length?Math.round(completedStepCount/steps.length*100):0}%`,background:'currentColor',opacity:.65}}/>
      </div>
      {activeJobStep&&<div className="facility-panel" style={{marginBlock:'12px'}}>
       <strong>{activeJobStep.seq}. {name({name_ar:activeJobStep.title_ar,name_en:activeJobStep.title_en})}</strong>
       <p>{lang==='ar'?activeJobStep.instructions_ar:activeJobStep.instructions_en}</p>
       {details([['safetyNotes',activeJobStep.safety_notes],['tools',activeJobStep.tools],['materials',activeJobStep.materials],['unit',activeJobStep.unit],['minValue',activeJobStep.min_value],['maxValue',activeJobStep.max_value]])}
       {/* PPM PHOTO EVIDENCE UI */}
       {executor&&row.status==='in_progress'&&<div className="facility-panel" style={{marginTop:12}}>
        <strong>{lang==='ar'?'صورة إثبات':'Photo evidence'}</strong>
        <p className="muted">{lang==='ar'?'ارفع صورة واضحة لهذه الخطوة قبل إنهاء الصيانة.':'Upload a clear photo for this step before completing the maintenance.'}</p>
        <div className="row-actions" style={{alignItems:'center',flexWrap:'wrap'}}>
         <label className={'btn secondary '+(uploadingEvidence?'disabled':'')} style={{cursor:uploadingEvidence?'not-allowed':'pointer'}}>
          {uploadingEvidence?(lang==='ar'?'جاري الرفع...':'Uploading...'):(lang==='ar'?'📷 التقاط / رفع صورة':'📷 Take / Upload Photo')}
          <input
           type="file"
           accept="image/jpeg,image/png,image/webp"
           capture="environment"
           disabled={uploadingEvidence||!executionPkg}
           style={{display:'none'}}
           onChange={e=>{const f=e.target.files?.[0];if(f)uploadPpmPhoto(f);e.target.value=''}}
          />
         </label>
         {!executionPkg&&<span className="muted">{lang==='ar'?'لا توجد حزمة تنفيذ مرتبطة بأمر العمل.':'No execution package is linked to this work order.'}</span>}
        </div>
        {stepEvidence(activeJobStep).length>0&&<div style={{marginTop:10}}>
         <strong>✓ {lang==='ar'?'تم إرفاق الإثبات':'Evidence attached'}</strong>
         <div className="row-actions" style={{marginTop:8,flexWrap:'wrap'}}>
          {stepEvidence(activeJobStep).map(x=><button type="button" key={x.id} className="btn xs secondary" onClick={()=>openExecutionEvidence(x)}>
           {x.file_name||('Evidence '+x.id)}
          </button>)}
         </div>
        </div>}
       </div>}
       {executor&&row.status==='in_progress'?<div className="form-grid">
        <Field label={t('result')}><Select value={resultField(activeJobStep,'result')} onChange={v=>update(activeJobStep.id,'result',v)} options={[{value:'',label:t('select')},...['pass','fail',...(activeJobStep.required?[]:['na'])].map(v=>({value:v,label:t(v)}))]}/></Field>
        {activeJobStep.response_type==='reading'&&<Field label={t('reading')}><input type="number" step="any" value={resultField(activeJobStep,'reading')} onChange={e=>update(activeJobStep.id,'reading',e.target.value)}/></Field>}
        <Field label={t('comment')}><textarea value={resultField(activeJobStep,'comment')} onChange={e=>update(activeJobStep.id,'comment',e.target.value)}/></Field>
        <div className="row-actions"><button type="button" disabled={busy||!resultField(activeJobStep,'result')} className="btn primary" onClick={()=>saveResult(activeJobStep)}>{lang==='ar'?'حفظ والتالي':'Save & Next'}</button></div>
       </div>:<p><Status value={resultFor(activeJobStep.id)?.result||'not_submitted'}/> {resultFor(activeJobStep.id)?.reading??''} {resultFor(activeJobStep.id)?.comment||''}</p>}
       {resultFor(activeJobStep.id)?.result==='fail'&&(manager||executor)&&<div className="row-actions">
        {data.followups.find(f=>f.job_id===id&&f.step_id===activeJobStep.id)?<Link to={'/corrective/request/'+data.followups.find(f=>f.job_id===id&&f.step_id===activeJobStep.id).request_id}>{t('followupCreated')}</Link>:<button type="button" disabled={busy} className="btn secondary" onClick={()=>followup(activeJobStep)}>{t('followup')}</button>}
       </div>}
      </div>}

     </>}
     <p className="muted">{t('qaNotice')}</p>
    </div></StageSection>
    {focus.failed.map(s=><div className="maintenance-focus-failure" key={s.id} role="alert"><strong>{lang==='ar'?'نتيجة فاشلة تحتاج متابعة: ':'Failed result needs follow-up: '}{name({name_ar:s.title_ar,name_en:s.title_en})}</strong><p>{resultFor(s.id)?.comment}</p>{(manager||executor)&&<div className="row-actions">{data.followups.find(f=>f.job_id===id&&f.step_id===s.id)?<Link to={'/corrective/request/'+data.followups.find(f=>f.job_id===id&&f.step_id===s.id).request_id}>{t('followupCreated')}</Link>:<button disabled={busy} className="btn secondary" onClick={()=>followup(s)}>{t('followup')}</button>}</div>}</div>)}
    {focus.completed.length>0&&<StageSection completed label={(lang==='ar'?'الخطوات المسجلة السابقة':'Previously recorded steps')+' ('+focus.completed.length+')'}>{focus.completed.map(s=><div className="maintenance-saved-step" key={s.id}><strong>{s.seq}. {name({name_ar:s.title_ar,name_en:s.title_en})}</strong><p><Status value={resultFor(s.id)?.result}/> {resultFor(s.id)?.reading??''} {resultFor(s.id)?.comment}</p>{stepEvidence(s).map(x=><button type="button" key={x.id} className="btn secondary" onClick={()=>openExecutionEvidence(x)}>{x.file_name||t('evidence')}</button>)}{executor&&row.status==='in_progress'&&<button type="button" className="btn secondary" onClick={()=>setReviewStep(s.id)}>{lang==='ar'?'مراجعة وتعديل النتيجة':'Review and edit result'}</button>}</div>)}</StageSection>}

   </>}
   <StageSection completed label={lang==='ar'?'سجل الخطوات السابقة':'Previous steps'}>   <div className="facility-panel"><h3>{t('history')}</h3>{history.map(e=><div key={e.id} style={{padding:'8px 0',borderBottom:'1px solid #ddd'}}><strong>{t(e.action)}</strong><p className="muted">{new Date(e.created_at).toLocaleString(lang)}</p>{e.details?.reason&&<p>{e.details.reason}</p>}</div>)}</div></StageSection>
  </>}
 </section>
}



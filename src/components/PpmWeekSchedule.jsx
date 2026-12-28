import {Link} from 'react-router-dom'
import {useLanguage} from '../i18n/LanguageContext'
import {weekCounts, weeksInYear} from '../lib/ppmWeekCalendar'

export default function PpmWeekSchedule({year, week, onSelect, jobs, visibleJobs, scheduleReturn, loaded}) {
 const {lang, t}=useLanguage()
 const ar=lang==='ar'
 const weeks=weeksInYear(year)
 const counts=weekCounts(jobs,year)
 const selected=weeks.find(item=>item.week===week)

 return <>
  <p className="muted">{ar
   ? `الجدول السنوي: ${weeks.length} أسبوعًا (من الاثنين إلى الأحد). اختر أسبوعًا لفتح مهامه.`
   : `Annual schedule: ${weeks.length} weeks (Monday–Sunday). Select a week to open its jobs.`}</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(100px,1fr))',gap:8}}>
   {weeks.map(item=>{
    const count=counts.get(item.week)||0
    return <button type="button" key={item.week} aria-pressed={week===item.week}
     aria-label={`${item.label} · ${item.start} — ${item.end} · ${count}`}
     title={`${item.start} — ${item.end}`} className={`btn ${week===item.week?'primary':'secondary'}`}
     onClick={()=>onSelect(week===item.week?0:item.week)}>
     <bdi>{item.label}</bdi><span style={{display:'block'}}>{count}</span>
    </button>
   })}
  </div>
  {selected&&<div>
   <p role="status"><bdi>{selected.label} · {selected.start} — {selected.end}</bdi></p>
   {!loaded?<p>{t('loading')}</p>:visibleJobs.length>0
    ?<ul aria-label={t('ppmJobs')} style={{display:'flex',flexWrap:'wrap',gap:8,listStyle:'none',padding:0}}>
     {visibleJobs.map(job=><li key={job.id}><Link className="btn xs secondary" to={'/ppm/job/'+job.id}
      state={{scheduleReturn}}><bdi>{job.job_number||job.code}</bdi></Link></li>)}
    </ul>
    :<p className="muted">{ar?'لا توجد مهام مطابقة لهذا الأسبوع.':'No matching jobs this week.'}</p>}
  </div>}
 </>
}

// ISO-8601 calendar weeks (Monday to Sunday), using date-only values in UTC
// so browser locale/timezone cannot move a due date to another week.
const DAY = 86400000
const asDate = value => {
 if(typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))return null
 const d=new Date(value+'T00:00:00Z')
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value?d:null
}
const dateOnly=d=>d.toISOString().slice(0,10)
export function isoWeek(value){
 const d=asDate(value)
 if(!d)return null
 const thursday=new Date(+d+(4-(d.getUTCDay()||7))*DAY)
 const year=thursday.getUTCFullYear()
 const week=Math.ceil(((+thursday-Date.UTC(year,0,1))/DAY+1)/7)
 return {year,week,label:weekLabel(week)}
}
export const weekLabel=week=>'W'+String(week).padStart(2,'0')
export function weeksInYear(year){
 const jan4=new Date(Date.UTC(year,0,4))
 const start=+jan4-((jan4.getUTCDay()||7)-1)*DAY
 const total=isoWeek(year+'-12-28').week
 return Array.from({length:total},(_,i)=>({week:i+1,label:weekLabel(i+1),start:dateOnly(new Date(start+i*7*DAY)),end:dateOnly(new Date(start+(i*7+6)*DAY))}))
}
export function scheduleInPeriod(dueDate,year,mode,period=0){
 if(mode==='week'){
  const wk=isoWeek(dueDate)
  return !!wk&&wk.year===year&&(!period||wk.week===period)
 }
 return !!asDate(dueDate)&&Number(dueDate.slice(0,4))===year&&(!period||Number(dueDate.slice(5,7))===period)
}
export function weekCounts(jobs,year){
 const counts=new Map()
 for(const job of jobs){
  const wk=isoWeek(job.due_date)
  if(wk?.year===year)counts.set(wk.week,(counts.get(wk.week)||0)+1)
 }
 return counts
}

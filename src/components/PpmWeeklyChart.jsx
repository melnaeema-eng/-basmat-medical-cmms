import {useEffect, useState} from 'react'
import {useLanguage} from '../i18n/LanguageContext'
import {supabase} from '../lib/supabaseClient'
import {isoWeek, weeksInYear} from '../lib/ppmWeekCalendar'
import './PpmWeeklyChart.css'

const strings = {
  ar: {
    title: 'الصيانة الوقائية أسبوعيًا (52W)', year: 'السنة', scheduled: 'المجدول',
    completed: 'المنفذ', overdue: 'المتأخر', week: 'الأسبوع',
    note: 'تُحسب المهام حسب أسبوع الاستحقاق، من الاثنين إلى الأحد.',
    loading: 'جارٍ تحميل الجدول السنوي…', empty: 'لا توجد مهام مجدولة لهذه السنة ضمن نطاق صلاحياتك.',
    error: 'تعذر تحميل بيانات الصيانة الأسبوعية.', retry: 'إعادة المحاولة'
  },
  en: {
    title: 'Weekly preventive maintenance (52W)', year: 'Year', scheduled: 'Scheduled',
    completed: 'Completed', overdue: 'Overdue', week: 'Week',
    note: 'Jobs are grouped by their due week, Monday through Sunday.',
    loading: 'Loading the annual schedule…', empty: 'No jobs are scheduled for this year in your scope.',
    error: 'Weekly maintenance data could not be loaded.', retry: 'Retry'
  }
}

const metrics = ['scheduled', 'completed', 'overdue']

export default function PpmWeeklyChart({organizationId, rpc, revision = 0}) {
  const {lang} = useLanguage()
  const labels = strings[lang] || strings.en
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date())
  const current = isoWeek(today)
  const [year, setYear] = useState(current.year)
  const [selected, setSelected] = useState(current.week)
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState(null)
  const requestKey = [organizationId, year, revision, retry].join(':')
  const response = result?.key === requestKey ? result : null

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const {data, error} = await supabase.rpc(rpc, {p_org: organizationId, p_year: year})
        if (error) throw error
        if (active) setResult({key: requestKey, rows: data || []})
      } catch {
        if (active) setResult({key: requestKey, error: true})
      }
    }
    load()
    return () => { active = false }
  }, [organizationId, rpc, year, requestKey])

  const recorded = new Map((response?.rows || []).map(row => [row.week, row]))
  const weeks = weeksInYear(year).map(week => ({
    scheduled: 0, completed: 0, overdue: 0, ...week, ...recorded.get(week.week)
  }))
  const detail = weeks.find(week => week.week === selected) || weeks[0]
  const maximum = Math.max(1, ...weeks.map(week => week.scheduled))
  const hasJobs = weeks.some(week => week.scheduled > 0)
  const number = new Intl.NumberFormat(lang)
  const range = new Intl.DateTimeFormat(lang, {timeZone: 'UTC', day: 'numeric', month: 'short'})
  const describe = week => metrics.map(key => labels[key] + ' ' + number.format(week[key])).join(' · ')

  return <article className="ppm-weekly-chart" aria-label={labels.title}>
    <header>
      <div><h2>{labels.title}</h2><p>{labels.note}</p></div>
      <label>{labels.year} <select value={year} onChange={event => {
        const next = Number(event.target.value)
        setYear(next)
        setSelected(next === current.year ? current.week : 1)
      }}>
        {[current.year - 1, current.year, current.year + 1].map(value =>
          <option key={value} value={value}>{value}</option>
        )}
      </select></label>
    </header>
    {!response && <p role="status">{labels.loading}</p>}
    {response?.error && <p role="alert">{labels.error} <button type="button" className="btn secondary" onClick={() => setRetry(value => value + 1)}>{labels.retry}</button></p>}
    {response?.rows && <>
      <ul className="ppm-weekly-legend">
        {metrics.map(key => <li key={key}><i className={key}/>{labels[key]}</li>)}
      </ul>
      {!hasJobs && <p role="status">{labels.empty}</p>}
      <div className="ppm-weekly-scroll" dir="ltr">
        <div className="ppm-weekly-plot" style={{'--week-count': weeks.length}}>
          {weeks.map(week => <button key={week.week} type="button" className="ppm-weekly-week"
            aria-pressed={detail.week === week.week}
            aria-label={labels.week + ' ' + week.label + ' · ' + describe(week)}
            title={week.label + ' · ' + describe(week)}
            onClick={() => setSelected(week.week)}>
            <span className="ppm-weekly-bars" aria-hidden="true">
              {metrics.map(key => <i className={key} key={key} style={{height: (week[key] / maximum * 100) + '%'}}/>)}
            </span>
            <span className="ppm-weekly-tick">{week.label}</span>
          </button>)}
        </div>
      </div>
      <div className="ppm-weekly-detail" aria-live="polite">
        <strong>{labels.week} <bdi>{detail.label}</bdi></strong>
        <span>{range.formatRange(new Date(detail.start + 'T00:00:00Z'), new Date(detail.end + 'T00:00:00Z'))}</span>
        {metrics.map(key => <span key={key}>{labels[key]} <b>{number.format(detail[key])}</b></span>)}
      </div>
    </>}
  </article>
}

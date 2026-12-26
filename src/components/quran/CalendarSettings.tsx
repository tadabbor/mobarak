'use client'
import {CalendarDays,ChevronDown} from 'lucide-react'
import {t} from '@/lib/i18n'
import {CALENDARS,isCalendar} from '@/lib/calendar'
import {useCalendar} from '@/lib/use-calendar'
export default function CalendarSettings(){
 const {preference,setCalendar,formatDate}=useCalendar()
 const today=new Date()
 const iso=[today.getFullYear(),today.getMonth()+1,today.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
 return <section className="locale-row">
  <h3><CalendarDays size={20} aria-hidden="true"/>{t('calendar.type')}</h3>
  <div className="locale-calendar">
   <select className="resource-select" aria-label={t('calendar.type')} value={preference}
    onChange={e=>{if(isCalendar(e.target.value))setCalendar(e.target.value)}}>
    {CALENDARS.map(id=><option value={id} key={id}>{t(`calendar.${id}`)}</option>)}
   </select>
   <ChevronDown size={16} aria-hidden="true"/>
  </div>
  <div className="locale-detail"><time dateTime={iso}>{formatDate(iso)}</time></div>
 </section>
}

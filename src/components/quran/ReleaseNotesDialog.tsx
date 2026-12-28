'use client'
import {useEffect,useRef,useState} from 'react'
import {Lightbulb,Wrench,Bug,ChevronDown,ShieldCheck,MinusCircle} from 'lucide-react'
import {t,uiDirection} from '@/lib/i18n'
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog'
import {CURRENT_RELEASE,compareRelease,missedReleases,type AppUpdate,type ReleaseChangeKind} from '@/lib/app-releases'
import {toFa} from '@/lib/quran'
import {useCalendar} from '@/lib/use-calendar'
const PAGE_SIZE=5
const ICONS={feature:Lightbulb,improvement:Wrench,fix:Bug,security:ShieldCheck,removed:MinusCircle}
export default function ReleaseNotesDialog({open,onOpenChange,update,onUpdate,onLater,busy=false,error=false,history=false,controls}:{controls?:React.ReactNode;open:boolean;onOpenChange:(open:boolean)=>void;update:AppUpdate|null;onUpdate?:()=>void;onLater?:()=>void;busy?:boolean;error?:boolean;history?:boolean}){
 const {formatDate}=useCalendar()
 const title=useRef<HTMLHeadingElement>(null)
 const [version,setVersion]=useState('')
 const releases=update?.releases??[]
 const missed=missedReleases(releases,CURRENT_RELEASE)
 const entries=history
  ? version ? releases.filter(release=>release.version===version) : releases
  : missed.length ? missed : update?.latest&&compareRelease(update.latest.version,CURRENT_RELEASE)===0 ? [update.latest] : []
 const [visible,setVisible]=useState(PAGE_SIZE)
 const list=useRef<HTMLDivElement>(null)
 const [end,setEnd]=useState<HTMLDivElement|null>(null)
 // Reset the page when the dialog context changes (opening it, or switching
 // to a different history/update view) adjusted here during render instead of
 // in an effect, so the dialog never paints one frame of the previously
 // expanded list.
 const notesContext=`${open}:${history}:${update?.build}`
 const [seenNotesContext,setSeenNotesContext]=useState(notesContext)
 if(seenNotesContext!==notesContext){
  setSeenNotesContext(notesContext)
  if(open){setVisible(PAGE_SIZE);setVersion('')}
 }
 // The catalogue is local. Append only the next batch without moving the
 // scroll container or replacing the release currently being read.
 useEffect(()=>{
  if(!open || !end || !list.current || typeof IntersectionObserver==='undefined')return
  const observer=new IntersectionObserver(items=>{
   if(items.some(item=>item.isIntersecting)){
    observer.disconnect()
    setVisible(Math.min(visible+PAGE_SIZE,entries.length))
   }
  },{root:list.current,rootMargin:'0px 0px 180px'})
  observer.observe(end)
  return ()=>observer.disconnect()
 },[open,end,visible,entries.length])
 return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="release-notes-dialog nice-scroll" dir={uiDirection()}
  onOpenAutoFocus={event=>{
   if(history && title.current){event.preventDefault();title.current.focus()}
  }}>
  <DialogHeader>
   <DialogTitle ref={title} tabIndex={-1}>{history?t('ui.3a0967fbbe'):t('ui.20245d9e19')}</DialogTitle>
   <div className="release-notes-navigation">
    <DialogDescription>
     {update?.channel==='beta'?'Beta':t('ui.457dafcc7b')+' '+toFa(CURRENT_RELEASE)}
     {!history&&missed.length>1?t('ui.449d089d40',{p0:toFa(missed.length)}):''}
    </DialogDescription>
    {history && releases.length>1 && <label className="release-picker">
     <span aria-hidden="true">{version?t('about.version',{version}):t('settings.all')}</span>
     <ChevronDown size={15} aria-hidden="true"/>
     <select aria-label={t('ui.e1280ac99b')} value={version}
     onChange={event=>{setVersion(event.target.value);setVisible(PAGE_SIZE)}}>
     <option value="">{t('settings.all')}</option>
     {releases.map(release=><option key={release.version} value={release.version}>
      {t('about.version',{version:release.version})}
     </option>)}
    </select></label>}
   </div>
  </DialogHeader>
  <div className="release-notes-list nice-scroll" ref={list} key={version} tabIndex={0}>
   {!entries.length&&<p className="text-sm leading-7">{update?.betaNote||t('ui.177aa250df')}</p>}
   {entries.slice(0,visible).map(release=>{
    return <section key={release.version} aria-label={t('ui.bb810c0981',{p0:release.version})}>
     <h3>{t('ui.953819a315')}{' '}{toFa(release.version)}
      <small><time dateTime={release.date}>{formatDate(release.date)}</time></small>
     </h3>
     <p>{toFa(release.title)}</p>
     <ul>{release.changes.map((change,i)=>{
      const kind:ReleaseChangeKind=release.changeKinds?.[i]??'improvement',Icon=ICONS[kind]
      return <li key={i} className="release-change" data-change-kind={kind}>
       <span className="release-change-icon" title={t(`release.${kind}`)}>
        <Icon size={16} aria-hidden="true"/>
        <span className="release-change-label">{t(`release.${kind}`)}</span>
       </span>
       <span>{toFa(change)}</span>
      </li>
     })}</ul>
    </section>
   })}
   {visible<entries.length&&<div ref={setEnd} className="release-notes-more">
    {typeof IntersectionObserver==='undefined'&&<button className="chip" type="button"
     onClick={()=>setVisible(value=>Math.min(value+PAGE_SIZE,entries.length))}>{t('release.more')}</button>}
   </div>}
  </div>
  {error&&<p role="alert" className="text-xs">{t('ui.bfa8430237')}</p>}
  <footer className={controls?'release-history-controls':undefined}>
  {controls}
  <div className="release-notes-actions" data-double={!!onUpdate}><button type="button" className="release-action release-action-secondary" disabled={busy} onClick={()=>{onOpenChange(false);onLater?.()}}>{onUpdate?t('ui.bae3fdab58'):t('ui.313cbecb4d')}</button>{onUpdate&&<button type="button" className="release-action release-action-primary" disabled={busy} onClick={onUpdate}>{busy?t('ui.80516c4adb'):t('ui.2a9c64792a')}</button>}</div>
  </footer>
 </DialogContent></Dialog>
}

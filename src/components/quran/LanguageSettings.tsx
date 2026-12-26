'use client'
import {DictationInput} from './DictationInput'
import {useEffect,useState} from 'react'
import {Download,ChevronDown,Globe2,X} from 'lucide-react'
import ResourcePicker from './ResourcePicker'
import {IconTranslate} from './Ornaments'
import {Dialog,DialogContent,DialogTitle,DialogDescription,DialogClose} from '@/components/ui/dialog'
import {UI_LANGUAGES,languageName,languageLabel,resolveLanguage,uiDirection,setUiLanguage,useUiLanguage,t} from '@/lib/i18n'
import {defaultTranslation,EXTRA_TRANSLATIONS,TRANSLATION_IDS,translationLanguage,type Translator} from '@/lib/translations'
import regions from '@/messages/regions.json'
import {downloadManifest,listDownloadedPacks} from '@/lib/downloads'
import {libraryItems,type LibraryItem} from '@/lib/download-library'
import {useDownloadQueue,runQueue} from './useDownloadQueue'
const SEEN='mubarak.language-suggestion.v1'
export function LanguageOnboarding({onTranslation,knownPersianReader=false}:{onTranslation:(id:Translator)=>void;knownPersianReader?:boolean}){
 useUiLanguage()
 const [suggestion,setSuggestion]=useState<string|null>(null),[preview,setPreview]=useState<Record<string,string>|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 useEffect(()=>{
  if(knownPersianReader)return
  try{if(localStorage.getItem(SEEN)||localStorage.getItem('mubarak.ui-language.v1'))return}catch{return}
  let live=true
  const controller=new AbortController()
  ;(async()=>{
   const tags=navigator.languages?.length?navigator.languages:[navigator.language]
   const device=tags.some(tag=>tag.toLowerCase().split(/[-_]/)[0]==='fa')?'fa':resolveLanguage(tags)
   const timeout=setTimeout(()=>controller.abort(),1500)
   const region=await fetch('/api/language-region',{cache:'no-store',signal:controller.signal}).then(response=>response.ok?response.json():null).catch(()=>null)
   clearTimeout(timeout)
   if(!live)return
   try{if(localStorage.getItem('mubarak.ui-language.v1'))return}catch{}
   const country=region?.country as keyof typeof regions|undefined
   const proposed=country==='IR'&&(!device||device==='en')?'fa':device??(country?regions[country]:null)
   if(!proposed||proposed==='fa'||!UI_LANGUAGES.includes(proposed)){try{localStorage.setItem(SEEN,'1')}catch{};return}
   setSuggestion(proposed)
   try{const messages=await import(`../../messages/${proposed}.json`).then(module=>module.default);if(live)setPreview(messages)}catch{}
  })()
  return()=>{live=false;controller.abort()}
 },[knownPersianReader])
 const dismiss=()=>{try{localStorage.setItem(SEEN,'1')}catch{};setSuggestion(null)}
 async function accept(){if(!suggestion)return;setBusy(true);if(await setUiLanguage(suggestion)){onTranslation(defaultTranslation(suggestion));dismiss()}else setError(t('language.failed'));setBusy(false)}
 const prompt=(key:string)=>preview?.[key]??t(key)
 return <Dialog open={!!suggestion&&!!preview} onOpenChange={open=>{if(!open&&!busy)dismiss()}}>
  <DialogContent dir={uiDirection(suggestion??'fa')} lang={suggestion??undefined} className="language-dialog language-dialog-compact">
   <DialogTitle className="sr-only">{prompt('language.suggestTitle')}</DialogTitle>
   <DialogDescription className="language-question">{prompt('language.suggestBody').replace('{language}',languageName(suggestion??'fa'))}</DialogDescription>
   <div className="language-actions"><button className="chip language-accept min-h-11 px-3" disabled={busy} onClick={accept}>{prompt(busy?'language.loading':'language.accept')}</button><button className="chip language-decline min-h-11 px-3" disabled={busy} onClick={dismiss}>{prompt('language.decline')}</button></div>
   {error&&<p role="status">{error}</p>}
  </DialogContent>
 </Dialog>
}
export default function LanguageSettings({translator,onTranslation}:{translator:Translator;onTranslation:(id:Translator)=>void}){
 const {language,dir}=useUiLanguage(),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[choosing,setChoosing]=useState(false),[query,setQuery]=useState('')
 async function change(next:string){setBusy(true);if(await setUiLanguage(next)){setMessage(t('language.saved'));setChoosing(false)}else setMessage(t('language.failed'));setBusy(false)}
 const included=!EXTRA_TRANSLATIONS.some(item=>item.id===translator)
 return <>
  <section className="locale-row language-settings" dir={dir}>
   <h3><Globe2 size={20} aria-hidden="true"/>{t('language.interface')}</h3>
   <button type="button" aria-label={t('language.interface')} aria-haspopup="dialog" className="resource-select" onClick={()=>{setQuery('');setChoosing(true)}}>
    <span>{languageName(language)}</span><ChevronDown size={16} aria-hidden="true"/>
   </button>
 <Dialog open={choosing} onOpenChange={open=>{if(!busy)setChoosing(open)}}><DialogContent showCloseButton={false} className="resource-picker-dialog language-select-dialog" dir={dir}><div className="language-picker-header"><DialogTitle>{t('language.choose')}</DialogTitle><DialogClose asChild><button type="button" className="icon-btn" aria-label={t('ui.313cbecb4d')}><X size={20}/></button></DialogClose></div><DialogDescription className="sr-only">{t('language.separate')}</DialogDescription><DictationInput type="search" className="resource-select" value={query} aria-label={t('language.choose')} placeholder={t('ui.edd0aba98b')} onChange={event=>setQuery(event.target.value)}/><div className="language-choice-list" dir={dir==='rtl'?'ltr':'rtl'} role="radiogroup" aria-orientation="vertical" aria-label={t('language.interface')}>{UI_LANGUAGES.filter(code=>`${languageLabel(code)} ${languageName(code,language)} ${code}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).map(code=><label key={code} dir={dir} className="language-choice-row choice-row"><span>{languageLabel(code)}</span><input type="radio" name="ui-language-choice" value={code} checked={language===code} disabled={busy} onChange={()=>void change(code)}/></label>)}</div></DialogContent></Dialog>
  </section>
  <section className="locale-row translator-settings">
   <h3><IconTranslate size={20}/>{t('ui.52baa2cbee')}</h3>
   <ResourcePicker compact label={t('ui.37e2fdb79c')} ids={TRANSLATION_IDS.map(id=>'translation:'+id)}
    value={'translation:'+translator} onChange={id=>{setMessage('');onTranslation(id.slice('translation:'.length))}}/>
   <div className="locale-detail">
    <span>{languageName(translationLanguage(translator),language)}</span>
    {included ? <span className="locale-bundled">{t('settings.included')}</span> :
     <TranslationDownload key={translator} id={'translation:'+translator}/>}
   </div>
  </section>
  {message && <p role="status" className="locale-message">{message}</p>}
 </>
}

// Use the same verified inventory, queue and storage limits as Downloads.
function TranslationDownload({id}:{id:string}){
 const queue=useDownloadQueue()
 const [item,setItem]=useState<LibraryItem>()
 const [error,setError]=useState(false)
 const [retry,setRetry]=useState(0)
 useEffect(()=>{
  let live=true
  downloadManifest().then(async manifest=>{
   const files=manifest.groups[id]
   if(!files?.length)throw Error('missing-translation')
   const group={groups:{[id]:files}}
   const saved=await listDownloadedPacks(group)
   const row=libraryItems({surahs:[]},group,saved,[]).find(row=>row.id===id)
   if(live){setItem(row);setError(false)}
  }).catch(()=>{if(live)setError(true)})
  return ()=>{live=false}
 },[id,queue.revision,retry])
 if(error)return <button type="button" onClick={()=>setRetry(n=>n+1)}>{t('language.downloadFailed')}</button>
 if(item?.status==='saved')return <span className="locale-bundled">{t('settings.saved')}</span>
 const current=!!item && queue.title===item.title
 return <>
  <button type="button" disabled={!item || queue.busy} onClick={()=>item && void runQueue([item])}>
   <Download size={15}/>{t(current && queue.busy?'language.downloading':'language.download')}
  </button>
  {current && !queue.busy && queue.message && <span role="status">{t(queue.message)}</span>}
 </>
}

import {useEffect, useId, useRef, useState, type ReactNode} from 'react'
import {ChevronDown} from 'lucide-react'
import {Popover, PopoverTrigger} from '@/components/ui/popover'
import {Content} from '@radix-ui/react-popover'
import {uiDirection} from '@/lib/i18n'

export default function SharePicker({label,value,disabled,multiple,action,children}: {
  label:string; value:string; disabled:boolean; multiple?:boolean; action?:ReactNode; children:ReactNode
}) {
  const [open,setOpen] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(()=>{
    if (!open) return
    const frame=requestAnimationFrame(()=>{
      const root=list.current
      const current=root?.querySelector<HTMLButtonElement>('[aria-pressed=true]') ?? root?.querySelector('button')
      current?.focus({preventScroll:true})
      current?.scrollIntoView({block:'center'})
    })
    return ()=>cancelAnimationFrame(frame)
  },[open])
  return <div className="share-picker">
    {action}
    <span className="sr-only" id={id}>{label}</span>
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className="share-picker-trigger" disabled={disabled} aria-labelledby={id+' '+id+'-value'}>
        <span className="truncate" id={id+'-value'} title={value}>{value}</span><ChevronDown size={16}/>
      </PopoverTrigger>
      {open && <Content ref={list} dir={uiDirection()} aria-label={label}
        className="share-options nice-scroll" data-multiple={!!multiple}
        sideOffset={4} collisionPadding={10}
        onOpenAutoFocus={event=>event.preventDefault()}
        onKeyDown={event=>{
          const items=Array.from(event.currentTarget.querySelectorAll('button'))
          const index=items.indexOf(event.target as HTMLButtonElement)
          const step=multiple ? 5 : 1
          const forward=uiDirection()==='rtl' ? -1 : 1
          const next=({ArrowUp:index-step,ArrowDown:index+step,ArrowRight:index+forward,
            ArrowLeft:index-forward,Home:0,End:items.length-1} as Record<string,number>)[event.key]
          if(next!==undefined){event.preventDefault();items[next]?.focus()}
        }}
        onClick={event=>{if(!multiple && (event.target as Element).closest('button')) setOpen(false)}}>
        {children}
      </Content>}
    </Popover>
  </div>
}

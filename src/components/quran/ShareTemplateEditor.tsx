'use client'

import { useRef } from 'react'
import { RotateCcw } from 'lucide-react'
import { DEFAULT_SHARE_TEMPLATE } from '@/lib/copy-settings'
import { shareVariables } from '@/lib/verse-copy'
import { t, uiDirection } from '@/lib/i18n'

export default function ShareTemplateEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const editor = useRef<HTMLTextAreaElement>(null)
  // Localize the editable text while retaining stable keys across language changes.
  const labels = new Map(shareVariables.map(key=>[t('copy.token.'+key),key]))
  const display = (pattern:string) => pattern.replace(/\{([a-z]+)\}/g,(token,key)=>
    shareVariables.includes(key) ? '{'+t('copy.token.'+key)+'}' : token)
  const save = (pattern:string) => onChange(pattern.replace(/\{([^{}]+)\}/g,(token,label)=>
    labels.has(label) ? '{'+labels.get(label)+'}' : token))
  const insert = (token: string) => {
    const field = editor.current
    if (!field) return
    field.setRangeText(token, field.selectionStart, field.selectionEnd, 'end')
    save(field.value)
    field.focus({preventScroll:true})
  }
  return <div className="share-template">
    <textarea ref={editor} dir={uiDirection()} rows={3} spellCheck={false} aria-label={t('copy.formatCustom')}
      value={display(value)} onChange={event => save(event.target.value)} />
    <div className="flex min-w-0 items-center gap-1">
      <div className="share-template-chips">
        {shareVariables.map(key => <button key={key} type="button" className="chip"
          onMouseDown={event => event.preventDefault()} onClick={() => insert('{' + t('copy.token.'+key) + '}')}>
          {t(key === 'verses' ? 'copy.versesChip' : 'copy.token.' + key)}
        </button>)}
      </div>
      <button type="button" className="icon-btn sm shrink-0" aria-label={t('copy.resetTemplate')}
        title={t('copy.resetTemplate')} onClick={() => onChange(DEFAULT_SHARE_TEMPLATE)}>
        <RotateCcw size={16} aria-hidden />
      </button>
    </div>
  </div>
}

'use client'

import { useRef } from 'react'
import { RotateCcw } from 'lucide-react'
import { DEFAULT_SHARE_TEMPLATE } from '@/lib/copy-settings'
import { shareVariables } from '@/lib/verse-copy'
import { t } from '@/lib/i18n'

export default function ShareTemplateEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const editor = useRef<HTMLTextAreaElement>(null)
  const insert = (token: string) => {
    const field = editor.current
    if (!field) return
    field.setRangeText(token, field.selectionStart, field.selectionEnd, 'end')
    onChange(field.value)
    field.focus({preventScroll:true})
  }
  return <div className="share-template">
    <textarea ref={editor} dir="auto" rows={2} spellCheck={false} aria-label={t('copy.formatCustom')}
      value={value} onChange={event => onChange(event.target.value)} />
    <div className="flex flex-wrap items-center gap-1">
      {shareVariables.map(key => <button key={key} type="button" className="chip"
        onMouseDown={event => event.preventDefault()} onClick={() => insert('{' + key + '}')}>
        {t('copy.token.' + key)}
      </button>)}
      <button type="button" className="icon-btn sm ms-auto" aria-label={t('copy.resetTemplate')}
        title={t('copy.resetTemplate')} onClick={() => onChange(DEFAULT_SHARE_TEMPLATE)}>
        <RotateCcw size={16} aria-hidden />
      </button>
    </div>
  </div>
}

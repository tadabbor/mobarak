import { useLayoutEffect, useRef } from 'react'
import { ArrowLeftRight, BookOpen, Layers3, ScanText, Space, SpellCheck2, Sprout } from 'lucide-react'
import { t } from '@/lib/i18n'
import { toFa } from '@/lib/quran'
import type { SearchRecovery } from '@/lib/search-recovery'

export default function SearchRecoveryChips({ offers, apply, scopeLabel, compact = false }: {
  scopeLabel?: string
  compact?: boolean
  offers: SearchRecovery[]
  apply: (offer: SearchRecovery) => void
}) {
  const row = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const group = row.current
    if (!compact || !group) return
    const buttons = Array.from(group.querySelectorAll('button'))
    // Keep clipped offers out of the tab order, but measurable as fonts and widths change.
    const measure = () => {
      const bounds = group.getBoundingClientRect()
      for (const button of buttons) {
        const rect = button.getBoundingClientRect()
        button.style.visibility = rect.left < bounds.left - 0.5 || rect.right > bounds.right + 0.5 ? 'hidden' : ''
      }
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(group)
    buttons.forEach(button => observer.observe(button))
    return () => observer.disconnect()
  }, [compact, offers])

  const labels = {
    allowWordGaps: [Space, t('quickSearch.allowWordGaps')],
    orderedWords: [ArrowLeftRight, t('searchP3.orderedWords')],
    includeRoots: [Sprout, t('search.acceptRoots')],
    includePartial: [ScanText, t('ui.5105840a21')],
    spellingSensitive: [SpellCheck2, t('searchP3.spellingSensitive')],
  } as const
  return <div ref={row} className="search-recoveries" role="group" aria-label={t('ui.7bf42d2a96')}>
    {offers.map(offer => {
      const { cooccurrence, ...matching } = offer.change
      const keys = Object.keys(matching) as (keyof typeof labels)[]
      const unit = cooccurrence === 'context' ? t('searchP3.inContext') : cooccurrence === 'surah' ? t('searchP3.inSurah') : null
      const description = [offer.wholeQuran ? t('searchP3.scopeIn.all') : scopeLabel, unit, ...keys.map(key => labels[key][1])].filter(Boolean).join(' + ')
      const Icon = offer.wholeQuran ? BookOpen : unit ? Layers3 : keys.length ? labels[keys[0]][0] : SpellCheck2
      return <button className="chip" type="button" key={description + (offer.query ?? '')} data-whole-quran={offer.wholeQuran} data-include-roots={offer.change.includeRoots} data-offer-unit={cooccurrence} data-allow-gaps={offer.change.allowWordGaps || undefined}
        onClick={() => apply(offer)}>
        <Icon size={compact ? 14 : 16} aria-hidden="true" />
        <span>{offer.query && <bdi dir="rtl">«{offer.query}»</bdi>}{description && offer.query && ' + '}{description}</span>
        <small>{t('search.totalResults', { total: toFa(offer.count) })}</small>
      </button>
    })}
  </div>
}

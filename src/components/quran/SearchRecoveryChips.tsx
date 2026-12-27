import { ArrowLeftRight, BookOpen, ScanText, Space, SpellCheck2, Sprout } from 'lucide-react'
import { t } from '@/lib/i18n'
import { toFa } from '@/lib/quran'
import type { SearchRecovery } from '@/lib/search-recovery'

export default function SearchRecoveryChips({ offers, apply }: {
  offers: SearchRecovery[]
  apply: (offer: SearchRecovery) => void
}) {
  const labels = {
    allowWordGaps: [Space, t('quickSearch.allowWordGaps')],
    orderedWords: [ArrowLeftRight, t('searchP3.orderedWords') + ' ' + t('auto.off')],
    includeRoots: [Sprout, t('search.acceptRoots')],
    includePartial: [ScanText, t('ui.5105840a21')],
    spellingSensitive: [SpellCheck2, t('searchP3.spellingSensitive')],
  } as const
  return <div className="search-recoveries" role="group" aria-label={t('ui.7bf42d2a96')}>
    {offers.map(offer => {
      const keys = Object.keys(offer.change) as (keyof typeof labels)[]
      const Icon = offer.wholeQuran ? BookOpen : keys.length ? labels[keys[0]][0] : SpellCheck2
      return <button type="button" key={offer.query ?? keys.join('+')} data-allow-gaps={offer.change.allowWordGaps || undefined}
        onClick={() => apply(offer)}>
        <Icon size={16} aria-hidden="true" />
        {offer.wholeQuran ? <span>{t('searchP3.scopeIn.all')}</span> : offer.query ? <bdi dir="rtl">«{offer.query}»</bdi> : <span>{keys.map(key => labels[key][1]).join(' + ')}</span>}
        <small>{t('search.totalResults', { total: toFa(offer.count) })}</small>
      </button>
    })}
  </div>
}

import { ArrowLeftRight, BookOpen, Layers3, ScanText, Space, SpellCheck2, Sprout } from 'lucide-react'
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
      const { cooccurrence, ...matching } = offer.change
      const keys = Object.keys(matching) as (keyof typeof labels)[]
      const unit = cooccurrence === 'context' ? t('searchP3.inContext') : cooccurrence === 'surah' ? t('searchP3.inSurah') : null
      const description = [offer.wholeQuran && t('searchP3.scopeIn.all'), unit, ...keys.map(key => labels[key][1])].filter(Boolean).join(' + ')
      const Icon = offer.wholeQuran ? BookOpen : unit ? Layers3 : keys.length ? labels[keys[0]][0] : SpellCheck2
      return <button type="button" key={description + (offer.query ?? '')} data-whole-quran={offer.wholeQuran} data-include-roots={offer.change.includeRoots} data-offer-unit={cooccurrence} data-allow-gaps={offer.change.allowWordGaps || undefined}
        onClick={() => apply(offer)}>
        <Icon size={16} aria-hidden="true" />
        <span>{description}{description && offer.query && ' + '}{offer.query && <bdi dir="rtl">«{offer.query}»</bdi>}</span>
        <small>{t('search.totalResults', { total: toFa(offer.count) })}</small>
      </button>
    })}
  </div>
}

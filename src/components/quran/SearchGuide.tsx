import { ChevronDown, MousePointer2 } from 'lucide-react'
import { t, uiDirection } from '@/lib/i18n'

const navigationExamples = [
  ['ui.a37a87553b', 'سوره ۲۰', 'قارعه'],
  ['ui.b1b168c791', 'طه ۴۰', 'آیه ۱۰'],
  ['ui.0572e8936c', 'صفحه ۴۲'],
  ['ui.f74f9b04c7', 'جزء ۳۰'],
  ['ui.16836d5471', 'سیاق طه:۳'],
] as const

const advancedExamples = [
  ['searchP3.relation.all', 'صبر نصر'],
  ['searchP3.relation.phrase', 'لا تخف'],
  ['searchAndGo.guide.find', 'اسما الحسنی'],
] as const

const professionalExamples = [
  ['all', 'صبر نصر'], ['any', 'صبر | نصر'], ['not', 'صبر -نصر'],
  ['group', '(صبر | نصر) الله'], ['phrase', '"ذكر الله"'], ['oneLetter', 'مل?'],
  ['manyLetters', 'ملك*'], ['unlimitedGap', 'قال ... موسى'], ['oneWord', 'قال (*) موسى'],
  ['exactGap', 'قال ...{3} موسى'], ['maximumGap', 'قال ...{0,10} موسى'],
  ['rangeGap', 'قال ...{2,5} موسى'], ['marks', 'ذِكر'],
] as const

export default function SearchGuide({ onExample }: { onExample: (query: string) => void }) {
  return <div className="search-and-go-help settings-guide">
        <h2>{t('searchAndGo.help')}</h2>
          <section aria-labelledby={'settings-guide' + '-navigation'}>
            <h2 id={'settings-guide' + '-navigation'}><MousePointer2 size={16} aria-hidden="true" />{t('searchAndGo.guide.navigation')}</h2>
            <dl className="search-guide-examples">
              {navigationExamples.map(([label, ...examples]) => <div key={label}>
                <dt>{t(label)}</dt>
                <dd>{examples.map(example => <span key={example} className="chip"><bdi dir="rtl">{example}</bdi></span>)}</dd>
              </div>)}
            </dl>
            <details className="search-guide-more">
              <summary>{t('ui.14fc761c35')}<ChevronDown size={15} aria-hidden="true" /></summary>
              <div className="search-guide-chips">{['۱۰', 'آ اول', 'ق آخر'].map(example =>
                <span key={example} className="chip"><bdi dir="rtl">{example}</bdi></span>)}</div>
            </details>
          </section>
          <details className="search-guide-section">
            <summary><h2>{t('searchAndGo.guide.search')}</h2><ChevronDown size={16} aria-hidden="true" /></summary>
            <dl className="search-guide-examples">
              {advancedExamples.map(([label, example]) => <div key={label}>
                <dt>{t(label)}</dt>
                <dd><button type="button" className="chip" onClick={() => onExample(example)}><bdi dir="rtl">{example}</bdi></button></dd>
              </div>)}
              {<>
                <div><dt>{t('searchP3.scope')}</dt><dd>{t('searchP3.scope.all')} {uiDirection() === 'rtl' ? '۔' : '·'} {t('searchP3.scopeTab.single')} {uiDirection() === 'rtl' ? '۔' : '·'} {t('searchP3.scopeTab.many')}</dd></div>
                <div><dt>{t('searchP3.sort')}</dt><dd>{t('searchP3.sort.mushaf')} {uiDirection() === 'rtl' ? '۔' : '·'} {t('searchP3.sort.relevance')}</dd></div>
                <div><dt>{t('searchAndGo.guide.features')}</dt><dd>{t('ui.eecfc08eb8')} {uiDirection() === 'rtl' ? '۔' : '·'} {t('ui.8d5e58ddd8')}</dd></div>
                <div><dt>{t('searchP3.settings')}</dt><dd>{t('searchP3.orderedWords')} {uiDirection() === 'rtl' ? '۔' : '·'} {t('ui.2d6258b160')}</dd></div>
              </>}
            </dl>
          </details>
          <details className="search-guide-section">
            <summary id={'settings-guide' + '-professional'}><h2>{t('searchProfessional.title')}</h2><ChevronDown size={16} aria-hidden="true" /></summary>
            <div role="region" aria-labelledby={'settings-guide' + '-professional'} className="search-professional-examples">
              {professionalExamples.map(([label, example]) => <div key={label}>
                <button type="button" className="chip" onClick={() => onExample(example)}><bdi dir="rtl">{example}</bdi></button>
                <span>{t(`searchProfessional.${label}`)}</span>
              </div>)}
            </div>
          </details>
      </div>
}

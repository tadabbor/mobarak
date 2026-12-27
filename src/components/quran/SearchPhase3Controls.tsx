'use client'
import { useReaderDesktop } from './useReaderDesktop'

import { useEffect, useId, useMemo, useRef, useState, type ComponentType, type KeyboardEvent, type ToggleEvent, type ReactNode } from 'react'
import { ArrowDownUp, ArrowDown01, ArrowDown10, ArrowDownNarrowWide, ArrowDownWideNarrow, ChevronDown, Check, Layers3, ListChecks, ArrowLeftRight, ListTodo, Quote, ScanText, Space, Settings2, SpellCheck2, Sprout, Tags, X } from 'lucide-react'
import type { SearchMatching } from '@/lib/search-matching'
import SearchFilterRow from './SearchFilterRow'
import { t } from '@/lib/i18n'
import { morphologyLabel } from '@/lib/quran'
import { lemmaDisplay } from '@/lib/lemma-display'
import type { SearchPhase3State } from '@/lib/search-link'
import { normalizeQuranSearch, type QuranSearchResult } from '@/lib/quran-search'
import { readStored, writeStored } from '@/lib/reader-storage'
import QuranText from './QuranText'
import { unrecordedSearchForm } from '@/lib/search-query'
import { searchPopupName } from './search-popup'

const relations = { all: ListChecks, any: ListTodo, phrase: Quote } as const
const relationValues = ['all', 'any', 'phrase'] as const
const groups = ['roots', 'lemmas', 'forms'] as const
const matchUnits = [
  ['verse', 'ui.b1b168c791'],
  ['context', 'ui.16836d5471'],
  ['surah', 'ui.a37a87553b'],
] as const
const researchOpenKey = 'mushaf.search-research-open.v1'

type WorkspaceConfigProps = {
  config: SearchPhase3State
  onConfig: (config: SearchPhase3State) => void
}

function dismissPopup(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Escape') return
  const target = event.currentTarget
  const popup = target instanceof HTMLDetailsElement && target.open ? target : target.querySelector<HTMLDetailsElement>('.phase3-options details[open]')
  if (popup) {
    event.stopPropagation()
    popup.open = false
    popup.querySelector('summary')?.focus()
  }
}

function alignFilterPopup(details: HTMLDetailsElement) {
  if (!details.open) return
  const container = details.closest('.phase3-controls')?.getBoundingClientRect()
  const trigger = details.querySelector('summary')?.getBoundingClientRect()
  if (!container || !trigger) return
  let top = trigger.bottom + 7
  const menu = details.querySelector('.phase3-relation-popup')?.getBoundingClientRect()
  if (menu) {
    const centered = trigger.left - container.left + (trigger.width - menu.width) / 2
    const left = Math.max(8, Math.min(centered, container.width - menu.width - 8))
    const controls = details.closest('[data-search-workspace]')?.querySelector('.phase3-result-controls')?.getBoundingClientRect()
    if (controls && top < controls.bottom && top + menu.height > controls.top &&
      container.left + left < controls.right && container.left + left + menu.width > controls.left) {
      top = controls.bottom + 7
    }
    details.style.setProperty('--filter-popup-left', `${left}px`)
  }
  details.style.setProperty('--filter-popup-top', `${top - container.top}px`)
}

function positionFilterPopup(event: ToggleEvent<HTMLDetailsElement>) {
  alignFilterPopup(event.currentTarget)
}

export function SearchWorkspaceSort({ config, onConfig }: WorkspaceConfigProps) {
  const sort = config.sorts[0] ?? 'mushaf'
  return <ResultSort value={sort} reversed={config.reverseSort ?? false} numeric={sort === 'relevance'}
    forwardLabel={sort === 'relevance' ? t('searchP3.mostRelevantFirst') : undefined}
    options={(['mushaf', 'relevance'] as const).map(value => ({
      value,
      shortLabel: t(`searchP3.sortShort.${value}`),
      label: t(`searchP3.sort.${value}`),
      buttonLabel: t(value === 'relevance' ? 'searchP3.sort.relevance' : 'searchP3.sortShort.mushaf'),
    }))}
    onSort={value => onConfig({ ...config, sorts: [value, value === 'mushaf' ? 'relevance' : 'mushaf'] })}
    onReverse={reverse => onConfig({ ...config, reverseSort: reverse || undefined })} />
}

export function ResultSort<Sort extends string>({ value, options, reversed, numeric, forwardLabel, radioOptions, onSort, onReverse }: {
  value: Sort
  options: readonly { value: Sort; label: string; shortLabel?: string; buttonLabel?: string }[]
  reversed: boolean
  numeric: boolean
  forwardLabel?: string
  radioOptions?: boolean
  onSort: (value: Sort) => void
  onReverse: (reverse: boolean) => void
}) {
  const radioName = useId()
  const icons = numeric ? [ArrowDownWideNarrow, ArrowDownNarrowWide] : [ArrowDown01, ArrowDown10]
  const directions = numeric
    ? [t('searchP3.highToLow'), t('searchP3.lowToHigh')]
    : [t('searchP3.forward'), t('searchP3.reverse')]
  const SortIcon = icons[Number(reversed)]
  const directionLabel = reversed ? directions[1] : forwardLabel ?? directions[0]
  const selectedLabel = options.find(option => option.value === value)?.label
  return <details name={searchPopupName} className="phase3-sort" data-phase3-sort onKeyDown={dismissPopup}>
    <summary className="chip"
      aria-label={`${t('searchP3.sort')}، ${selectedLabel}، ${directionLabel}`}>
      <SortIcon className="phase3-sort-icon" size={16} aria-hidden="true" />
      <span className="phase3-sort-value" aria-hidden="true">
        {options.map(option => <span key={option.value} data-inactive={value !== option.value || undefined}>
          {option.shortLabel ?? option.label}
        </span>)}
      </span>
    </summary>
    <div className="reader-display-menu">
      <div className="reader-display-controls">
        <section>
          <h3><ArrowDownUp size={16} aria-hidden="true" />{t('searchP3.sort')}</h3>
          {radioOptions ? <div role="radiogroup" aria-label={t('searchP3.sort')}>
            {options.map(option => <label key={option.value} className="phase3-relation-option">
              <input type="radio" name={radioName} checked={value === option.value} onChange={() => onSort(option.value)} />
              {option.label}
            </label>)}
          </div> : <div className="reader-display-modes" role="group" aria-label={t('searchP3.sort')}>
            {options.map(option => <button type="button" key={option.value}
              aria-label={option.label} aria-pressed={value === option.value}
              onClick={event => {
                onSort(option.value)
                const popup = event.currentTarget.closest('details')
                if (popup) {
                  popup.open = false
                  popup.querySelector('summary')?.focus()
                }
              }}>
              {option.buttonLabel ?? option.label}
            </button>)}
          </div>}
        </section>
        <section>
          <div className="reader-display-modes phase3-sort-directions" role="group" aria-label={directionLabel}>
            {[false, true].map(reverse => {
              const Icon = icons[Number(reverse)]
              return <button type="button" key={String(reverse)}
              aria-pressed={reversed === reverse} onClick={() => onReverse(reverse)}>
              <Icon className="phase3-sort-icon" size={16} aria-hidden="true" />
              {directions[Number(reverse)]}
            </button>})}
          </div>
        </section>
      </div>
    </div>
  </details>
}

type SearchSettingIcon = ComponentType<{ size?: number; 'aria-hidden'?: boolean }>
type MatchingPreference = { label: string; help?: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }

export function SearchSettingToggle({ label, help, checked, disabled, onChange, icon: Icon, setting }: MatchingPreference & { icon: SearchSettingIcon; setting?: 'spelling' | 'order' }) {
  const helpId = useId()
  return <section className="reader-display-translation">
    <span><Icon size={16} aria-hidden={true} /><span>{label}{help && <small className="search-setting-help" id={helpId}>{help}</small>}</span></span>
    <button className="reader-display-switch" type="button" role="switch" aria-label={label} aria-describedby={help ? helpId : undefined}
      data-phase3-spelling={setting === 'spelling' || undefined} data-phase3-word-order={setting === 'order' || undefined}
      aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}><span /></button>
  </section>
}

export function SearchSettingsMenu({ children, actions, quick = false }: { children: ReactNode; actions?: ReactNode; quick?: boolean }) {
  const label = t('searchP3.settings')
  return <details name={searchPopupName} className={quick ? 'phase3-settings quick-search-settings' : 'phase3-settings'}
    data-phase3-settings={quick ? undefined : true} onKeyDown={dismissPopup}>
    <summary className="icon-btn phase3-settings-trigger" aria-label={label} title={label}>
      <Settings2 size={19} aria-hidden="true" />
    </summary>
    <div className="reader-display-menu">
      <div className="reader-display-controls">{children}</div>
      {actions}
    </div>
  </details>
}

function FilterGroup({ title, icon: Icon, summary, children, research = false, disabled = false }: {
  title: string; icon: typeof Tags; summary?: string; children: ReactNode; research?: boolean; disabled?: boolean
}) {
  const [open, setOpen] = useState(true)
  const expanded = !disabled && open
  const id = useId()
  return <section className="filter-group">
    <h3 data-phase3-more={research || undefined}>
      <button type="button" disabled={disabled} aria-expanded={expanded} aria-controls={id} onClick={() => setOpen(!open)}>
        <Icon size={17} aria-hidden="true" />{title}
        {!expanded && summary && <small>{summary}</small>}
        {!disabled && <ChevronDown size={16} aria-hidden="true" />}
      </button>
    </h3>
    <div id={id} hidden={!expanded}>{children}</div>
  </section>
}

export function MatchUnitChip({unit, reset}: {unit: SearchMatching['cooccurrence']; reset: () => void}) {
  if (!unit || unit === 'verse') return null
  const label = t(unit === 'context' ? 'searchP3.inContext' : 'searchP3.inSurah')
  const action = t('ui.96ba59563f', {p0: label}) + ' · ' + t('ui.b1b168c791')
  return <button type="button" className="chip match-unit-chip" data-match-unit={unit}
    aria-label={action} title={action} onClick={reset}>
    <Layers3 size={14} aria-hidden="true" />{label}<X size={14} aria-hidden="true" />
  </button>
}

export function SearchWorkspaceSettings({ matching, onMatching, quick = false, onTextMode, disableOrder, actions }: {
  matching: SearchMatching
  onMatching: (change: Partial<SearchMatching>) => void
  quick?: boolean
  onTextMode: () => void
  disableOrder?: boolean
  actions?: ReactNode
}) {
  const desktop = useReaderDesktop()
  const cooccurrence = matching.cooccurrence ?? 'verse'
  function changeTextMatching(change: Partial<SearchMatching>) {
    onTextMode()
    onMatching(change)
  }
  const switches = [
    { icon: ScanText, label: t('ui.5105840a21'), checked: matching.includePartial,
      onChange: (includePartial: boolean) => changeTextMatching({ includePartial }) },
    { icon: Sprout, label: t('search.acceptRoots'), checked: matching.includeRoots,
      onChange: (includeRoots: boolean) => changeTextMatching({ includeRoots }) },
    { icon: SpellCheck2, setting: 'spelling' as const, label: t('searchP3.spellingSensitive'), help: t('search.spellingHelp'),
      checked: !matching.spellingSensitive, onChange: (accept: boolean) => changeTextMatching({ spellingSensitive: !accept }) },
    { icon: ArrowLeftRight, setting: 'order' as const, label: t('searchP3.orderedWords'), checked: !matching.orderedWords, disabled: disableOrder,
      onChange: (accept: boolean) => onMatching({ orderedWords: !accept }) },
    { icon: Space, label: t('quickSearch.allowWordGaps'), checked: matching.allowWordGaps ?? true, disabled: disableOrder,
      onChange: (allowWordGaps: boolean) => onMatching({ allowWordGaps }) },
  ]
  const fields = <>
    <section data-phase3-cooccurrence>
      <h3><Layers3 size={16} aria-hidden="true" />{t('searchP3.matchWithin')}</h3>
      <div className="reader-display-modes" role="group" aria-label={t('searchP3.matchWithin')}>
        {matchUnits.map(([unit, key]) => <button type="button" key={unit} data-phase3-unit={unit}
          aria-pressed={cooccurrence === unit} onClick={() => onMatching({ cooccurrence: unit })}>
          {t(key)}
        </button>)}
      </div>
    </section>
    {switches.map(item => <SearchSettingToggle key={item.label} {...item} />)}
  </>
  if (quick || !desktop) return <SearchSettingsMenu quick={quick} actions={actions}>{fields}</SearchSettingsMenu>
  const enabled = switches.filter(item => item.checked).length
  const unit = matchUnits.find(([value]) => value === cooccurrence) ?? matchUnits[0]
  return <div data-phase3-settings>
    <FilterGroup title={t('searchP3.settings')} icon={Settings2} summary={[t(unit[1]), enabled && t('searchP3.activeFilters', { count: enabled })].filter(Boolean).join(' · ')}>
      <div className="reader-display-controls">{fields}</div>
    </FilterGroup>
  </div>
}

export default function SearchPhase3Controls({ config, query, explicitLogic, results, identity, includeRoots, onConfig, onRoots, resetUnit }: {
  resetUnit: () => void
  query: string
  explicitLogic?: boolean
  results: QuranSearchResult[]
  identity: string
  includeRoots: boolean
  onRoots: () => void
} & WorkspaceConfigProps) {
  const groupName = useId()
  const toolbar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = toolbar.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      const open = element.querySelector<HTMLDetailsElement>('details[open]')
      if (open) alignFilterPopup(open)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const desktop = useReaderDesktop()
  const [mobileOpen, setMobileOpen] = useState(() => readStored<unknown>(researchOpenKey, false) === true)
  const values = useMemo(() => {
    const catalog: Map<string, number>[][] = []
    for (const result of results) {
      for (const [index, positions] of (result.facetPositions ?? [result.positions]).entries()) {
        const counts = catalog[index] ??= groups.map(() => new Map<string, number>())
        for (const position of positions) result.morphology?.[position - 1]?.forEach((value, column) => {
          const key = value ?? (column === 2 ? unrecordedSearchForm : null)
          if (key) counts[column].set(key, (counts[column].get(key) ?? 0) + 1)
        })
      }
    }
    return catalog
  }, [results])

  const [catalogue, setCatalogue] = useState({ identity, values })
  const [observed, setObserved] = useState(results)
  if (identity !== catalogue.identity) {
    setCatalogue({ identity, values })
    setObserved(results)
  } else if (observed !== results) {
    setObserved(results)
    setCatalogue({ identity, values: Array.from({ length: Math.max(values.length, catalogue.values.length) }, (_, index) =>
      groups.map((_, column) => new Map([...catalogue.values[index]?.[column] ?? [], ...values[index]?.[column] ?? []]))) })
  }
  const multipleWords = !explicitLogic && normalizeQuranSearch(query).includes(' ')
  const relationOptions = (
          <div className="phase3-relation-options" role="radiogroup" aria-label={t('searchP3.relation')}>
            {relationValues.map(relation => {
              const Icon = relations[relation]
              const checked = config.relation === relation
              return <label key={relation} className="phase3-relation-option">
                <input type="radio" className="sr-only" name={groupName} checked={checked}
                  onChange={event => {
                    onConfig({ ...config, relation })
                    const popup = event.currentTarget.closest('details')
                    if (popup) {
                      popup.open = false
                      popup.querySelector('summary')?.focus()
                    }
                  }} />
                <Icon size={17} aria-hidden="true" />
                <span>{t(`searchP3.relation.${relation}`)}</span>
                <span className="phase3-radio-indicator" aria-hidden="true">{checked && <Check size={17} />}</span>
              </label>
            })}
          </div>
  )
  const MatchIcon = relations[config.relation]
  const finding = t('searchP3.finding', { relation: t(`searchP3.relation.${config.relation}`) })
  const activeFilters = groups.reduce((sum, group) => sum + config[group].length, 0)
  // Selected filters remain removable even when their intersection has no hits.
  // Never open from the saved preference or cached counts alone.
  const canResearch = activeFilters > 0 || values.some(columns => columns.some(counts => counts.size > 0))
  const moreOpen = canResearch && (desktop || mobileOpen)
  const moreId = `${groupName}-more`
  const research = <section id={moreId} className="phase3-research" data-phase3-research
    aria-label={t('searchP3.research')} hidden={!moreOpen}>
    {groups.map((group, index) => {
      const label = t(`searchP3.filter.${group}`)
      const selected = config[group]
      const countsByWord = catalogue.values.map(columns => columns[index])
      const unassigned = selected.filter(value => !countsByWord.some(counts => counts.has(value)))
      const words = countsByWord.map(counts => [...counts].sort(([a, ac], [b, bc]) =>
        Number(selected.includes(b)) - Number(selected.includes(a)) || bc - ac || a.localeCompare(b, 'ar')))
      if (unassigned.length) words.push(unassigned.map(value => [value, 0]))
      const nonempty = words.filter(word => word.length)
      return <SearchFilterRow key={`${identity}:${group}`} label={label} ariaLabel={label}
        options={nonempty.flatMap((word, index) => word.map(([value, count], position) => ({
          value,
          key: `${index}:${value}`,
          separator: index > 0 && position === 0,
          count,
          label: group === 'forms' ? (value === unrecordedSearchForm ? t('searchP3.unrecordedForm') : morphologyLabel(value)) : <QuranText text={group === 'lemmas' ? lemmaDisplay(value) : value} />,
        })))}
        selected={config[group]} onToggle={value => onConfig({
          ...config,
          [group]: config[group].includes(value) ? config[group].filter(item => item !== value) : [...config[group], value],
        })} />
    })}
  </section>
  if (desktop) return <div className="phase3-controls" data-phase3-controls>
    <div className="phase3-options">
      {multipleWords && <div data-phase3-relation>
        <FilterGroup title={t('searchP3.relation')} icon={ListChecks} summary={t(`searchP3.relation.${config.relation}`)}>
          {relationOptions}
        </FilterGroup>
      </div>}
      {query.trim() && <FilterGroup title={t('searchP3.research')} icon={Tags} research disabled={!canResearch}
        summary={activeFilters ? t('searchP3.activeFilters', { count: activeFilters }) : undefined}>{research}</FilterGroup>}
    </div>
  </div>
  return <div className="phase3-controls" data-phase3-controls onKeyDown={dismissPopup}>
    <div className="phase3-options" ref={toolbar} role="group" aria-label={t('searchP3.settings')}>
      <button className="chip" type="button" data-phase3-roots aria-pressed={includeRoots} onClick={onRoots}>
        <Sprout size={14} aria-hidden="true" />{t('ui.702b74fe3e')}
      </button>
      {multipleWords && <details name={searchPopupName} onToggle={positionFilterPopup} data-phase3-relation><summary className="chip">
        <MatchIcon size={14} aria-hidden="true" />
        <span>{finding}</span>
        <ChevronDown size={12} aria-hidden="true" />
      </summary>
        <div className="phase3-popup phase3-relation-popup">
          {relationOptions}
        </div>
      </details>}
      <MatchUnitChip unit={config.cooccurrence} reset={resetUnit} />
      <button className="chip" type="button" data-phase3-more disabled={!canResearch} aria-expanded={moreOpen} aria-controls={moreId}
        data-changed={activeFilters > 0} onClick={event => {
          const openPopup = event.currentTarget.closest('.phase3-options')?.querySelector('details[open]')
          openPopup?.removeAttribute('open')
          const next = !moreOpen
          writeStored(researchOpenKey, next)
          setMobileOpen(next)
        }}>
        <Tags size={14} aria-hidden="true" />
        {t('searchP3.research')}{activeFilters > 0 && <> · {t('searchP3.activeFilters', { count: activeFilters })}</>}
        {canResearch && <ChevronDown size={12} aria-hidden="true" />}
      </button>
    </div>
    {research}
  </div>
}

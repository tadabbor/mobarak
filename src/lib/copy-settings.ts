'use client'

import { useEffect, useState } from 'react'

export const COPY_SETTINGS_KEY = 'mubarak.copy-format.v1'
export type CopyFormat = 'full' | 'compact' | 'custom'
export type CopyCustomFormat = {
  heading: 'start' | 'end' | 'none'
  translation: boolean
  lineBreaks: boolean
}
export const DEFAULT_SHARE_TEMPLATE = '{basmala}\n{text} {translation}\n[{surah}، {verses}] {link}'
export type CopySettings = {
  format: CopyFormat
  custom: CopyCustomFormat
  shareTemplate?: string
}

export const DEFAULT_COPY_SETTINGS: CopySettings = {
  format: 'compact',
  custom: { heading: 'end', translation: false, lineBreaks: false },
}

export function parseCopySettings(value: unknown): CopySettings {
  if (!value || typeof value !== 'object') return DEFAULT_COPY_SETTINGS
  const saved = value as Partial<CopySettings>
  const format: CopyFormat = saved.format === 'full' || saved.format === 'custom' ? saved.format : 'compact'
  const custom: Partial<CopyCustomFormat> = saved.custom && typeof saved.custom === 'object' ? saved.custom : {}
  return {
    format,
    shareTemplate: typeof saved.shareTemplate === 'string' ? saved.shareTemplate : undefined,
    custom: {
      heading: custom.heading === 'start' || custom.heading === 'none' ? custom.heading : 'end',
      translation: !!custom.translation,
      lineBreaks: !!custom.lineBreaks,
    },
  }
}

export const DEFAULT_SHARE_SETTINGS: CopySettings = {...DEFAULT_COPY_SETTINGS, format:'full'}

export function readCopySettings(fallback = DEFAULT_COPY_SETTINGS): CopySettings {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(COPY_SETTINGS_KEY)
    return raw ? parseCopySettings(JSON.parse(raw)) : fallback
  } catch { return fallback }
}

export function saveCopySettings(settings: CopySettings) {
  try { localStorage.setItem(COPY_SETTINGS_KEY, JSON.stringify(settings)); window.dispatchEvent(new Event('mobarak-copy-settings')) } catch {}
}

export function useCopySettings(fallback = DEFAULT_COPY_SETTINGS) {
  const [settings, setSettings] = useState(fallback)
  useEffect(() => {
    const restore = () => setSettings(readCopySettings(fallback))
    restore()
    window.addEventListener('storage', restore)
    window.addEventListener('mobarak-copy-settings', restore)
    return () => { window.removeEventListener('storage', restore); window.removeEventListener('mobarak-copy-settings', restore) }
  }, [fallback])
  return settings
}

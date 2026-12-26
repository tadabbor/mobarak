import { formatDigits } from './locale-numbers'

// Keep the whole Arabic-Indic run together. Hafs shapes it into one ornament.
// The editor and the image exporter build DOM without React.
export function ayahMarker(n: number | string) {
  return { className: 'ayah-marker', lang: 'ar', dir: 'rtl', text: formatDigits(n, 'ar') }
}

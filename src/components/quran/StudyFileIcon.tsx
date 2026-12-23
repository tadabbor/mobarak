/** A pair of import/export arrows crossing the rim of a single tray. */
export default function StudyFileIcon({size = 21}: {size?: number}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7.5 15V3m-3.5 3.5L7.5 3 11 6.5M16.5 3v12M13 11.5l3.5 3.5 3.5-3.5" />
      <path d="M2.5 15.5V19a2 2 0 0 0 2 2h15a2 2 0 0 0 2-2v-3.5" />
    </svg>
  );
}

import { ChevronLeft, ChevronRight } from 'lucide-react'

export function PageControls({ label, page, pageCount, onChange }: {
  label: string
  page: number
  pageCount: number
  onChange: (page: number) => void
}) {
  if (pageCount <= 1) return null
  return <div className="transport" role="group" aria-label={`${label} pages`}>
    <button type="button" className="icon-btn" disabled={page === 0}
      aria-label={`Previous ${label.toLowerCase()} page`} onClick={() => onChange(page - 1)}><ChevronLeft size={16} /></button>
    <span className="subtle">{label} {page + 1} / {pageCount}</span>
    <button type="button" className="icon-btn" disabled={page + 1 >= pageCount}
      aria-label={`Next ${label.toLowerCase()} page`} onClick={() => onChange(page + 1)}><ChevronRight size={16} /></button>
  </div>
}

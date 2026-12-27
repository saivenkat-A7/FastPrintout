export function Card({ children, className = '', padding = 'p-5 sm:p-6' }) {
  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-12px_rgba(15,23,42,0.06)] ${padding} ${className}`}
    >
      {children}
    </div>
  )
}

import React, { useEffect, useMemo, useState } from 'react'

function ThemeToggle() {
  const [theme, setTheme] = useState(() => {
    if (typeof window === 'undefined') return 'light'
    const stored = localStorage.getItem('theme')
    if (stored) return stored
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    return prefersDark ? 'dark' : 'light'
  })
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') root.classList.add('dark')
    else root.classList.remove('dark')
    localStorage.setItem('theme', theme)
  }, [theme])
  return (
    <button
      onClick={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))}
      aria-label="Toggle color theme"
      className="rounded-full border border-transparent bg-gray-200 px-3 py-2 text-sm font-medium text-gray-800 transition hover:bg-gray-300 dark:bg-brand-900/30 dark:text-brand-100 dark:hover:bg-brand-900/50"
    >
      {theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
    </button>
  )
}

function Field({ label, placeholder, value, onChange, icon }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm text-gray-600 dark:text-brand-200/80">{label}</span>
      <div className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 outline-none ring-brand-400/0 transition focus-within:ring-2 dark:border-brand-900 dark:bg-brand-900/30 dark:text-brand-100">
        <span className="text-gray-400 dark:text-brand-300/70">{icon}</span>
        <input
          className="w-full bg-transparent outline-none placeholder:text-gray-400 dark:placeholder:text-brand-300/60"
          placeholder={placeholder}
          value={value}
          onChange={e => onChange(e.target.value)}
        />
      </div>
    </label>
  )
}

function ResultRow({ name, value }) {
  return (
    <tr className="border-b border-gray-200 last:border-none dark:border-brand-900/60">
      <td className="w-40 p-4 text-gray-600 dark:text-brand-200/80">{name}</td>
      <td className="p-4">{value ?? '-'}</td>
    </tr>
  )
}

export default function App() {
  const [plate, setPlate] = useState('')
  const [vin, setVin] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [data, setData] = useState(null)

  const canSearch = useMemo(() => plate.trim() || vin.trim(), [plate, vin])

  function normPlate(v) { return v.toUpperCase().replace(/[^A-Z0-9- ]/g, '') }
  function normVIN(v) { return v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0,17) }

  async function handleSearch() {
    setError(''); setData(null); setLoading(true)
    try {
      if (plate.trim()) {
        const params = new URLSearchParams({ plate: normPlate(plate).replace(/\s|-/g,'') })
        const res = await fetch(`/api/car?${params.toString()}`)
        const body = await res.json()
        if (!res.ok) throw new Error((body?.error || 'Plate lookup failed') + (body?.detail ? ` — ${body.detail}` : ''))
        setData({ mode: 'plate', payload: body })
      } else if (vin.trim()) {
        const params = new URLSearchParams({ vin: normVIN(vin) })
        const res = await fetch(`/api/vin?${params.toString()}`)
        const body = await res.json()
        if (!res.ok) throw new Error((body?.error || 'VIN lookup failed') + (body?.detail ? ` — ${body.detail}` : ''))
        setData({ mode: 'vin', payload: body })
      } else {
        setError('Enter a license plate or a 17-char VIN.')
      }
    } catch (e) {
      setError(e.message || String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 dark:bg-[#0b1f1a] dark:text-brand-50">
      {/* Navbar */}
      <nav className="border-b border-transparent px-6 py-4 dark:border-brand-900/50">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-full bg-brand-500"></div>
            <span className="text-lg font-semibold">AutoLook</span>
          </div>
          <div className="hidden items-center gap-6 text-sm md:flex">
            <a className="opacity-80 hover:opacity-100" href="#">Home</a>
            <a className="opacity-80 hover:opacity-100" href="#">About</a>
            <a className="opacity-80 hover:opacity-100" href="#">Contact</a>
            <button className="rounded-full bg-brand-500/90 px-4 py-2 font-medium text-white shadow-sm hover:bg-brand-500">Login</button>
            <ThemeToggle />
          </div>
          <div className="md:hidden"><ThemeToggle /></div>
        </div>
      </nav>

      {/* Hero */}
      <header className="mx-auto max-w-3xl px-6 pt-14 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Vehicle Lookup</h1>
        <p className="mt-2 text-base text-gray-600 dark:text-brand-200/80">Enter a License Plate or VIN to begin.</p>
      </header>

      {/* Search Card */}
      <section className="mx-auto mt-8 max-w-3xl px-6">
        <div className="rounded-2xl border border-gray-200 bg-white/70 p-6 shadow-sm backdrop-blur dark:border-brand-900/60 dark:bg-brand-900/30">
          <div className="grid gap-6 md:grid-cols-2">
            <Field
              label="License Plate"
              placeholder="Enter license plate"
              value={plate}
              onChange={v => setPlate(normPlate(v))}
              icon={
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6zm3-1a1 1 0 0 0-1 1v1h14V6a1 1 0 0 0-1-1H6zm13 4H5v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9z" />
                </svg>
              }
            />
            <Field
              label="VIN"
              placeholder="Enter VIN"
              value={vin}
              onChange={v => setVin(normVIN(v))}
              icon={
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M4 7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7zm2 0v10a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1zm2 3h2v2H8v-2zm3 0h2v2h-2v-2zm3 0h2v2h-2v-2z" />
                </svg>
              }
            />
          </div>

          <div className="mt-6 flex justify-center">
            <button
              onClick={handleSearch}
              disabled={!canSearch || loading}
              className="rounded-full bg-brand-500 px-6 py-2 text-white shadow hover:bg-brand-600 disabled:opacity-50"
            >
              {loading ? 'Searching…' : 'Search'}
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-200">
              <strong className="mr-1">Error:</strong>{error}
            </div>
          )}
        </div>
      </section>

      {/* Results */}
      <section className="mx-auto mt-12 max-w-3xl px-6 pb-16">
        <h2 className="text-xl font-semibold">Search Results</h2>

        {/* Plate results */}
        {data?.mode === 'plate' && (
          <div className="mt-4 overflow-hidden rounded-2xl border border-gray-200 bg-white/60 shadow-sm dark:border-brand-900/60 dark:bg-brand-900/30">
            <table className="w-full text-left text-sm">
              <tbody>
                <ResultRow name="Make" value={data.payload.make} />
                <ResultRow name="Model" value={data.payload.model} />
                <ResultRow name="Body" value={data.payload.body} />
                <ResultRow name="First Admission" value={data.payload.date_first_admission} />
                <ResultRow name="Type Approval" value={data.payload.type_approval} />
                <ResultRow name="Other Details" value={`${data.payload.seats ?? '-'} seats, ${data.payload.color_primary || '-'} color`} />
              </tbody>
            </table>
          </div>
        )}

        {/* VIN results */}
        {data?.mode === 'vin' && (
          <div className="mt-4 rounded-2xl border border-gray-200 bg-white/60 p-4 text-sm shadow-sm dark:border-brand-900/60 dark:bg-brand-900/30">
            <div className="mb-2 text-gray-600 dark:text-brand-200/80">VIN</div>
            <div className="text-base font-medium">{data.payload.vin}</div>
            <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-gray-100 p-3 text-xs dark:bg-black/30">{JSON.stringify(data.payload.decoded, null, 2)}</pre>
          </div>
        )}
      </section>
    </div>
  )
}

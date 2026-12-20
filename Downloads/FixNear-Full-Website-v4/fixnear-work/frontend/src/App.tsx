import { useEffect, useState, type FormEvent } from 'react'
import './index.css'
import { Icon, categoryIcon, type IconName } from './components/Icon'

type User = { id: number; name: string; email: string; role: string; phone?: string | null; location: string; active?: boolean }
type Service = {
  id: number; title: string; category: string; description: string; price: number; location: string
  provider_name: string; provider_id: number; provider_phone?: string | null; active?: boolean
}
type Booking = {
  id: number; service_id: number; service_title: string; booking_date: string; address: string; status: string
  customer_name: string; provider_name: string; provider_phone?: string | null
}
type Stats = { users: number; customers: number; providers: number; services: number; active_services: number; bookings: number; pending_bookings: number }
type ModalKind = 'login' | 'register' | 'book' | 'publish' | ''
type ThemeId = 'paper' | 'midnight' | 'forest' | 'ember'

const API = '/api/v1'
const THEME_KEY = 'fixnear_theme'
const CATEGORIES = ['All services', 'Plumbing', 'Electrical', 'Cleaning', 'Technology', 'Painting', 'Appliance Repair']
const THEMES: { id: ThemeId; label: string; swatch: string; accent: string }[] = [
  { id: 'paper', label: 'Paper', swatch: '#F4F1EA', accent: '#FF5A36' },
  { id: 'midnight', label: 'Midnight', swatch: '#0C0E13', accent: '#C6FF4D' },
  { id: 'forest', label: 'Forest', swatch: '#0E2A22', accent: '#F5C84C' },
  { id: 'ember', label: 'Ember', swatch: '#1B0F0B', accent: '#FF8A4C' },
]

const money = (n: number) => `NPR ${Number(n).toLocaleString('en-IN')}`
const slug = (s: string) => s.toLowerCase().replace(/\s+/g, '-')
const telHref = (p?: string | null) => (p ? `tel:${p.replace(/[^+\d]/g, '')}` : undefined)
const initial = (name: string) => name.charAt(0).toUpperCase()

function ContactChip({ phone }: { phone?: string | null }) {
  if (!phone) return <span className="contact-chip muted"><Icon name="phone" size={14} />No number listed</span>
  return <a className="contact-chip" href={telHref(phone)}><Icon name="phone" size={14} />{phone}</a>
}

function ThemePicker({ theme, onChange }: { theme: ThemeId; onChange: (t: ThemeId) => void }) {
  const [open, setOpen] = useState(false)
  const current = THEMES.find(t => t.id === theme) ?? THEMES[0]
  return (
    <div className="theme-picker">
      <button className="theme-trigger" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open} aria-label="Change theme">
        <span className="swatch" style={{ background: current.swatch, boxShadow: `inset 0 0 0 3px ${current.accent}` }} />
        <span className="theme-label">{current.label}</span>
      </button>
      {open && (
        <div className="theme-menu" role="listbox">
          {THEMES.map(t => (
            <button key={t.id} role="option" aria-selected={t.id === theme} className={t.id === theme ? 'on' : ''}
              onClick={() => { onChange(t.id); setOpen(false) }}>
              <span className="swatch" style={{ background: t.swatch, boxShadow: `inset 0 0 0 3px ${t.accent}` }} />
              {t.label}
              {t.id === theme && <Icon name="check" size={15} className="check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function App() {
  const [services, setServices] = useState<Service[]>([])
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('All services')
  const [location, setLocation] = useState('')
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState(localStorage.getItem('fixnear_token') || '')
  const [tab, setTab] = useState('Explore')
  const [modal, setModal] = useState<ModalKind>('')
  const [selected, setSelected] = useState<Service | null>(null)
  const [bookings, setBookings] = useState<Booking[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [stats, setStats] = useState<Stats | null>(null)
  const [adminUsers, setAdminUsers] = useState<User[]>([])
  const [adminBookings, setAdminBookings] = useState<Booking[]>([])
  const [adminServices, setAdminServices] = useState<Service[]>([])
  const [theme, setTheme] = useState<ThemeId>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY) as ThemeId | null
      return THEMES.some(t => t.id === saved) ? (saved as ThemeId) : 'paper'
    } catch { return 'paper' }
  })

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem(THEME_KEY, theme) } catch { /* storage unavailable */ }
  }, [theme])

  const headers = () => ({ 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) })

  async function request(path: string, options: RequestInit = {}) {
    const mergedHeaders = new Headers(headers())
    new Headers(options.headers).forEach((value, key) => mergedHeaders.set(key, value))
    const r = await fetch(`${API}${path}`, { ...options, headers: mergedHeaders })
    let d: any = {}
    try { d = await r.json() } catch { /* empty body */ }
    if (!r.ok) throw new Error(typeof d.detail === 'string' ? d.detail : `Request failed (${r.status})`)
    return d
  }

  async function load() {
    try {
      const params = new URLSearchParams()
      if (q) params.set('q', q)
      if (category !== 'All services') params.set('category', category)
      if (location) params.set('location', location)
      setServices(await request(`/services?${params}`))
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Unable to load services') }
  }

  async function loadBookings() {
    if (!token) return
    try { setBookings(await request('/bookings')) }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Unable to load bookings') }
  }

  async function loadAdmin() {
    try {
      const [s, u, b, sv] = await Promise.all([request('/admin/overview'), request('/admin/users'), request('/admin/bookings'), request('/admin/services')])
      setStats(s); setAdminUsers(u); setAdminBookings(b); setAdminServices(sv)
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Unable to load admin data') }
  }

  useEffect(() => { load() }, [q, category, location])
  useEffect(() => { if (!token) return; request('/auth/me').then(setUser).catch(() => logout()) }, [])
  useEffect(() => { if (user) { loadBookings(); if (user.role === 'admin' && tab === 'Admin') loadAdmin() } }, [user, tab])

  function logout() {
    localStorage.removeItem('fixnear_token'); setToken(''); setUser(null); setBookings([]); setTab('Explore')
    setMessage('You have signed out.')
  }

  async function auth(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true)
    const body = Object.fromEntries(new FormData(e.currentTarget).entries())
    try {
      const d = await request(`/auth/${modal === 'register' ? 'register' : 'login'}`, { method: 'POST', body: JSON.stringify(body) })
      localStorage.setItem('fixnear_token', d.access_token)
      setToken(d.access_token); setUser(d.user); setModal(''); setMessage(`Welcome, ${d.user.name}!`)
      setTab(d.user.role === 'admin' ? 'Admin' : 'Explore')
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Account request failed') }
    finally { setBusy(false) }
  }

  async function submitBooking(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    try {
      await request('/bookings', { method: 'POST', body: JSON.stringify({ service_id: selected?.id, booking_date: fd.get('booking_date'), address: fd.get('address'), notes: fd.get('notes') }) })
      setMessage('Booking request sent successfully.'); setModal(''); loadBookings()
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Booking failed') }
  }

  async function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const b = Object.fromEntries(new FormData(e.currentTarget).entries())
    try {
      await request('/services', { method: 'POST', body: JSON.stringify({ ...b, price: Number(b.price) }) })
      setMessage('Your service is now published.'); setModal(''); load()
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not publish service') }
  }

  async function updateBooking(id: number, status: string) {
    try {
      await request(`/bookings/${id}?status=${status}`, { method: 'PATCH' })
      setMessage(`Booking ${status}.`); loadBookings(); if (user?.role === 'admin') loadAdmin()
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not update booking') }
  }

  async function toggleUser(id: number, active: boolean) {
    try { await request(`/admin/users/${id}?active=${!active}`, { method: 'PATCH' }); loadAdmin(); setMessage('Account status updated.') }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Could not update account') }
  }

  async function toggleService(id: number, active: boolean) {
    try { await request(`/services/${id}?active=${!active}`, { method: 'PATCH' }); loadAdmin(); load(); setMessage('Service visibility updated.') }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Could not update service') }
  }

  const scrollToDiscover = () => document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth' })

  const modalTitle = modal === 'login' ? 'Good to see you again.' : modal === 'register' ? 'Create your FixNear account.' : modal === 'book' ? 'Request this service.' : 'Put your skills to work.'
  const modalKicker = modal === 'login' ? 'Welcome back' : modal === 'register' ? 'Join your neighbourhood' : modal === 'book' ? 'Let’s get it sorted' : 'List a service'

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#home">
          <span className="brand-mark"><Icon name="bolt" size={16} /></span>
          <span>fixnear<span className="dot">.</span></span>
        </a>

        <nav className="main-nav">
          <button className={tab === 'Explore' ? 'active' : ''} onClick={() => setTab('Explore')}>Explore</button>
          {user && <button className={tab === 'Bookings' ? 'active' : ''} onClick={() => setTab('Bookings')}>My bookings</button>}
          {user?.role === 'admin' && <button className={tab === 'Admin' ? 'active' : ''} onClick={() => setTab('Admin')}>Admin</button>}
        </nav>

        <div className="top-actions">
          <ThemePicker theme={theme} onChange={setTheme} />
          {user ? (
            <>
              <span className="user-greeting">Hi, {user.name.split(' ')[0]}</span>
              {user.role === 'provider' && (
                <button className="btn btn-outline" onClick={() => setModal('publish')}><Icon name="plus" size={15} />List a service</button>
              )}
              <button className="avatar" title="Sign out" onClick={logout} aria-label="Sign out">
                {initial(user.name)}
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-ghost" onClick={() => setModal('login')}>Log in</button>
              <button className="btn btn-primary" onClick={() => setModal('register')}>Get started<Icon name="arrow" size={15} /></button>
            </>
          )}
        </div>
      </header>

      {tab === 'Explore' && (
        <>
          <main>
            <section className="hero" id="home">
              <div className="hero-copy">
                <span className="eyebrow"><span className="pulse" />Local services, sorted</span>
                <h1>Good help,<br /><span className="mark">close by.</span></h1>
                <p className="lead">Plumbers, electricians, cleaners and more. Skilled people in your neighbourhood, one booking away.</p>
                <div className="hero-ctas">
                  <button className="btn btn-primary btn-lg" onClick={scrollToDiscover}>Explore services<Icon name="arrow" /></button>
                  <button className="btn btn-outline btn-lg" onClick={() => setModal('register')}>Become a provider</button>
                </div>
              </div>

              <div className="bento">
                {CATEGORIES.slice(1).map(c => (
                  <button key={c} className="bento-tile" data-cat={slug(c)}
                    onClick={() => { setCategory(c); scrollToDiscover() }}>
                    <span className="tile-icon"><Icon name={categoryIcon[c]} size={22} /></span>
                    <b>{c}</b>
                    <Icon name="arrow" size={16} className="tile-arrow" />
                  </button>
                ))}
              </div>
            </section>

            <section className="search" id="discover">
              <div className="section-head">
                <div>
                  <span className="kicker">Find your fix</span>
                  <h2>What needs doing?</h2>
                </div>
                <span className="area"><Icon name="pin" size={15} />Kathmandu Valley</span>
              </div>

              <div className="search-bar">
                <label className="field">
                  <Icon name="search" size={18} />
                  <input value={q} onChange={e => setQ(e.target.value)} placeholder="Try “leaking tap” or “electrician”" />
                </label>
                <label className="field">
                  <Icon name="pin" size={18} />
                  <input value={location} onChange={e => setLocation(e.target.value)} placeholder="Area or city" />
                </label>
                <button className="btn btn-primary btn-lg" onClick={load}>Search<Icon name="arrow" /></button>
              </div>

              <div className="chips">
                {CATEGORIES.map(c => (
                  <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>
                    <Icon name={categoryIcon[c]} size={15} />{c}
                  </button>
                ))}
              </div>
            </section>

            <section className="listings">
              <div className="section-head">
                <div>
                  <span className="kicker">Good people, great work</span>
                  <h2>Available services</h2>
                </div>
                <span className="count">{services.length} {services.length === 1 ? 'result' : 'results'}</span>
              </div>

              {services.length ? (
                <div className="grid">
                  {services.map(s => (
                    <article className="card" key={s.id} data-cat={slug(s.category)}>
                      <div className="card-art">
                        <span className="card-icon"><Icon name={categoryIcon[s.category] || 'grid'} size={26} /></span>
                        <span className="card-cat">{s.category}</span>
                      </div>
                      <div className="card-body">
                        <div className="card-loc"><Icon name="pin" size={14} />{s.location}</div>
                        <h3>{s.title}</h3>
                        <p>{s.description}</p>
                        <div className="card-provider">
                          <span className="avatar-sm">{initial(s.provider_name)}</span>
                          <span>{s.provider_name}</span>
                        </div>
                        <div className="card-foot">
                          <div>
                            <small>Starting from</small>
                            <strong>{money(s.price)}</strong>
                          </div>
                          <button className="book-btn" aria-label={`Book ${s.title}`}
                            onClick={() => { setSelected(s); setModal(user?.role === 'customer' ? 'book' : 'login') }}>
                            <Icon name="arrow" size={18} />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty">
                  <span className="empty-icon"><Icon name="search" size={26} /></span>
                  <h3>No services found</h3>
                  <p>Try a different keyword, category or location.</p>
                  <button className="btn btn-outline" onClick={() => { setQ(''); setCategory('All services'); setLocation('') }}>Clear filters</button>
                </div>
              )}
            </section>

            <section className="how">
              <div className="how-intro">
                <span className="kicker">A better way to get it done</span>
                <h2>Less searching.<br /><span className="mark">More sorted.</span></h2>
                <p>We bring local professionals and the people who need them together. No fuss, just a simpler way to get help.</p>
              </div>
              <ol className="steps">
                <li><span className="step-no">01</span><div><h3>Find your person</h3><p>Browse local services and pick the right skill for the job.</p></div><Icon name="search" /></li>
                <li><span className="step-no">02</span><div><h3>Make it happen</h3><p>Choose a date, share the details and call or message the provider directly.</p></div><Icon name="calendar" /></li>
                <li><span className="step-no">03</span><div><h3>Get on with life</h3><p>Track your booking and let the professionals handle the rest.</p></div><Icon name="check" /></li>
              </ol>
            </section>
          </main>

          <footer className="footer">
            <a className="brand" href="#home">
              <span className="brand-mark"><Icon name="bolt" size={16} /></span>
              <span>fixnear<span className="dot">.</span></span>
            </a>
            <span>Good help is closer than you think.</span>
            <small>© {new Date().getFullYear()} FixNear · Kathmandu, Nepal</small>
          </footer>
        </>
      )}

      {tab === 'Bookings' && (
        <main className="page">
          <span className="kicker">Your FixNear activity</span>
          <h1 className="page-title">Your bookings<span className="dot">.</span></h1>
          <p className="page-sub">Keep track of the help you’ve arranged, and call your professional directly.</p>

          {bookings.length ? (
            <div className="list">
              {bookings.map(b => (
                <article className="row-card" key={b.id}>
                  <div className="row-main">
                    <b>{b.service_title}</b>
                    <p><Icon name="calendar" size={14} />{b.booking_date}<span className="sep">·</span><Icon name="pin" size={14} />{b.address}</p>
                    <small>{user?.role === 'provider' ? `Customer: ${b.customer_name}` : `Professional: ${b.provider_name}`}</small>
                    {user?.role !== 'provider' && <div className="row-contact"><ContactChip phone={b.provider_phone} /></div>}
                  </div>
                  <span className={`status s-${b.status}`}>{b.status}</span>
                  <div className="row-actions">
                    {user?.role === 'provider' && b.status === 'pending' && <button className="btn btn-outline btn-sm" onClick={() => updateBooking(b.id, 'confirmed')}>Confirm</button>}
                    {user?.role === 'provider' && b.status === 'confirmed' && <button className="btn btn-outline btn-sm" onClick={() => updateBooking(b.id, 'completed')}>Complete</button>}
                    {b.status !== 'cancelled' && b.status !== 'completed' && <button className="btn btn-ghost btn-sm" onClick={() => updateBooking(b.id, 'cancelled')}>Cancel</button>}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty">
              <span className="empty-icon"><Icon name="calendar" size={26} /></span>
              <h3>No bookings yet</h3>
              <p>When you book a service, it will show up here.</p>
              <button className="btn btn-primary" onClick={() => setTab('Explore')}>Explore services<Icon name="arrow" /></button>
            </div>
          )}
        </main>
      )}

      {tab === 'Admin' && user?.role === 'admin' && (
        <main className="page">
          <div className="admin-head">
            <div>
              <span className="kicker">FixNear control room</span>
              <h1 className="page-title">Admin overview<span className="dot">.</span></h1>
              <p className="page-sub">Manage your marketplace, members and bookings.</p>
            </div>
            <button className="btn btn-outline" onClick={loadAdmin}><Icon name="refresh" size={15} />Refresh data</button>
          </div>

          {stats && (
            <div className="stats">
              {([
                ['Total users', stats.users, 'users'],
                ['Customers', stats.customers, 'user'],
                ['Providers', stats.providers, 'briefcase'],
                ['Services', stats.services, 'grid'],
                ['Active listings', stats.active_services, 'check'],
                ['Bookings', stats.bookings, 'calendar'],
                ['Awaiting action', stats.pending_bookings, 'clock'],
              ] as [string, number, IconName][]).map(([label, value, icon]) => (
                <div className="stat" key={label}>
                  <span className="stat-icon"><Icon name={icon} size={18} /></span>
                  <small>{label}</small>
                  <b>{value}</b>
                </div>
              ))}
            </div>
          )}

          <section className="admin-section">
            <div className="section-head small">
              <div><span className="kicker">Member directory</span><h2>People on FixNear</h2></div>
              <span className="count">{adminUsers.length} accounts</span>
            </div>
            <div className="table-card">
              {adminUsers.map(u => (
                <div className="row-card flat" key={u.id}>
                  <span className="avatar-sm">{initial(u.name)}</span>
                  <div className="row-main">
                    <b>{u.name}</b>
                    <small>{u.email}</small>
                    <div className="row-contact"><ContactChip phone={u.phone} /></div>
                  </div>
                  <span className="role-tag">{u.role}</span>
                  <span className={u.active ? 'state on' : 'state off'}>{u.active ? 'Active' : 'Disabled'}</span>
                  {u.role !== 'admin' && <button className="btn btn-outline btn-sm" onClick={() => toggleUser(u.id, !!u.active)}>{u.active ? 'Disable' : 'Enable'}</button>}
                </div>
              ))}
            </div>
          </section>

          <section className="admin-section">
            <div className="section-head small">
              <div><span className="kicker">Marketplace listings</span><h2>Service listings</h2></div>
              <span className="count">{adminServices.length} listings</span>
            </div>
            <div className="table-card">
              {adminServices.map(s => (
                <div className="row-card flat" key={s.id}>
                  <span className="card-icon sm" data-cat={slug(s.category)}><Icon name={categoryIcon[s.category] || 'grid'} size={18} /></span>
                  <div className="row-main">
                    <b>{s.title}</b>
                    <small>{s.provider_name} · {s.location}</small>
                    <div className="row-contact"><ContactChip phone={s.provider_phone} /></div>
                  </div>
                  <b className="price">{money(s.price)}</b>
                  <span className={s.active ? 'state on' : 'state off'}>{s.active ? 'Visible' : 'Hidden'}</span>
                  <button className="btn btn-outline btn-sm" onClick={() => toggleService(s.id, !!s.active)}>{s.active ? 'Hide' : 'Show'}</button>
                </div>
              ))}
            </div>
          </section>

          <section className="admin-section">
            <div className="section-head small">
              <div><span className="kicker">All transactions</span><h2>Booking activity</h2></div>
              <span className="count">{adminBookings.length} bookings</span>
            </div>
            <div className="table-card">
              {adminBookings.length ? adminBookings.map(b => (
                <div className="row-card" key={b.id}>
                  <div className="row-main">
                    <b>{b.service_title}</b>
                    <p>{b.customer_name} · {b.provider_name}</p>
                    <small><Icon name="calendar" size={13} /> {b.booking_date} · {b.address}</small>
                    <div className="row-contact"><ContactChip phone={b.provider_phone} /></div>
                  </div>
                  <span className={`status s-${b.status}`}>{b.status}</span>
                  <div className="row-actions">
                    {b.status === 'pending' && <button className="btn btn-outline btn-sm" onClick={() => updateBooking(b.id, 'confirmed')}>Confirm</button>}
                    {b.status === 'confirmed' && <button className="btn btn-outline btn-sm" onClick={() => updateBooking(b.id, 'completed')}>Complete</button>}
                    {!['cancelled', 'completed'].includes(b.status) && <button className="btn btn-ghost btn-sm" onClick={() => updateBooking(b.id, 'cancelled')}>Cancel</button>}
                  </div>
                </div>
              )) : <p className="empty-inline">No bookings yet.</p>}
            </div>
          </section>
        </main>
      )}

      {message && (
        <div className="toast" role="status">
          <span>{message}</span>
          <button onClick={() => setMessage('')} aria-label="Dismiss"><Icon name="x" size={16} /></button>
        </div>
      )}

      {modal && (
        <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setModal('') }}>
          <section className="modal" role="dialog" aria-modal="true">
            <button className="modal-close" onClick={() => setModal('')} aria-label="Close"><Icon name="x" size={18} /></button>
            <span className="kicker">{modalKicker}</span>
            <h2>{modalTitle}</h2>

            {(modal === 'login' || modal === 'register') && (
              <form onSubmit={auth} className="form">
                {modal === 'register' && (
                  <>
                    <label>Full name<input name="name" required minLength={2} placeholder="Your full name" /></label>
                    <label>I want to
                      <select name="role">
                        <option value="customer">Find and book services</option>
                        <option value="provider">Offer my services</option>
                      </select>
                    </label>
                    <label>Phone number<input name="phone" placeholder="98XXXXXXXX" /></label>
                    <label>Your area<input name="location" defaultValue="Kathmandu" /></label>
                  </>
                )}
                <label>Email address<input name="email" type="email" required placeholder="you@example.com" /></label>
                <label>Password<input name="password" type="password" required minLength={8} placeholder="At least 8 characters" /></label>
                <button className="btn btn-primary btn-block" disabled={busy}>
                  {busy ? 'Please wait…' : modal === 'login' ? 'Log in' : 'Create account'}<Icon name="arrow" />
                </button>
                <p className="switch">
                  {modal === 'login' ? 'New around here?' : 'Already have an account?'}{' '}
                  <button type="button" onClick={() => setModal(modal === 'login' ? 'register' : 'login')}>
                    {modal === 'login' ? 'Create an account' : 'Log in'}
                  </button>
                </p>
              </form>
            )}

            {modal === 'book' && (
              <form onSubmit={submitBooking} className="form">
                <div className="summary">
                  <div>
                    <small>Service</small>
                    <b>{selected?.title}</b>
                  </div>
                  <strong>{selected && money(selected.price)}</strong>
                </div>

                <div className="provider-contact">
                  <span className="avatar-sm lg">{initial(selected?.provider_name || '?')}</span>
                  <div className="pc-info">
                    <small>Your professional</small>
                    <b>{selected?.provider_name}</b>
                  </div>
                  <ContactChip phone={selected?.provider_phone} />
                </div>
                <p className="hint">Call directly to confirm timing, or send a request below.</p>

                <label>Preferred date<input name="booking_date" type="date" min={new Date().toISOString().slice(0, 10)} required /></label>
                <label>Service address<input name="address" required minLength={5} placeholder="Street, area, city" /></label>
                <label>Additional details<textarea name="notes" rows={3} placeholder="Tell the professional what needs fixing…" /></label>
                <button className="btn btn-primary btn-block">Send booking request<Icon name="arrow" /></button>
              </form>
            )}

            {modal === 'publish' && (
              <form onSubmit={publish} className="form">
                <label>Service title<input name="title" required minLength={3} placeholder="e.g. Home plumbing repair" /></label>
                <label>Category
                  <select name="category">{CATEGORIES.slice(1).map(c => <option key={c}>{c}</option>)}</select>
                </label>
                <label>Description<textarea name="description" required minLength={10} rows={3} /></label>
                <label>Starting price (NPR)<input name="price" type="number" min="1" required /></label>
                <label>Service area<input name="location" defaultValue={user?.location || 'Kathmandu'} required /></label>
                <button className="btn btn-primary btn-block">Publish service<Icon name="arrow" /></button>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

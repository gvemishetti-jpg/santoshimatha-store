import React from 'react';
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createClient } from '@supabase/supabase-js'
import './styles.css'

const env = import.meta.env
const supabaseUrl = env.VITE_SUPABASE_URL?.trim()
const supabaseKey = env.VITE_SUPABASE_ANON_KEY?.trim()
const db = supabaseUrl && supabaseKey && supabaseKey !== 'your_publishable_key'
  ? createClient(supabaseUrl, supabaseKey) : null
const T = {
  en: { search:'Search groceries', all:'All', add:'Add', out:'Out of stock', cart:'Cart', empty:'Your cart is empty.', total:'Total', name:'Name', phone:'Mobile number', address:'Delivery address', send:'Send order on WhatsApp', cod:'Payment: cash on delivery', bad:'Enter your name, a 10-digit mobile number and your address.', none:'No products found.', load:'Loading products', fail:'Products could not be loaded. Check the connection settings and try again.', sent:'Press Send in WhatsApp to place your order.', nowa:'WhatsApp ordering is not set up yet.' },
  te: { search:'సరుకులు వెతకండి', all:'అన్నీ', add:'చేర్చండి', out:'స్టాక్ లేదు', cart:'కార్ట్', empty:'మీ కార్ట్ ఖాళీగా ఉంది.', total:'మొత్తం', name:'పేరు', phone:'మొబైల్ నంబర్', address:'డెలివరీ చిరునామా', send:'వాట్సాప్‌లో ఆర్డర్ పంపండి', cod:'చెల్లింపు: సరుకులు అందినప్పుడు నగదు', bad:'మీ పేరు, 10 అంకెల మొబైల్ నంబర్, చిరునామా నమోదు చేయండి.', none:'ఉత్పత్తులు కనబడలేదు.', load:'ఉత్పత్తులు లోడ్ అవుతున్నాయి', fail:'ఉత్పత్తులు లోడ్ కాలేదు. కనెక్షన్ వివరాలు పరిశీలించి మళ్ళీ ప్రయత్నించండి.', sent:'ఆర్డర్ ఇవ్వడానికి వాట్సాప్‌లో పంపండి నొక్కండి.', nowa:'వాట్సాప్ ఆర్డర్ ఇంకా ఏర్పాటు కాలేదు.' }
}
const saved = () => { try { return JSON.parse(localStorage.getItem('cart')) || {} } catch { return {} } }

function App() {
  const [lang, setLang] = useState('en'), [items, setItems] = useState([])
  const [state, setState] = useState('load'), [q, setQ] = useState(''), [cat, setCat] = useState('')
  const [cart, setCart] = useState(saved), [open, setOpen] = useState(false), [note, setNote] = useState('')
  const t = T[lang], tx = (p, k) => (lang === 'te' && p[k + '_te']) || p[k + '_en']

  useEffect(() => {
    let cancelled = false
    async function fetchProducts() {
      if (!db) {
        setNote('Supabase settings missing: add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to a .env file in the project root, then restart Vite.')
        setState('fail')
        return
      }
      try {
        // Supabase commonly caps a response at 1,000 rows. Fetch in pages so
        // large product catalogues are not silently truncated.
        const pageSize = 1000
        let all = []
        for (let from = 0; ; from += pageSize) {
          const { data, error } = await db.from('products')
            .select('*').eq('is_active', true).order('name_en')
            .range(from, from + pageSize - 1)
          if (error) throw error
          all = all.concat(data || [])
          if (!data || data.length < pageSize) break
        }
        if (!cancelled) { setItems(all); setState('ok') }
      } catch (error) {
        console.error('Supabase products query failed:', error)
        if (!cancelled) {
          setNote(error?.message || 'Unknown Supabase error')
          setState('fail')
        }
      }
    }
    fetchProducts()
    return () => { cancelled = true }
  }, [])
  useEffect(() => { try { localStorage.setItem('cart', JSON.stringify(cart)) } catch {} }, [cart])
  useEffect(() => { document.documentElement.lang = lang }, [lang])

  const qty = p => Math.min(cart[p.id] || 0, p.stock)
  const change = (p, n) => setCart(c => ({ ...c, [p.id]: Math.max(0, Math.min(p.stock, Math.min(c[p.id] || 0, p.stock) + n)) }))
  const lines = items.filter(p => qty(p) > 0)
  const total = lines.reduce((s, p) => s + p.price * qty(p), 0)
  const cats = [...new Map(items.map(p => [p.category_en, p])).values()]
  const list = items.filter(p => (!cat || p.category_en === cat) &&
    `${p.name_en} ${p.name_te || ''}`.toLowerCase().includes(q.trim().toLowerCase()))

  const stepper = p => p.stock < 1 ? <span className="out">{t.out}</span> : !qty(p)
    ? <button className="primary" onClick={() => change(p, 1)}>{t.add}</button>
    : <span className="step"><button aria-label="decrease" onClick={() => change(p, -1)}>−</button>{qty(p)}<button aria-label="increase" onClick={() => change(p, 1)}>+</button></span>

  function order(e) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target)), wa = env.VITE_STORE_WHATSAPP
    if (!f.name.trim() || !/^[6-9]\d{9}$/.test(f.phone) || !f.address.trim()) return setNote(t.bad)
    if (!wa) return setNote(t.nowa)
    const text = ['Santoshimatha Kiranam order', ...lines.map(p => `${tx(p,'name')} (${p.unit}) x ${qty(p)} = ₹${(p.price * qty(p)).toFixed(2)}`),
      `${t.total}: ₹${total.toFixed(2)}`, t.cod, `${t.name}: ${f.name}`, `${t.phone}: ${f.phone}`, `${t.address}: ${f.address}`].join('\n')
    window.open(`https://wa.me/${wa}?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
    setNote(t.sent)
  }

  return <>
    <header>
      <strong>{lang === 'te' ? 'సంతోషిమాత కిరాణం' : 'Santoshimatha Kiranam'}<small>Mahabubabad</small></strong>
      <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t.search} aria-label={t.search} />
      <button onClick={() => setLang(lang === 'en' ? 'te' : 'en')}>{lang === 'en' ? 'తెలుగు' : 'English'}</button>
      <button className="primary" onClick={() => setOpen(!open)}>{t.cart} ({lines.length})</button>
    </header>
    <nav>
      <button aria-pressed={!cat} onClick={() => setCat('')}>{t.all}</button>
      {cats.map(p => <button key={p.category_en} aria-pressed={cat === p.category_en} onClick={() => setCat(p.category_en)}>{tx(p,'category')}</button>)}
    </nav>
    {open && <section className="cart">
      {!lines.length ? <p>{t.empty}</p> : <>
        {lines.map(p => <div className="line" key={p.id}><span>{tx(p,'name')} ({p.unit})</span>{stepper(p)}<b>₹{(p.price * qty(p)).toFixed(2)}</b></div>)}
        <h2>{t.total}: ₹{total.toFixed(2)}</h2><p>{t.cod}</p>
        <form onSubmit={order}>
          <input name="name" placeholder={t.name} /><input name="phone" inputMode="numeric" placeholder={t.phone} />
          <textarea name="address" placeholder={t.address} /><button className="primary">{t.send}</button>
        </form>
        <p role="status">{note}</p></>}
    </section>}
    <main>
      {state !== 'ok' ? <section className="connection-status"><p>{t[state]}</p>{note && <pre>{note}</pre>}</section> : !list.length ? <p>{t.none}</p> : list.map(p => <article key={p.id}>
       
<div className="pic">
  {p.image_url ? (
    <img
      src={p.image_url}
      alt={tx(p, 'name')}
      loading="lazy"
      onError={(e) => {
        e.currentTarget.style.display = 'none';
      }}
    />
  ) : (
    <div className="placeholder">
      <span>🛒</span>
      <small>{p.category_en || 'Groceries'}</small>
    </div>
  )}
</div>

        <h3>{p.name_en}</h3><p lang="te">{p.name_te}</p><p>{p.unit}</p><b>₹{Number(p.price).toFixed(2)}</b>{stepper(p)}
      </article>)}
    </main>
    <footer>Santoshimatha Kiranam and General Stores, Kesamudram Road, Mahabubabad, Telangana</footer>
  </>
}
createRoot(document.getElementById('root')).render(<App />)

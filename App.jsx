import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { BarChart, Bar, PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Plus, Trash2, ChevronLeft, ChevronRight, Home, User, Settings2, X, List, DollarSign } from 'lucide-react';
import { HOUSE, PERSONAL, DEFAULT_CATEGORIES, DEFAULT_BUDGETS } from './defaultData.js';

const THEME = {
  [HOUSE]: { ink: '#1F3B2F', mid: '#3D6B54', soft: '#B9CDC0' },
  [PERSONAL]: { ink: '#5C4109', mid: '#A8790E', soft: '#E3D3A0' },
};
const PIE_COLORS = ['#1F3B2F', '#3D6B54', '#7FA98E', '#A8790E', '#C9A227', '#5C4109', '#8C8577', '#B7AF9E', '#6E8C7A', '#D6BE7A'];

function todayISO() { return new Date().toISOString().slice(0, 10); }
function monthKeyNow() { return todayISO().slice(0, 7); }
function fmtMoney(n) {
  const v = Number(n) || 0;
  return v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}
function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}
function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function last6Months(key) {
  const arr = [];
  for (let i = 5; i >= 0; i--) arr.push(shiftMonth(key, -i));
  return arr;
}

function emptyMonthEntry(cats, budgets) {
  const entry = {};
  cats.forEach((c) => {
    entry[c] = { mode: 'lump', lumpActual: 0, entries: [] };
  });
  return entry;
}

function buildInitialState() {
  return {
    categories: DEFAULT_CATEGORIES,
    budgets: DEFAULT_BUDGETS,
    months: {}, // months[monthKey][view][category] = { mode, lumpActual, entries }
  };
}

export default function App() {
  const [state, setState] = useState(null);
  const [view, setView] = useState(HOUSE);
  const [month, setMonth] = useState(monthKeyNow());
  const [showBudgetPanel, setShowBudgetPanel] = useState(false);
  const [status, setStatus] = useState('loading'); // loading | ready | saving | error

  const saveTimer = useRef(null);

  // Load from server on mount
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/budget-data');
        const data = await res.json();
        setState(data && data.categories ? data : buildInitialState());
        setStatus('ready');
      } catch (e) {
        setState(buildInitialState());
        setStatus('ready');
      }
    })();
  }, []);

  const persist = useCallback((next) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      setStatus('saving');
      try {
        const res = await fetch('/api/budget-data', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(next),
        });
        setStatus(res.ok ? 'ready' : 'error');
      } catch (e) {
        setStatus('error');
      }
    }, 600);
  }, []);

  function updateState(updater) {
    setState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      persist(next);
      return next;
    });
  }

  // Use a safe fallback so hooks below always run in the same order,
  // whether or not data has finished loading yet (Rules of Hooks).
  const s = state || buildInitialState();
  const theme = THEME[view];
  const cats = s.categories[view];
  const viewBudgets = s.budgets[view];
  const monthData = s.months[month]?.[view] || emptyMonthEntry(cats, viewBudgets);

  function getActual(cat) {
    const rec = monthData[cat] || { mode: 'lump', lumpActual: 0, entries: [] };
    return rec.mode === 'itemized' ? rec.entries.reduce((s, e) => s + Number(e.amount), 0) : Number(rec.lumpActual) || 0;
  }

  function setMonthCategoryRecord(cat, patch) {
    updateState((prev) => {
      const prevMonth = prev.months[month] || {};
      const prevView = prevMonth[view] || emptyMonthEntry(prev.categories[view], prev.budgets[view]);
      const prevRec = prevView[cat] || { mode: 'lump', lumpActual: 0, entries: [] };
      const nextRec = { ...prevRec, ...patch };
      return {
        ...prev,
        months: {
          ...prev.months,
          [month]: { ...prevMonth, [view]: { ...prevView, [cat]: nextRec } },
        },
      };
    });
  }

  function toggleMode(cat) {
    const rec = monthData[cat] || { mode: 'lump', lumpActual: 0, entries: [] };
    setMonthCategoryRecord(cat, { mode: rec.mode === 'lump' ? 'itemized' : 'lump' });
  }

  function setLump(cat, val) {
    setMonthCategoryRecord(cat, { lumpActual: val });
  }

  function addEntry(cat, entry) {
    const rec = monthData[cat] || { mode: 'itemized', lumpActual: 0, entries: [] };
    setMonthCategoryRecord(cat, { entries: [...rec.entries, entry] });
  }

  function removeEntry(cat, id) {
    const rec = monthData[cat] || { mode: 'itemized', lumpActual: 0, entries: [] };
    setMonthCategoryRecord(cat, { entries: rec.entries.filter((e) => e.id !== id) });
  }

  function updateBudget(cat, val) {
    updateState((prev) => ({ ...prev, budgets: { ...prev.budgets, [view]: { ...prev.budgets[view], [cat]: val } } }));
  }

  function addCategory(name) {
    const trimmed = name.trim();
    if (!trimmed || cats.includes(trimmed)) return;
    updateState((prev) => ({ ...prev, categories: { ...prev.categories, [view]: [...prev.categories[view], trimmed] } }));
  }

  function removeCategory(name) {
    updateState((prev) => {
      const nextCats = { ...prev.categories, [view]: prev.categories[view].filter((c) => c !== name) };
      const nextBudgets = { ...prev.budgets[view] };
      delete nextBudgets[name];
      return { ...prev, categories: nextCats, budgets: { ...prev.budgets, [view]: nextBudgets } };
    });
  }

  const totalBudgeted = cats.reduce((s, c) => s + (Number(viewBudgets[c]) || 0), 0);
  const totalSpent = cats.reduce((s, c) => s + getActual(c), 0);
  const remaining = totalBudgeted - totalSpent;

  const topCategory = useMemo(() => {
    let top = null, max = 0;
    cats.forEach((c) => { const a = getActual(c); if (a > max) { max = a; top = c; } });
    return top;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthData, cats]);

  const barData = cats.map((c) => ({ name: c, Budgeted: Number(viewBudgets[c]) || 0, Actual: getActual(c) }));
  const pieData = cats.map((c) => ({ name: c, value: getActual(c) })).filter((d) => d.value > 0);

  const trendData = useMemo(() => {
    const months = last6Months(month);
    return months.map((mk) => {
      const mv = s.months[mk]?.[view] || {};
      const spent = cats.reduce((s, c) => {
        const rec = mv[c];
        if (!rec) return s;
        return s + (rec.mode === 'itemized' ? rec.entries.reduce((a, e) => a + Number(e.amount), 0) : Number(rec.lumpActual) || 0);
      }, 0);
      return { month: monthLabel(mk).split(' ')[0], Spent: spent };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.months, view, month, cats]);

  return (
    <div style={{ minHeight: '100vh', paddingBottom: 60 }}>
      {/* Header */}
      <div style={{ background: theme.ink, color: '#F7F5EF', padding: '28px 24px 20px', transition: 'background 0.25s' }}>
        <div style={{ maxWidth: 980, margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div className="slab" style={{ fontSize: 26, fontWeight: 700, letterSpacing: 0.3 }}>The Ledger</div>
              <div style={{ fontSize: 13, opacity: 0.75, marginTop: 2 }}>Household &amp; personal spending, tracked monthly</div>
            </div>
            <div style={{ fontSize: 11, opacity: 0.7, marginTop: 4 }}>
              {status === 'loading' ? 'Loading…' : status === 'saving' ? 'Saving…' : status === 'error' ? 'Save failed — retrying' : 'Saved'}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, marginTop: 20 }}>
            {[HOUSE, PERSONAL].map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '9px 18px', borderRadius: '8px 8px 0 0', border: 'none', cursor: 'pointer',
                  background: view === v ? '#F7F5EF' : 'rgba(255,255,255,0.12)',
                  color: view === v ? theme.ink : '#F7F5EF',
                  fontWeight: 600, fontSize: 14,
                }}
              >
                {v === HOUSE ? <Home size={15} /> : <User size={15} />}
                {v === HOUSE ? 'House' : 'Personal'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 980, margin: '0 auto', padding: '0 24px' }}>
        {/* Month selector */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 0 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <button onClick={() => setMonth((m) => shiftMonth(m, -1))} style={iconBtnStyle}><ChevronLeft size={18} /></button>
            <div className="slab" style={{ fontSize: 19, fontWeight: 600, minWidth: 170, textAlign: 'center' }}>{monthLabel(month)}</div>
            <button onClick={() => setMonth((m) => shiftMonth(m, 1))} style={iconBtnStyle}><ChevronRight size={18} /></button>
          </div>
          <button onClick={() => setShowBudgetPanel(true)} style={{ ...iconBtnStyle, display: 'flex', alignItems: 'center', gap: 6, width: 'auto', padding: '8px 14px', fontSize: 13, fontWeight: 500 }}>
            <Settings2 size={15} /> Budgets
          </button>
        </div>

        {/* Metric cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 24 }}>
          <MetricCard label="Budgeted" value={fmtMoney(totalBudgeted)} theme={theme} />
          <MetricCard label="Actual" value={fmtMoney(totalSpent)} theme={theme} />
          <MetricCard label="Remaining" value={fmtMoney(remaining)} theme={theme} negative={remaining < 0} />
          <MetricCard label="Top Category" value={topCategory || '—'} theme={theme} small />
        </div>

        {/* Charts */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr)', gap: 16, marginBottom: 24 }}>
          <ChartCard title="Budget vs. Actual by Category" theme={theme}>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={barData} margin={{ left: 0, right: 8, top: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#00000010" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 9 }} interval={0} angle={-30} textAnchor="end" height={80} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `$${v}`} />
                <Tooltip formatter={(v) => fmtMoney(v)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Budgeted" fill={theme.soft} radius={[3, 3, 0, 0]} />
                <Bar dataKey="Actual" fill={theme.mid} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Spending Breakdown" theme={theme}>
            {pieData.length === 0 ? (
              <div style={{ height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8C8577', fontSize: 13 }}>No actuals logged yet</div>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={95} label={({ percent }) => `${(percent * 100).toFixed(0)}%`} labelLine={false} style={{ fontSize: 10 }}>
                    {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v, n) => [fmtMoney(v), n]} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        </div>

        <ChartCard title="6-Month Trend" theme={theme} style={{ marginBottom: 24 }}>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={trendData} margin={{ left: 0, right: 8, top: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#00000010" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `$${v}`} />
              <Tooltip formatter={(v) => fmtMoney(v)} />
              <Line type="monotone" dataKey="Spent" stroke={theme.mid} strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Category ledger */}
        <div style={{ background: '#fff', border: '1px solid #E5E1D6', borderRadius: 10, overflow: 'hidden' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px 110px 90px 90px', padding: '10px 14px', borderBottom: `2px solid ${theme.ink}`, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, color: '#8C8577' }}>
            <div>Category</div><div style={{ textAlign: 'right' }}>Budget</div><div style={{ textAlign: 'right' }}>Actual</div><div style={{ textAlign: 'right' }}>Diff</div><div style={{ textAlign: 'center' }}>Mode</div>
          </div>
          {cats.map((c) => {
            const rec = monthData[c] || { mode: 'lump', lumpActual: 0, entries: [] };
            const actual = getActual(c);
            const diff = (Number(viewBudgets[c]) || 0) - actual;
            return (
              <CategoryRow
                key={c}
                cat={c}
                budget={viewBudgets[c] || 0}
                actual={actual}
                diff={diff}
                rec={rec}
                onToggleMode={() => toggleMode(c)}
                onLumpChange={(v) => setLump(c, v)}
                onAddEntry={(entry) => addEntry(c, entry)}
                onRemoveEntry={(id) => removeEntry(c, id)}
              />
            );
          })}
        </div>
      </div>

      {showBudgetPanel && (
        <BudgetPanel
          view={view}
          theme={theme}
          categories={cats}
          budgets={viewBudgets}
          onUpdateBudget={updateBudget}
          onAddCategory={addCategory}
          onRemoveCategory={removeCategory}
          onClose={() => setShowBudgetPanel(false)}
        />
      )}
    </div>
  );
}

function CategoryRow({ cat, budget, actual, diff, rec, onToggleMode, onLumpChange, onAddEntry, onRemoveEntry }) {
  const [expanded, setExpanded] = useState(false);
  const [form, setForm] = useState({ amount: '', date: todayISO(), note: '' });

  function submitEntry(e) {
    e.preventDefault();
    if (!form.amount || Number(form.amount) <= 0) return;
    onAddEntry({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, amount: Number(form.amount), date: form.date, note: form.note.trim() });
    setForm({ amount: '', date: form.date, note: '' });
  }

  return (
    <div style={{ borderBottom: '1px solid #F0ECE1' }}>
      <div className="tx-row" style={{ display: 'grid', gridTemplateColumns: '1fr 110px 110px 90px 90px', padding: '10px 14px', fontSize: 13, alignItems: 'center' }}>
        <div style={{ cursor: rec.mode === 'itemized' ? 'pointer' : 'default' }} onClick={() => rec.mode === 'itemized' && setExpanded((x) => !x)}>
          {cat}{rec.mode === 'itemized' && <span style={{ color: '#8C8577', fontSize: 11 }}> ({rec.entries.length})</span>}
        </div>
        <div className="num" style={{ textAlign: 'right', color: '#8C8577' }}>{fmtMoney(budget)}</div>
        <div style={{ textAlign: 'right' }}>
          {rec.mode === 'lump' ? (
            <input type="number" min="0" step="0.01" value={rec.lumpActual || ''} placeholder="0" onChange={(e) => onLumpChange(e.target.value)} style={{ ...inputStyle, width: 90, textAlign: 'right' }} />
          ) : (
            <span className="num" style={{ fontWeight: 600 }}>{fmtMoney(actual)}</span>
          )}
        </div>
        <div className="num" style={{ textAlign: 'right', fontWeight: 600, color: diff < 0 ? '#B0473C' : '#26241F' }}>{fmtMoney(diff)}</div>
        <div style={{ textAlign: 'center' }}>
          <button onClick={onToggleMode} title="Switch entry mode" style={{ background: 'none', border: '1px solid #E5E1D6', borderRadius: 6, padding: '4px 8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#8C8577' }}>
            {rec.mode === 'lump' ? <DollarSign size={12} /> : <List size={12} />}
            {rec.mode === 'lump' ? 'Lump' : 'Items'}
          </button>
        </div>
      </div>

      {rec.mode === 'itemized' && expanded && (
        <div style={{ padding: '8px 14px 14px 28px', background: '#FAF8F3' }}>
          {rec.entries.map((e) => (
            <div key={e.id} style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 12, padding: '4px 0' }}>
              <span className="num" style={{ color: '#8C8577', width: 60 }}>{e.date.slice(5)}</span>
              <span className="num" style={{ width: 70, fontWeight: 600 }}>{fmtMoney(e.amount)}</span>
              <span style={{ color: '#8C8577', flex: 1 }}>{e.note}</span>
              <button onClick={() => onRemoveEntry(e.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#B0473C' }}><Trash2 size={12} /></button>
            </div>
          ))}
          <form onSubmit={submitEntry} style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            <input type="number" min="0" step="0.01" placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} style={{ ...inputStyle, width: 80 }} />
            <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} style={inputStyle} />
            <input type="text" placeholder="Note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} style={{ ...inputStyle, flex: 1 }} />
            <button type="submit" style={{ background: '#26241F', color: '#fff', border: 'none', borderRadius: 6, padding: '6px 10px', cursor: 'pointer', display: 'flex', alignItems: 'center' }}><Plus size={13} /></button>
          </form>
        </div>
      )}
    </div>
  );
}

function BudgetPanel({ view, theme, categories, budgets, onUpdateBudget, onAddCategory, onRemoveCategory, onClose }) {
  const [newCat, setNewCat] = useState('');
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 50 }} onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 12, padding: 24, width: '100%', maxWidth: 420, maxHeight: '80vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <div className="slab" style={{ fontSize: 18, fontWeight: 700 }}>{view === HOUSE ? 'House' : 'Personal'} Budgets</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
        </div>
        <div style={{ fontSize: 12, color: '#8C8577', marginBottom: 16 }}>Monthly targets applied every month</div>
        {categories.map((c) => (
          <div key={c} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <div style={{ flex: 1, fontSize: 13 }}>{c}</div>
            <input type="number" min="0" value={budgets[c] || ''} placeholder="0" onChange={(e) => onUpdateBudget(c, e.target.value)} style={{ ...inputStyle, width: 90, textAlign: 'right' }} />
            <button onClick={() => onRemoveCategory(c)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#B0473C' }}><Trash2 size={14} /></button>
          </div>
        ))}
        <div style={{ display: 'flex', gap: 8, marginTop: 8, borderTop: '1px solid #F0ECE1', paddingTop: 12 }}>
          <input type="text" placeholder="New category" value={newCat} onChange={(e) => setNewCat(e.target.value)} style={{ ...inputStyle, flex: 1 }} />
          <button onClick={() => { onAddCategory(newCat); setNewCat(''); }} style={{ background: '#26241F', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: 13, cursor: 'pointer' }}>Add</button>
        </div>
      </div>
    </div>
  );
}

function MetricCard({ label, value, theme, negative, small }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #E5E1D6', borderRadius: 10, padding: '14px 16px' }}>
      <div style={{ fontSize: 11, color: '#8C8577', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>{label}</div>
      <div className={small ? 'slab' : 'num'} style={{ fontSize: small ? 16 : 21, fontWeight: 700, color: negative ? '#B0473C' : theme.ink }}>{value}</div>
    </div>
  );
}

function ChartCard({ title, theme, children, style }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #E5E1D6', borderRadius: 10, padding: '16px 16px 8px', ...style }}>
      <div className="slab" style={{ fontSize: 14, fontWeight: 600, marginBottom: 8, color: theme.ink }}>{title}</div>
      {children}
    </div>
  );
}

const inputStyle = { border: '1px solid #D8D3C4', borderRadius: 7, padding: '7px 9px', fontSize: 13, outline: 'none', background: '#FCFBF7' };
const iconBtnStyle = { width: 34, height: 34, borderRadius: 8, border: '1px solid #E5E1D6', background: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#26241F' };

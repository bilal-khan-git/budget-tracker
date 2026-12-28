import { useEffect, useRef, useState } from 'react'
import Calculator from './Calculator.jsx'

// ---------- Settings ----------

const STORAGE_KEY = 'budget-tracker-data'
const PAYCHECKS_PER_MONTH = 2

// ---------- Helpers ----------

const newId = () => crypto.randomUUID()

const money = (n) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })

// Turns what someone typed ("$1,200.50") into a number.
// Returns null if it isn't a valid amount.
function parseAmount(text) {
  const clean = String(text).replace(/[$,\s]/g, '')
  if (clean === '') return 0
  if (!/^(\d+\.?\d*|\.\d+)$/.test(clean)) return null
  return Math.round(Number(clean) * 100) / 100
}

const sum = (list) =>
  Math.round(list.reduce((total, item) => total + item.amount, 0) * 100) / 100

// A category with subcategories costs their total. Otherwise it has its own price.
const categoryCost = (cat) => (cat.subs.length > 0 ? sum(cat.subs) : cat.amount)

function getTotals(budget) {
  const income = sum(budget.incomes) * PAYCHECKS_PER_MONTH
  const expenses = sum(budget.categories.map((c) => ({ amount: categoryCost(c) })))
  return { income, expenses, left: Math.round((income - expenses) * 100) / 100 }
}

// ---------- Saving and loading ----------

// Checks data from storage or a backup file, so a bad file can't break the app.
function cleanBudgets(data) {
  if (!Array.isArray(data)) throw new Error('Not a budget list')
  const list = (value) => (Array.isArray(value) ? value : [])
  const item = (x) => ({
    id: typeof x?.id === 'string' ? x.id : newId(),
    name: String(x?.name || 'Untitled'),
    amount: parseAmount(x?.amount ?? 0) ?? 0,
  })
  return data.map((b) => ({
    id: typeof b?.id === 'string' ? b.id : newId(),
    name: String(b?.name || 'Untitled'),
    savings: parseAmount(b?.savings ?? 0) ?? 0,
    savingsUpdated:
      typeof b?.savingsUpdated === 'string' ? b.savingsUpdated : null,
    incomes: list(b?.incomes).map(item),
    categories: list(b?.categories).map((c) => ({
      ...item(c),
      subs: list(c?.subs).map(item),
    })),
  }))
}

function loadBudgets() {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (!saved) return []
  try {
    return cleanBudgets(JSON.parse(saved))
  } catch {
    // Keep a copy of unreadable data instead of losing it.
    localStorage.setItem(STORAGE_KEY + '-unreadable', saved)
    return []
  }
}

// ---------- Small reusable pieces ----------

// A text box that saves when you press Enter or click away.
function NameInput({ value, onSave, label }) {
  const [draft, setDraft] = useState(null)

  function finish() {
    const name = draft?.trim()
    if (name && name !== value) onSave(name)
    setDraft(null)
  }

  return (
    <input
      className="name-input"
      aria-label={label}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={finish}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

// Same idea, but for dollar amounts.
function MoneyInput({ value, onSave, label }) {
  const [draft, setDraft] = useState(null)
  const invalid = draft !== null && parseAmount(draft) === null

  function finish() {
    if (draft !== null && !invalid) onSave(parseAmount(draft))
    setDraft(null)
  }

  return (
    <span className={invalid ? 'money-input invalid' : 'money-input'}>
      <span aria-hidden="true">$</span>
      <input
        aria-label={label}
        aria-invalid={invalid}
        inputMode="decimal"
        value={draft ?? value.toFixed(2)}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={finish}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </span>
  )
}

// The "name + amount + Add" form used for incomes, categories and subcategories.
function AddForm({ placeholder, button, onAdd, optionalAmount = false }) {
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const nameBox = useRef(null)

  function submit(e) {
    e.preventDefault()
    const value = parseAmount(amount)
    if (!name.trim()) return setError('Enter a name.')
    if (value === null) return setError('Enter an amount like 250 or 250.50.')
    if (!optionalAmount && value === 0) return setError('Enter an amount.')
    onAdd({ id: newId(), name: name.trim(), amount: value })
    setName('')
    setAmount('')
    setError('')
    nameBox.current.focus()
  }

  return (
    <form className="add-form" onSubmit={submit}>
      <input
        ref={nameBox}
        aria-label={placeholder}
        placeholder={placeholder}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <input
        className="amount"
        aria-label="Amount"
        placeholder={optionalAmount ? '$ (optional)' : '$0.00'}
        inputMode="decimal"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      <button type="submit">{button}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  )
}

function DeleteButton({ what, onDelete }) {
  return (
    <button
      type="button"
      className="delete"
      aria-label={`Delete ${what}`}
      title="Delete"
      onClick={() => window.confirm(`Delete "${what}"?`) && onDelete()}
    >
      ✕
    </button>
  )
}

function Summary({ budget }) {
  const { income, expenses, left } = getTotals(budget)
  return (
    <section className="summary" aria-label="Monthly summary">
      <div>
        <span>Monthly income</span>
        <strong>{money(income)}</strong>
      </div>
      <div>
        <span>Monthly expenses</span>
        <strong>{money(expenses)}</strong>
      </div>
      <div className={left < 0 ? 'left over-budget' : 'left'}>
        <span>{left < 0 ? 'Over budget' : 'Left over'}</span>
        <strong>{money(Math.abs(left))}</strong>
      </div>
    </section>
  )
}

// ---------- Startup page ----------

function HomePage({ budgets, setBudgets }) {
  const [name, setName] = useState('')

  function addBudget(e) {
    e.preventDefault()
    if (!name.trim()) return
    const budget = {
      id: newId(),
      name: name.trim(),
      savings: 0,
      savingsUpdated: null,
      incomes: [],
      categories: [],
    }
    setBudgets((all) => [...all, budget])
    window.location.hash = `/${budget.id}/budget`
  }

  function exportBackup() {
    const file = new Blob([JSON.stringify(budgets, null, 2)], {
      type: 'application/json',
    })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    const day = new Date().toLocaleDateString('en-CA')
    link.download = `budget-backup-${day}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  async function importBackup(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const imported = cleanBudgets(JSON.parse(await file.text()))
      const message = `Replace your ${budgets.length} current budget(s) with the ${imported.length} in this backup?`
      if (budgets.length === 0 || window.confirm(message)) setBudgets(imported)
    } catch {
      window.alert("That file isn't a Budget Tracker backup.")
    }
  }

  return (
    <main>
      <h1>Your budgets</h1>

      <form className="add-form" onSubmit={addBudget}>
        <input
          aria-label="New budget name"
          placeholder="Name a new budget, like Home budget"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit">Add budget</button>
      </form>

      {budgets.length === 0 && (
        <p className="empty">No budgets yet. Name one above to get started.</p>
      )}

      <ul className="budget-list">
        {budgets.map((b) => {
          const { left } = getTotals(b)
          return (
            <li key={b.id}>
              <a href={`#/${b.id}/budget`}>
                <strong>{b.name}</strong>
                <span className={left < 0 ? 'negative' : ''}>
                  {money(Math.abs(left))} {left < 0 ? 'over budget' : 'left'} per month
                </span>
              </a>
              <DeleteButton
                what={b.name}
                onDelete={() =>
                  setBudgets((all) => all.filter((x) => x.id !== b.id))
                }
              />
            </li>
          )
        })}
      </ul>

      <footer className="backup">
        <p>Everything saves automatically in this browser. A backup is an extra copy.</p>
        <button
          type="button"
          className="secondary"
          onClick={exportBackup}
          disabled={budgets.length === 0}
        >
          Export backup
        </button>
        <label className="secondary file-button">
          Import backup
          <input type="file" accept=".json,application/json" onChange={importBackup} />
        </label>
      </footer>
    </main>
  )
}

// ---------- Budget page (income and savings) ----------

function BudgetPage({ budget, update }) {
  const setIncomes = (incomes) => update({ incomes })

  return (
    <>
      <section className="card">
        <h2>Biweekly income</h2>
        <p className="hint">
          Enter what you're paid every two weeks. Each month counts{' '}
          {PAYCHECKS_PER_MONTH} paychecks, so a third one is extra.
        </p>
        {budget.incomes.map((income) => (
          <div className="row" key={income.id}>
            <NameInput
              label="Income name"
              value={income.name}
              onSave={(name) =>
                setIncomes(budget.incomes.map((x) => (x.id === income.id ? { ...x, name } : x)))
              }
            />
            <MoneyInput
              label={`${income.name} amount`}
              value={income.amount}
              onSave={(amount) =>
                setIncomes(budget.incomes.map((x) => (x.id === income.id ? { ...x, amount } : x)))
              }
            />
            <DeleteButton
              what={income.name}
              onDelete={() => setIncomes(budget.incomes.filter((x) => x.id !== income.id))}
            />
          </div>
        ))}
        <AddForm
          placeholder="Income name, like Main job"
          button="Add income"
          onAdd={(income) => setIncomes([...budget.incomes, income])}
        />
      </section>

      <section className="card">
        <h2>Current savings</h2>
        <p className="hint">How much is in your bank account right now.</p>
        <div className="savings">
          <MoneyInput
            label="Current savings"
            value={budget.savings}
            onSave={(savings) =>
              update({ savings, savingsUpdated: new Date().toISOString() })
            }
          />
          {budget.savingsUpdated && (
            <span className="hint">
              Updated {new Date(budget.savingsUpdated).toLocaleDateString()}
            </span>
          )}
        </div>
      </section>
    </>
  )
}

// ---------- Expenses page ----------

function Category({ category, onChange, onDelete }) {
  const [adding, setAdding] = useState(false)
  const hasSubs = category.subs.length > 0
  const setSubs = (subs) => onChange({ ...category, subs })

  function addSub(sub) {
    // If the category already had its own price, keep it as the first subcategory.
    const first =
      !hasSubs && category.amount > 0
        ? [{ id: newId(), name: category.name, amount: category.amount }]
        : []
    onChange({ ...category, amount: 0, subs: [...first, ...category.subs, sub] })
  }

  return (
    <section className="card category">
      <div className="row">
        <NameInput
          label="Category name"
          value={category.name}
          onSave={(name) => onChange({ ...category, name })}
        />
        {hasSubs ? (
          <strong className="total">{money(categoryCost(category))}</strong>
        ) : (
          <MoneyInput
            label={`${category.name} monthly cost`}
            value={category.amount}
            onSave={(amount) => onChange({ ...category, amount })}
          />
        )}
        <DeleteButton what={category.name} onDelete={onDelete} />
      </div>

      {hasSubs && (
        <div className="subs">
          {category.subs.map((sub) => (
            <div className="row" key={sub.id}>
              <NameInput
                label="Subcategory name"
                value={sub.name}
                onSave={(name) =>
                  setSubs(category.subs.map((x) => (x.id === sub.id ? { ...x, name } : x)))
                }
              />
              <MoneyInput
                label={`${sub.name} monthly cost`}
                value={sub.amount}
                onSave={(amount) =>
                  setSubs(category.subs.map((x) => (x.id === sub.id ? { ...x, amount } : x)))
                }
              />
              <DeleteButton
                what={sub.name}
                onDelete={() => setSubs(category.subs.filter((x) => x.id !== sub.id))}
              />
            </div>
          ))}
        </div>
      )}

      {adding && (
        <AddForm placeholder="Subcategory name" button="Add" onAdd={addSub} />
      )}
      <button type="button" className="link" onClick={() => setAdding(!adding)}>
        {adding ? 'Done' : '+ Add subcategory'}
      </button>
    </section>
  )
}

function ExpensesPage({ budget, update }) {
  const sorted = [...budget.categories].sort(
    (a, b) => categoryCost(b) - categoryCost(a),
  )

  return (
    <>
      <section className="card">
        <h2>Add a category</h2>
        <p className="hint">
          Give it a monthly estimate, or leave the amount empty and add subcategories.
        </p>
        <AddForm
          placeholder="Category name, like Food"
          button="Add category"
          optionalAmount
          onAdd={(category) =>
            update({ categories: [...budget.categories, { ...category, subs: [] }] })
          }
        />
      </section>

      {sorted.map((category) => (
        <Category
          key={category.id}
          category={category}
          onChange={(changed) =>
            update({
              categories: budget.categories.map((c) => (c.id === changed.id ? changed : c)),
            })
          }
          onDelete={() =>
            update({
              categories: budget.categories.filter((c) => c.id !== category.id),
            })
          }
        />
      ))}

      <Calculator />
    </>
  )
}

// ---------- The app ----------

export default function App() {
  const [budgets, setBudgets] = useState(loadBudgets)
  const [saveFailed, setSaveFailed] = useState(false)
  const [hash, setHash] = useState(window.location.hash)

  // Every change goes through here, so it is always saved automatically.
  function changeBudgets(change) {
    const next = typeof change === 'function' ? change(budgets) : change
    setBudgets(next)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      setSaveFailed(false)
    } catch {
      setSaveFailed(true)
    }
  }

  // Keep the page in the address, so Chrome's Back button works.
  // Also pick up changes made in another tab.
  useEffect(() => {
    const onHash = () => setHash(window.location.hash)
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) setBudgets(loadBudgets())
    }
    window.addEventListener('hashchange', onHash)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  // The address looks like #/budget-id/expenses
  const [, budgetId, page] = hash.split('/')
  const budget = budgets.find((b) => b.id === budgetId)

  const update = (changes) =>
    changeBudgets((all) =>
      all.map((b) => (b.id === budgetId ? { ...b, ...changes } : b)),
    )

  return (
    <>
      <header className="top-bar">
        <a href="#/">Budget Tracker</a>
      </header>

      {saveFailed && (
        <p className="save-error" role="alert">
          Your changes aren't being saved. Export a backup before closing this page.
        </p>
      )}

      {!budget ? (
        <HomePage budgets={budgets} setBudgets={changeBudgets} />
      ) : (
        <main key={budget.id}>
          <a className="back" href="#/">← All budgets</a>
          <h1>
            <NameInput
              label="Budget name"
              value={budget.name}
              onSave={(name) => update({ name })}
            />
          </h1>
          <Summary budget={budget} />
          <nav className="tabs">
            <a
              href={`#/${budget.id}/budget`}
              aria-current={page !== 'expenses' ? 'page' : undefined}
            >
              Budget
            </a>
            <a
              href={`#/${budget.id}/expenses`}
              aria-current={page === 'expenses' ? 'page' : undefined}
            >
              Expenses
            </a>
          </nav>
          {page === 'expenses' ? (
            <ExpensesPage budget={budget} update={update} />
          ) : (
            <BudgetPage budget={budget} update={update} />
          )}
        </main>
      )}
    </>
  )
}
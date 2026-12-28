import { useEffect, useRef, useState } from 'react'

const KEYS = ['C', '⌫', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '=']
const OPERATORS = ['÷', '×', '−', '+']
const LABELS = { C: 'Clear', '⌫': 'Backspace', '%': 'Percent', '÷': 'Divide', '×': 'Multiply', '−': 'Subtract', '+': 'Add', '.': 'Decimal point', '=': 'Equals' }

// Lets you type on your keyboard while the calculator is selected.
const KEYBOARD = { '/': '÷', '*': '×', '-': '−', Enter: '=', Backspace: '⌫', Delete: 'C' }

// typed: number on screen, first: number before the operator,
// fresh: the next digit starts a new number
const START = { typed: '0', first: null, operator: null, fresh: true }

// Rounding hides tiny computer math errors, like 0.1 + 0.2 = 0.30000000000000004
const tidy = (n) => (Number.isFinite(n) ? String(Number(n.toPrecision(12))) : 'Error')

function calculate(a, operator, b) {
  if (operator === '+') return tidy(a + b)
  if (operator === '−') return tidy(a - b)
  if (operator === '×') return tidy(a * b)
  return tidy(a / b)
}

// Takes the calculator's current state and a key, and returns the new state.
function press(calc, key) {
  if (key === 'C') return START
  if (calc.typed === 'Error') calc = START
  const { typed, first, operator, fresh } = calc

  if (/^\d$/.test(key)) {
    if (fresh || typed === '0') return { ...calc, typed: key, fresh: false }
    return typed.length >= 12 ? calc : { ...calc, typed: typed + key }
  }
  if (key === '.') {
    if (fresh) return { ...calc, typed: '0.', fresh: false }
    return typed.includes('.') ? calc : { ...calc, typed: typed + '.' }
  }
  if (key === '⌫') {
    return fresh ? calc : { ...calc, typed: typed.slice(0, -1) || '0' }
  }
  if (key === '%') return { ...calc, typed: tidy(Number(typed) / 100), fresh: true }

  if (OPERATORS.includes(key)) {
    // 2 + 3 + works out 5 first. Pressing two operators in a row uses the last one.
    const result =
      operator && !fresh ? calculate(first, operator, Number(typed)) : tidy(Number(typed))
    if (result === 'Error') return { ...START, typed: result }
    return { typed: result, first: Number(result), operator: key, fresh: true }
  }

  // The = key
  if (!operator) return { ...calc, typed: tidy(Number(typed)), fresh: true }
  return { ...START, typed: calculate(first, operator, Number(typed)) }
}

export default function Calculator() {
  const [open, setOpen] = useState(false)
  const [calc, setCalc] = useState(START)
  const [copied, setCopied] = useState(false)
  const panel = useRef(null)

  useEffect(() => {
    if (open) panel.current.focus()
  }, [open])

  function pressKey(key) {
    setCalc((current) => press(current, key))
    setCopied(false)
  }

  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Escape') return setOpen(false)
    // Let Enter work normally on the Copy and Close buttons.
    if (e.key === 'Enter' && e.target.closest('.calc-top')) return
    const key = KEYBOARD[e.key] ?? e.key
    if (!KEYS.includes(key)) return
    e.preventDefault()
    pressKey(key)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(calc.typed)
      setCopied(true)
    } catch {
      window.alert("Chrome didn't allow copying.")
    }
  }

  if (!open) {
    return (
      <button type="button" className="calc-open" onClick={() => setOpen(true)}>
        Calculator
      </button>
    )
  }

  return (
    <aside
      className="calculator"
      aria-label="Calculator"
      ref={panel}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <div className="calc-top">
        <button type="button" className="link" onClick={copy} disabled={calc.typed === 'Error'}>
          {copied ? 'Copied' : 'Copy result'}
        </button>
        <button
          type="button"
          className="delete"
          aria-label="Close calculator"
          onClick={() => setOpen(false)}
        >
          ✕
        </button>
      </div>
      <div className="calc-screen">
        <span>{calc.operator && `${calc.first} ${calc.operator}`}</span>
        <output>{calc.typed}</output>
      </div>
      <div className="calc-keys">
        {KEYS.map((key) => (
          <button
            type="button"
            key={key}
            aria-label={LABELS[key]}
            className={
              key === '=' ? 'equals' : OPERATORS.includes(key) ? 'operator' : key === '0' ? 'zero' : ''
            }
            onClick={() => pressKey(key)}
          >
            {key}
          </button>
        ))}
      </div>
    </aside>
  )
}
// ─── insights.js ──────────────────────────────────────────────────────────────
// Pure calculations (no database, no screen) used by Sales and Reports:
//   • profit on a single sale
//   • profit & loss, with customer returns taken into account
//   • inventory insights: stock value, dead stock, fast / slow movers
//   • purchases by supplier
//   • how many units of a sold item can still be returned
// Kept pure so they can be tested without a browser.
// ─────────────────────────────────────────────────────────────────────────────
import { pricesFor, variantsOf } from './stock.js'

const label = (name, variant) => (variant ? `${name} · ${variant}` : name)
const DAY   = 864e5

// ── Profit on one sale ────────────────────────────────────────────────────────
// Uses the buy price saved at the time of sale; older sales fall back to the
// product's current buy price and are flagged as an estimate.
export const saleProfit = (sale, products, variants) => {
  const pm = new Map((products || []).map(p => [p.id, p]))
  const vm = new Map((variants || []).map(v => [v.id, v]))
  let revenue = 0, cost = 0, estimated = false
  for (const i of sale.items || []) {
    const qty = i.qty || 0
    revenue += qty * (i.unitPrice || 0)
    let unit = i.unitCost
    if (unit == null) {
      const p = pm.get(i.productId)
      unit = p ? pricesFor(p, i.variantId ? vm.get(i.variantId) : null).buy : 0
      estimated = true
    }
    cost += qty * unit
  }
  const profit = revenue - cost
  return { revenue, cost, profit, margin: revenue > 0 ? (profit / revenue) * 100 : 0, estimated }
}

// ── Profit by product / type for already date-filtered sales and returns ─────
export const profitBreakdown = (sales, returns, products, variants) => {
  const pm = new Map((products || []).map(p => [p.id, p]))
  const vm = new Map((variants || []).map(v => [v.id, v]))
  let salesValue = 0, cogs = 0, refunds = 0, restockedCost = 0, estimated = 0
  const rows = new Map()
  const rowFor = key => {
    let r = rows.get(key)
    if (!r) { r = { label: key, units: 0, revenue: 0, cost: 0, est: false }; rows.set(key, r) }
    return r
  }

  for (const s of sales || []) {
    for (const i of s.items || []) {
      const qty = i.qty || 0
      const rev = qty * (i.unitPrice || 0)
      let unit = i.unitCost, est = false
      if (unit == null) {
        const p = pm.get(i.productId)
        unit = p ? pricesFor(p, i.variantId ? vm.get(i.variantId) : null).buy : 0
        est = true; estimated += 1
      }
      const cost = qty * unit
      salesValue += rev; cogs += cost
      const r = rowFor(label(i.productName, i.variant))
      r.units += qty; r.revenue += rev; r.cost += cost; r.est = r.est || est
    }
  }

  // A return gives the money back; goods put back on the shelf stop being a cost,
  // damaged goods stay a cost (a loss).
  for (const rt of returns || []) {
    const back = rt.restocked ? (rt.qty || 0) * (rt.unitCost ?? 0) : 0
    refunds += rt.refundAmount || 0
    restockedCost += back
    const r = rowFor(label(rt.productName, rt.variantName))
    r.units -= rt.qty || 0; r.revenue -= rt.refundAmount || 0; r.cost -= back
  }

  const netSales = salesValue - refunds
  const netCogs  = cogs - restockedCost
  const gross    = netSales - netCogs
  return {
    salesValue, refunds, netSales, cogs: netCogs, gross, estimated,
    margin: netSales > 0 ? (gross / netSales) * 100 : 0,
    rows: [...rows.values()]
      .map(r => ({ ...r, profit: r.revenue - r.cost, margin: r.revenue > 0 ? ((r.revenue - r.cost) / r.revenue) * 100 : 0 }))
      .sort((a, b) => b.profit - a.profit),
  }
}

// ── Profit & loss: gross profit minus running costs ───────────────────────────
// Restocking spend is NOT a running cost — its cost shows up as cost of goods
// when the goods are sold. Counting both would count the same money twice.
export const profitAndLoss = (breakdown, expenses) => {
  let opex = 0, restockSpend = 0
  const byCat = {}
  for (const e of expenses || []) {
    const amt = e.amount || 0
    if (e.category === 'Restocking') { restockSpend += amt; continue }
    opex += amt
    const k = e.category || 'Others'
    byCat[k] = (byCat[k] || 0) + amt
  }
  return {
    salesValue: breakdown.salesValue, refunds: breakdown.refunds, netSales: breakdown.netSales,
    cogs: breakdown.cogs, gross: breakdown.gross, grossMargin: breakdown.margin,
    opex, restockSpend, net: breakdown.gross - opex,
    estimated: breakdown.estimated,
    expenseRows: Object.entries(byCat).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
  }
}

// ── Returns: how many units of a sold item can still come back ───────────────
export const returnedQty = (returns, saleId, productId, variantId) =>
  (returns || [])
    .filter(r => r.saleId === saleId && r.productId === productId && (r.variantId || null) === (variantId || null))
    .reduce((a, r) => a + (r.qty || 0), 0)

export const returnableQty = (sale, item, returns) =>
  Math.max(0, (item.qty || 0) - returnedQty(returns, sale.id, item.productId, item.variantId))

// ── Inventory insights ────────────────────────────────────────────────────────
// One row per type (or per product without types): value, sales speed, status.
export const inventoryInsights = (products, variants, sales, now = Date.now(), days = 30) => {
  const cutoff = now - days * DAY
  const byKey = new Map()
  const typeByName = new Map()
  const rows = []

  const add = (key, name, stock, buy, sell, productId, typeName) => {
    const row = { key, name, stock, buy, sell, sold: 0, lastSold: null }
    rows.push(row); byKey.set(key, row)
    if (typeName) typeByName.set(`${productId}|${typeName.toLowerCase()}`, row)
  }
  for (const p of products || []) {
    const vs = variantsOf(variants, p.id)
    if (vs.length) {
      for (const v of vs) {
        const pr = pricesFor(p, v)
        add('v:' + v.id, `${p.name} · ${v.name}`, v.stock, pr.buy, pr.sell, p.id, v.name)
      }
    } else {
      add('p:' + p.id, p.name, p.stock || 0, p.buyPrice || 0, p.sellPrice || 0, p.id, null)
    }
  }

  for (const s of sales || []) {
    const t = new Date(s.date).getTime()
    if (!Number.isFinite(t)) continue
    for (const i of s.items || []) {
      // Match the exact type; older sales only have the typed name, so fall back to that
      let row = i.variantId ? byKey.get('v:' + i.variantId) : null
      if (!row && i.variant) row = typeByName.get(`${i.productId}|${String(i.variant).toLowerCase()}`)
      if (!row) row = byKey.get('p:' + i.productId)
      if (!row) continue
      if (t >= cutoff) row.sold += i.qty || 0
      if (!row.lastSold || t > new Date(row.lastSold).getTime()) row.lastSold = s.date
    }
  }

  const out = rows.map(r => {
    const perDay   = r.sold / days
    const daysCover = perDay > 0 ? r.stock / perDay : null
    const status = r.stock <= 0 ? 'out' : r.sold === 0 ? 'dead' : daysCover > 90 ? 'slow' : 'ok'
    return { ...r, costValue: r.stock * r.buy, retailValue: r.stock * r.sell, daysCover, status }
  })

  const byValue = (a, b) => b.costValue - a.costValue
  return {
    days,
    rows: [...out].sort(byValue),
    totals: {
      units:       out.reduce((a, r) => a + r.stock, 0),
      costValue:   out.reduce((a, r) => a + r.costValue, 0),
      retailValue: out.reduce((a, r) => a + r.retailValue, 0),
    },
    dead: out.filter(r => r.status === 'dead').sort(byValue),
    slow: out.filter(r => r.status === 'slow').sort(byValue),
    fast: out.filter(r => r.sold > 0).sort((a, b) => b.sold - a.sold).slice(0, 5),
  }
}

// ── Purchases by supplier (restock movements already filtered by date) ───────
export const purchaseSummary = movements => {
  const rows = (movements || [])
    .filter(m => m.type === 'restock' && m.qty > 0)
    .map(m => ({
      date: m.createdAt, name: label(m.productName || '—', m.variantName),
      qty: m.qty, unitCost: m.unitCost ?? 0, total: m.qty * (m.unitCost ?? 0),
      supplier: (m.supplier || '').trim(),
    }))
  const sup = new Map()
  for (const r of rows) {
    const k = r.supplier || 'No supplier'
    const s = sup.get(k) || { supplier: k, units: 0, total: 0, count: 0 }
    s.units += r.qty; s.total += r.total; s.count += 1
    sup.set(k, s)
  }
  return {
    rows,
    bySupplier: [...sup.values()].sort((a, b) => b.total - a.total),
    total: rows.reduce((a, r) => a + r.total, 0),
    units: rows.reduce((a, r) => a + r.qty, 0),
  }
}

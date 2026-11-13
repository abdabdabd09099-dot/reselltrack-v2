// ─── FreeCalculator.jsx ───────────────────────────────────────────────────────
// The price calculator as a public page — no account needed. Reachable from
// the landing page; ends with a gentle invitation to try the full app.
// ─────────────────────────────────────────────────────────────────────────────
import PriceCalculator from './PriceCalculator.jsx'
import { Logo, Btn } from '../components/UI.jsx'

export default function FreeCalculator({ T, cur, onBack, onSignUp, onDemo }) {
  return (
    <div style={{ minHeight: '100vh', background: T.bg }}>
      {/* Top bar */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 10,
        background: T.surface, borderBottom: `1px solid ${T.border}`,
        padding: '10px 16px', display: 'flex', alignItems: 'center',
        justifyContent: 'space-between', gap: 10,
      }}>
        <button onClick={onBack} style={{
          background: 'transparent', border: `1px solid ${T.border}`, color: T.textSecondary,
          borderRadius: 8, padding: '7px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
        }}>
          ← Back
        </button>
        <Logo size={28} T={T} showName />
        <Btn small onClick={onSignUp}>Sign up free</Btn>
      </header>

      <main style={{ maxWidth: 760, margin: '0 auto', padding: '20px 16px 48px' }}>
        <PriceCalculator T={T} cur={cur} products={[]} />

        {/* Invitation */}
        <div style={{
          marginTop: 28, background: T.surface, border: `1px solid ${T.border}`,
          borderRadius: 14, padding: '22px 20px', textAlign: 'center',
        }}>
          <div className="dm" style={{ fontSize: 17, fontWeight: 700, color: T.textPrimary, marginBottom: 6 }}>
            Know your price — now track your profit
          </div>
          <p style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.6, maxWidth: 420, margin: '0 auto 16px' }}>
            Record sales, manage stock by size or colour, track customer debts and see your real profit.
            Works offline and installs on your phone.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Btn onClick={onSignUp}>Start for free →</Btn>
            <Btn outline color={T.accent} onClick={onDemo}>👀 Try the demo</Btn>
          </div>
        </div>
      </main>
    </div>
  )
}

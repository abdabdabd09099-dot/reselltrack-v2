-- ═══════════════════════════════════════════════════════════════════════════
-- ResellTrack — Stock management Phase 2
-- Run ONCE in Supabase → SQL Editor → New query → paste → Run.
-- Run supabase-stock-phase1.sql first (you already did).
-- Safe to run again. Existing data is not changed or deleted.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Supplier on restocks ("bought from")
ALTER TABLE public.stock_movements
  ADD COLUMN IF NOT EXISTS supplier TEXT;

-- 2. Two new kinds of stock movement: 'return' (customer return) and 'count' (stock count).
--    The old rule is found by what it checks, so its name does not matter.
DO $$
DECLARE c RECORD;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.stock_movements'::regclass
      AND contype  = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%movement_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.stock_movements DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.stock_movements
  ADD CONSTRAINT stock_movements_movement_type_check
  CHECK (movement_type IN
    ('sale','sale_edit','sale_delete','restock','adjustment','initial','return','count'));

-- 3. Customer returns and refunds — one row per returned item line
CREATE TABLE IF NOT EXISTS public.sale_returns (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sale_id        UUID REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id     UUID REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id     UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_name   TEXT NOT NULL,
  variant_name   TEXT,
  qty            INT  NOT NULL CHECK (qty > 0),
  unit_price     NUMERIC(14,2) NOT NULL DEFAULT 0,
  unit_cost      NUMERIC(14,2),
  refund_amount  NUMERIC(14,2) NOT NULL DEFAULT 0,
  refund_method  TEXT NOT NULL DEFAULT 'cash' CHECK (refund_method IN ('cash','transfer','none')),
  restocked      BOOLEAN NOT NULL DEFAULT TRUE,   -- FALSE = damaged, not put back in stock
  reason         TEXT,
  returned_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_returns_user_date ON public.sale_returns(user_id, returned_at DESC);
CREATE INDEX IF NOT EXISTS idx_returns_sale      ON public.sale_returns(sale_id);
ALTER TABLE public.sale_returns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own returns" ON public.sale_returns;
CREATE POLICY "Users manage own returns" ON public.sale_returns
  FOR ALL USING (user_id = auth.uid());

-- 4. Check — should return 3 rows
SELECT table_name, column_name
FROM information_schema.columns
WHERE (table_name = 'stock_movements' AND column_name = 'supplier')
   OR (table_name = 'sale_returns'    AND column_name = 'refund_amount')
   OR (table_name = 'sale_returns'    AND column_name = 'restocked');

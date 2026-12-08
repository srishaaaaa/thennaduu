-- Lets credit bills be settled with any payment method. Safe to run more than once.
-- Records HOW the balance was paid (a payment method or Split = Cash + QR), validates a split, closes the bill.
-- Method codes match lib/paymentMethods.ts; "gpay" holds the non-cash part.
CREATE OR REPLACE FUNCTION public.settle_credit_order(
  p_order_id TEXT,
  p_mode     TEXT DEFAULT 'CASH',     -- a method code, or SPLIT
  p_cash     NUMERIC DEFAULT 0,       -- used when p_mode = 'SPLIT'
  p_gpay     NUMERIC DEFAULT 0        -- used when p_mode = 'SPLIT'
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order   public.orders;
  v_total   NUMERIC;
  v_paid    NUMERIC;
  v_balance NUMERIC;
  v_mode    TEXT := UPPER(COALESCE(NULLIF(p_mode, ''), 'CASH'));
  v_cash    NUMERIC;
  v_gpay    NUMERIC;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id::text = p_order_id OR invoice_no = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found', p_order_id;
  END IF;

  IF v_mode NOT IN ('CASH', 'CREDIT_CARD', 'DEBIT_CARD', 'MEMBERSHIP', 'EWALLET', 'QR',
                    'ALIPAY', 'WECHAT', 'SHOPEEPAY', 'OTHER', 'SPLIT') THEN
    RAISE EXCEPTION 'Invalid payment mode %', p_mode;
  END IF;

  v_total   := COALESCE(NULLIF(v_order.total, 0), v_order.grand_total, 0);
  v_paid    := COALESCE(v_order.amount_paid, 0);
  v_balance := GREATEST(0, ROUND(v_total - v_paid, 2));

  IF v_mode = 'SPLIT' THEN
    v_cash := COALESCE(p_cash, 0);
    v_gpay := COALESCE(p_gpay, 0);
    IF ABS(v_cash + v_gpay - v_balance) > 0.009 THEN
      RAISE EXCEPTION 'Split amounts (% + %) must add up to the balance due (%)', v_cash, v_gpay, v_balance;
    END IF;
  ELSIF v_mode = 'CASH' THEN
    v_cash := v_balance;
    v_gpay := 0;
  ELSE
    v_cash := 0;
    v_gpay := v_balance;
  END IF;

  UPDATE public.orders
  SET status         = 'COMPLETED',
      credit_status  = 'paid',
      balance_due    = 0,
      amount_paid    = v_total,
      cash_received  = v_total,
      credit_paid_at = NOW(),
      split_details  = COALESCE(split_details, '{}'::jsonb)
                       || jsonb_build_object(
                            'settle',
                            jsonb_build_object(
                              'mode',   v_mode,
                              'cash',   v_cash,
                              'gpay',   v_gpay,
                              'amount', v_balance,
                              'at',     to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
                            )
                          ),
      updated_at     = NOW()
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  RETURN v_order;
END;
$$;

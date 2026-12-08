import { BRAND_EN } from "@/lib/brand";
import { supabase } from "@/lib/supabase";

/** The shop name from Store Settings, for WhatsApp messages. */
export async function getShopSettings(): Promise<{ shopName: string }> {
  const { data } = await supabase.from("store_settings").select("*").limit(1).maybeSingle();
  return { shopName: String((data as any)?.name || (data as any)?.shop_name || BRAND_EN) };
}

import { supabase } from "./shared.js";
import { CONFIG } from "../config.js";

// كل الرسائل تمر عبر Edge Function. مفتاح Resend يبقى على الخادم.
export async function sendStoreEmail(payload) {
  if (!CONFIG.EMAIL_FUNCTION_ENABLED) return { skipped:true };
  const {data,error}=await supabase.functions.invoke(CONFIG.EMAIL_FUNCTION_NAME,{body:payload});
  if(error) throw error;
  return data;
}
export const emailWelcome = (email,name) => sendStoreEmail({type:"welcome",to:email,name});
export const emailOrder = (order) => sendStoreEmail({type:"order",to:order.email,name:order.customer_name,order});
export const emailStatus = (order) => sendStoreEmail({type:"status",to:order.email,name:order.customer_name,order});
export const emailRestock = (email,product) => sendStoreEmail({type:"restock",to:email,product});

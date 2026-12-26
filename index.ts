import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

  const auth = req.headers.get("Authorization");
  if (!auth) return new Response(JSON.stringify({error:"Unauthorized"}), {status:401,headers:{...cors,"Content-Type":"application/json"}});
  const key = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("EMAIL_FROM");
  if (!key || !from) return new Response(JSON.stringify({error:"Email service not configured"}), {status:500,headers:{...cors,"Content-Type":"application/json"}});

  const body = await req.json();
  const {type,to,name="",order,product} = body;
  const allowed = ["welcome","order","status","restock"];
  if (!allowed.includes(type) || typeof to !== "string" || !to.includes("@"))
    return new Response(JSON.stringify({error:"Invalid payload"}), {status:400,headers:{...cors,"Content-Type":"application/json"}});

  const safe = (s:string) => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
  let subject = "رسالة من C73";
  let html = `<div dir="rtl" style="font-family:Arial,sans-serif;color:#0f172a"><h1 style="color:#059669">C73</h1><p>مرحباً ${safe(name)}</p></div>`;
  if (type === "welcome") { subject="مرحباً بك في C73"; html += "<p>شكراً لانضمامك إلى قائمة C73. سنرسل إليك آخر العروض والتحديثات.</p>"; }
  if (type === "order") { subject=`تأكيد استلام طلبك ${safe(order?.tracking_code)}`; html += `<p>استلمنا طلبك رقم <b>${safe(order?.tracking_code)}</b>.</p><p>الإجمالي: ${safe(order?.total)}</p>`; }
  if (type === "status") { subject=`تحديث طلبك ${safe(order?.tracking_code)}`; html += `<p>حالة طلبك الآن: ${safe(order?.status_label || order?.status)}</p>`; }
  if (type === "restock") { subject=`عاد المنتج ${safe(product?.name)} إلى التوفر`; html += `<p>المنتج ${safe(product?.name)} متوفر الآن في C73.</p>`; }

  const response = await fetch("https://api.resend.com/emails", {
    method:"POST",
    headers:{"Authorization":`Bearer ${key}`,"Content-Type":"application/json"},
    body:JSON.stringify({from,to:[to],subject,html})
  });
  const result = await response.json();
  return new Response(JSON.stringify(result), {status:response.ok?200:502,headers:{...cors,"Content-Type":"application/json"}});
});

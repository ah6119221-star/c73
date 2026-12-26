import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { CONFIG } from "../config.js";

export const supabase = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
export const money = (n) => `${Number(n || 0).toLocaleString("ar")} ${CONFIG.CURRENCY}`;
export const qs = (s, root=document) => root.querySelector(s);
export const qsa = (s, root=document) => [...root.querySelectorAll(s)];
export const escapeHTML = (s="") => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function toast(message, type="success") {
  let host = qs("#toast-host");
  if (!host) { host = document.createElement("div"); host.id="toast-host"; host.className="toast-host"; document.body.append(host); }
  const el = document.createElement("div"); el.className=`toast toast-${type}`; el.textContent=message; host.append(el);
  setTimeout(()=>el.remove(), 3600);
}
export function setLoading(el, yes, label="جارٍ التحميل...") {
  if (!el) return;
  if (yes) { el.dataset.oldText=el.textContent; el.disabled=true; el.textContent=label; }
  else { el.disabled=false; if(el.dataset.oldText) el.textContent=el.dataset.oldText; }
}
export async function getUser() {
  const { data } = await supabase.auth.getUser();
  return data.user || null;
}
export async function getProfile(userId) {
  const { data, error } = await supabase.from("profiles").select("*").eq("id",userId).maybeSingle();
  if(error) throw error; return data;
}
export async function requireAdmin() {
  const user=await getUser();
  if(!user) { location.href="index.html?auth=login"; return null; }
  const profile=await getProfile(user.id);
  if(profile?.role!=="admin") { toast("ليس لديك صلاحية الدخول","error"); location.href="index.html"; return null; }
  return {user,profile};
}
export function initTheme() {
  const saved=localStorage.getItem("c73-theme") || "light";
  document.documentElement.dataset.theme=saved;
  const btn=qs("[data-theme-toggle]");
  if(btn) { btn.textContent=saved==="dark"?"☀️":"🌙"; btn.addEventListener("click",()=>{
    const next=document.documentElement.dataset.theme==="dark"?"light":"dark";
    document.documentElement.dataset.theme=next; localStorage.setItem("c73-theme",next);
    btn.textContent=next==="dark"?"☀️":"🌙";
  }); }
}
export async function initHeader() {
  initTheme();
  const user=await getUser();
  const authBtn=qs("#auth-button");
  if(authBtn) {
    if(user) {
      const p=await getProfile(user.id);
      authBtn.textContent=p?.full_name || "حسابي";
      authBtn.href="account.html";
    } else { authBtn.textContent="تسجيل الدخول"; authBtn.href="index.html?auth=login"; }
  }
  const {data}=await supabase.from("store_settings").select("*").eq("id",1).maybeSingle();
  const bar=qs("#announcement");
  if(bar && data?.announcement) {bar.textContent=data.announcement;bar.hidden=false;}
}
export async function subscribeNewsletter(email, name="") {
  const {error}=await supabase.from("subscribers").upsert({email:email.trim().toLowerCase(),full_name:name,is_active:true},{onConflict:"email"});
  if(error) throw error;
}
export function whatsappLink(message, number) {
  const n=(number || CONFIG.WHATSAPP_NUMBER).replace(/\D/g,"");
  return `https://wa.me/${n}?text=${encodeURIComponent(message)}`;
}
export function productCard(p) {
  const stock = p.stock===0 ? `<span class="stock out">نفدت الكمية</span>` : p.stock<3 ? `<span class="stock low">كمية محدودة: ${p.stock}</span>` : `<span class="stock">متوفر: ${p.stock}</span>`;
  const price = `<strong>${money(p.price)}</strong>${p.old_price?` <del>${money(p.old_price)}</del>`:""}`;
  return `<article class="product-card">
    <div class="product-image"><img src="${escapeHTML(p.image_url || "https://placehold.co/600x420?text=C73")}" alt="${escapeHTML(p.name)}" loading="lazy">
      <button class="heart" data-fav="${p.id}" aria-label="إضافة للمفضلة">♡</button></div>
    <div class="product-body"><small>${escapeHTML(p.category||"منتجات")}</small><h3>${escapeHTML(p.name)}</h3>
      <p class="muted clamp">${escapeHTML(p.description||"")}</p><div class="price">${price}</div>${stock}
      <div class="product-actions">${p.stock>0?`<button class="btn" data-add="${p.id}">أضف للسلة</button>`:`<button class="btn btn-outline" data-restock="${p.id}">أعلمني عند التوفر</button>`}
      <button class="icon-btn" data-view="${p.id}" title="معاينة">تفاصيل</button></div></div></article>`;
}
export async function sendRestockAlert(productId, email) {
  const {error}=await supabase.from("restock_alerts").upsert({product_id:productId,email:email.trim().toLowerCase()},{onConflict:"product_id,email"});
  if(error) throw error;
}

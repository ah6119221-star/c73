import {supabase,initHeader,toast,productCard,qs,escapeHTML,sendRestockAlert} from "./shared.js";
let products=[],locations=[];
async function load(){
 await initHeader();
 const [p,l]=await Promise.all([
  supabase.from("products").select("*").eq("store_section","stella").eq("is_active",true).order("created_at",{ascending:false}),
  supabase.from("stella_locations").select("*").eq("is_available",true).order("area")
 ]);
 if(p.error||l.error){toast("تعذر جلب البيانات","error");return}
 products=p.data||[];locations=l.data||[];renderProducts();renderLocations();
}
function renderProducts(){const q=qs("#search").value.toLowerCase();const list=products.filter(p=>(p.name+" "+p.description).toLowerCase().includes(q));qs("#products-grid").innerHTML=list.length?list.map(productCard).join(""):'<div class="empty">لا توجد منتجات</div>'}
function renderLocations(){const q=qs("#location-search").value.toLowerCase();const list=locations.filter(x=>(x.shop_name+" "+x.area+" "+x.address).toLowerCase().includes(q));qs("#locations").innerHTML=list.map(x=>`<article class="location-card panel"><h3>${escapeHTML(x.shop_name)}</h3><p>${escapeHTML(x.area)} — ${escapeHTML(x.address)}</p><p>${escapeHTML(x.phone)}</p><span class="stock">متوفر حالياً</span>${x.map_url?`<p><a class="btn btn-outline" target="_blank" rel="noopener" href="${escapeHTML(x.map_url)}">فتح الخريطة</a></p>`:""}</article>`).join("")||'<div class="empty">لا توجد نقاط بيع مطابقة</div>'}
document.addEventListener("click",async e=>{
 const a=e.target.closest("[data-add]");if(a){toast("أضف منتجات ستيلا إلى طلبك عبر التواصل مع المتجر حالياً");}
 const r=e.target.closest("[data-restock]");if(r){const email=prompt("أدخل بريدك الإلكتروني");if(email)try{await sendRestockAlert(r.dataset.restock,email);toast("تم تسجيل طلب الإشعار")}catch(err){toast(err.message,"error")}}
 const v=e.target.closest("[data-view]");if(v){const p=products.find(x=>x.id===v.dataset.view);qs("#modal-root").innerHTML=`<div class="modal-backdrop" data-close><div class="modal"><h2>${escapeHTML(p.name)}</h2><p>${escapeHTML(p.description)}</p><p>${p.price}</p></div></div>`}
});
qs("#search").oninput=renderProducts;qs("#location-search").oninput=renderLocations;load();

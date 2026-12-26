import {supabase,initHeader,toast,productCard,qs,escapeHTML,sendRestockAlert,whatsappLink} from "./shared.js";
import {emailOrder,emailWelcome} from "./email-service.js";
import {CONFIG} from "../config.js";
let products=[],cart=JSON.parse(localStorage.getItem("c73-cart")||"[]");
const saveCart=()=>{localStorage.setItem("c73-cart",JSON.stringify(cart));qs("#cart-count").textContent=cart.reduce((a,x)=>a+x.quantity,0)};
async function load(){
 await initHeader();
 const {data,error}=await supabase.from("products").select("*").eq("store_section","miraj").eq("is_active",true).order("created_at",{ascending:false});
 if(error){toast("تعذر تحميل المنتجات: "+error.message,"error");return}
 products=data||[];render();
}
function render(){
 let list=[...products],q=qs("#search").value.trim().toLowerCase(),cat=qs("#category").value,sort=qs("#sort").value;
 if(q)list=list.filter(p=>(p.name+" "+p.description).toLowerCase().includes(q));
 if(cat)list=list.filter(p=>p.category===cat);
 if(sort==="price-asc")list.sort((a,b)=>a.price-b.price);
 if(sort==="price-desc")list.sort((a,b)=>b.price-a.price);
 qs("#products-grid").innerHTML=list.length?list.map(productCard).join(""):'<div class="empty">لا توجد منتجات مطابقة حالياً</div>';
}
function openModal(html){qs("#modal-root").innerHTML=`<div class="modal-backdrop" data-close><div class="modal" role="dialog">${html}</div></div>`;qs("#modal-root").addEventListener("click",e=>{if(e.target.dataset.close!==undefined)qs("#modal-root").innerHTML=""},{once:true})}
function cartModal(){
 const total=cart.reduce((s,x)=>s+x.price*x.quantity,0);
 openModal(`<h2>سلة الطلبات</h2>${cart.map(x=>`<p>${escapeHTML(x.name)} — ${x.quantity} × ${x.price} <button data-remove="${x.id}" class="soft-btn">حذف</button></p>`).join("")||'<p class="muted">السلة فارغة</p>'}<h3>الإجمالي: ${total.toLocaleString("ar")} ${CONFIG.CURRENCY}</h3><form id="checkout" class="form-grid"><input class="field" name="name" placeholder="الاسم الكامل" required><input class="field" name="email" type="email" placeholder="البريد الإلكتروني" required><input class="field" name="phone" placeholder="رقم الهاتف" required><input class="field" name="coupon" placeholder="كود الخصم (اختياري)"><button class="btn">تأكيد الطلب</button></form>`);
 qs("#modal-root").querySelectorAll("[data-remove]").forEach(b=>b.onclick=()=>{cart=cart.filter(x=>x.id!==b.dataset.remove);saveCart();cartModal()});
 qs("#checkout").onsubmit=checkout;
}
async function checkout(e){
 e.preventDefault();const f=new FormData(e.target),coupon=(f.get("coupon")||"").trim().toUpperCase();
 if(!cart.length)return toast("السلة فارغة","error");
 let discount=0,couponCode=null;
 if(coupon){const {data}=await supabase.from("coupons").select("*").eq("code",coupon).eq("is_active",true).maybeSingle();if(!data)return toast("كود الخصم غير صالح","error");couponCode=coupon;const sub=cart.reduce((s,x)=>s+x.price*x.quantity,0);discount=data.discount_type==="percent"?sub*data.value/100:data.value;}
 const subtotal=cart.reduce((s,x)=>s+x.price*x.quantity,0),total=Math.max(0,subtotal-discount);
 const {data:{user}}=await supabase.auth.getUser();
 const payload={user_id:user?.id||null,customer_name:f.get("name"),email:f.get("email"),phone:f.get("phone"),items:cart.map(x=>({id:x.id,name:x.name,price:x.price,quantity:x.quantity})),coupon_code:couponCode,subtotal,discount,total};
 const {data,error}=await supabase.from("orders").insert(payload).select().single();
 if(error){toast("لم نتمكن من تسجيل الطلب: "+error.message,"error");return}
 cart=[];saveCart();qs("#modal-root").innerHTML="";
 const msg=`طلب جديد من C73\nرقم التتبع: ${data.tracking_code}\n${payload.items.map(x=>`${x.name} × ${x.quantity}`).join("\n")}\nالإجمالي: ${total} ${CONFIG.CURRENCY}`;
 openModal(`<h2>تم استلام طلبك بنجاح</h2><p>رقم التتبع: <b>${data.tracking_code}</b></p><p>الإجمالي: ${total} ${CONFIG.CURRENCY}</p><button class="btn" id="print-invoice">طباعة الفاتورة</button> <a class="btn" target="_blank" href="${whatsappLink(msg,CONFIG.WHATSAPP_NUMBER)}">إرسال عبر واتساب</a>`);
 qs("#print-invoice").onclick=()=>window.print();
 try{await emailOrder(data)}catch(err){console.warn("Email failed",err)}
}
document.addEventListener("click",async e=>{
 const add=e.target.closest("[data-add]");if(add){const p=products.find(x=>x.id===add.dataset.add);const item=cart.find(x=>x.id===p.id);if(item)item.quantity++;else cart.push({id:p.id,name:p.name,price:p.price,quantity:1});saveCart();toast("أضيف المنتج إلى السلة");}
 const rest=e.target.closest("[data-restock]");if(rest){const email=prompt("أدخل بريدك الإلكتروني لإشعارك عند توفر المنتج");if(email){try{await sendRestockAlert(rest.dataset.restock,email);toast("سنسجل طلب الإشعار عند توفر المنتج")}catch(err){toast(err.message,"error")}}}
 const view=e.target.closest("[data-view]");if(view){const p=products.find(x=>x.id===view.dataset.view);openModal(`<img src="${escapeHTML(p.image_url)}" style="width:100%;max-height:260px;object-fit:contain"><h2>${escapeHTML(p.name)}</h2><p>${escapeHTML(p.description)}</p><h3>${p.price} ${CONFIG.CURRENCY}</h3><p>المخزون: ${p.stock}</p>`)}
 const fav=e.target.closest("[data-fav]");if(fav){const list=JSON.parse(localStorage.getItem("c73-favs")||"[]");if(list.includes(fav.dataset.fav))toast("المنتج موجود في المفضلة");else{list.push(fav.dataset.fav);localStorage.setItem("c73-favs",JSON.stringify(list));toast("أضيف إلى المفضلة")}}
});
qs("#cart-open").onclick=cartModal;
["#search","#category","#sort"].forEach(s=>qs(s).addEventListener("input",render));
qs("#newsletter-form").onsubmit=async e=>{e.preventDefault();try{const email=qs("#newsletter-email").value;const name=qs("#newsletter-name").value;const {subscribeNewsletter}=await import("./shared.js");await subscribeNewsletter(email,name);await emailWelcome(email,name);toast("تم الاشتراك بنجاح");e.target.reset()}catch(err){toast(err.message,"error")}};
saveCart();load();

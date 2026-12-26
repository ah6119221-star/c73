import {supabase,initHeader,toast,escapeHTML,money} from "./shared.js";
import {emailWelcome} from "./email-service.js";
const $=s=>document.querySelector(s);
async function refresh(){
 const {data:{user}}=await supabase.auth.getUser();
 if(!user){$("#auth-panel").hidden=false;$("#account-content").hidden=true;return}
 const {data:p}=await supabase.from("profiles").select("*").eq("id",user.id).single();
 $("#auth-panel").hidden=true;$("#account-content").hidden=false;$("#welcome").textContent=`مرحباً ${p.full_name||user.email}`;$("#newsletter").checked=!!p.newsletter;
 const {data:orders}=await supabase.from("orders").select("*").eq("user_id",user.id).order("created_at",{ascending:false});
 const labels={review:"قيد المراجعة",confirmed:"تم التأكيد",shipping:"جاري التوصيل",completed:"مكتمل",cancelled:"ملغي"};
 $("#orders").innerHTML=(orders||[]).map(o=>`<article class="panel"><b>${escapeHTML(o.tracking_code)}</b><p>${labels[o.status]||o.status}</p><p>${money(o.total)}</p><small>${new Date(o.created_at).toLocaleDateString("ar")}</small></article>`).join("")||'<p class="empty">لا توجد طلبات حتى الآن</p>';
 const fav=JSON.parse(localStorage.getItem("c73-favs")||"[]");
 if(fav.length){const {data}=await supabase.from("products").select("name,price").in("id",fav);$("#favorites").innerHTML=(data||[]).map(x=>`<p>${escapeHTML(x.name)} — ${money(x.price)}</p>`).join("")}else $("#favorites").innerHTML='<p class="muted">قائمة المفضلة فارغة على هذا الجهاز</p>';
}
$("#login").onclick=async()=>{const {error}=await supabase.auth.signInWithPassword({email:$("#email").value,password:$("#password").value});if(error)toast(error.message,"error");else{toast("تم تسجيل الدخول");refresh()}};
$("#signup").onclick=async()=>{const email=$("#email").value,password=$("#password").value,name=$("#name").value,phone=$("#phone").value;if(!name||!email||password.length<8)return toast("أدخل البيانات وكلمة مرور من 8 أحرف على الأقل","error");const {data,error}=await supabase.auth.signUp({email,password,options:{data:{full_name:name}}});if(error)return toast(error.message,"error");if(data.user){await supabase.from("profiles").update({full_name:name,phone}).eq("id",data.user.id);try{await emailWelcome(email,name)}catch(e){console.warn(e)}}toast("تم إنشاء الحساب. تحقق من بريدك إذا طُلب تأكيده.");refresh()};
$("#reset").onclick=async()=>{const {error}=await supabase.auth.resetPasswordForEmail($("#email").value,{redirectTo:location.origin+"/account.html"});toast(error?error.message:"إذا كان البريد مسجلاً فستصلك رسالة استعادة.")};
$("#logout").onclick=async()=>{await supabase.auth.signOut();refresh()};
$("#save-profile").onclick=async()=>{const {data:{user}}=await supabase.auth.getUser();const {error}=await supabase.from("profiles").update({newsletter:$("#newsletter").checked}).eq("id",user.id);toast(error?error.message:"تم حفظ التفضيلات",error?"error":"success")};
initHeader();refresh();

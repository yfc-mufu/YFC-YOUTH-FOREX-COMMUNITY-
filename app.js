(() => {
const cfg=window.YFC_CONFIG||{}, configured=cfg.SUPABASE_URL?.includes("supabase.co")&&!cfg.SUPABASE_URL.includes("YOUR-PROJECT")&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.includes("YOUR_");
const sb=configured?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
let mode="signin", selectedBot="", activeTab="overview", isAdmin=false;
const $=id=>document.getElementById(id), esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function toast(s){$("toast").textContent=s;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),3200)}
function open(id){$(id).classList.add("open")}function closeAll(){$$(".modal").forEach(x=>x.classList.remove("open"))}function $$(s){return [...document.querySelectorAll(s)]}
function money(v,c="USD"){return v?new Intl.NumberFormat("en-US",{style:"currency",currency:c}).format(v):"Contact for price"}
function configWarning(){if(!sb)toast("Demo mode: connect Supabase using config.js to enable accounts and saved data.")}
$("year").textContent=new Date().getFullYear();
$("menuToggle").onclick=()=>$("nav").classList.toggle("open");
$$("[data-close]").forEach(b=>b.onclick=closeAll);
$$(".modal").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)closeAll()}));
function authModal(m){mode=m;$("authTitle").textContent=m==="signin"?"Welcome back.":"Create your YFC account";$("authSubmit").textContent=m==="signin"?"Sign in":"Create account";$("authSwitch").innerHTML=m==="signin"?'New to YFC? <button class="inline-btn" id="switchAuth">Create account</button>':'Already registered? <button class="inline-btn" id="switchAuth">Sign in</button>';$("switchAuth").onclick=()=>authModal(mode==="signin"?"signup":"signin");$("authNotice").textContent="";open("authModal")}
$("loginOpen").onclick=()=>authModal("signin");$("signupOpen").onclick=()=>authModal("signup");
$("authForm").onsubmit=async e=>{e.preventDefault();if(!sb){$("authNotice").textContent="Connect Supabase first. See README.md.";return}const email=$("authEmail").value,password=$("authPassword").value;const r=mode==="signup"?await sb.auth.signUp({email,password}):await sb.auth.signInWithPassword({email,password});if(r.error){$("authNotice").textContent=r.error.message;return}closeAll();toast(mode==="signup"?"Account created. Check email if confirmation is enabled.":"Signed in.");showDashboard()};
$("signOut").onclick=async()=>{if(sb)await sb.auth.signOut();isAdmin=false;closeAll();toast("Signed out")};
$("dashboardOpen").onclick=showDashboard;
function botInfo(name){return name==="MUFU BOT"?"MUFU BOT is an MT5 Expert Advisor. Ask YFC for the current strategy description, supported broker/account type, setup guide and risk settings.":"YFC GRID BOT is an MT5 Expert Advisor. Ask YFC for current grid parameters, broker/account compatibility, exposure limits and setup guide."}
$$("[data-bot]").forEach(b=>b.onclick=()=>{selectedBot=b.dataset.bot;$("botModalTitle").textContent=selectedBot;$("botModalText").textContent=botInfo(selectedBot);open("botModal")});
$("orderBotBtn").onclick=()=>{closeAll();if(!sb){configWarning();authModal("signin");return}showDashboard("neworder")};
async function currentUser(){if(!sb)return null;const {data}=await sb.auth.getUser();return data.user}
async function getAdmin(){const u=await currentUser();if(!u)return false;const {data,error}=await sb.from("yfc_admins").select("user_id").eq("user_id",u.id).maybeSingle();return !error&&!!data}
async function showDashboard(tab){if(!sb){open("appModal");$("appTitle").textContent="YFC preview";$("appContent").innerHTML='<div class="notice">This is a visual preview. Configure Supabase to activate accounts, order storage, payment submissions, tickets and admin controls.</div><button class="btn btn-primary" id="previewSignIn">Sign in / Create account</button>';document.getElementById("previewSignIn").onclick=()=>authModal("signin");return}
const u=await currentUser();if(!u){authModal("signin");return}isAdmin=await getAdmin();activeTab=tab||"overview";open("appModal");$("appTitle").textContent=isAdmin?"Admin dashboard":"Client dashboard";await renderApp()}
function tabButton(id,label){return `<button class="tab ${activeTab===id?"active":""}" data-tab="${id}">${label}</button>`}
async function renderApp(){
$("appContent").innerHTML=`<div class="tabs">${(isAdmin?[["overview","Overview"],["orders","Orders & payments"],["tickets","Tickets"],["settings","Site settings"]]:[["overview","Overview"],["orders","My orders"],["neworder","New order"],["tickets","Support tickets"]]).map(x=>tabButton(...x)).join("")}</div><div class="panel" id="panelBody"><span class="empty">Loading…</span></div>`;
$$("[data-tab]").forEach(b=>b.onclick=async()=>{activeTab=b.dataset.tab;await renderApp()});
if(activeTab==="overview")return renderOverview();if(activeTab==="neworder")return renderNewOrder();if(activeTab==="orders")return renderOrders();if(activeTab==="tickets")return renderTickets();if(activeTab==="settings"&&isAdmin)return renderSettings();
}
async function renderOverview(){
const u=await currentUser();let q=sb.from("yfc_orders").select("id,status,amount,created_at",{count:"exact"});
if(!isAdmin)q=q.eq("user_id",u.id);
const result=await q;
const total=result.count||0;const {count:pending}=await sb.from("yfc_orders").select("*",{count:"exact",head:true}).eq("status","pending").then(r=>r);
$("panelBody").innerHTML=`<div class="stat-grid"><div class="stat"><small>${isAdmin?"TOTAL ORDERS":"YOUR ORDERS"}</small><b>${total}</b></div><div class="stat"><small>PENDING REVIEW</small><b>${pending||0}</b></div><div class="stat"><small>ACCOUNT</small><b style="font-size:13px">${isAdmin?"ADMIN":"ACTIVE"}</b></div></div><div class="notice">${isAdmin?"Admin mode is enabled. Review orders and customer tickets using the tabs above.":"Welcome to YFC. Submit a bot order, upload payment proof and follow your order status here."}</div><p class="admin-note">Signed in as ${esc(u.email)}</p>`;
}
async function renderNewOrder(){
const {data:settings}=await sb.from("yfc_settings").select("*").eq("id",1).maybeSingle();const bots=settings?.bots||{};
const available=["MUFU BOT","YFC GRID BOT"].filter(b=>bots[b]?.enabled!==false);
if(!available.length){$("panelBody").innerHTML='<div class="notice">No bots are currently available. Please contact YFC support.</div>';return}
$("panelBody").innerHTML=`<h3>Request a bot</h3><form id="orderForm"><label>Choose bot<select id="orderBot">${available.map(b=>`<option>${b}</option>`).join("")}</select></label><label>Account / platform details<textarea id="orderDetails" rows="3" placeholder="MT5 account type, broker, questions (do not enter passwords)"></textarea></label><button class="btn btn-primary">Submit order request</button></form><p class="admin-note">Prices and availability are confirmed by YFC before payment.</p>`;
$("orderForm").onsubmit=async e=>{e.preventDefault();const user=await currentUser();const bot=$("orderBot").value;const {error}=await sb.from("yfc_orders").insert({user_id:user.id,bot_name:bot,details:$("orderDetails").value,amount:null,currency:"USD",status:"awaiting_quote"});if(error)return toast(error.message);toast("Order request submitted");activeTab="orders";renderApp()};
}
async function renderOrders(){
const u=await currentUser();let q=sb.from("yfc_orders").select("*").order("created_at",{ascending:false});if(!isAdmin)q=q.eq("user_id",u.id);const {data,error}=await q;if(error){$("panelBody").textContent=error.message;return}
if(!data?.length){$("panelBody").innerHTML='<p class="empty">No orders yet.</p>';return}
$("panelBody").innerHTML=`<table class="data-table"><thead><tr><th>BOT / ORDER</th><th>AMOUNT</th><th>STATUS</th><th>PAYMENT PROOF</th>${isAdmin?"<th>ACTION</th>":""}</tr></thead><tbody>${data.map(o=>`<tr><td><b>${esc(o.bot_name)}</b><br><span class="muted">${esc(o.id.slice(0,8))} · ${new Date(o.created_at).toLocaleDateString()}</span></td><td>${o.amount?money(o.amount,o.currency):"Quote pending"}</td><td>${esc(o.status)}</td><td>${o.proof_path?"Submitted":"—"}</td>${isAdmin?`<td><button class="mini-btn" data-approve="${o.id}">Approve</button> <button class="mini-btn" data-reject="${o.id}">Reject</button></td>`:""}</tr>`).join("")}</tbody></table>${!isAdmin?'<h3>Submit payment proof</h3><form id="proofForm"><label>Order ID<select id="proofOrder">'+data.map(o=>`<option value="${o.id}">${esc(o.bot_name)} — ${esc(o.id.slice(0,8))}</option>`).join("")+'</select></label><label>Payment method<select id="proofMethod"><option>Bank transfer</option><option>USDT</option><option>Other crypto</option></select></label><label>Transaction reference<input id="proofRef" placeholder="Transaction ID / bank reference" required></label><label>Screenshot / receipt<input type="file" id="proofFile" accept="image/*,.pdf" required></label><button class="btn btn-primary">Upload proof</button></form>':""}`;
if(isAdmin){$$("[data-approve]").forEach(b=>b.onclick=()=>updateOrder(b.dataset.approve,"approved"));$$("[data-reject]").forEach(b=>b.onclick=()=>updateOrder(b.dataset.reject,"rejected"))}
if(!isAdmin)$("proofForm").onsubmit=async e=>{e.preventDefault();const f=$("proofFile").files[0];if(!f)return;const u=await currentUser(),id=$("proofOrder").value,path=`${u.id}/${id}/${Date.now()}-${f.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;const up=await sb.storage.from("payment-proofs").upload(path,f,{upsert:false});if(up.error)return toast(up.error.message);const {error}=await sb.from("yfc_payments").insert({order_id:id,user_id:u.id,method:$("proofMethod").value,reference:$("proofRef").value,proof_path:path});if(error)return toast(error.message);await sb.from("yfc_orders").update({status:"payment_submitted",proof_path:path}).eq("id",id);toast("Payment proof submitted");renderApp()};
}
async function updateOrder(id,status){const {error}=await sb.from("yfc_orders").update({status}).eq("id",id);if(error)return toast(error.message);toast("Order updated");renderOrders()}
async function renderTickets(){
const u=await currentUser();
const {data:ticketSettings}=await sb.from("yfc_settings").select("tickets_enabled").eq("id",1).maybeSingle();
let q=sb.from("yfc_tickets").select("*").order("created_at",{ascending:false});if(!isAdmin)q=q.eq("user_id",u.id);const {data,error}=await q;if(error){$("panelBody").textContent=error.message;return}
$("panelBody").innerHTML=`${!isAdmin&&ticketSettings?.tickets_enabled!==false?'<h3>Open a support ticket</h3><form id="ticketForm"><label>Subject<input id="ticketSubject" required maxlength="120"></label><label>Message<textarea id="ticketMessage" rows="3" required></textarea></label><button class="btn btn-primary">Create ticket</button></form>':""}<h3 style="margin-top:25px">Ticket inbox</h3>${data?.length?`<table class="data-table"><thead><tr><th>SUBJECT</th><th>STATUS</th><th>CREATED</th>${isAdmin?"<th>ACTION</th>":""}</tr></thead><tbody>${data.map(t=>`<tr><td>${esc(t.subject)}<br><span class="muted">${esc(t.message)}</span></td><td>${esc(t.status)}</td><td>${new Date(t.created_at).toLocaleDateString()}</td>${isAdmin?`<td><button class="mini-btn" data-ticket="${t.id}">Close</button></td>`:""}</tr>`).join("")}</tbody></table>`:'<p class="empty">No tickets yet.</p>'}`;
if(!isAdmin&&ticketSettings?.tickets_enabled===false)$("panelBody").insertAdjacentHTML("afterbegin",'<div class="notice">New support tickets are temporarily disabled. Please use the contact links.</div>');
if(!isAdmin&&ticketSettings?.tickets_enabled!==false)$("ticketForm").onsubmit=async e=>{e.preventDefault();const {data:user}=await sb.auth.getUser();const {error}=await sb.from("yfc_tickets").insert({user_id:user.user.id,subject:$("ticketSubject").value,message:$("ticketMessage").value});if(error)return toast(error.message);toast("Ticket created");renderTickets()};
if(isAdmin)$$("[data-ticket]").forEach(b=>b.onclick=async()=>{const {error}=await sb.from("yfc_tickets").update({status:"closed"}).eq("id",b.dataset.ticket);if(error)return toast(error.message);toast("Ticket closed");renderTickets()});
}
async function renderSettings(){
const {data:s}=await sb.from("yfc_settings").select("*").eq("id",1).maybeSingle();const v=s||{};
$("panelBody").innerHTML=`<h3>Store and billing settings</h3><form id="settingsForm"><div class="grid-two"><label>WhatsApp URL<input id="setWa" value="${esc(v.whatsapp_url||"")}"></label><label>Discord URL<input id="setDiscord" value="${esc(v.discord_url||"")}"></label><label>Instagram URL<input id="setInstagram" value="${esc(v.instagram_url||"")}"></label><label>Support email<input id="setEmail" value="${esc(v.support_email||"")}"></label><label>Bank instructions<textarea id="setBank" rows="3">${esc(v.bank_instructions||"")}</textarea></label><label>Crypto instructions<textarea id="setCrypto" rows="3">${esc(v.crypto_instructions||"")}</textarea></label></div><label><input type="checkbox" id="setSales" ${v.sales_enabled!==false?"checked":""} style="display:inline;width:auto"> Accept new orders</label><label><input type="checkbox" id="setTickets" ${v.tickets_enabled!==false?"checked":""} style="display:inline;width:auto"> Enable support tickets</label><label><input type="checkbox" id="setMufu" ${v.bots?.["MUFU BOT"]?.enabled!==false?"checked":""} style="display:inline;width:auto"> List MUFU BOT</label><label><input type="checkbox" id="setGrid" ${v.bots?.["YFC GRID BOT"]?.enabled!==false?"checked":""} style="display:inline;width:auto"> List YFC GRID BOT</label><button class="btn btn-primary">Save settings</button></form><p class="admin-note">Keep bank and wallet information accurate. Never enter private keys or bank passwords.</p>`;
$("settingsForm").onsubmit=async e=>{e.preventDefault();const payload={id:1,whatsapp_url:$("setWa").value,discord_url:$("setDiscord").value,instagram_url:$("setInstagram").value,support_email:$("setEmail").value,bank_instructions:$("setBank").value,crypto_instructions:$("setCrypto").value,sales_enabled:$("setSales").checked,tickets_enabled:$("setTickets").checked,bots:{"MUFU BOT":{enabled:$("setMufu").checked},"YFC GRID BOT":{enabled:$("setGrid").checked}}};const {error}=await sb.from("yfc_settings").upsert(payload);if(error)return toast(error.message);toast("Settings saved")};
}
async function loadPublicSettings(){if(!sb){$("waLink").textContent="Configure contact details";$("discordLink").textContent="Configure contact details";$("instagramLink").textContent="Configure contact details";$("emailLink").textContent="Configure support email";return}const {data:s}=await sb.from("yfc_settings").select("*").eq("id",1).maybeSingle();if(!s)return;const links=[["waLink",s.whatsapp_url],["discordLink",s.discord_url],["instagramLink",s.instagram_url]];links.forEach(([id,url])=>{if(url){$(id).href=url;$(id).textContent="Open channel ↗"}});if(s.support_email){$("emailLink").href="mailto:"+s.support_email;$("emailLink").textContent=s.support_email}if(s.bots){$("mufuStatus").textContent=s.bots["MUFU BOT"]?.enabled===false?"CURRENTLY UNAVAILABLE":"AVAILABLE";$("gridStatus").textContent=s.bots["YFC GRID BOT"]?.enabled===false?"CURRENTLY UNAVAILABLE":"AVAILABLE"}}
loadPublicSettings();
// Lightweight scroll reveals; content remains visible if IntersectionObserver is unavailable.
const revealTargets=document.querySelectorAll('.section, .feature-inner, .contact-card, .bot-card');
revealTargets.forEach(el=>el.classList.add('reveal'));
if('IntersectionObserver' in window){
  const revealObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(entry.isIntersecting){entry.target.classList.add('in-view');revealObserver.unobserve(entry.target)}
  }),{threshold:0.12});
  revealTargets.forEach(el=>revealObserver.observe(el));
}else{revealTargets.forEach(el=>el.classList.add('in-view'))}
})();

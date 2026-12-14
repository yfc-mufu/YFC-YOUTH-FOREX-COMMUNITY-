
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";

const db=createClient(
    "https://qjxlkgltjcyelhcmzrmf.supabase.co",
    "sb_publishable_EaHAT8VkXupAClY-MIDZBQ_yCGJfWB4"
);

const $=s=>document.querySelector(s);

const names={
    CPI:"Consumer Price Index",
    PPI:"Producer Price Index",
    NFP:"Non-Farm Payrolls",
    FOMC:"Federal Open Market Committee"
};

let selected="CPI",
    session=null,
    admin=false,
    signal=null,
    event=null,
    busy=false,
    predictionReady=false,
    introTimer=null;

const fmt=v=>new Date(v).toLocaleString([],{
    dateStyle:"medium",
    timeStyle:"short"
});

const toast=m=>{
    let t=$("#toast");
    t.textContent=m;
    t.classList.add("show");
    setTimeout(()=>t.classList.remove("show"),2600);
};

function page(id){
    document.querySelectorAll(".view").forEach(x=>{
        x.hidden=x.id!==id;
    });
    $("#sidebar").classList.remove("open");
}

function candles(){
    let c=$("#candles");
    c.innerHTML="";

    for(let i=0;i<48;i++){
        let b=document.createElement("i");
        b.className="candle "+(
            [4,9,15,22,28,35,40,45].includes(i)?"red":""
        );
        b.style.height=(18+(i*29%65))+"px";
        b.style.setProperty("--i",i);
        c.append(b);
    }
}

function showResult(){
    let r=$("#result");
    r.innerHTML="";
    r.hidden=false;

    if(signal){
        let buy=signal.direction==="BUY";
        let a=document.createElement("article");

        a.className="signal "+(buy?"buy":"sell");

        a.innerHTML=
            '<h2>'+(buy?"↗":"↘")+
            ' GOLD '+signal.direction+
            '</h2><div class="why-block"><b>WHY?</b><p></p></div>';

        a.querySelector(".why-block p").textContent=
            signal.message ||
            "No reason was added by the YFC admin.";

        r.append(a);

    }else{
        r.innerHTML=
            '<article class="waiting">'+
            '<h2>NO SIGNAL PUBLISHED</h2>'+
            '<p>YFC has not published a prediction for this news event.</p>'+
            '</article>';
    }
}

async function load(){

    let [s,e]=await Promise.all([

        db.from("yfc_news_signals")
        .select("*")
        .eq("news_type",selected)
        .eq("symbol","XAUUSD")
        .eq("published",true)
        .order("created_at",{ascending:false})
        .limit(1),

        db.from("yfc_news_events")
        .select("*")
        .eq("news_type",selected)
        .limit(1)

    ]);

    if(s.error||e.error){
        toast("Could not load news data");
        return false;
    }

    signal=s.data?.[0]||null;
    event=e.data?.[0]||null;

    showResult();

    return true;
}

function closePredictor(){

    if(introTimer)clearTimeout(introTimer);

    $("#predictor-overlay").hidden=true;

    busy=false;
    predictionReady=false;

    $("#countdown-panel").hidden=true;
    $("#result").hidden=true;
    $("#analyse").hidden=true;

    $("#chart-stage").hidden=false;
    $("#prestart").hidden=true;
}

async function choose(n){

    selected=n;

    predictionReady=false;
    signal=null;
    event=null;

    $("#selected-news").textContent=n;
    $("#selected-desc").textContent=names[n];

    $("#predictor-overlay").hidden=false;

    $("#chart-stage").hidden=false;
    $("#prestart").hidden=true;
    $("#countdown-panel").hidden=true;
    $("#result").hidden=true;
    $("#analyse").hidden=true;

    $("#analyse").disabled=false;

    candles();

    if(introTimer)clearTimeout(introTimer);

    introTimer=setTimeout(()=>{
        $("#chart-stage").hidden=true;
        $("#prestart").hidden=false;
        $("#analyse").hidden=false;
    },7000);
}

// =====================================
// FINAL PREDICTION ANALYSIS
// =====================================

async function analyse(){

    if(busy)return;

    busy=true;

    predictionReady=false;

    $("#analyse").hidden=true;
    $("#prestart").hidden=true;
    $("#countdown-panel").hidden=false;
    $("#chart-stage").hidden=true;
    $("#result").hidden=true;

    const total=30;

    for(let left=total;left>0;left--){

        $("#countdown-text").textContent=
            "Please wait "+left+" seconds.";

        $("#analysis-step").textContent=
            left+" SECONDS REMAINING";

        $("#progress-fill").style.width=
            ((total-left+1)/total*100)+"%";

        await new Promise(r=>setTimeout(r,1000));
    }

    // LOAD LATEST PUBLISHED SIGNAL
    await load();

    // HIDE ALL OTHER SCREENS
    $("#chart-stage").hidden = true;
    $("#prestart").hidden = true;
    $("#countdown-panel").hidden = true;
    $("#analyse").hidden = true;

    // SHOW ONLY FINAL RESULT
    $("#result").hidden = false;

    busy = false;
    predictionReady = true;
}

// =====================================
// ADMIN VERIFICATION
// =====================================

async function verify(){

    admin=false;

    if(
        session?.user &&
        String(session.user.email||"").toLowerCase()==="mustafa.ghauri62@gmail.com"
    ){

        let q=await db.from("yfc_admins")
            .select("user_id")
            .eq("user_id",session.user.id)
            .maybeSingle();

        admin=!!q.data&&!q.error;
    }

    $("#admin-link").hidden=!admin;
    $("#admin-badge").hidden=!admin;
    $("#admin-login-open").hidden=admin;
    $("#logout").hidden=!admin;

    if(admin){
        $("#admin-email").textContent=session.user.email;
        history();
        loadLicenseAdmin();

    }else if(session?.user){

        $("#admin-login-open").hidden=false;

        $("#login-error").textContent=
            "Admin dashboard access is restricted to the authorized YFC account.";
    }
}

// =====================================
// ADMIN HISTORY
// =====================================


let appLicenseApproved=false,guestInit=null;
const LICENSE_ENDPOINT="https://qjxlkgltjcyelhcmzrmf.supabase.co/functions/v1/yfc-app-license";
async function licenseCall(payload){
 const token=session?.access_token;if(!token)throw new Error("App session is not ready. Please try again.");
 const r=await fetch(LICENSE_ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify(payload)});
 const d=await r.json();if(!r.ok)throw new Error(d.error||"License request failed.");return d;
}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function showLicense(m){$("#license-gate").hidden=false;$("#license-message").textContent=m||"";}
async function ensureAppSession(){
 if(session?.access_token)return true;
 if(!guestInit){
  guestInit=db.auth.signInAnonymously().then(({data,error})=>{
   if(error)throw error;
   session=data.session;
   return true;
  }).finally(()=>{guestInit=null;});
 }
 await guestInit;
 return !!session?.access_token;
}
async function checkAppLicense(){
 if(admin){$("#license-gate").hidden=true;appLicenseApproved=true;return true;}
 try{
  await ensureAppSession();
  const savedEmail=localStorage.getItem("yfc_license_email")||"";
  if(savedEmail){
   $("#license-email").value=savedEmail;
   const r=await licenseCall({action:"request",email:savedEmail});
   if(r.status==="approved"){
    $("#license-gate").hidden=true;appLicenseApproved=true;return true;
   }
   appLicenseApproved=false;
   showLicense(r.message||"Your request is pending YFC admin approval.");
   return false;
  }
  appLicenseApproved=false;
  showLicense("Enter your Gmail address and send an activation request. No verification email or link is required.");
  return false;
 }catch(e){
  appLicenseApproved=false;
  showLicense("Could not check activation. Enable Anonymous Sign-ins in Supabase Authentication settings if this is a new device, then reload. "+e.message);
  return false;
 }
}
async function requestGmailActivation(e){
 e.preventDefault();
 const email=$("#license-email").value.trim().toLowerCase(),b=$("#license-submit"),m=$("#license-message");
 if(!email){m.textContent="Enter your Gmail address.";return;}
 b.disabled=true;b.textContent="SENDING REQUEST...";m.textContent="";
 try{
  await ensureAppSession();
  const r=await licenseCall({action:"request",email});
  localStorage.setItem("yfc_license_email",email);
  if(r.status==="approved"){
   appLicenseApproved=true;$("#license-gate").hidden=true;toast("Gmail approved. App activated.");return;
  }
  m.textContent=r.message||"Request sent. Wait for admin approval.";
 }catch(err){m.textContent=err.message||"Could not send activation request.";}
 finally{b.disabled=false;b.textContent="REQUEST ACTIVATION";}
}
async function loadLicenseAdmin(){
 if(!admin)return;const box=$("#license-admin-list");box.textContent="Loading licenses...";
 try{const r=await licenseCall({action:"list"});if(!r.licenses.length){box.textContent="No Gmail requests yet.";return;}
 box.innerHTML=r.licenses.map(x=>'<div class="license-row"><div><b>'+escapeHtml(x.email)+'</b><small>'+escapeHtml(x.status)+' · '+fmt(x.created_at)+'</small></div><div class="license-actions">'+(x.status!=="approved"?'<button data-license-action="approve" data-email="'+escapeHtml(x.email)+'">APPROVE</button>':'')+(x.status!=="rejected"?'<button data-license-action="reject" data-email="'+escapeHtml(x.email)+'">REJECT</button>':'')+(x.status!=="disabled"?'<button data-license-action="disable" data-email="'+escapeHtml(x.email)+'">DISABLE</button>':'')+'</div></div>').join("");
 }catch(e){box.textContent=e.message;}
}
async function licenseAdminSubmit(e){
 e.preventDefault();if(!admin)return;const email=$("#license-admin-email").value.trim().toLowerCase();
 try{await licenseCall({action:"add",email});toast("Gmail added as pending.");$("#license-admin-email").value="";await loadLicenseAdmin();}
 catch(err){toast(err.message);}
}
async function licenseAdminAction(e){
 const b=e.target.closest("[data-license-action]");if(!b||!admin)return;b.disabled=true;
 try{const r=await licenseCall({action:b.dataset.licenseAction,email:b.dataset.email});toast(r.message);await loadLicenseAdmin();}
 catch(err){toast(err.message);b.disabled=false;}
}

async function history(){

    let q=await db.from("yfc_news_signals")
        .select("*")
        .order("created_at",{ascending:false})
        .limit(25);

    let box=$("#signal-history");

    box.innerHTML="";

    (q.data||[]).forEach(s=>{

        let d=document.createElement("div");

        d.className="history-row";

        d.textContent=
            s.news_type+" · "+
            s.direction+" · "+
            fmt(s.created_at);

        box.append(d);
    });

    let ev=await db.from("yfc_news_events").select("*");

    $("#event-list").innerHTML="";

    (ev.data||[]).forEach(e=>{

        let d=document.createElement("div");

        d.className="history-row";

        d.textContent=
            e.news_type+" · "+
            fmt(e.event_at);

        $("#event-list").append(d);
    });
}

// =====================================
// ADMIN LOGIN
// =====================================

async function login(e){

    e.preventDefault();

    const email=$("#login-email").value.trim().toLowerCase();
    const error=$("#login-error");
    const button=$("#login-submit");

    error.textContent="";

    if(email!=="mustafa.ghauri62@gmail.com"){
        error.textContent="This email is not authorized for YFC admin access.";
        return;
    }

    button.disabled=true;
    button.textContent="SENDING SECURE LINK...";

    const q=await db.auth.signInWithOtp({
        email,
        options:{
            shouldCreateUser:false,
            emailRedirectTo:"https://youthforexcommunity.netlify.app/news-predictor/"
        }
    });

    button.disabled=false;
    button.textContent="SEND LOGIN LINK";

    if(q.error){
        error.textContent=q.error.message;
        return;
    }

    error.textContent="A secure sign-in link has been requested. Open the email and click the link on this device to access the admin dashboard.";
}
 
// =====================================
// PUBLISH PREDICTION
// =====================================

async function publish(e){

    e.preventDefault();

    if(!admin)return;

    let reason=$("#admin-message").value.trim();

    if(!reason){
        toast("Please add the WHY reason");
        return;
    }

    let p={
        news_type:$("#admin-news").value,
        symbol:"XAUUSD",
        direction:$("#admin-direction").value,
        message:reason,
        published:true
    };

    let q=await db.from("yfc_news_signals").insert(p);

    if(q.error){
        toast(q.error.message);
        return;
    }

    $("#admin-message").value="";

    toast("Prediction published");

    history();

    if(predictionReady&&p.news_type===selected){
        await load();
    }
}

// =====================================
// EVENT SCHEDULE
// =====================================

async function schedule(e){

    e.preventDefault();

    if(!admin)return;

    let type=$("#event-news").value;
    let t=$("#event-time").value;

    if(!t)return;

    let q=await db.from("yfc_news_events").upsert({

        news_type:type,
        event_at:new Date(t).toISOString(),

        timezone:
            Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC",

        updated_at:new Date().toISOString()

    },{onConflict:"news_type"});

    if(q.error){
        toast(q.error.message);
        return;
    }

    $("#event-time").value="";

    toast("Event schedule saved");

    history();
}

// =====================================
// EVENT LISTENERS
// =====================================

document.addEventListener("click",e=>{

    let n=e.target.closest("[data-news]");

    if(n)choose(n.dataset.news);

    let p=e.target.closest("[data-page]");

    if(p)page(p.dataset.page);
});

$("#analyse").addEventListener("click",analyse);

$("#predictor-close").addEventListener("click",closePredictor);

$("#predictor-overlay").addEventListener("click",e=>{

    if(e.target.classList.contains("predictor-backdrop")){
        closePredictor();
    }
});

$("#login-form").addEventListener("submit",login);

$("#publish-form").addEventListener("submit",publish);

$("#event-form").addEventListener("submit",schedule);
$("#license-form").addEventListener("submit",requestGmailActivation);
$("#license-admin-form").addEventListener("submit",licenseAdminSubmit);
$("#license-admin-list").addEventListener("click",licenseAdminAction);
$("#license-refresh").addEventListener("click",loadLicenseAdmin);

$("#admin-login-open").onclick=()=>{
    $("#login-modal").hidden=false;
};

$("#login-close").onclick=()=>{
    $("#login-modal").hidden=true;
};

$("#mobile-menu").onclick=()=>{
    $("#sidebar").classList.toggle("open");
};

$("#logout").onclick=async()=>{

    if(!admin)return;
    await db.auth.signOut();

    page("home");

    toast("Signed out");
};

// =====================================
// INITIALIZATION + REALTIME
// =====================================

(async()=>{

    let q=await db.auth.getSession();

    session=q.data.session;

    await verify();
    await checkAppLicense();

    db.auth.onAuthStateChange(async(_,s)=>{

        session=s;

        await verify();
        await checkAppLicense();
    });

    db.channel("yfc-news-feed")
        .on(
            "postgres_changes",
            {
                event:"*",
                schema:"public",
                table:"yfc_news_signals"
            },
            ()=>{

                if(predictionReady&&!busy){
                    load();
                }

                if(admin){
                    history();
                }
            }
        )
        .subscribe();

})();

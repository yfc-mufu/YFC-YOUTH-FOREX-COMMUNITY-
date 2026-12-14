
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

    const total=60;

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

    if(admin){
        $("#admin-email").textContent=session.user.email;
        history();

    }else if(session?.user){

        $("#admin-login-open").hidden=false;

        $("#login-error").textContent=
            "Admin dashboard access is restricted to the authorized YFC account.";
    }
}

// =====================================
// ADMIN HISTORY
// =====================================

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

let otpSent=false;

async function login(e){

    e.preventDefault();

    const email=$("#login-email").value.trim().toLowerCase();
    const error=$("#login-error");

    error.textContent="";

    // Only the one approved admin email may request a login code.
    if(email!=="mustafa.ghauri62@gmail.com"){
        error.textContent="This email is not authorized for YFC admin access.";
        return;
    }

    if(!otpSent){
        const q=await db.auth.signInWithOtp({
            email,
            options:{shouldCreateUser:false}
        });

        if(q.error){
            error.textContent=q.error.message;
            return;
        }

        otpSent=true;
        $("#login-otp-wrap").hidden=false;
        $("#login-email").readOnly=true;
        $("#login-submit").textContent="VERIFY CODE";
        error.textContent="A one-time code has been sent to your email.";
        return;
    }

    const token=$("#login-otp").value.trim();

    if(!/^\\d{6}$/.test(token)){
        error.textContent="Enter the 6-digit code sent to your email.";
        return;
    }

    const q=await db.auth.verifyOtp({
        email,
        token,
        type:"email"
    });

    if(q.error){
        error.textContent=q.error.message;
        return;
    }

    $("#login-modal").hidden=true;
    $("#login-otp").value="";
    toast("Email verified. Checking admin access...");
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

    db.auth.onAuthStateChange(async(_,s)=>{

        session=s;

        await verify();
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

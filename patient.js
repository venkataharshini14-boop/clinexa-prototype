// Clinexa Patient-side application logic
// Shared logic is kept here so this page can run independently.

/* ============================= DATA ============================= */
const QUESTIONS=[
 {key:"chief_complaint",en:"What happened to you / What problem are you experiencing?",te:"మీకు ఏమైంది / మీరు ఏ సమస్యతో బాధపడుతున్నారు?"},
 {key:"duration",en:"How many days have you had this problem?",te:"ఈ సమస్య మీకు ఎన్ని రోజులుగా ఉంది?"},
 {key:"past_history",en:"Have you had any similar problem or medical issue in the past?",te:"ఇంతకుముందు మీకు ఇలాంటి సమస్య లేదా ఆరోగ్య సమస్య ఏదైనా ఉందా?"},
 {key:"current_condition",en:"How are you feeling now? (For example: Better, Moderate, Severe)",te:"ఇప్పుడు మీ పరిస్థితి ఎలా ఉంది? (ఉదా: మెరుగ్గా, మోస్తరుగా, తీవ్రంగా)"},
 {key:"severity_rating",en:"On a scale of 1 to 10, how would you rate your current condition?",te:"1 నుండి 10 వరకు, ప్రస్తుతం మీ పరిస్థితికి ఎంత స్కోర్ ఇస్తారు?"}
];
const ACC_KEY="clinexa_accounts", REC_KEY="clinexa_records";

/* ============================= SESSION STATE ============================= */
let session={patient:null,q:0,answers:{},clinical:{},documents:[],summary:"",recordId:null};
let recognition=null,isListening=false;

/* ============================= STORAGE HELPERS ============================= */
function getAccounts(){return JSON.parse(localStorage.getItem(ACC_KEY)||"{}")}
function saveAccounts(a){localStorage.setItem(ACC_KEY,JSON.stringify(a))}
function getRecords(){return JSON.parse(localStorage.getItem(REC_KEY)||"[]")}
function saveRecords(r){localStorage.setItem(REC_KEY,JSON.stringify(r))}

/* ============================= NAV ============================= */
function showPage(id){
 document.querySelectorAll(".page").forEach(x=>x.classList.remove("active"));
 document.getElementById(id).classList.add("active");
 window.scrollTo({top:0,behavior:"smooth"});
 updateSessionPill();
}
function goHome(){stopVoice();showPage("landing")}
function updateSessionPill(){
 const pill=document.getElementById("sessionPill");
 pill.textContent=session.patient?("👤 "+session.patient.name):"";
}
function toast(msg){const t=document.getElementById("toast");t.textContent=msg;t.style.display="block";clearTimeout(t._h);t._h=setTimeout(()=>t.style.display="none",3200)}
function escapeHTML(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]))}

/* ============================= AUTH TABS ============================= */
function switchAuthTab(tab){
 document.getElementById("tabRegister").classList.toggle("on",tab==="register");
 document.getElementById("tabLogin").classList.toggle("on",tab==="login");
 document.getElementById("registerForm").classList.toggle("hidden",tab!=="register");
 document.getElementById("loginForm").classList.toggle("hidden",tab!=="login");
}
function registerPatient(){
 const name=rName.value.trim(),age=Number(rAge.value),phone=rPhone.value.trim(),pass=rPass.value;
 if(!name||!age){toast("Please enter the patient's name and age.");return}
 if(!phone||phone.length<6){toast("Please enter a valid phone number.");return}
 if(!pass){toast("Please create a password.");return}
 if(!consent.checked){toast("Please accept the demo consent to continue.");return}
 const accounts=getAccounts();
 if(accounts[phone]){toast("This phone number is already registered. Please login instead.");switchAuthTab("login");return}
 accounts[phone]={id:"PT-"+Date.now().toString(36).toUpperCase(),name,age,sex:rSex.value,phone,language:rLang.value,password:pass};
 saveAccounts(accounts);
 startSessionFor(accounts[phone]);
 toast("Registration successful. Starting your AI interview…");
}
function loginPatient(){
 const phone=lPhone.value.trim(),pass=lPass.value;
 const accounts=getAccounts();
 const acc=accounts[phone];
 if(!acc||acc.password!==pass){toast("Invalid phone number or password.");return}
 startSessionFor(acc);
 toast("Welcome back, "+acc.name+"!");
}
function startSessionFor(acc){
 session={patient:{...acc,date:new Date().toLocaleString()},q:0,answers:{},clinical:{},documents:[],summary:"",recordId:null};
 document.getElementById("pfPatientName").textContent=acc.name+"'s Intake";
 document.getElementById("pfPatientSub").textContent="ID "+acc.id+" · Age "+acc.age+" · "+acc.sex+" · Preferred language: "+(acc.language==="te-IN"?"Telugu":"English");
 qLang.value=acc.language||"en-IN";
 goToStep("pfQuestions","stepQ");
 renderQuestion();
 showPage("patientFlow");
 updateSessionPill();
}

/* ============================= STEP NAV ============================= */
function setStepBadges(activeId){
 ["stepQ","stepC","stepU","stepS"].forEach(id=>{
   const el=document.getElementById(id);
   el.classList.remove("on","done");
   if(id===activeId)el.classList.add("on");
 });
 const order=["stepQ","stepC","stepU","stepS"];
 const idx=order.indexOf(activeId);
 order.forEach((id,i)=>{if(i<idx)document.getElementById(id).classList.add("done")});
}
function goToStep(panelId,stepId){
 ["pfQuestions","pfClinical","pfUpload","pfSummary"].forEach(id=>document.getElementById(id).classList.add("hidden"));
 document.getElementById(panelId).classList.remove("hidden");
 setStepBadges(stepId);
}
function backTo(panelId,stepId){stopVoice();goToStep(panelId,stepId)}

/* ============================= AI QUESTIONS ============================= */
function renderQuestion(){
 const q=QUESTIONS[session.q];
 qNum.textContent=session.q+1;
 qEn.textContent=q.en;
 qTe.textContent=q.te;
 const saved=session.answers[q.key];
 qAnswer.value=saved?saved.raw:"";
 translationBox.classList.add("hidden");
 if(saved&&saved.en&&saved.lang!=="en-IN"){
   translatedText.textContent=saved.en;
   translationBox.classList.remove("hidden");
 }
 qLang.value=(saved&&saved.lang)||session.patient.language||"en-IN";
 qNextBtn.textContent=session.q===QUESTIONS.length-1?"Finish Questions →":"Next →";
 voiceStatus.innerHTML="<strong>Voice ready.</strong> Click the microphone and speak, or type your answer.";
}
function saveCurrentAnswer(){
 const q=QUESTIONS[session.q];
 const raw=qAnswer.value.trim();
 const lang=qLang.value;
 const prev=session.answers[q.key];
 session.answers[q.key]={raw,lang,en:(lang==="en-IN"?raw:(prev&&prev.raw===raw?prev.en:raw))};
}
async function nextQuestion(){
 saveCurrentAnswer();
 const cur=session.answers[QUESTIONS[session.q].key];
 if(cur.lang!=="en-IN"&&cur.raw&&(!cur.en||cur.en===cur.raw)){
   await translateCurrent(true);
 }
 if(session.q<QUESTIONS.length-1){session.q++;renderQuestion()}
 else{stopVoice();goToStep("pfClinical","stepC")}
}
function prevQuestion(){
 saveCurrentAnswer();
 if(session.q>0){session.q--;renderQuestion()}
 else{stopVoice();showPage("patientAuth")}
}
async function translateCurrent(silent){
 const text=qAnswer.value.trim();
 const lang=qLang.value;
 if(!text){if(!silent)toast("Type or speak an answer first.");return}
 if(lang==="en-IN"){if(!silent)toast("Answer is already in English.");return}
 if(!silent)toast("Translating to English…");
 const englishText=await translateText(text);
 const q=QUESTIONS[session.q];
 session.answers[q.key]={raw:text,lang,en:englishText};
 translatedText.textContent=englishText;
 translationBox.classList.remove("hidden");
 if(!silent)toast("Translated.");
}
/* Uses Anthropic's Claude API (built into this prototype environment, no key needed)
   to translate Telugu answers into clear English for the doctor's summary. */
async function translateText(text){
  // Prototype translation API. For production, use your own secure backend.
  try{
    const lang=qLang.value || "te-IN";
    const source=(lang.split("-")[0]||"te").toLowerCase();
    if(source==="en") return text;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),15000);
    const url="https://api.mymemory.translated.net/get?q="+encodeURIComponent(text)+"&langpair="+encodeURIComponent(source)+"|en";
    const response=await fetch(url,{method:"GET",signal:controller.signal});
    clearTimeout(timer);
    if(!response.ok) throw new Error("Translation API error: "+response.status);
    const data=await response.json();
    const out=data?.responseData?.translatedText?.trim();
    if(out) return out;
    throw new Error("empty translation");
  }catch(e){
    console.error("Translation error:",e);
    return text+" [Translation unavailable right now — original text shown]";
  }
}

/* ============================= VOICE (Web Speech API) ============================= */
function toggleVoice(){
 if(isListening){stopVoice();return}
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){toast("Voice recognition is unavailable in this browser. Please use Chrome or Edge.");return}
 recognition=new SR();
 recognition.lang=qLang.value;
 recognition.continuous=false;
 recognition.interimResults=true;
 recognition.maxAlternatives=1;
 recognition.onstart=()=>{isListening=true;micBtn.classList.add("listening");voiceStatus.innerHTML="<strong>Listening…</strong> Speak clearly now."};
 recognition.onresult=e=>{
   let text="";
   for(let i=e.resultIndex;i<e.results.length;i++) text+=e.results[i][0].transcript;
   qAnswer.value=text;
 };
 recognition.onerror=e=>{voiceStatus.textContent="Voice error: "+e.error;isListening=false;micBtn.classList.remove("listening")};
 recognition.onend=async()=>{
   isListening=false;micBtn.classList.remove("listening");
   voiceStatus.innerHTML="<strong>Voice ready.</strong> You can edit the transcript before continuing.";
   if(qLang.value!=="en-IN"&&qAnswer.value.trim()){await translateCurrent(true)}
 };
 try{recognition.start()}catch(e){toast("Could not start the microphone. Please try again.")}
}
function stopVoice(){if(recognition&&isListening){try{recognition.stop()}catch(e){}}isListening=false;if(micBtn)micBtn.classList.remove("listening")}

/* ============================= CLINICAL DETAILS ============================= */
function saveClinicalAndNext(){
 session.clinical={blood:cBlood.value,height:cHeight.value,weight:cWeight.value,conditions:cConditions.value.trim(),meds:cMeds.value.trim(),allergies:cAllergies.value.trim(),family:cFamily.value.trim()};
 goToStep("pfUpload","stepU");
}

/* ============================= UPLOAD + OCR ============================= */
function handleFiles(){
 const files=[...reportFiles.files];
 fileList.innerHTML="";
 session.documents=[];
 files.forEach((f,i)=>{
   const id="doc"+i;
   session.documents.push({name:f.name,size:f.size,type:f.type,ocrText:"",status:"pending"});
   const div=document.createElement("div");
   div.className="fileitem";
   div.id=id;
   div.innerHTML=`<div class="ftitle"><span>📄 ${escapeHTML(f.name)} <span class="muted small">(${Math.round(f.size/1024)} KB)</span></span><span class="chip" id="${id}-status">Queued</span></div><div class="ocrtext hidden" id="${id}-text"></div>`;
   fileList.appendChild(div);
   runOCR(f,i,id);
 });
 if(!files.length)fileList.innerHTML='<div class="muted">No documents uploaded yet.</div>';
}
async function runOCR(file,idx,domId){
 const statusEl=document.getElementById(domId+"-status");
 const textEl=document.getElementById(domId+"-text");
 if(!file.type.startsWith("image/")){
   statusEl.textContent="Attached (PDF)";
   session.documents[idx].status="attached";
   session.documents[idx].ocrText="[PDF attached — live OCR in this demo runs on image scans; PDF content is logged as a document reference for the doctor.]";
   textEl.textContent=session.documents[idx].ocrText;
   textEl.classList.remove("hidden");
   return;
 }
 statusEl.textContent="Reading (OCR)…";
 try{
   if(typeof Tesseract==="undefined")throw new Error("Tesseract not loaded");
   const {data:{text}}=await Tesseract.recognize(file,"eng",{});
   const clean=text.trim()||"[No readable text detected in this image]";
   session.documents[idx].ocrText=clean;
   session.documents[idx].status="done";
   statusEl.textContent="OCR complete";
   textEl.textContent=clean;
   textEl.classList.remove("hidden");
 }catch(e){
   session.documents[idx].ocrText="[OCR could not run in this environment]";
   session.documents[idx].status="error";
   statusEl.textContent="OCR unavailable";
   textEl.textContent=session.documents[idx].ocrText;
   textEl.classList.remove("hidden");
 }
}

/* ============================= RISK DETECTION (kept from base prototype) ============================= */
function detectRisks(){
 const text=Object.values(session.answers).map(a=>a.en||a.raw||"").join(" ").toLowerCase();
 const risks=[];
 if(/severe chest pain|chest pain.*(breath|sweat)/.test(text))risks.push("Possible cardiac emergency");
 if(/face droop|one sided weakness|slurred speech/.test(text))risks.push("Possible stroke emergency");
 if(/can't breathe|unable to breathe|severe breathlessness/.test(text))risks.push("Possible respiratory emergency");
 if(/vomiting blood|coughing blood|uncontrolled bleeding/.test(text))risks.push("Possible severe bleeding");
 const rating=Number((session.answers.severity_rating&&session.answers.severity_rating.en||"").match(/\d+/));
 if(rating>=8)risks.push("Patient self-rated severity "+rating+"/10 — high");
 return risks;
}

/* ============================= AI SUMMARY ============================= */
function createAISummary(){
 const p=session.patient,a=session.answers,c=session.clinical,risks=detectRisks();
 const docsText=session.documents.length
   ?session.documents.map(d=>"- "+d.name+" :: "+ (d.ocrText||"pending").slice(0,220)).join("\n")
   :"No previous documents uploaded.";
 const ans=k=>(a[k]?a[k].en:"Not provided");
 const summary=`PATIENT PROFILE
Name: ${p.name}
Patient ID: ${p.id}
Age / Sex: ${p.age} / ${p.sex}
Phone: ${p.phone}
Preferred language: ${p.language==="te-IN"?"Telugu":"English"}
Intake date: ${p.date}

MAIN COMPLAINT (Q1)
${ans("chief_complaint")}

DURATION OF PROBLEM (Q2)
${ans("duration")}

PAST SIMILAR / MEDICAL HISTORY (Q3)
${ans("past_history")}

CURRENT CONDITION (Q4)
${ans("current_condition")}

SELF-RATED SEVERITY 1-10 (Q5)
${ans("severity_rating")}

CLINICAL DETAILS
Blood group: ${c.blood||"Unknown"}
Height/Weight: ${c.height||"-"} cm / ${c.weight||"-"} kg
Existing conditions: ${c.conditions||"Not provided"}
Current medications: ${c.meds||"Not provided"}
Known allergies: ${c.allergies||"Not provided"}
Family history: ${c.family||"Not provided"}

UPLOADED DOCUMENTS & OCR EXTRACT
${docsText}

RISK FLAGS
${risks.length?risks.join("; "):"No configured red-flag pattern detected."}

AI / DOCUMENTATION NOTE
This structured summary was generated from the patient's own responses, uploaded documents and OCR extraction for demonstration purposes. It is not an autonomous diagnosis and must be reviewed and verified by a qualified clinician.`;
 session.summary=summary;
 summaryText.textContent=summary;
 summaryEditBox.value=summary;
 riskBox.innerHTML=risks.length
   ?`<div class="alert">⚠️ IMPORTANT: ${risks.join(", ")}<br><span class="small">Rule-based demo flag — not a diagnosis or clinical clearance. Please review urgently.</span></div>`
   :`<div class="ok">✓ No configured red-flag pattern detected. This does not rule out a medical emergency.</div>`;
 goToStep("pfSummary","stepS");
 toast("AI clinical summary generated.");
}
function toggleEditSummary(){
 const editing=!summaryEditBox.classList.contains("hidden");
 if(editing){
   session.summary=summaryEditBox.value;
   summaryText.textContent=session.summary;
   summaryEditBox.classList.add("hidden");
   summaryText.classList.remove("hidden");
   editBtn.textContent="✏️ Edit";
 }else{
   summaryEditBox.value=session.summary;
   summaryText.classList.add("hidden");
   summaryEditBox.classList.remove("hidden");
   editBtn.textContent="👁️ Preview";
 }
}
function saveSummary(){
 if(!summaryEditBox.classList.contains("hidden")){session.summary=summaryEditBox.value}
 summaryText.textContent=session.summary;
 toast("Summary saved.");
}
function finishIntake(){
 saveSummary();
 const risks=detectRisks();
 const record={
   id:session.recordId||("REC-"+Date.now().toString(36).toUpperCase()),
   patient:session.patient,
   answers:session.answers,
   clinical:session.clinical,
   documents:session.documents,
   summary:session.summary,
   risks,
   status:"Completed",
   savedAt:new Date().toLocaleString()
 };
 const records=getRecords();
 const existingIdx=records.findIndex(r=>r.id===record.id);
 if(existingIdx>-1)records[existingIdx]=record; else records.unshift(record);
 saveRecords(records);
 session.recordId=record.id;
 showPage("patientDone");
}

/* ============================= DOCTOR ============================= */
function loginDoctor(){
 const user=dUser.value.trim(),pass=dPass.value;
 if(!user){toast("Please enter a Doctor ID or email.");return}
 if(pass!=="clinexa123"){toast("Incorrect password. Demo password is clinexa123.");return}
 docWelcome.textContent="Logged in as "+user+" · Review AI-generated intake summaries before clinical use.";
 showPage("doctorDash");
 switchDoctorSection("dsDashboard");
 refreshDoctorData();
}
function switchDoctorSection(id){
 document.querySelectorAll(".sidebar button").forEach(b=>b.classList.toggle("on",b.dataset.sec===id));
 document.querySelectorAll(".dsec").forEach(s=>s.classList.add("hidden"));
 document.getElementById("recordDetailWrap").classList.add("hidden");
 document.getElementById(id).classList.remove("hidden");
 refreshDoctorData();
}
function refreshDoctorData(){
 const records=getRecords();
 statGrid.innerHTML=`
   <div class="stat"><div class="num">${records.length}</div><div class="lbl">Total Intakes</div></div>
   <div class="stat"><div class="num">${records.filter(r=>r.risks&&r.risks.length).length}</div><div class="lbl">Risk Flags</div></div>
   <div class="stat"><div class="num">${records.filter(r=>r.documents&&r.documents.length).length}</div><div class="lbl">With Documents</div></div>
   <div class="stat"><div class="num">${new Set(records.map(r=>r.patient.phone)).size}</div><div class="lbl">Unique Patients</div></div>`;
 recentList.innerHTML=records.length?records.slice(0,5).map(r=>rowSummary(r)).join(""):'<div class="muted">No patient records yet. Ask a patient to complete an intake first.</div>';
 intakeList.innerHTML=records.length?`<table><tr><th>Patient</th><th>ID</th><th>Age/Sex</th><th>Complaint</th><th>Status</th><th></th></tr>${records.map(r=>`<tr><td><b>${escapeHTML(r.patient.name)}</b></td><td>${r.patient.id}</td><td>${r.patient.age}/${r.patient.sex}</td><td>${escapeHTML((r.answers.chief_complaint&&r.answers.chief_complaint.en||"").slice(0,40))}</td><td><span class="badge done-badge">${r.status}</span></td><td><button class="btn light" onclick="openRecord('${r.id}')">View →</button></td></tr>`).join("")}</table>`:'<div class="muted">No completed intakes yet.</div>';
 summariesList.innerHTML=records.length?records.map(r=>`<div class="detailcard"><div class="top"><b>${escapeHTML(r.patient.name)}</b><span class="muted small">${r.savedAt}</span></div><div class="small muted" style="margin:8px 0">${escapeHTML(r.summary.slice(0,220))}…</div><button class="btn light" onclick="openRecord('${r.id}')">Open Full Summary →</button></div>`).join(""):'<div class="muted">No clinical summaries yet.</div>';
 renderRecordsTable();
}
function rowSummary(r){
 return `<div class="detailcard"><div class="top"><div><b>${escapeHTML(r.patient.name)}</b> <span class="muted small">· ${r.patient.id}</span></div>${r.risks.length?'<span class="badge risk">⚠️ Review</span>':'<span class="badge">✓ Routine</span>'}</div><div class="small muted">${r.savedAt}</div><button class="btn light" style="margin-top:8px" onclick="openRecord('${r.id}')">View Record →</button></div>`;
}
function renderRecordsTable(){
 const q=(document.getElementById("recordSearch")?.value||"").toLowerCase();
 const records=getRecords().filter(r=>!q||r.patient.name.toLowerCase().includes(q)||r.patient.id.toLowerCase().includes(q));
 recordsTable.innerHTML=records.length?`<table><tr><th>Patient</th><th>ID</th><th>Phone</th><th>Risk</th><th>Saved</th><th></th></tr>${records.map(r=>`<tr><td><b>${escapeHTML(r.patient.name)}</b></td><td>${r.patient.id}</td><td>${escapeHTML(r.patient.phone)}</td><td><span class="badge ${r.risks.length?'risk':''}">${r.risks.length?'⚠️ Review':'✓'}</span></td><td>${r.savedAt}</td><td><button class="btn light" onclick="openRecord('${r.id}')">View</button></td></tr>`).join("")}</table>`:'<div class="muted">No matching patient records.</div>';
}
function openRecord(id){
 const r=getRecords().find(x=>x.id===id);
 if(!r)return;
 const a=r.answers,c=r.clinical||{};
 const wrap=document.getElementById("recordDetailWrap");
 document.querySelectorAll(".dsec").forEach(s=>s.classList.add("hidden"));
 wrap.classList.remove("hidden");
 wrap.innerHTML=`
  <div class="panel">
    <button class="btn light" onclick="closeRecord()">← Back to Dashboard</button>
    ${r.risks.length?`<div class="alert" style="margin-top:14px">⚠️ ${r.risks.join(", ")}</div>`:`<div class="ok" style="margin-top:14px">✓ No configured red-flag pattern detected.</div>`}
    <div class="top" style="margin-top:16px"><h2 style="margin:0">${escapeHTML(r.patient.name)}</h2><span class="badge done-badge">${r.status}</span></div>
    <div class="kv"><b>Patient ID</b><span>${r.patient.id}</span></div>
    <div class="kv"><b>Age / Sex</b><span>${r.patient.age} / ${r.patient.sex}</span></div>
    <div class="kv"><b>Phone</b><span>${escapeHTML(r.patient.phone)}</span></div>
    <div class="kv"><b>Preferred language</b><span>${r.patient.language==="te-IN"?"Telugu":"English"}</span></div>
    <div class="kv"><b>Blood group</b><span>${c.blood||"Unknown"}</span></div>
    <div class="kv"><b>Height / Weight</b><span>${c.height||"-"} cm / ${c.weight||"-"} kg</span></div>
    <div class="kv"><b>Existing conditions</b><span>${escapeHTML(c.conditions||"Not provided")}</span></div>
    <div class="kv"><b>Medications</b><span>${escapeHTML(c.meds||"Not provided")}</span></div>
    <div class="kv"><b>Allergies</b><span>${escapeHTML(c.allergies||"Not provided")}</span></div>
    <div class="kv"><b>Family history</b><span>${escapeHTML(c.family||"Not provided")}</span></div>
    <h3>Uploaded Documents</h3>
    ${r.documents&&r.documents.length?r.documents.map(d=>`<div class="fileitem"><div class="ftitle">📄 ${escapeHTML(d.name)}<span class="chip">${d.status}</span></div><div class="ocrtext">${escapeHTML(d.ocrText||"")}</div></div>`).join(""):'<div class="muted">No documents uploaded.</div>'}
    <h3>AI Clinical Summary</h3>
    <div class="summary">${escapeHTML(r.summary)}</div>
    <div class="actions"><button class="btn danger" onclick="deleteRecord('${r.id}')">🗑️ Delete Record</button><span></span></div>
  </div>`;
}
function closeRecord(){document.getElementById("recordDetailWrap").classList.add("hidden");switchDoctorSection("dsIntake")}
function deleteRecord(id){
 if(!confirm("Delete this demo patient record? This cannot be undone."))return;
 saveRecords(getRecords().filter(r=>r.id!==id));
 closeRecord();
 refreshDoctorData();
 toast("Record deleted.");
}
function toggleSwitch(id){document.getElementById(id).classList.toggle("on")}
function clearAllDemoData(){
 if(!confirm("This will permanently delete ALL demo patients, accounts and records from this browser. Continue?"))return;
 localStorage.removeItem(ACC_KEY);localStorage.removeItem(REC_KEY);
 refreshDoctorData();
 toast("All demo data cleared.");
}

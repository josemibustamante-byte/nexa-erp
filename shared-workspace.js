'use strict';

const nexaSupabase = window.supabase?.createClient(
 'https://raygrgbxnjflvaxnyvkm.supabase.co',
 'sb_publishable_SDc-C6aUUeWoSPIcCFC5aw_KEcvACBn'
);
let sharedMember = null;
let sharedRevision = null;
let sharedConfirmed = null;
let sharedBusy = false;
let sharedRead = false;
let localDemo = false;
let sharedReady = false;

function sharedSignIn(note=''){
 sharedReady=false;
 document.querySelector('#nav').innerHTML='';
 app.innerHTML=`<section class="card"><h1>Ingresa a NEXA</h1>
  <p>Usa tu cuenta de Cangre Boulder para trabajar en la base compartida.</p>
  <form class="operation-form" id="shared-login">
   <label>Correo <input type="email" name="email" autocomplete="username" required></label>
   <label>Contraseña <input type="password" name="password" autocomplete="current-password" required></label>
   <p role="alert">${esc(note)}</p>
   <div class="row"><button class="btn primary">Ingresar</button>
   <button type="button" class="btn" data-local-demo>Abrir demo local</button>
   </div>
  </form></section>`;
 document.querySelector('#nexa-ai-launch').hidden=true;
}

function sharedSeed(){
 return {products:structuredClone(sharedStarterProducts),sales:[],orders:[],cashOpenings:[],closures:[],
  movements:[],stockMovements:[],goodsReceipts:[],customers:[],dismissedAlerts:[],tasks:[],classes:[]};
}

async function readSharedWorkspace(){
 const {data:workspace,error}=await nexaSupabase.from('nexa_workspace').select('revision,state').single();
 if(error||!workspace)throw new Error('No se pudo cargar la base compartida.');
 return workspace;
}

function applySharedWorkspace(workspace){
 sharedRevision=workspace.revision;
 sharedConfirmed=workspace.state??sharedSeed();
 data=structuredClone(sharedConfirmed);
}

async function loadSharedMember(session){
 if(!session)return sharedSignIn();
 const {data:member,error}=await nexaSupabase.from('nexa_workspace_members')
  .select('display_name').eq('user_id',session.user.id).maybeSingle();
 if(error||!member){
  await nexaSupabase.auth.signOut({scope:'local'});
  return sharedSignIn('Esta cuenta todavía no tiene acceso al espacio de Cangre Boulder.');
 }
 applySharedWorkspace(await readSharedWorkspace());
 sharedMember=member;
 try{
  await loadMinimarketCatalog();
 }catch(error){
  if(!data.minimarketCatalogLoaded)message='El catálogo de minimarket quedó pendiente. Vuelve a ingresar para reintentar la carga.';
 }
 sharedReady=true;
 showRecordedResults(today().slice(0,7));
 document.querySelector('#nexa-ai-launch').hidden=false;
 render();
 scrollWorkspaceSection({reload:performance.getEntriesByType('navigation')[0]?.type==='reload'});
}

async function saveSharedWorkspace(){
 sharedBusy=true;
 try{
  const {data:revision,error}=await nexaSupabase.rpc('nexa_save_workspace',{
   expected_revision:sharedRevision,next_state:data
  });
  if(error)throw error;
  sharedRevision=revision;
  sharedConfirmed=structuredClone(data);
  return 'Cambio guardado en la base compartida.';
 }catch(error){
  data=structuredClone(sharedConfirmed);
  try{applySharedWorkspace(await readSharedWorkspace())}catch{}
  throw new Error(error.code==='40001'?
   'Otro equipo guardó un cambio. Revisa el estado actualizado y vuelve a intentar.':
   'No se pudo confirmar el guardado. Revisa el historial antes de volver a intentar.');
 }finally{
  sharedBusy=false;
 }
}

function handleWorkspaceAction(action){
 return async event=>{
  try{await action(event)}catch(error){
   message=error.message;
   const dialog=event.target.closest('dialog');
   if(dialog?.open){
    dialog.querySelector('[role="alert"]')?.replaceChildren(message);
   }else render();
  }
 };
}

for(const type of ['click','submit','change','input','keydown']){
 document.addEventListener(type,event=>{
  if(!sharedBusy)return;
  event.preventDefault();
  event.stopImmediatePropagation();
 },true);
}

app.addEventListener('submit',async event=>{
 if(event.target.id!=='shared-login')return;
 event.preventDefault();
 const form=event.target;
 const feedback=form.querySelector('[role="alert"]');
 if(!nexaSupabase){feedback.textContent='No se pudo cargar la conexión a Supabase. Recarga la página.';return}
 const {email,password}=Object.fromEntries(new FormData(form));
 const button=form.querySelector('button');
 button.disabled=true;
 try{
  const {data:auth,error}=await nexaSupabase.auth.signInWithPassword({email,password});
  if(error){feedback.textContent='No se pudo ingresar. Revisa tu correo y contraseña.';return}
  await loadSharedMember(auth.session);
 }catch(error){
  feedback.textContent=error.message;
 }finally{
  button.disabled=false;
 }
});

document.addEventListener('click',async event=>{
 if(event.target.closest('[data-local-demo]')){
  localDemo=true;
  sharedReady=true;
  document.querySelector('#nexa-ai-launch').hidden=false;
  render();
  scrollWorkspaceSection({reload:performance.getEntriesByType('navigation')[0]?.type==='reload'});
 }
 const exit=event.target.closest('[data-shared-exit]');
 if(!exit)return;
 exit.disabled=true;
 if(sharedMember){
  const {error}=await nexaSupabase.auth.signOut({scope:'local'});
  if(error){exit.disabled=false;message='No se pudo cerrar sesión. Intenta de nuevo.';render();return}
 }
 location.reload();
});

async function refreshSharedWorkspace(){
 if(!sharedMember||sharedBusy||sharedRead||document.hidden||document.querySelector('dialog[open]')||
    document.activeElement?.matches('input, select, textarea, [contenteditable]'))return;
 sharedRead=true;
 const revision=sharedRevision;
 try{
  const workspace=await readSharedWorkspace();
  if(sharedBusy||sharedRevision!==revision||workspace.revision===revision||
     document.querySelector('dialog[open]')||document.activeElement?.matches('input, select, textarea, [contenteditable]'))return;
  applySharedWorkspace(workspace);
  render();
 }catch{
  // A failed refresh leaves the last confirmed data visible.
 }finally{
  sharedRead=false;
 }
}

async function startSharedWorkspace(){
 sharedSignIn();
 if(nexaSupabase){
  try{
   const {data:auth,error}=await nexaSupabase.auth.getSession();
   if(error)throw error;
   if(!localDemo)await loadSharedMember(auth.session);
  }catch{
   if(!localDemo)sharedSignIn('No se pudo cargar la sesión. Vuelve a ingresar.');
  }
 }
 setInterval(refreshSharedWorkspace,4000);
 window.addEventListener('focus',refreshSharedWorkspace);
}

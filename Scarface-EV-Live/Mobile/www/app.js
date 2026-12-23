'use strict';
const $=id=>document.getElementById(id), dialog=document.querySelector('dialog');
const cities={Hyderabad:[17.385,78.4867],Bengaluru:[12.9716,77.5946],Chennai:[13.0827,80.2707],Mumbai:[19.076,72.8777],Delhi:[28.6139,77.209],Pune:[18.5204,73.8567],Vijayawada:[16.5062,80.648],Visakhapatnam:[17.6868,83.2185],Ahmedabad:[23.0225,72.5714],Kolkata:[22.5726,88.3639],Kochi:[9.9312,76.2673]};
const hostEmails=new Set(['sriram@scarfaceev.com','hasith@scarfaceev.com','vinaykumarpatel1126@gmail.com']);
let centre=cities.Hyderabad, directory=[],hosts=[],requests=[],received=[],markers,map,locationMarker,currentLocation,controller;
let locationWatchId=null,hasLocationFix=false,hostSnapshotLoaded=false,hostIds=new Set(),mapInitialized=false;
let manualSearchCentre=false;
let auth,db,api,user,authAPI,subscriptions=[],page='explore';
let confirmationResult,recaptchaVerifier,otpInterval=null,pendingDisplayName='',pendingContactEmail='';
const config=window.SCARFACE_FIREBASE;
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function isHostEmail(email){return hostEmails.has(String(email||'').trim().toLowerCase())}
function isHostUser(u=user){return Boolean(u?.emailVerified&&isHostEmail(u.email))}
function showRoleDashboard(u){
 const admin=isHostUser(u);
 document.querySelector('[data-page="customer"]').hidden=admin;
 document.querySelector('[data-page="host"]').hidden=!admin;
 $('register').hidden=!admin;
 $('add').hidden=!admin;
 navigate(admin?'host':'customer');
}
const report=e=>{
 const target=dialog.open?$('error'):(!$('auth-screen').hidden?$('auth-error'):$('notice'));
 if($('auth-status'))$('auth-status').textContent='';
 target.textContent=e.message||String(e);
};
const run=fn=>async e=>{if(e)e.preventDefault();try{await fn(e)}catch(err){report(err)}};
function modal(title,content){
 $('heading').textContent=title;$('body').innerHTML=content;$('error').textContent='';
 if(!dialog.open)dialog.showModal();
}
$('close').onclick=()=>dialog.close();
function navigate(p){
 if(!user){account();return}
 if(p==='host'&&!isHostUser())p='customer';
 if(p==='customer'&&isHostUser())p='host';
 page=p;
 for(const id of ['customer','explore','host','trips'])$(id).hidden=p!==id;
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.page===p));
 if(p==='explore'){
  setupMap();map?.invalidateSize();
  nearby();
  if(locationWatchId===null)startLocationTracking();
  if(!hasLocationFix)fitAllStations();
 }
 window.scrollTo(0,0);
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.page));
$('customer-explore').onclick=()=>navigate('explore');
$('customer-bookings').onclick=()=>navigate('trips');
function km(c){
 const r=Math.PI/180,[a,b]=centre;
 const h=Math.sin((a-c.lat)*r/2)**2+Math.cos(a*r)*Math.cos(c.lat*r)*Math.sin((b-c.lon)*r/2)**2;
 return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
}
function decode(elements){
 return elements.flatMap(e=>{
  const t=e.tags||{},p=e.center||e;
  if(!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||['private','no'].includes(t.access)||t.motorcar==='no')return [];
  const connectors=Object.keys(t).filter(k=>/^socket:[^:]+$/.test(k)&&!['0','no'].includes(t[k])).map(k=>k.slice(7).replaceAll('_',' '));
  return [{lat:p.lat,lon:p.lon,name:t.name||t.operator||t.network||'EV charging station',
   address:['addr:street','addr:suburb','addr:city'].map(k=>t[k]).filter(Boolean).join(', '),
   connector:connectors.join(', ')||'Connector unknown',info:[t.operator,t.opening_hours,t.access].filter(Boolean).join(' · ')}];
 });
}
function openForBooking(c){return Boolean(c.id&&c.enabled&&!c.lock&&c.owner!==user?.uid)}
function stationStatus(c){return !c.id?'Directory only':!c.enabled?'Paused':c.lock?'Reserved':c.owner===user?.uid?'Your charger':'Bookable'}
function showStations(){
 markers?.clearLayers();
 const term=$('filter').value.toLowerCase().trim();
 const radius=+$('radius').value;
 const list=[...hosts,...directory].filter(c=>km(c)<=radius&&(!$('only').checked||openForBooking(c))&&[c.name,c.address,c.connector].join(' ').toLowerCase().includes(term)).sort((a,b)=>km(a)-km(b));
 $('count').textContent=list.length+' nearby';$('stations').replaceChildren();
 for(const c of list){
  const btn=document.createElement('button');btn.className='station';
  btn.innerHTML=`<div class="row"><span class="pill ${c.id?'':'directory'}">${stationStatus(c)}</span><small>${km(c).toFixed(1)} km</small></div><b>${esc(c.name)}</b><small>${esc(c.connector)}<br>${esc(c.address)}</small>`;
  btn.onclick=()=>details(c);$('stations').append(btn);
 }
 for(const c of [...hosts,...directory.filter(x=>km(x)<=radius)]){
  if(markers)L.circleMarker([c.lat,c.lon],{radius:9,color:'white',weight:2,fillColor:c.id?(openForBooking(c)?'#008357':'#86552c'):'#344b75',fillOpacity:1,bubblingMouseEvents:false}).addTo(markers).bindTooltip(esc(c.name)).on('click',()=>details(c));
 }
}
function fitAllStations(){
 if(!map)return;
 const points=hosts.filter(c=>Number.isFinite(c.lat)&&Number.isFinite(c.lon)).map(c=>[c.lat,c.lon]);
 if(hasLocationFix&&currentLocation)points.push(currentLocation);
 if(!points.length)return;
 if(points.length===1){map.setView(points[0],14);return}
 map.fitBounds(L.latLngBounds(points),{padding:[36,36],maxZoom:13});
}
function stopLocationTracking(){
 if(locationWatchId===null)return;
 navigator.geolocation.clearWatch(locationWatchId);
 locationWatchId=null;
 $('gps').textContent='◎ My location';
}
function updateCurrentLocation(coords,follow=true){
 currentLocation=[coords.latitude,coords.longitude];hasLocationFix=true;
 $('position').textContent=`Your location · ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)} · ±${Math.round(coords.accuracy)} m`;
 if(map){
  locationMarker?.remove();
  locationMarker=L.circleMarker(currentLocation,{radius:9,color:'white',weight:3,fillColor:'#1573f0',fillOpacity:1,interactive:false}).addTo(map).bindTooltip('Your location');
 }
 if(follow&&!manualSearchCentre){
  centre=currentLocation;
  $('search-position').textContent=`Search centre · ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`;
  if(map)map.setView(centre,Math.max(map.getZoom(),15));
 }
 locationMarker?.bringToFront?.();
 showStations();
}
function directionsUrl(origin,destination){
 const params=new URLSearchParams({
  api:'1',
  origin:`${origin[0]},${origin[1]}`,
  destination:`${destination.lat},${destination.lon}`,
  travelmode:'driving'
 });
 return `https://www.google.com/maps/dir/?${params}`;
}
function startLocationTracking(){
 if(locationWatchId!==null)return;
 if(!window.isSecureContext||!navigator.geolocation){
  report('Current location requires HTTPS or localhost. Choose a city or tap the map instead.');
  if(!hasLocationFix)nearby();
  return;
 }
 manualSearchCentre=false;
 $('gps').textContent='Stop location tracking';
 $('position').textContent='Requesting your current location…';
 let firstFix=true,fallbackSearched=false;
 locationWatchId=navigator.geolocation.watchPosition(({coords:c})=>{
  const wasFirstFix=firstFix;
  firstFix=false;
  updateCurrentLocation(c);
  if(wasFirstFix)nearby();
 },error=>{
  if(error.code===1)stopLocationTracking();
  if(!hasLocationFix&&!fallbackSearched){
   fallbackSearched=true;
   $('position').textContent='Location unavailable · Hyderabad default';
   nearby();
  }
  report(error.code===1?'Location access denied. Allow it in browser site settings or choose a city.':'Waiting for a device location fix. Check location settings.');
 },{timeout:20000,enableHighAccuracy:true,maximumAge:0});
}
async function nearby(){
 controller?.abort();const req=controller=new AbortController();
 let timeout;
 directory=[];showStations();$('result').textContent='Looking up charging stations…';
 const [lat,lon]=centre.map(x=>x.toFixed(4));
 const q=`[out:json][timeout:15];nwr["amenity"="charging_station"](around:${+$('radius').value*1000},${lat},${lon});out center 250;`;
 try{
  let data;
  for(const domain of ['overpass-api.de','overpass.private.coffee']){
   const attempt=new AbortController();
   req.signal.addEventListener('abort',()=>attempt.abort(),{once:true});
   timeout=setTimeout(()=>attempt.abort(),18000);
   try{
    const response=await fetch('https://'+domain+'/api/interpreter',{method:'POST',body:new URLSearchParams({data:q}),signal:attempt.signal});
    if(response.ok){
     const json=await response.json();
     if(!json.remark&&Array.isArray(json.elements)){data=json;break}
    }
   }catch{if(req!==controller)return}finally{clearTimeout(timeout)}
   if(req!==controller)return;
   $('result').textContent='Trying another public station server…';
  }
  if(req!==controller)return;
  if(!data)throw Error();
  directory=decode(data.elements);
  $('result').textContent=directory.length?'OpenStreetMap results · Availability unverified':'No public stations found. Try a wider radius.';
 }catch{if(req===controller)$('result').textContent='Public lookup unavailable. Wait a moment and select Search this area to retry.'}
 finally{clearTimeout(timeout);if(req===controller)showStations()}
}
function moveSearchCentre(lat,lon,label,search=true,fit=true){
 centre=[lat,lon];$('search-position').textContent=`Search centre · ${label} · ${lat.toFixed(5)}, ${lon.toFixed(5)}`;
 if(map){
  if(fit){
   const r=+$('radius').value/111;
   map.fitBounds([[lat-r,lon-r],[lat+r,lon+r]],{padding:[8,8]});
  }
  locationMarker?.bringToFront?.();
 }
 if(search)nearby();else showStations();
}
function setupMap(){
 if(mapInitialized)return;
 mapInitialized=true;
 if(window.L){
  map=L.map('map').setView(centre,12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map);
  markers=L.layerGroup().addTo(map);
  map.on('dragstart',()=>{manualSearchCentre=true});
  map.on('click',e=>{manualSearchCentre=true;moveSearchCentre(e.latlng.lat,e.latlng.wrap().lng,'Selected point')});
 }else $('map').textContent='Map failed to load. Check your internet connection. City and GPS searches still work when online.';
 for(const name of Object.keys(cities))$('city').add(new Option(name,name));
 $('city').onchange=e=>{if(e.target.value){manualSearchCentre=true;moveSearchCentre(...cities[e.target.value],e.target.value)}e.target.value=''};
 $('radius').onchange=()=>moveSearchCentre(...centre,'Current search area');
 $('search').onclick=()=>{manualSearchCentre=true;const p=map?.getCenter().wrap();moveSearchCentre(...(p?[p.lat,p.lng]:centre),'Selected on map')};
 $('gps').onclick=()=>locationWatchId!==null?stopLocationTracking():startLocationTracking();
 $('filter').oninput=$('only').onchange=showStations;
 $('search-position').textContent='Search centre · Hyderabad default · 17.38500, 78.48670';
}
function details(c){
 const directions=currentLocation
  ?`<a class="link" target="_blank" rel="noopener" href="${esc(directionsUrl(currentLocation,c))}">Directions from your current location ↗</a><p>Google Maps opens with your latest GPS position as the start and this charger’s saved map pin as the destination.</p>`
  :'<p>Waiting for your current location. Allow location access, then reopen this charger to get directions.</p>';
 modal(c.name,`<span class="pill">${stationStatus(c)}</span><p>${esc(c.address)}<br>${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}</p><b>${esc(c.connector)}</b><p>${esc(c.info)}</p>${directions}
 ${!c.id?'<p>This is a public directory listing. Verify compatibility, access and operating hours before travelling.</p>':openForBooking(c)?'<label>Requested time now <select id="duration"><option value="30">30 min</option><option value="60" selected>1 hour</option><option value="120">2 hours</option></select></label><p>Host approval required. No payment is taken.</p><button id="request" class="primary">Request charge</button>':''}`);
 if($('request'))$('request').onclick=run(async()=>{
  if(!user)return account();
  const minutes=+$('duration').value;
  $('request').disabled=true;
  try{
   await api.addDoc(api.collection(db,'evBookings'),{station:c.id,host:c.owner,driver:user.uid,minutes,state:'pending',created:api.serverTimestamp(),updated:api.serverTimestamp()});
   dialog.close();navigate('trips');
  }finally{if($('request'))$('request').disabled=false}
 });
}
function clearRecaptcha(){
 if(recaptchaVerifier){recaptchaVerifier.clear();recaptchaVerifier=null}
}
function showPhoneLogin(){
 const name=$('full-name').value.trim();
 const email=$('email-address').value.trim().toLowerCase();
 if(!name||!$('email-address').validity.valid){
  $('auth-error').textContent='Enter your full name and a valid email address to continue.';
  return;
 }
 if(!auth||!authAPI){
  $('auth-error').textContent='Sign-in is still connecting. Wait a moment and try again.';
  return;
 }
 pendingDisplayName=name;
 pendingContactEmail=email;
 updateWelcomeHeading();
 $('auth-error').textContent='';$('auth-status').textContent='';
 $('profile-details').hidden=true;$('phone-auth').hidden=false;
 $('phone-number').focus();
}
function startResendCountdown(){
 clearInterval(otpInterval);
 let remaining=30;
 const button=$('resend-otp');
 const update=()=>{
  button.disabled=remaining>0;
  button.textContent=remaining>0?`Resend code in ${remaining}s`:'Resend code';
  if(remaining>0)remaining--;
  else{clearInterval(otpInterval);otpInterval=null}
 };
 update();otpInterval=setInterval(update,1000);
}
async function sendPhoneCode(phone){
 const digits=String(phone).replace(/\D/g,'');
 if(!/^[6-9]\d{9}$/.test(digits))throw Error('Enter a valid 10-digit Indian mobile number.');
 const normalized='+91'+digits;
 clearRecaptcha();
 recaptchaVerifier=new authAPI.RecaptchaVerifier(auth,'recaptcha-container',{size:'invisible'});
 $('auth-status').textContent='Sending OTP…';
 confirmationResult=await authAPI.signInWithPhoneNumber(auth,normalized,recaptchaVerifier);
 $('phone-number').value=normalized;
 $('phone-login').hidden=true;$('otp-login').hidden=false;
 $('auth-status').textContent='OTP sent. It may take up to 30 seconds to arrive.';
 startResendCountdown();
}
function setupAuthForms(){
 $('back-to-profile').onclick=()=>{
  $('auth-error').textContent='';$('auth-status').textContent='';
  clearInterval(otpInterval);otpInterval=null;confirmationResult=null;clearRecaptcha();
  $('phone-login').reset();$('otp-login').reset();
  $('phone-login').hidden=false;$('otp-login').hidden=true;
  $('resend-otp').disabled=true;$('resend-otp').textContent='Resend code in 30s';
  $('phone-auth').hidden=true;$('profile-details').hidden=false;$('auth-title').textContent='Welcome';
  $('use-phone').focus();
 };
 const updateContinueState=()=>{
  $('use-phone').disabled=!$('full-name').value.trim()||!$('email-address').validity.valid;
  $('auth-error').textContent='';
 };
 $('full-name').oninput=$('full-name').onchange=updateContinueState;
 $('email-address').oninput=$('email-address').onchange=updateContinueState;
 $('use-phone').onclick=showPhoneLogin;
 $('phone-login').onsubmit=run(async e=>{
  const button=$('phone-login').querySelector('[type="submit"]');
  button.disabled=true;
  try{await sendPhoneCode(new FormData(e.target).get('phone'))}
  finally{button.disabled=false}
 });
 $('otp-login').onsubmit=run(async e=>{
  if(!confirmationResult)throw Error('Request a new OTP before verifying.');
  const code=String(new FormData(e.target).get('code')).trim();
  const credential=await confirmationResult.confirm(code);
  if(pendingDisplayName)await authAPI.updateProfile(credential.user,{displayName:pendingDisplayName});
   const email=pendingContactEmail;
   if(isHostEmail(email)&&!(credential.user.emailVerified&&String(credential.user.email||'').toLowerCase()===email)){
    $('auth-status').textContent='Sending an email verification link…';
    await authAPI.verifyBeforeUpdateEmail(credential.user,email,{
     url:window.location.origin+window.location.pathname,
     handleCodeInApp:true
    });
    $('notice').textContent=`Phone verified. Confirm the link sent to ${email} to enable host access.`;
   }
  pendingDisplayName='';
   pendingContactEmail='';
   $('auth-status').textContent='';
  clearInterval(otpInterval);otpInterval=null;
 });
 $('resend-otp').onclick=run(async()=>{
  $('auth-error').textContent='';
  await sendPhoneCode($('phone-number').value);
 });
}
function updateWelcomeHeading(){
 const input=$('email-address');
 $('auth-title').textContent=input.validity.valid
  ?isHostEmail(input.value)?'Welcome to admin dashboard':'Welcome to customer dashboard'
  :'Welcome';
}
function account(){
 if(!user){$('auth-screen').hidden=false;return}
 modal('Your account',`<p>${esc(user.displayName||user.email||user.phoneNumber||'Signed in')}</p><button id="logout">Sign out</button>`);
 $('logout').onclick=run(async()=>{await authAPI.signOut(auth);dialog.close();navigate('explore')});
}
$('account').onclick=account;
function addStation(){
 if(!user)return account();
 if(!isHostUser()){report(Error('Only verified host accounts can list a charger.'));return}
 modal('List your charger',`<p>First select the exact site on Explore. The coordinates and details below will be visible to signed-in users. Only list a charger you control.</p><form id="listing">
 <label>Station name<input name="name" maxlength="70" required></label>
 <label>Public address<input name="address" maxlength="160" required></label>
 <label>Connector and power<input name="connector" placeholder="CCS2 · 50 kW" maxlength="65" required></label>
 <label>Latitude<input name="lat" type="number" min="-85" max="85" value="${centre[0].toFixed(6)}" step="any" required></label>
 <label>Longitude<input name="lon" type="number" min="-180" max="180" value="${centre[1].toFixed(6)}" step="any" required></label>
 <button class="primary">Publish listing</button></form>`);
 $('listing').onsubmit=run(async e=>{
  const d=Object.fromEntries(new FormData(e.target));d.lat=+d.lat;d.lon=+d.lon;
  await api.addDoc(api.collection(db,'evStations'),{...d,owner:user.uid,enabled:true,lock:''});dialog.close();navigate('host');
 });
}
$('add').onclick=$('register').onclick=addStation;
function actions(state,hosting){
 if(state==='pending')return hosting?['accepted','cancelled']:['cancelled'];
 if(state==='accepted')return hosting?['cancelled']:['active','cancelled'];
 return state==='active'?['completed']:[];
}
async function change(b,next){
 const ref=api.doc(db,'evBookings',b.id),site=api.doc(db,'evStations',b.station);
 await api.runTransaction(db,async tx=>{
  const booking=(await tx.get(ref)).data(),station=(await tx.get(site)).data();
  if(booking.state!==b.state||!actions(booking.state,user.uid===booking.host).includes(next))throw Error('Booking changed. Refresh and try again.');
  if(next==='accepted'){
   if(!station.enabled||station.lock)throw Error('This charger is paused or reserved.');
   tx.update(site,{lock:b.id});
  }else if(['completed','cancelled'].includes(next)&&booking.state!=='pending'){
   if(station.lock!==b.id)throw Error('This reservation changed.');
   tx.update(site,{lock:''});
  }
  tx.update(ref,{state:next,updated:api.serverTimestamp()});
 });
}
function button(parent,label,fn){
 const btn=document.createElement('button');btn.textContent=label;
 btn.onclick=run(async()=>{btn.disabled=true;try{await fn()}finally{btn.disabled=false}});parent.append(btn);
}
function panels(){
 for(const [id,items] of [['jobs',requests],['incoming',received],['mine',hosts.filter(c=>c.owner===user?.uid)]]){
  const target=$(id);target.textContent=!user?'Sign in to continue.':!items.length?'Nothing here yet.':'';
  for(const b of items){
   const card=document.createElement('article');target.append(card);
   if(id==='mine'){
    card.innerHTML=`<h3>${esc(b.name)}</h3><p>${esc(b.address)} · ${esc(b.connector)} · ${b.lock?'Reserved':b.enabled?'Open':'Paused'}</p>`;
    if(!b.lock)button(card,b.enabled?'Pause':'Reopen',()=>api.updateDoc(api.doc(db,'evStations',b.id),{enabled:!b.enabled}));
   }else{
    const c=hosts.find(s=>s.id===b.station);
    card.innerHTML=`<h3>${esc(c?.name||'Charging request')}</h3><span class="pill">${esc(b.state)}</span><p>${b.minutes} min · ${esc(b.created?.toDate().toLocaleString()||'Sending…')} · Ref ${esc(b.id.slice(0,6))}</p><div class="row"></div>`;
    for(const next of actions(b.state,id==='incoming')){
     const label={accepted:'Accept',cancelled:id==='incoming'&&b.state==='pending'?'Decline':'Cancel',active:'Start session',completed:'Complete session'}[next];
     button(card.lastElementChild,label,()=>change(b,next));
    }
   }
  }
 }
 const n=received.filter(x=>x.state==='pending').length;
 document.querySelector('[data-page="host"]').textContent=n?'Host ('+n+')':'Host';
}
async function connect(){
 panels();
 if(!config){$('auth-config-warning').textContent='Connect Firebase before signing in. Add the web configuration in Mobile/www/firebase-config.js.';$('auth-config-warning').hidden=false;return}
 if(!window.isSecureContext){$('auth-config-warning').textContent='Sign-in requires HTTPS or localhost.';$('auth-config-warning').hidden=false;return}
 const [core,a,f]=await Promise.all(['app','auth','firestore'].map(name=>import(`https://www.gstatic.com/firebasejs/11.10.0/firebase-${name}.js`)));
 const app=core.initializeApp(config);api=f;authAPI=a;auth=a.getAuth(app);db=f.getFirestore(app);
 await auth.authStateReady();
 let emailVerifiedOnReturn=false;
 const actionParams=new URLSearchParams(window.location.search);
 if(actionParams.get('mode')==='verifyAndChangeEmail'){
  const code=actionParams.get('oobCode');
  if(!code)throw Error('The email verification link is incomplete.');
  await a.applyActionCode(auth,code);
  if(auth.currentUser){
   await a.reload(auth.currentUser);
   await a.getIdToken(auth.currentUser,true);
   user=auth.currentUser;
  }
  window.history.replaceState({},document.title,window.location.pathname);
  emailVerifiedOnReturn=true;
 }
 if(emailVerifiedOnReturn&&!auth.currentUser)$('auth-status').textContent='Email verified. Continue with your mobile number to sign in.';
 a.onAuthStateChanged(auth,u=>{
  subscriptions.forEach(stop=>stop());subscriptions=[];hosts=[];requests=[];received=[];user=u;
  $('auth-screen').hidden=Boolean(u);document.querySelector('header').hidden=!u;document.querySelector('main').hidden=!u;
  $('account').textContent=u?(u.displayName||u.email||u.phoneNumber||'Account'):'Sign in';
  $('notice').textContent='';
  if(u){
   clearInterval(otpInterval);otpInterval=null;confirmationResult=null;clearRecaptcha();
   showRoleDashboard(u);
   if(emailVerifiedOnReturn&&isHostUser(u))$('notice').textContent='Email verified. Host access is enabled.';
   else if(isHostEmail(pendingContactEmail)&&!isHostUser(u))$('notice').textContent=`Verify the link sent to ${pendingContactEmail} to enable host access.`;
  }else stopLocationTracking();
  panels();showStations();
  if(!u)return;
  const watch=(q,set,after)=>subscriptions.push(f.onSnapshot(q,snap=>{
   if(user!==u)return;
   const items=snap.docs.map(d=>({...d.data(),id:d.id})).sort((x,y)=>(y.created?.seconds||0)-(x.created?.seconds||0));
   set(items);panels();showStations();after?.(items);
  },report));
  hostSnapshotLoaded=false;hostIds=new Set();
  watch(f.collection(db,'evStations'),x=>hosts=x,items=>{
   const added=items.some(c=>!hostIds.has(c.id));
   hostIds=new Set(items.map(c=>c.id));
   if((!hostSnapshotLoaded||added)&&!hasLocationFix)fitAllStations();
   hostSnapshotLoaded=true;
  });
  for(const field of ['driver','host'])watch(f.query(f.collection(db,'evBookings'),f.where(field,'==',u.uid)),x=>{if(field==='driver')requests=x;else received=x});
 });
}
setupAuthForms();connect().catch(report);

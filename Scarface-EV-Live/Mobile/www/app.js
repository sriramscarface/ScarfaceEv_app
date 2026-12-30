'use strict';
const $=id=>document.getElementById(id), dialog=document.querySelector('dialog');
const cities={Hyderabad:[17.385,78.4867],Bengaluru:[12.9716,77.5946],Chennai:[13.0827,80.2707],Mumbai:[19.076,72.8777],Delhi:[28.6139,77.209],Pune:[18.5204,73.8567],Vijayawada:[16.5062,80.648],Visakhapatnam:[17.6868,83.2185],Ahmedabad:[23.0225,72.5714],Kolkata:[22.5726,88.3639],Kochi:[9.9312,76.2673]};
const hostEmails=new Set(['sriram@scarfaceev.com','hasith@scarfaceev.com','vinaykumarpatel1126@gmail.com']);
let centre=cities.Hyderabad, directory=[],hosts=[],requests=[],received=[],markers,map,locationMarker,currentLocation,controller;
let locationWatchId=null,hasLocationFix=false,hostSnapshotLoaded=false,hostIds=new Set(),mapInitialized=false;
let manualSearchCentre=false;
let searchSuggestionTimer=null,searchSuggestionRequest=null,searchResults=[];
let adminPageHistory=[],currentAdminPage='dashboard',selectedAdminStationId=null,adminRequestFilter='all';
let user,page='explore',pollTimer,otpRequested=false;
let demoMode=false;
let bookingFilter='all';
let pageHistory=[];
const vehicleStorageKey='scarfaceEvVehicles';
const settingsStorageKey='scarfaceEvSettings';
const favouritesStorageKey='scarfaceEvFavourites';
let vehicles=JSON.parse(window.localStorage.getItem(vehicleStorageKey)||'[]');
let favourites=JSON.parse(window.localStorage.getItem(favouritesStorageKey)||'[]');
let savedSettings=JSON.parse(window.localStorage.getItem(settingsStorageKey)||'{}');
if(!savedSettings.theme)savedSettings.theme=window.localStorage.getItem('scarfaceTheme')||'light';
const sessionKey='scarfaceApiSession';
let sessionToken=window.localStorage.getItem(sessionKey);
const previewMode=window.SCARFACE_PREVIEW===true;
const nativeWebView=Boolean(window.Capacitor?.isNativePlatform?.())||['capacitor:','ionic:'].includes(window.location.protocol);
const apiBaseInput=String(window.SCARFACE_API_URL||(nativeWebView?window.localStorage.getItem('scarfaceApiBaseURL'):'')||'').trim().replace(/\/+$/,'');
let apiConfigurationError='';
let apiBase=window.location.origin;
if(apiBaseInput){
 try{
  apiBase=normalizeApiBase(apiBaseInput,window.location.protocol);
 }catch{
  apiConfigurationError='The API URL is invalid. Configure SCARFACE_API_URL with the HTTPS API base URL.';
 }
}
if(apiBase==='null')apiConfigurationError='Open Scarface EV from a secure website URL, not from a local file.';
const initialPrefersDark=window.matchMedia?.('(prefers-color-scheme: dark)').matches||false;
const initialDark=savedSettings.theme==='dark'||(savedSettings.theme==='system'&&initialPrefersDark);
document.body?.classList?.toggle?.('dark-theme',initialDark);
document.body?.classList?.toggle?.('light-theme',!initialDark);
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function dateValue(value){
 if(value?.toDate)return value.toDate();
 if(Number.isFinite(value?.seconds))return new Date(value.seconds*1000);
 if(Number.isFinite(value?._seconds))return new Date(value._seconds*1000);
 const date=new Date(value);
 return Number.isNaN(date.getTime())?new Date():date;
}
function displayDateTime(value){
 if(!value)return 'Not specified';
 if(value?.toDate)return value.toDate().toLocaleString();
 if(Number.isFinite(value?.seconds))return new Date(value.seconds*1000).toLocaleString();
 if(Number.isFinite(value?._seconds))return new Date(value._seconds*1000).toLocaleString();
 const date=new Date(value);
 return Number.isNaN(date.getTime())?String(value):date.toLocaleString();
}
function requestReference(id){
 return String(id||'').replaceAll('-','').slice(-8)||'—';
}
function localDateTimeValue(value){
 return new Date(value.getTime()-value.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
function normalizeApiBase(value,pageProtocol){
 const configuredApi=new URL(value);
 if(!['http:','https:'].includes(configuredApi.protocol)||configuredApi.username||configuredApi.password||
    configuredApi.search||configuredApi.hash||(pageProtocol==='https:'&&configuredApi.protocol!=='https:')){
  throw Error('The API URL must be an HTTP(S) base URL without credentials, query or fragment.');
 }
 const pathname=configuredApi.pathname.replace(/\/+$/,'').replace(/\/api$/i,'');
 return configuredApi.origin+pathname;
}
async function apiRequest(path,options={}){
 const headers={...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})};
 if(sessionToken)headers.Authorization=`Bearer ${sessionToken}`;
 const response=await fetch(apiBase+path,{...options,headers});
 if(response.status===204)return null;
 const data=await response.json().catch(()=>({}));
 if(!response.ok){
  if(response.status===404)throw Error(`API endpoint not found at ${apiBase+path}. Ensure the API service is deployed and SCARFACE_API_URL points to it.`);
  throw Error(data.error||`Request failed (${response.status}).`);
 }
 return data;
}
function isHostEmail(email){return hostEmails.has(String(email||'').trim().toLowerCase())}
function isHostUser(u=user){return demoMode?isHostEmail(u?.email):Boolean(u?.roles?.includes('host')||u?.roles?.includes('admin'))}
function isAdminUser(u=user){return demoMode?isHostEmail(u?.email):Boolean(u?.roles?.includes('admin'))}
function setProfileButton(){
 const label=isHostUser()?'Admin':user?.displayName||user?.email||'Account';
 const photo=user?.profileImageURL&&!demoMode?`${apiBase}${user.profileImageURL}`:'';
 const avatar=photo?`<img class="profile-button-avatar" src="${esc(photo)}" alt="">`:`<span>${esc((label.trim().charAt(0)||'?').toUpperCase())}</span>`;
 if($('account')){
  $('account').setAttribute?.('aria-label',label);
  const adminMode=isAdminUser()||document.body?.classList?.contains?.('admin-mode');
  $('account').innerHTML=adminMode?`${avatar}<b>${esc(label)}</b><i>›</i>`:avatar;
 }
 if($('sidebar-profile-button')){
  $('sidebar-profile-button').setAttribute?.('aria-label',`Open profile for ${label}`);
  $('sidebar-profile-button').innerHTML=avatar;
 }
}
function showRoleDashboard(u){
 const admin=isAdminUser(u);
 const customerNav=document.querySelector('[data-page="customer"]');
 const hostNav=document.querySelector('[data-page="host"]');
 if(customerNav)customerNav.hidden=admin;
 if(hostNav)hostNav.hidden=!admin;
 if($('register'))$('register').hidden=!isHostUser(u)||demoMode;
 if($('add'))$('add').hidden=!isHostUser(u)||demoMode;
 if($('menu-toggle'))$('menu-toggle').hidden=false;
 if($('admin-sidebar'))$('admin-sidebar').hidden=false;
 if($('admin-back-button'))$('admin-back-button').hidden=!admin;
 if($('admin-menu'))$('admin-menu').hidden=!admin;
 if($('customer-menu'))$('customer-menu').hidden=admin;
 if($('customer-bottom-nav'))$('customer-bottom-nav').hidden=admin;
 document.body?.classList?.toggle?.('admin-mode',admin);
 document.body?.classList?.toggle?.('customer-mode',!admin);
 document.body?.classList?.add?.('dashboard-mode');
 closeAdminMenu();
 navigate(isHostUser(u)?'host':'customer');
 if(admin){
  adminPageHistory=[];
  currentAdminPage='dashboard';
  selectedAdminStationId=null;
  adminRequestFilter='all';
  syncAdminRequestFilters();
  showAdminPage('dashboard',{remember:false});
 }
 else if(isHostUser(u)){
  document.querySelectorAll('.admin-page').forEach(section=>{section.hidden=true});
  $('service-requests-section').hidden=false;
 }
  else{
  document.querySelectorAll('[data-admin-page]').forEach(item=>item.classList.toggle('on',item.dataset.adminPage==='dashboard'));
   document.querySelectorAll('[data-customer-page]').forEach(item=>item.classList.toggle('on',item.dataset.customerPage==='dashboard'));
  }
}
const report=e=>{
 const target=dialog.open?$('error'):(!$('auth-screen').hidden?$('auth-error'):$('notice'));
 if($('auth-status'))$('auth-status').textContent='';
 if(target)target.textContent=e.message||String(e);
};
const run=fn=>async e=>{if(e)e.preventDefault();try{await fn(e)}catch(err){report(err)}};
function modal(title,content){
 $('heading').textContent=title;$('body').innerHTML=content;$('error').textContent='';
 if(!dialog.open)dialog.showModal();
}
$('close').onclick=()=>dialog.close();
function openAdminMenu(){
 $('admin-sidebar').classList?.add?.('open');
 $('menu-overlay').hidden=false;
 $('menu-toggle').setAttribute?.('aria-expanded','true');
 $('menu-toggle').setAttribute?.('aria-label','Close navigation menu');
 document.body?.classList?.add?.('menu-open');
}
function closeAdminMenu(){
 $('admin-sidebar').classList?.remove?.('open');
 $('menu-overlay').hidden=true;
 $('menu-toggle').setAttribute?.('aria-expanded','false');
 $('menu-toggle').setAttribute?.('aria-label','Open navigation menu');
 document.body?.classList?.remove?.('menu-open');
}
$('menu-toggle').onclick=()=>$('admin-sidebar').classList.contains('open')?closeAdminMenu():openAdminMenu();
$('menu-overlay').onclick=closeAdminMenu;
document.querySelectorAll('[data-admin-page]').forEach(button=>{
 button.onclick=()=>{
  const pageName=button.dataset.adminPage;
  document.querySelectorAll('[data-admin-page]').forEach(item=>item.classList.toggle('on',item.dataset.adminPage===pageName));
  closeAdminMenu();
  if(['dashboard','requests','stations','settings','profile'].includes(pageName)){
   if(!isAdminUser()){report(Error('Admin access is required.'));return}
   navigate('host');
   showAdminPage(pageName);
   if(pageName==='requests')setAdminRequestFilter(button.dataset.requestFilter||'all');
  }
  else if(pageName==='technicians')modal('Technicians','<p><strong>Technician Details</strong></p><div class="technician-table"><p><b>TECH-001</b><span>Rahul Varma</span></p><p><b>TECH-002</b><span>Kiran Kumar</span></p><p><b>TECH-003</b><span>Arjun Mehta</span></p><p><b>TECH-004</b><span>Sriram</span></p><p><b>TECH-005</b><span>Hasith</span></p></div>');
 };
});
document.querySelectorAll('[data-setting-action]').forEach(button=>{
 button.onclick=()=>openAdminSetting(button.dataset.settingAction);
});
document.querySelectorAll('#admin-request-filters [data-request-filter]').forEach(button=>{
 button.onclick=()=>setAdminRequestFilter(button.dataset.requestFilter);
});
function setAdminRequestFilter(filter){
 if(!['all','pending','active'].includes(filter))return;
 adminRequestFilter=filter;
 syncAdminRequestFilters();
 panels();
}
function syncAdminRequestFilters(){
 document.querySelectorAll('#admin-request-filters [data-request-filter]').forEach(button=>button.classList.toggle('on',button.dataset.requestFilter===adminRequestFilter));
 $('request-page-title').textContent=adminRequestFilter==='pending'?'Pending requests':adminRequestFilter==='active'?'Active sessions':'Customer Service Requests';
}
function showAdminPage(pageName,options={}){
 const sections={
  dashboard:'admin-dashboard-section',
  requests:'service-requests-section',
  stations:'admin-stations-section',
  settings:'admin-settings-section',
  profile:'admin-profile-section'
 };
 if(!sections[pageName])return;
 if(options.remember!==false&&currentAdminPage!==pageName)adminPageHistory.push(currentAdminPage);
 currentAdminPage=pageName;
 for(const [name,id] of Object.entries(sections))$(id).hidden=name!==pageName;
 document.querySelectorAll('[data-admin-page]').forEach(item=>item.classList.toggle('on',item.dataset.adminPage===pageName));
 if(pageName==='stations'){showAdminStationList();renderAdminStations()}
 if(pageName==='profile'){
  renderAdminProfile();
  loadAdminAccounts().catch(report);
 }
 $('admin-back-button').hidden=pageName==='dashboard';
}
document.querySelectorAll('[data-customer-page]').forEach(button=>{
 button.onclick=()=>{
  const pageName=button.dataset.customerPage;
  document.querySelectorAll('[data-customer-page]').forEach(item=>item.classList.toggle('on',item===button||item.dataset.customerPage===pageName));
  closeAdminMenu();
  if(pageName==='dashboard')navigate('customer');
  else if(pageName==='stations')navigate('explore');
  else if(pageName==='requests')navigate('trips');
  else if(pageName==='previous')navigate('previous');
  else if(pageName==='about')openAbout();
  else if(pageName==='support')openSupport();
  else if(pageName==='settings')openSettings();
 };
});
function logoutAdmin(){
 closeAdminMenu();
 if(demoMode){window.location.reload();return}
 window.localStorage.removeItem(sessionKey);sessionToken=null;
 apiRequest('/api/auth/logout',{method:'POST'}).catch(report).finally(()=>window.location.reload());
}
function goBackAdminPage(){
 if(selectedAdminStationId){showAdminStationList();return}
 const previousPage=adminPageHistory.pop();
 if(previousPage){showAdminPage(previousPage,{remember:false});return}
 if(currentAdminPage==='dashboard'){logoutAdmin();return}
 showAdminPage('dashboard',{remember:false});
}
function showAdminStationList(){
 selectedAdminStationId=null;
 $('admin-station-list').hidden=false;
 $('admin-station-detail').hidden=true;
 $('admin-back-button').hidden=false;
}
$('admin-back-button').onclick=goBackAdminPage;
$('admin-station-detail-back').onclick=showAdminStationList;
$('admin-logout').onclick=logoutAdmin;
function navigate(p,fromHistory=false){
 if(!user){account();return}
 if(p==='host'&&!isHostUser())p='customer';
 if(p==='customer'&&isHostUser())p='host';
 if(p==='customer')pageHistory=[];
 else if(!fromHistory&&p!==page&&page)pageHistory.push(page);
 page=p;
 document.body?.classList?.toggle?.('settings-view',p==='settings');
 document.body?.classList?.toggle?.('customer-search-view',p==='customer');
 const customerWorkspace=p==='customer'||p==='explore';
 $('customer').hidden=!customerWorkspace;
 $('explore').hidden=!customerWorkspace;
 $('host').hidden=p!=='host';
 $('trips').hidden=p!=='trips';
 $('previous').hidden=p!=='previous';
 $('profile-page').hidden=p!=='profile';
 $('about-page').hidden=p!=='about';
 $('support-page').hidden=p!=='support';
 $('station-detail-page').hidden=p!=='station-details';
 $('settings-page').hidden=p!=='settings';
 document.querySelectorAll('.role-nav button').forEach(b=>b.classList.toggle('on',b.dataset.page===p));
 const bottomPage=p==='customer'||p==='explore'?'explore':p==='trips'?'trips':p==='previous'?'previous':'';
 document.querySelectorAll('[data-bottom-page]').forEach(button=>button.classList.toggle('on',button.dataset.bottomPage===bottomPage));
 document.querySelectorAll('[data-customer-page]').forEach(item=>{
  const target=item.dataset.customerPage;
  item.classList.toggle('on',target===(p==='customer'?'dashboard':p==='explore'?'stations':p==='trips'?'requests':p));
 });
 if(customerWorkspace){
  setupMap();map?.invalidateSize();
  nearby();
  if(locationWatchId===null)startLocationTracking();
  if(!hasLocationFix)fitAllStations();
 }
 if(p==='settings')renderSettings();
 window.scrollTo(0,0);
}
function goBack(){
 navigate(pageHistory.pop()||'customer',true);
}
document.querySelectorAll('[data-page-back]').forEach(button=>button.onclick=goBack);
document.querySelectorAll('.role-nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.page));
document.querySelectorAll('[data-bottom-page]').forEach(button=>button.onclick=()=>{
 const target=button.dataset.bottomPage;
 if(target==='wallet')openWallet();
 else if(['explore','trips','previous'].includes(target))navigate(target);
});
document.querySelectorAll('[data-booking-filter]').forEach(button=>{
 button.onclick=()=>setBookingFilter(button.dataset.bookingFilter);
});
function setBookingFilter(filter){
 if(!['all','upcoming','active','completed','cancelled','pending'].includes(filter))return;
 bookingFilter=filter;
 document.querySelectorAll('[data-booking-filter]').forEach(button=>button.classList.toggle('on',button.dataset.bookingFilter===filter));
 panels();
}
function bookingsForFilter(items,filter=bookingFilter){
 return items.filter(item=>{
  const state=requestState(item);
  if(filter==='upcoming')return ['pending','accepted'].includes(state);
  if(filter==='active')return state==='active';
  if(filter==='completed')return state==='completed';
  if(filter==='cancelled')return ['cancelled','declined'].includes(state);
  if(filter==='pending')return state==='pending';
  return true;
 });
}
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
function statusClass(status){
 switch(String(status||'').toLowerCase()){
  case 'available':case 'bookable':case 'your charger':case 'completed':case 'verified':return 'status-available';
  case 'pending':case 'active':case 'in use':case 'invited':return 'status-in-use';
  case 'paused':case 'out of order':case 'declined':case 'cancelled':return 'status-out-of-order';
  case 'reserved':case 'accepted':return 'status-reserved';
  case 'directory only':return 'status-directory';
  default:return '';
 }
}
function chargerTypeClass(connector){return /ultra[- ]?fast|dc\s+fast/i.test(String(connector||''))?'status-ultra-fast':''}
function normalizeChargerSearch(value){return String(value||'').toLowerCase().replace(/(\d)\s+kw\b/g,'$1kw').trim()}
function matchesChargerSearch(charger,term,chargerType){
 const text=normalizeChargerSearch([charger.name,charger.address,charger.connector,chargerPowerLabel(charger)].join(' '));
 const connector=normalizeChargerSearch(charger.connector);
 const compactConnector=connector.replace(/\s/g,'');
 const typeMatches=!chargerType||(chargerType==='dc'?connector.includes('dc')||connector.includes('fast'):chargerType==='ac'?connector.includes('ac')||compactConnector.includes('type2'):compactConnector.includes(chargerType));
 return text.includes(term)&&typeMatches;
}
function localChargerSearchResults(query){
 const term=normalizeChargerSearch(query);
 const seen=new Set();
 return [...hosts,...directory].filter(charger=>{
  const key=String(charger.stationGroupId||charger.id||`${charger.name}|${charger.lat}|${charger.lon}`);
  if(seen.has(key)||!Number.isFinite(charger.lat)||!Number.isFinite(charger.lon)||!matchesChargerSearch(charger,term,''))return false;
  seen.add(key);
  return true;
 }).map(charger=>({
  kind:'charger',
  title:charger.name||'Charging station',
  detail:[charger.address,charger.connector].filter(Boolean).join(' · ')||'Charger details unavailable',
  lat:charger.lat,
  lon:charger.lon,
  charger
 }));
}
function geocodedSearchResults(data){
 return (Array.isArray(data?.features)?data.features:[]).flatMap(feature=>{
  const properties=feature.properties||{},coordinates=feature.geometry?.coordinates||[];
  const lon=Number(coordinates[0]),lat=Number(coordinates[1]);
  if(!Number.isFinite(lat)||!Number.isFinite(lon))return [];
  const title=String(properties.name||properties.city||properties.locality||properties.district||properties.state||properties.country||'Location');
  const address=[properties.street,properties.housenumber,properties.city,properties.district,properties.state,properties.country]
   .filter(value=>value&&value!==title).filter((value,index,values)=>values.indexOf(value)===index).join(', ');
  const isCharger=properties.osm_key==='amenity'&&properties.osm_value==='charging_station';
  const charger=isCharger?{
   name:title,address,connector:'Connector unknown',info:'Public directory listing.',lat,lon
  }:null;
  return [{kind:isCharger?'charger':'place',title,detail:address||(isCharger?'Charging station':'Area'),lat,lon,charger}];
 });
}
function renderSearchResults(items,message=''){
 const target=$('customer-search-results');
 target.replaceChildren();
 searchResults=items;
 if(message){
  const status=document.createElement('p');
  status.className='customer-search-status';
  status.setAttribute('role','status');
  status.textContent=message;
  target.append(status);
 }
 for(const item of items){
  const option=document.createElement('button');
  option.type='button';
  option.className='customer-search-result';
  const title=document.createElement('strong');
  title.textContent=item.title;
  const detail=document.createElement('small');
  detail.textContent=`${item.kind==='charger'?'Charging station':'Area'}${item.detail?` · ${item.detail}`:''}`;
  option.append(title,detail);
  option.onclick=()=>selectSearchResult(item);
  target.append(option);
 }
 target.hidden=!items.length&&!message;
 $('filter').setAttribute('aria-expanded',String(!target.hidden));
}
function clearSearchSuggestions(){
 clearTimeout(searchSuggestionTimer);
 searchSuggestionTimer=null;
 searchSuggestionRequest?.abort();
 searchSuggestionRequest=null;
 renderSearchResults([]);
}
async function fetchPlaceSuggestions(query,chargerMatches=localChargerSearchResults(query)){
 const request=new AbortController();
 searchSuggestionRequest=request;
 const params=new URLSearchParams({q:query,limit:'5',lat:String(centre[0]),lon:String(centre[1])});
 try{
  const response=await fetch(`https://photon.komoot.io/api/?${params}`,{signal:request.signal});
  if(!response.ok)throw Error(`Place search failed (${response.status}).`);
  const data=await response.json();
  if(request!==searchSuggestionRequest)return;
  const seenPlaces=new Set();
  const places=geocodedSearchResults(data).filter(item=>{
   const key=normalizeChargerSearch(item.title);
   if(item.kind==='place'&&seenPlaces.has(key))return false;
   if(item.kind==='place')seenPlaces.add(key);
   return true;
  });
  const namedChargers=chargerMatches.filter(item=>normalizeChargerSearch(item.title).includes(normalizeChargerSearch(query)));
  const otherChargers=chargerMatches.filter(item=>!namedChargers.includes(item));
  const items=[...namedChargers,...places,...otherChargers].slice(0,8);
  renderSearchResults(items,items.length?'':'No matching charging stations or areas found.');
 }catch(error){
  if(request.signal.aborted)return;
  const reason=error instanceof Error?error.message:String(error);
  renderSearchResults(chargerMatches,chargerMatches.length?`Area search unavailable; showing matching chargers. ${reason}`:`Area search failed: ${reason}`);
 }
}
function updateSearchSuggestions(){
 clearTimeout(searchSuggestionTimer);
 searchSuggestionRequest?.abort();
 searchSuggestionRequest=null;
 const query=$('filter').value.trim();
 if(query.length<2){clearSearchSuggestions();return}
 const chargerMatches=localChargerSearchResults(query);
 renderSearchResults(chargerMatches,'Searching places…');
 searchSuggestionTimer=setTimeout(()=>fetchPlaceSuggestions(query,chargerMatches),500);
}
function selectSearchResult(result){
 clearSearchSuggestions();
 manualSearchCentre=true;
 if(result.kind==='place'){
  $('filter').value='';
  moveSearchCentre(result.lat,result.lon,result.title,true,true);
  if(map)map.setView([result.lat,result.lon],13);
  return;
 }
 $('filter').value=result.charger.name;
 if(!result.charger.id&&!directory.some(charger=>charger.name===result.charger.name&&charger.lat===result.lat&&charger.lon===result.lon))
  directory=[...directory,result.charger];
 moveSearchCentre(result.lat,result.lon,result.title,false,false);
 if(map)map.setView([result.lat,result.lon],16);
}
function chargerPowerLabel(charger){
 const explicit=Number(charger.powerKw??charger.powerKW??charger.power_kw);
 if(Number.isFinite(explicit)&&explicit>0)return `${explicit} kW`;
 const match=String(charger.connector||'').match(/\d+(?:\.\d+)?\s*kW/i);
 return match?`${match[0].match(/\d+(?:\.\d+)?/)[0]} kW`:'Power not specified';
}
function chargerTypeSummary(charger){
 const connector=String(charger.connector||'Charger details unavailable');
 const power=chargerPowerLabel(charger);
 return power==='Power not specified'||/\d+(?:\.\d+)?\s*kW/i.test(connector)?connector:`${connector} · ${power}`;
}
function stationStatusClass(c){return statusClass(stationStatus(c))}
function showStations(){
 markers?.clearLayers();
 const term=normalizeChargerSearch($('filter').value);
 const radius=+$('radius').value;
 const chargerType=$('charger-type').value;
 const markerColors={'status-available':'#22C55E','status-in-use':'#F59E0B','status-out-of-order':'#EF4444','status-reserved':'#3B82F6','status-directory':'#38BDF8'};
 const visibleChargers=[...hosts,...directory].filter(charger=>km(charger)<=radius&&matchesChargerSearch(charger,term,chargerType));
 for(const c of visibleChargers){
  const markerClass=stationStatusClass(c);
  const markerBorder=chargerTypeClass(c.connector)?'#885CF6':'#FFFFFF';
  if(markers)L.circleMarker([c.lat,c.lon],{radius:9,color:markerBorder,weight:2,fillColor:markerColors[markerClass]||'#38BDF8',fillOpacity:1,bubblingMouseEvents:false}).addTo(markers).bindTooltip(esc(c.name)).on('click',()=>details(c));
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
 if($('settings-gps-status'))$('settings-gps-status').textContent='Enabled';
 $('position').textContent=`Your location · ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)} · ±${Math.round(coords.accuracy)} m`;
 if(map){
  locationMarker?.remove();
  locationMarker=L.circleMarker(currentLocation,{radius:9,color:'white',weight:3,fillColor:'#2563EB',fillOpacity:1,interactive:false}).addTo(map).bindTooltip('Your location');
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
 directory=[];showStations();if(!demoMode)$('notice').textContent='Looking up charging stations…';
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
   if(!demoMode)$('notice').textContent='Trying another public station server…';
  }
  if(req!==controller)return;
  if(!data)throw Error();
  directory=decode(data.elements);
  if(!demoMode)$('notice').textContent=directory.length?'Charging stations updated. Availability is unverified.':'No public charging stations found nearby. Try another location.';
 }catch{if(req===controller)$('notice').textContent='Public charger lookup unavailable. Select Search this area to retry.'}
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
  const imageryUrl='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  const imageryAttribution='Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community';
  const standardLayer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'});
  const satelliteLayer=L.tileLayer(imageryUrl,{maxZoom:19,attribution:imageryAttribution});
  const hybridLayer=L.layerGroup([
   L.tileLayer(imageryUrl,{maxZoom:19,attribution:imageryAttribution}),
   L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Labels © Esri'})
  ]);
  const darkLayer=L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',{maxZoom:20,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors © <a href="https://carto.com/attributions">CARTO</a>'});
  const minimalLayer=L.tileLayer('https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png',{maxZoom:20,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors © <a href="https://carto.com/attributions">CARTO</a>'});
  const terrainLayer=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Topographic map © Esri, TomTom, Garmin, FAO, NOAA, USGS, and OpenStreetMap contributors'});
  standardLayer.addTo(map);
  L.control.layers({
   'Standard':standardLayer,
   'Satellite':satelliteLayer,
   'Hybrid':hybridLayer,
   'Dark':darkLayer,
   'Minimal':minimalLayer,
   'Terrain':terrainLayer
  },null,{collapsed:true}).addTo(map);
  markers=L.layerGroup().addTo(map);
  map.on('dragstart',()=>{manualSearchCentre=true});
  map.on('click',e=>{manualSearchCentre=true;moveSearchCentre(e.latlng.lat,e.latlng.wrap().lng,'Selected point')});
 }else $('map').textContent='Map failed to load. Check your internet connection. City and GPS searches still work when online.';
 for(const name of Object.keys(cities))$('city').add(new Option(name,name));
 $('city').onchange=e=>{if(e.target.value){manualSearchCentre=true;moveSearchCentre(...cities[e.target.value],e.target.value)}e.target.value=''};
 $('radius').onchange=()=>moveSearchCentre(...centre,'Current search area');
 $('search').onclick=()=>{manualSearchCentre=true;const p=map?.getCenter().wrap();moveSearchCentre(...(p?[p.lat,p.lng]:centre),'Selected on map')};
 $('gps').onclick=()=>locationWatchId!==null?stopLocationTracking():startLocationTracking();
 $('filter').oninput=()=>{showStations();updateSearchSuggestions()};
 $('filter').onkeydown=e=>{
  if(e.key==='Escape'){clearSearchSuggestions();return}
  if(e.key!=='Enter')return;
  e.preventDefault();
  clearTimeout(searchSuggestionTimer);
  searchSuggestionTimer=null;
  const query=$('filter').value.trim();
  if(query.length<2)return;
  searchSuggestionRequest?.abort();
  fetchPlaceSuggestions(query).then(()=>{if(searchResults.length)selectSearchResult(searchResults[0])});
 };
 $('charger-type').onchange=showStations;
 $('search-clear').onclick=()=>{
  $('filter').value='';
  clearSearchSuggestions();
  showStations();
 };
 $('customer-filter-toggle').onclick=()=>{
  const panel=$('customer-filters');
  panel.hidden=!panel.hidden;
  $('customer-filter-toggle').setAttribute('aria-expanded',String(!panel.hidden));
 };
 $('search-position').textContent='Search centre · Hyderabad default · 17.38500, 78.48670';
}
function details(c){
 const directions=currentLocation
  ?`<a class="link" target="_blank" rel="noopener" href="${esc(directionsUrl(currentLocation,c))}">Directions from your current location ↗</a><p>Google Maps opens with your latest GPS position as the start and this charger’s saved map pin as the destination.</p>`
  :'<p>Waiting for your current location. Allow location access, then reopen this charger to get directions.</p>';
 const vehicleOptions=vehicles.length?vehicles.map((v,i)=>`<option value="${i}">${esc(v.brand)} ${esc(v.model)} · ${esc(v.registration)}</option>`).join(''):'<option value="">No registered vehicle</option>';
 let bookingContent='';
 if(!c.id){
  bookingContent='<p>This is a public directory listing. Verify compatibility, access and operating hours before travelling.</p>';
 }else if(openForBooking(c)){
  bookingContent=`<form id="booking-form">
  <ol class="booking-stepper" aria-label="Booking progress"><li class="on" data-booking-step-indicator="1"><span>01</span>Charging setup</li><li data-booking-step-indicator="2"><span>02</span>Schedule</li></ol>
  <section id="booking-step-one" class="booking-step"><label>Select vehicle<select id="booking-vehicle">${vehicleOptions}</select></label>
  <label>Connector type<select id="booking-connector"><option>CCS2</option><option>Type 2</option><option>CHAdeMO</option></select></label>
  <label>Charging type<select id="booking-charge-type"><option>DC fast charging</option><option>AC charging</option></select></label>
  <label>Available capacity<input id="booking-capacity" value="${esc(chargerPowerLabel(c)==='Power not specified'?'50 kW':chargerPowerLabel(c))}" readonly></label>
  <p class="field-note">Vehicle and connector preferences are not stored with this booking yet.</p></section>
 <section id="booking-step-two" class="booking-step" hidden><label>Booking date<input id="booking-date" type="date" required></label>
 <label>Start time<input id="booking-time" type="time" step="60" required></label>
 <label>Duration<input id="duration" type="number" min="1" step="1" value="1" required></label>
 <label>Duration unit<select id="duration-unit"><option value="hours" selected>Hours</option><option value="minutes">Minutes</option></select></label>
 <div class="booking-cost-note"><b>Estimated cost unavailable</b><p>This station has not provided pricing. Payment processing is not available in this app.</p></div>
 </section>
 <div class="booking-navigation"><button id="booking-back" type="button" hidden>Back</button><button id="booking-next" class="primary" type="button">Continue</button><button id="request" class="primary" type="button" hidden>Submit booking request</button></div></form>`;
 }
 $('station-detail-title').textContent=c.name;
 $('station-detail-content').innerHTML=`<article class="station-detail-card"><span class="pill">${esc(stationStatus(c))}</span><p>${esc(c.address||'Address unavailable')}<br>${c.lat.toFixed(5)}, ${c.lon.toFixed(5)} · ${km(c).toFixed(1)} km away</p><b>${esc(chargerTypeSummary(c))}</b><p>${esc(c.info||'Operating hours: 24/7 · Availability updates when connected')}</p>${directions}${bookingContent}</article>`;
 $('station-detail-back').onclick=goBack;
 navigate('station-details');
 const dateInput=$('booking-date');
 if(dateInput){dateInput.min=new Date().toISOString().slice(0,10);dateInput.value=dateInput.min}
 const bookingStepOne=$('booking-step-one');
 const bookingStepTwo=$('booking-step-two');
 $('booking-next')?.addEventListener('click',()=>{
  bookingStepOne.hidden=true;bookingStepTwo.hidden=false;
  $('booking-back').hidden=false;$('booking-next').hidden=true;$('request').hidden=false;
  document.querySelectorAll('[data-booking-step-indicator]').forEach(item=>item.classList.toggle('on',item.dataset.bookingStepIndicator==='2'));
  $('booking-date').focus();
 });
 $('booking-back')?.addEventListener('click',()=>{
  bookingStepTwo.hidden=true;bookingStepOne.hidden=false;
  $('booking-back').hidden=true;$('booking-next').hidden=false;$('request').hidden=true;
  document.querySelectorAll('[data-booking-step-indicator]').forEach(item=>item.classList.toggle('on',item.dataset.bookingStepIndicator==='1'));
  $('booking-vehicle').focus();
 });

 const durationInput=$('duration');
 const durationUnit=$('duration-unit');
 if($('request'))$('request').onclick=run(async()=>{
  const selectedDate=$('booking-date').value;
  const selectedTime=$('booking-time').value;
  const scheduledStartTime=new Date(`${selectedDate}T${selectedTime}`);
  if(!Number.isFinite(scheduledStartTime.getTime())||scheduledStartTime.getTime()<Date.now())throw Error('Choose a future requested date and time.');
  const requestedSlot=scheduledStartTime.toISOString();
  const minutes=bookingDurationMinutes(durationInput.value,durationUnit.value);
  if(minutes===null)throw Error('Enter a positive whole-number duration in minutes or hours.');
  if(demoMode){
   const id='demo-request-'+Date.now();
   const request={id,station:c.id,host:c.owner,driver:user.uid,customerName:user.displayName||'Demo Customer',customerEmail:user.email,minutes,scheduledStartTime:requestedSlot,state:'pending',created:new Date().toISOString()};
   requests=[request,...requests];
   received=[request,...received];
   navigate('trips');
   panels();
   return;
  }
  if(!user)return account();
  $('request').disabled=true;
  try{
   await apiRequest('/api/bookings',{method:'POST',body:JSON.stringify({station:c.id,minutes,scheduledStartTime:requestedSlot})});
   navigate('trips');
  }finally{if($('request'))$('request').disabled=false}
 });
}
function bookingDurationMinutes(amountValue,unit){
 const amount=Number(amountValue);
 const multiplier=unit==='hours'?60:unit==='minutes'?1:0;
 const minutes=amount*multiplier;
 return multiplier>0&&Number.isSafeInteger(amount)&&amount>0&&Number.isSafeInteger(minutes)?minutes:null;
}
function formatBookingDuration(value){
 const minutes=Number(value);
 if(!Number.isSafeInteger(minutes)||minutes<1)return 'Duration unavailable';
 const hours=Math.floor(minutes/60),remaining=minutes%60;
 return [hours?`${hours} ${hours===1?'hour':'hours'}`:'',remaining?`${remaining} min`:''].filter(Boolean).join(' ');
}
async function requestOtp(){
 const email=$('email-address').value.trim().toLowerCase();
 const name=$('full-name').value.trim();
 if(!$('email-address').validity.valid)throw Error('Enter a valid email address.');
 $('auth-error').textContent='';$('auth-status').textContent='Sending verification code…';
 await apiRequest('/api/auth/request-otp',{method:'POST',body:JSON.stringify({email,name})});
 otpRequested=true;
 $('otp-label').hidden=false;
 $('otp-code').required=true;
 $('send-link').textContent='Verify code';
 $('auth-status').textContent=`Enter the six-digit code sent to ${email}.`;
}
async function verifyOtp(){
 const email=$('email-address').value.trim().toLowerCase();
 const code=$('otp-code').value.trim();
 const result=await apiRequest('/api/auth/verify-otp',{method:'POST',body:JSON.stringify({email,code})});
 sessionToken=result.token;
 window.localStorage.setItem(sessionKey,sessionToken);
 user=result.user;
 await openAuthenticatedApp();
}
function startLocalDashboardPreview(){
 const email=$('email-address').value.trim().toLowerCase();
 if(!$('email-address').validity.valid)throw Error('Enter a valid email address.');
 demoMode=true;
 controller?.abort();directory=[];
 user={uid:'local-demo',email,emailVerified:false,displayName:$('full-name').value.trim()||email};
 hosts=[{
  id:'demo-station-1',owner:'demo-host',stationGroupId:'demo-site-1',name:'Civic Center Charging Hub',
  chargerId:'SC-CH-001',address:'Hyderabad',location:'Hyderabad',connector:'DC Fast Charger 60 kW CCS 2',
  lat:17.4070,lon:78.4747,enabled:true,lock:''
 },{
  id:'demo-station-2',owner:'demo-host',stationGroupId:'demo-site-1',name:'Civic Center Charging Hub',
  chargerId:'SC-CH-002',address:'Hyderabad',location:'Hyderabad',connector:'AC Type 2 Charger 22 kW CCS 2',
  lat:17.4070,lon:78.4747,enabled:true,lock:'demo-session-1'
 },{
  id:'demo-station-3',owner:'demo-host',stationGroupId:'demo-site-1',name:'Civic Center Charging Hub',
  chargerId:'SC-CH-003',address:'Hyderabad',location:'Hyderabad',connector:'DC Fast Charger 120 kW CCS 2',
  lat:17.4070,lon:78.4747,enabled:true,lock:''
 },{
  id:'demo-station-4',owner:'demo-host',stationGroupId:'demo-site-1',name:'Civic Center Charging Hub',
  chargerId:'SC-CH-004',address:'Hyderabad',location:'Hyderabad',connector:'AC Type 2 Charger 22 kW CCS 2',
  lat:17.4070,lon:78.4747,enabled:true,lock:''
 },{
  id:'demo-station-5',owner:'demo-host',stationGroupId:'demo-site-1',name:'Civic Center Charging Hub',
  chargerId:'SC-CH-005',address:'Hyderabad',location:'Hyderabad',connector:'DC Fast Charger 60 kW CCS 2',
  lat:17.4070,lon:78.4747,enabled:true,lock:''
 }];
 const now=new Date();
 const sessionStartedAt=new Date(now.getTime()-20*60000).toISOString();
 requests=[
  {id:'demo-request-1',station:'demo-station-1',host:'demo-host',driver:'local-demo',customerName:'Demo Customer',customerEmail:'demo-customer@example.invalid',minutes:60,scheduledStartTime:new Date(now.getTime()+60*60000).toISOString(),state:'pending',created:now.toISOString()},
  {id:'demo-session-1',station:'demo-station-2',host:'demo-host',driver:'local-demo',customerName:'Demo Customer',customerEmail:'demo-customer@example.invalid',minutes:30,state:'active',startedAt:sessionStartedAt,created:sessionStartedAt,updated:sessionStartedAt}
 ];
 received=[...requests];
 $('auth-screen').hidden=true;
 document.querySelector('header').hidden=false;
 document.querySelector('main').hidden=false;
 setProfileButton();
 $('notice').textContent='';
 showRoleDashboard(user);
 panels();showStations();
}
function setupAuthForms(){
 if(previewMode){
  $('auth-description').hidden=true;
  $('send-link').textContent='Continue to dashboard';
 }
 if(!previewMode&&apiConfigurationError){
  $('auth-config-warning').textContent=apiConfigurationError;
  $('auth-config-warning').hidden=false;
 }else if(!previewMode&&!window.isSecureContext){
  $('auth-config-warning').textContent='Sign-in requires HTTPS.';
  $('auth-config-warning').hidden=false;
 }
 const updateContinueState=()=>{
  $('send-link').disabled=!$('email-address').validity.valid||(!previewMode&&(!window.isSecureContext||Boolean(apiConfigurationError)));
  $('auth-error').textContent='';
  updateWelcomeHeading();
 };
 $('full-name').oninput=$('full-name').onchange=updateContinueState;
 $('email-address').oninput=$('email-address').onchange=updateContinueState;
 $('email-login').onsubmit=run(async e=>{
  const button=$('send-link');
  button.disabled=true;
  try{
   if(previewMode)startLocalDashboardPreview();
   else if(apiConfigurationError)throw Error(apiConfigurationError);
   else if(!window.isSecureContext)throw Error('Sign-in requires HTTPS.');
   else if(otpRequested)await verifyOtp();
   else await requestOtp();
  }
  finally{button.disabled=false}
 });
 updateContinueState();
}
function updateWelcomeHeading(){
 const input=$('email-address');
 $('auth-title').textContent=input.validity.valid
  ?isHostEmail(input.value)?'Welcome to admin dashboard':'Welcome to customer dashboard'
  :'Welcome';
}
function account(){
 if(!user){$('auth-screen').hidden=false;return}
 if(isAdminUser()){
  navigate('host');
  showAdminPage('profile');
  return;
 }
 if(!isHostUser()){openProfile();return}
 if(demoMode){
  modal('Profile',`<p><strong>${esc(user.displayName||user.email)}</strong></p><p>${esc(user.email)}</p><button id="logout">Logout</button>`);
  $('logout').onclick=()=>location.reload();
  return;
 }
 modal('Your account',`<p>${esc(user.displayName||user.email||user.phoneNumber||'Signed in')}</p><button id="logout">Sign out</button>`);
 $('logout').onclick=()=>{
  window.localStorage.removeItem(sessionKey);sessionToken=null;
  apiRequest('/api/auth/logout',{method:'POST'}).catch(report).finally(()=>location.reload());
 };
}
$('account').onclick=account;
$('sidebar-profile-button').onclick=account;
function openProfile(){
 if(!user){account();return}
 if(dialog.open)dialog.close();
 const vehicleRows=vehicles.length?vehicles.map((v,i)=>`<div class="vehicle-row"><div><b>${esc(v.brand)} ${esc(v.model)}</b><br><small>${esc(v.registration)} · ${esc(v.battery||'Battery not set')} · ${esc(v.connector||'Connector not set')}</small></div><button type="button" data-remove-vehicle="${i}" aria-label="Remove vehicle">Remove</button></div>`).join(''):'<p>No EVs added yet.</p>';
 const imageUrl=user.profileImageURL&&!demoMode?`${apiBase}${user.profileImageURL}`:'';
 const initial=(user.displayName||user.email||'?').trim().charAt(0).toUpperCase()||'?';
 const verificationStatus=demoMode?'Local demo · not verified':'Email verified';
 $('profile-content').innerHTML=`<div class="profile-grid">
 <article><h3>Personal information</h3><div class="profile-avatar-wrap"><img id="profile-photo-preview" class="profile-avatar" src="${esc(imageUrl)}" alt="Profile photo" ${imageUrl?'':'hidden'}><span id="profile-photo-initials" class="profile-avatar profile-avatar-initials" ${imageUrl?'hidden':''}>${esc(initial)}</span></div><label>Profile photo<input id="profile-photo" type="file" accept="image/jpeg,image/png" ${demoMode?'disabled':''}></label><p class="field-note">${demoMode?'Profile photo updates require the live server.':'JPEG or PNG, under 1 MB.'}</p><label>Full name<input id="profile-name" value="${esc(user.displayName||'')}" autocomplete="name"></label></article>
 <article><h3>Contact details</h3><label>Email<input value="${esc(user.email||'')}" readonly></label><label>Mobile number<input id="profile-mobile" type="tel" value="${esc(savedSettings.phone||user.phoneNumber||'')}" placeholder="Mobile number" autocomplete="tel"></label><p><span class="pill">${esc(verificationStatus)}</span></p></article>
 <article><h3>My vehicles</h3><p class="field-note">Vehicle details are saved on this device and are not synced to your account.</p>${vehicleRows}<label>Brand<input id="vehicle-brand" placeholder="Tata"></label><label>Model<input id="vehicle-model" placeholder="Nexon EV"></label><label>Registration number<input id="vehicle-registration" placeholder="TS 00 AB 1234"></label><label>Battery capacity<input id="vehicle-battery" placeholder="40 kWh"></label><label>Connector type<select id="vehicle-connector"><option>CCS2</option><option>Type 2</option><option>CHAdeMO</option></select></label><button id="add-vehicle" class="primary" type="button">Add vehicle</button></article>
 <article><h3>Saved addresses</h3><p>Saved addresses are not available in this build.</p><h3>Account security</h3><p>Sign-in uses email verification.</p><button type="button" id="profile-security">Security settings</button></article></div><button id="profile-save" class="primary" type="button">Save profile</button>`;
 navigate('profile');
 $('profile-back').onclick=goBack;
 $('profile-photo').onchange=run(async()=>{
  const file=$('profile-photo').files[0];
  if(!file)return;
  if(demoMode)throw Error('Profile photo updates require the live server.');
  if(!['image/jpeg','image/png'].includes(file.type)||file.size>1_000_000)
   throw Error('Choose a JPEG or PNG image under 1 MB.');
  const dataUrl=await fileAsDataUrl(file);
  const image=await apiRequest('/api/users/me/avatar',{method:'POST',body:JSON.stringify({
   contentType:file.type,data:dataUrl.split(',')[1]
  })});
  user=image.user;
  $('profile-photo-preview').src=`${apiBase}${user.profileImageURL}`;
  $('profile-photo-preview').hidden=false;
  $('profile-photo-initials').hidden=true;
  setProfileButton();
  $('notice').textContent='Profile photo saved.';
 });
 $('profile-save').onclick=run(async()=>{
  const name=$('profile-name').value.trim();
  const phone=$('profile-mobile').value.trim();
  if(!name)throw Error('Enter your name.');
  if(!demoMode){
   const profile={name};
   if(phone)profile.phoneNumber=phone;
   const updated=await apiRequest('/api/users/me',{method:'PATCH',body:JSON.stringify(profile)});
   user=updated.user;
  }else user.displayName=name;
  savedSettings.phone=phone;
  window.localStorage.setItem(settingsStorageKey,JSON.stringify(savedSettings));
  setProfileButton();
  $('notice').textContent=demoMode?'Profile saved on this device.':'Profile saved.';
 });
 $('add-vehicle').onclick=()=>{
  const brand=$('vehicle-brand').value.trim(),model=$('vehicle-model').value.trim(),registration=$('vehicle-registration').value.trim();
  if(!brand||!model||!registration)return report(Error('Enter the brand, model and registration number.'));
  vehicles.push({brand,model,registration,battery:$('vehicle-battery').value.trim(),connector:$('vehicle-connector').value});
  window.localStorage.setItem(vehicleStorageKey,JSON.stringify(vehicles));openProfile();
 };
 document.querySelectorAll('[data-remove-vehicle]').forEach(button=>button.onclick=()=>{vehicles.splice(+button.dataset.removeVehicle,1);window.localStorage.setItem(vehicleStorageKey,JSON.stringify(vehicles));openProfile()});
 $('profile-security').onclick=openSettings;
}
function openSettings(){
 if(dialog.open)dialog.close();
 navigate('settings');
}
function renderSettings(){
 if(savedSettings.theme)$('settings-theme').value=savedSettings.theme;
 $('settings-gps-status').textContent=hasLocationFix?'Enabled':'Not enabled';
 $('settings-back').onclick=goBack;
 $('settings-location').onclick=()=>startLocationTracking();
 $('settings-delete-account').onclick=run(async()=>{
  if(demoMode)throw Error('Account deletion is unavailable in the local preview.');
  if(!window.confirm('Permanently delete your account, chargers, bookings and credits? This cannot be undone.'))return;
  await apiRequest('/api/users/me',{method:'DELETE'});
  window.localStorage.removeItem(sessionKey);
  sessionToken=null;
  window.location.reload();
 });
 $('settings-logout').onclick=()=>$('admin-logout').click();
 $('settings-save').onclick=()=>{
  savedSettings={...savedSettings,theme:$('settings-theme').value};
  window.localStorage.setItem(settingsStorageKey,JSON.stringify(savedSettings));
  applySavedSettings();
  $('notice').textContent='Settings saved.';
 };
}
function applySavedSettings(){
 const prefersDark=window.matchMedia?.('(prefers-color-scheme: dark)').matches||false;
 const dark=savedSettings.theme==='dark'||(savedSettings.theme==='system'&&prefersDark);
 document.body?.classList?.toggle?.('dark-theme',dark);
 document.body?.classList?.toggle?.('light-theme',!dark);
 window.localStorage.setItem('scarfaceTheme',dark?'dark':'light');
}
function openSupport(){
 if(dialog.open)dialog.close();
 navigate('support');
}
function openAbout(){
 if(dialog.open)dialog.close();
 navigate('about');
}
function openWallet(){
 modal('Wallet',`<section class="wallet-unavailable" role="status"><span class="wallet-icon" aria-hidden="true">◉</span><h3>Wallet unavailable</h3><p>Payment processing, balance information, payment methods and transaction history are unavailable because a payment gateway is not connected.</p></section>`);
}
function addStation(){
 if(demoMode){report(Error('Local demo preview only. Sign in with a verification code to publish a charger.'));return}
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
  await apiRequest('/api/stations',{method:'POST',body:JSON.stringify(d)});dialog.close();navigate('host');
 });
}
if($('add'))$('add').onclick=addStation;
if($('register'))$('register').onclick=addStation;
function actions(state,hosting){
 if(state==='pending')return hosting?['accepted','cancelled']:['cancelled'];
 if(state==='accepted')return hosting?['cancelled']:['active','cancelled'];
 return state==='active'?['completed']:[];
}
async function change(b,next){
 if(demoMode){
  received=received.map(item=>item.id===b.id?{...item,state:next}:item);
  requests=requests.map(item=>item.id===b.id?{...item,state:next}:item);
  if(next==='accepted')hosts=hosts.map(site=>site.id===b.station?{...site,lock:b.id}:site);
  else if(['completed','cancelled'].includes(next))hosts=hosts.map(site=>site.lock===b.id?{...site,lock:''}:site);
  panels();showStations();
  return;
 }
 await apiRequest(`/api/bookings/${encodeURIComponent(b.id)}`,{method:'PATCH',body:JSON.stringify({state:next})});
 await refreshRemoteData();
}
function button(parent,label,fn){
 const btn=document.createElement('button');btn.textContent=label;
 btn.onclick=run(async()=>{btn.disabled=true;try{await fn()}finally{btn.disabled=false}});parent.append(btn);
}
function panels(){
 const visibleStations=isAdminUser()?hosts:hosts.filter(c=>c.owner===user?.uid||(demoMode&&isHostUser()&&c.owner==='demo-host'));
 const requestItems=received.filter(request=>adminRequestFilter==='all'||requestState(request)===adminRequestFilter);
 const previousBookings=requests.filter(item=>['declined','cancelled','completed'].includes(requestState(item)));
 for(const [id,items] of [['jobs',requests],['previous-list',previousBookings],['incoming',received],['mine',visibleStations]]){
  const target=$(id);if(!target)continue;
  const visibleItems=id==='incoming'?requestItems:id==='jobs'?bookingsForFilter(items):items;
  target.textContent=!user?'Sign in to continue.':!visibleItems.length?(id==='incoming'&&adminRequestFilter==='pending'?'No pending requests.':id==='incoming'&&adminRequestFilter==='active'?'No active sessions.':id==='jobs'&&items.length?'No bookings match this filter.':id==='previous-list'?'No previous bookings yet.':'Nothing here yet.'):'';
  for(const b of visibleItems){
   const card=document.createElement('article');target.append(card);
   if(id==='mine'){
    card.innerHTML=`<h3>${esc(b.name)}</h3><p>${esc(b.address)} · ${esc(b.connector)} · ${b.lock?'Reserved':b.enabled?'Open':'Paused'}</p>`;
    if(!b.lock)button(card,b.enabled?'Pause':'Reopen',()=>{
     if(demoMode)throw Error('Local demo preview only. Sign in with a verification code to change chargers.');
     return apiRequest(`/api/stations/${encodeURIComponent(b.id)}`,{method:'PATCH',body:JSON.stringify({enabled:!b.enabled})});
    });
   }else{
    const c=hosts.find(s=>String(s.id)===String(b.station||b.chargerId||'')||(b.chargerId&&String(s.chargerId||'')===String(b.chargerId)));
    if(id==='incoming'){
     card.className='admin-request-card';
     const slot=b.scheduledStartTime||b.requestedSlot||b.slot;
     const active=requestState(b)==='active';
     const timeLabel=slot?'Customer-selected slot':active?'Active since':'Submitted';
     const requestTime=displayDateTime(slot||(active?(b.startedAt||b.sessionStartedAt||b.activeAt||b.updated||b.created||b.requestedAt):(b.created||b.requestedAt)));
     const duration=b.minutes?formatBookingDuration(b.minutes):'Duration unavailable';
     const reference=requestReference(b.id);
     const customer=requestCustomerDetails(b);
     const chargerInfo=[c?.chargerId||b.chargerId||b.station,c?.connector||b.connector,c?.location||c?.address].filter(Boolean).join(' · ')||'Charger details unavailable';
     card.innerHTML=`<div class="admin-request-title"><h3>${esc(c?.name||'Charging request')}</h3><span class="pill ${statusClass(requestState(b))}">${esc(requestState(b)||'Unknown')}</span></div><p class="admin-request-charger"><strong>Charger:</strong> ${esc(chargerInfo)}</p><div class="admin-request-meta"><p><strong>Customer:</strong> ${esc(customer)}</p><p><strong>${timeLabel}:</strong> ${esc(requestTime)}</p><p><strong>Duration:</strong> ${esc(duration)}</p><p><strong>Reference:</strong> ${esc(reference)}</p></div><div class="row admin-request-actions"></div>`;
    }else if(id==='jobs'||id==='previous-list'){
     card.className='booking-card';
     const slot=b.scheduledStartTime||b.requestedSlot||b.slot;
     const chargerInfo=[c?.chargerId||b.chargerId||b.station,c?.connector||b.connector].filter(Boolean).join(' · ');
     card.innerHTML=`<div class="admin-request-title"><h3>${esc(c?.name||'Charging request')}</h3><span class="pill ${statusClass(requestState(b))}">${esc(requestState(b)||'Unknown')}</span></div><p class="booking-card-charger">${esc(chargerInfo||c?.address||'Charger details unavailable')}</p><div class="booking-card-meta"><p><strong>${slot?'Scheduled':'Submitted'}:</strong> ${esc(displayDateTime(slot||b.created||b.requestedAt))}</p><p><strong>Duration:</strong> ${b.minutes?esc(formatBookingDuration(b.minutes)):'Not specified'}</p><p><strong>Reference:</strong> ${esc(requestReference(b.id))}</p></div><div class="row booking-card-actions"></div>`;
     for(const next of id==='jobs'?actions(requestState(b),false):[]){
      const label={cancelled:'Cancel',active:'Start session',completed:'Complete session'}[next];
      if(label&&card.lastElementChild)button(card.lastElementChild,label,()=>change(b,next));
     }
    }
    if(id==='incoming')for(const next of actions(requestState(b),true)){
     const label={accepted:'Accept',cancelled:id==='incoming'&&b.state==='pending'?'Decline':'Cancel',active:'Start session',completed:'Complete session'}[next];
     if(card.lastElementChild)button(card.lastElementChild,label,()=>change(b,next));
    }
   }
  }
 }
 const n=received.filter(x=>requestState(x)==='pending').length;
 document.querySelector('[data-page="host"]').textContent=n?'Host ('+n+')':'Host';
 if($('pending-request-count'))$('pending-request-count').textContent=String(received.filter(x=>requestState(x)==='pending').length);
 if($('active-session-count'))$('active-session-count').textContent=String(received.filter(x=>requestState(x)==='active').length);
 if($('charger-count'))$('charger-count').textContent=String(visibleStations.length);
 if($('station-count'))$('station-count').textContent=String(groupDashboardStations(visibleStations).length);
 if($('total-charger-count'))$('total-charger-count').textContent=String(visibleStations.length);
 if($('request-count-badge'))$('request-count-badge').textContent=requestItems.length+(requestItems.length===1?' request':' requests');
 renderDashboardStations(visibleStations);
 const technicianDetails=$('technician-details');
 if(technicianDetails){
  const technicians=[['TECH-001','Rahul Varma'],['TECH-002','Kiran Kumar'],['TECH-003','Arjun Mehta'],['TECH-004','Sriram'],['TECH-005','Hasith'],['TECH-006','alekhya'],['TECH-007','alekhya'],['TECH-008','alekhya']];
  technicianDetails.replaceChildren();
  technicians.forEach(([id,name])=>{
   const row=document.createElement('div');row.className='detail-row';
   row.innerHTML=`<span>${esc(id)}</span><span>${esc(name)}</span>`;
   technicianDetails.append(row);
  });
 }
 renderAdminStations();
}
function renderAdminStations(){
 const target=$('admin-station-list');
 if(!target)return;
 target.replaceChildren();
 const availableStations=isAdminUser()?hosts:hosts.filter(station=>station.owner===user?.uid);
 if(selectedAdminStationId){
  const selected=availableStations.find(station=>station.id===selectedAdminStationId);
  if(selected){renderAdminStationDetails(selected);return}
  showAdminStationList();
 }
 const groups=groupDashboardStations(availableStations);
 if(!groups.length){
  target.textContent='No chargers registered yet.';
  return;
 }
 for(const group of groups){
  const section=document.createElement('section');section.className='admin-station-list-group';
  const heading=document.createElement('div');heading.className='admin-station-list-heading';
  const name=document.createElement('h2');name.textContent=group.name;
  const location=document.createElement('p');location.textContent=group.location;
  heading.append(name,location);
  const chargers=document.createElement('div');chargers.className='admin-station-charger-list';
  for(const station of group.chargers){
   const card=document.createElement('button');card.type='button';card.className='admin-station-card';
   const details=document.createElement('div');details.className='admin-station-details';
   const chargerName=document.createElement('strong');chargerName.textContent=station.chargerId||'Charger';
   const info=document.createElement('p');info.textContent=chargerTypeSummary(station);
   const state=document.createElement('span');
   state.textContent=station.lock?'Reserved':station.enabled?'Available':'Paused';
   state.className=`pill ${statusClass(state.textContent)}`;
   details.append(chargerName,info);card.append(details,state);
   card.onclick=()=>openAdminStationDetails(station);
   chargers.append(card);
  }
  section.append(heading,chargers);target.append(section);
 }
}
function stationRequestsFor(station){
 const stationKeys=new Set([station.id,station.chargerId,station.stationId].filter(Boolean).map(String));
 const stationRequests=received.filter(request=>[request.station,request.stationId,request.chargerId].some(key=>key!=null&&stationKeys.has(String(key))));
 const pending=stationRequests.filter(request=>requestState(request)==='pending');
 const active=stationRequests.filter(request=>requestState(request)==='active');
 return {
  pending,
  active,
  previous:stationRequests.filter(request=>!['pending','active'].includes(requestState(request)))
 };
}
function requestState(request){return String(request.state||request.status||'').toLowerCase()}
function groupDashboardStations(chargers){
 const groups=new Map();
 for(const [index,charger] of chargers.entries()){
  const name=String(charger.stationName||charger.siteName||charger.name||`Station ${index+1}`);
  const location=String(charger.location||charger.address||'Location unavailable');
  const key=String(charger.stationGroupId||charger.siteId||`${name}\u0000${location}`);
  let group=groups.get(key);
  if(!group){group={name,location,chargers:[]};groups.set(key,group)}
  group.chargers.push(charger);
 }
 return [...groups.values()];
}
function renderDashboardStations(chargers){
 const target=$('charger-details');
 if(!target)return;
 target.replaceChildren();
 const groups=groupDashboardStations(chargers).slice(0,5);
 if(!groups.length){target.textContent='No stations registered yet.';return}
 for(const group of groups){
  const stationCard=document.createElement('article');
  stationCard.className='dashboard-station-group';
  const heading=document.createElement('div');
  heading.className='dashboard-station-heading';
  const stationName=document.createElement('strong');
  stationName.textContent=group.name;
  const stationLocation=document.createElement('small');
  stationLocation.textContent=group.location;
  const stationTitle=document.createElement('div');
  stationTitle.className='dashboard-station-title';
  stationTitle.append(stationName,stationLocation);
  const chargerCount=document.createElement('span');
  chargerCount.className='pill';
  chargerCount.textContent=`${group.chargers.length} ${group.chargers.length===1?'charger':'chargers'}`;
  heading.append(stationTitle,chargerCount);
  const chargerList=document.createElement('div');
  chargerList.className='dashboard-charger-list';
  group.chargers.forEach((charger,index)=>{
   const row=document.createElement('div');
   row.className='dashboard-charger-row';
   const info=document.createElement('div');
   info.className='dashboard-charger-info';
   const chargerLink=document.createElement('button');
   chargerLink.type='button';
   chargerLink.className='dashboard-charger-link';
   chargerLink.textContent=charger.chargerId||`Charger ${index+1}`;
   chargerLink.onclick=()=>openDashboardChargerDetails(charger);
   const connector=document.createElement('small');
   connector.className=`dashboard-charger-connector ${chargerTypeClass(charger.connector)}`;
   connector.textContent=chargerTypeSummary(charger);
   info.append(chargerLink,connector);
   const sessions=stationRequestsFor(charger);
   const sessionBadges=document.createElement('div');
   sessionBadges.className='dashboard-charger-sessions';
   for(const [label,count,kind] of [['Pending',sessions.pending.length,'pending'],['Active',sessions.active.length,'active']]){
    const badge=document.createElement('button');
    badge.type='button';
    badge.className=`dashboard-session-badge ${kind}`;
    badge.setAttribute?.('aria-label',`${count} ${label.toLowerCase()} for ${charger.chargerId||charger.name||'charger'}`);
    badge.onclick=()=>openDashboardChargerDetails(charger,kind);
    const number=document.createElement('strong');
    number.textContent=String(count);
    const caption=document.createElement('span');
    caption.textContent=label;
    badge.append(number,caption);
    sessionBadges.append(badge);
   }
   const state=document.createElement('span');
   state.className=`pill dashboard-charger-state ${statusClass(charger.lock?'Reserved':charger.enabled?'Available':'Paused')}`;
   state.textContent=charger.lock?'Reserved':charger.enabled?'Available':'Paused';
   row.append(info,sessionBadges,state);
   chargerList.append(row);
  });
  stationCard.append(heading,chargerList);
  target.append(stationCard);
 }
}
function openDashboardChargerDetails(charger,focus){
 showAdminPage('stations');
 openAdminStationDetails(charger);
 if(focus){
  const target=$(`admin-station-${focus}-requests`);
  target?.closest?.('.admin-station-detail-section')?.scrollIntoView?.({behavior:'smooth',block:'start'});
 }
}
function requestCustomerDetails(request){
 const customer=request.customer||request.driverDetails||{};
 return [request.customerName||request.driverName||customer.name||customer.displayName,request.customerEmail||request.driverEmail||customer.email].filter(Boolean).join(' · ')||'Customer details unavailable';
}
function stationRequestSummary(request){
 const requestedSlot=request.scheduledStartTime||request.requestedSlot||request.slot;
 const duration=request.minutes?`${request.minutes} min`:'Duration unavailable';
 const active=requestState(request)==='active';
 const when=requestedSlot?`Customer-selected slot: ${displayDateTime(requestedSlot)}`:active?`Active since: ${displayDateTime(request.startedAt||request.sessionStartedAt||request.activeAt||request.updated||request.created||request.requestedAt)}`:`Submitted: ${displayDateTime(request.created||request.requestedAt)}`;
 return `Customer: ${requestCustomerDetails(request)} · ${duration} · ${when}`;
}
function renderStationRequestList(target,items,emptyMessage){
 target.replaceChildren();
 if(!items.length){target.textContent=emptyMessage;return}
 for(const request of items){
  const card=document.createElement('article');card.className='admin-station-request';
  const heading=document.createElement('div');heading.className='admin-station-request-heading';
  const ref=document.createElement('strong');ref.textContent=`Request ${requestReference(request.id)}`;
  const state=document.createElement('span');state.className=`pill ${statusClass(request.state)}`;state.textContent=request.state||'Unknown';
  const detail=document.createElement('p');
  detail.textContent=stationRequestSummary(request);
  heading.append(ref,state);card.append(heading,detail);target.append(card);
 }
}
function renderAdminStationDetails(station){
 $('admin-station-detail-name').textContent=station.name||'Charging station';
 $('admin-station-detail-state').textContent=station.lock?'Reserved':station.enabled?'Available':'Paused';
 $('admin-station-detail-state').className=`pill ${statusClass($('admin-station-detail-state').textContent)}`;
 const specs=$('admin-station-specs');specs.replaceChildren();
 const rows=[
  ['Charger type(s) / connectors',station.connector||'Not specified'],
  ['Maximum charging power',chargerPowerLabel(station)],
  ['Charger ID',station.chargerId||station.id||'Not specified'],
  ['Location',station.address||station.location||'Not specified']
 ];
 for(const [labelText,valueText] of rows){
  const item=document.createElement('article');
  const label=document.createElement('small');label.textContent=labelText;
  const value=document.createElement('strong');value.textContent=valueText;
  if(labelText==='Charger type(s) / connectors')value.className=chargerTypeClass(valueText);
  item.append(label,value);specs.append(item);
 }
 const groups=stationRequestsFor(station);
 $('admin-station-pending-count').textContent=String(groups.pending.length);
 $('admin-station-active-count').textContent=String(groups.active.length);
 $('admin-station-previous-count').textContent=String(groups.previous.length);
 renderStationRequestList($('admin-station-pending-requests'),groups.pending,'No pending requests for this station.');
 renderStationRequestList($('admin-station-active-requests'),groups.active,'No active sessions for this charger.');
 renderStationRequestList($('admin-station-previous-requests'),groups.previous,'No previous requests for this station.');
}
function openAdminStationDetails(station){
 selectedAdminStationId=station.id;
 $('admin-station-list').hidden=true;
 $('admin-station-detail').hidden=false;
 $('admin-back-button').hidden=true;
 renderAdminStationDetails(station);
}
async function loadAdminAccounts(){
 const list=$('admin-account-list');
 if(demoMode){
  $('admin-account-count').textContent='—';
  list.textContent='Admin account management is available when connected to the live server.';
  $('admin-invite-email').disabled=true;
  $('admin-invite-form').querySelector('button').disabled=true;
  return;
 }
 const result=await apiRequest('/api/admins');
 const admins=result.items||[];
 $('admin-account-count').textContent=String(admins.length);
 list.replaceChildren();
 if(!admins.length){list.textContent='No admin accounts found.';return}
 for(const admin of admins){
  const row=document.createElement('article');row.className='admin-account-row';
  const avatar=document.createElement('span');avatar.className='admin-account-avatar';
  avatar.textContent=(admin.name||admin.email||'?').trim().charAt(0).toUpperCase();
  const info=document.createElement('div');info.className='admin-account-info';
  const name=document.createElement('strong');name.textContent=admin.name||'Invited admin';
  const email=document.createElement('span');email.textContent=admin.email;
  info.append(name,email);
  const state=document.createElement('span');state.className=`pill ${statusClass(admin.isVerified?'Verified':'Invited')}`;state.textContent=admin.isVerified?'Verified':'Invited';
  row.append(avatar,info,state);list.append(row);
 }
}
function renderAdminProfile(){
 $('admin-profile-name').value=user?.displayName||user?.name||'';
 $('admin-profile-email').value=user?.email||'';
 $('admin-profile-avatar').src=user?.profileImageURL?`${apiBase}${user.profileImageURL}`:'brand-mark.png';
}
function openAdminSetting(setting){
 switch(setting){
  case 'privacy':
   modal('Privacy & Security','<p>Sign-in uses an emailed verification code. No password is stored by this app.</p><p>Your registered email is read-only in Profile.</p>');
   return;
  case 'about':
   modal('About Scarface EV','<p>Manage your charging network, chargers, service requests, and active sessions.</p><p>For account or service help, contact your organization administrator.</p>');
   return;
  case 'logout':
   logoutAdmin();
   return;
  default:
   throw Error('This settings option is not available.');
 }
}
function fileAsDataUrl(file){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result||''));
  reader.onerror=()=>reject(Error('Could not read the selected profile image.'));
  reader.readAsDataURL(file);
 });
}
function setupAdminPages(){
 $('admin-invite-form').onsubmit=run(async event=>{
  event.preventDefault();
  if(demoMode)throw Error('Admin changes require the live server.');
  const email=$('admin-invite-email').value.trim().toLowerCase();
  if(!$('admin-invite-email').validity.valid)throw Error('Enter a valid email address.');
  const result=await apiRequest('/api/admins',{method:'POST',body:JSON.stringify({email})});
  $('admin-invite-status').textContent=`${result.item.email} can sign in as an admin after verifying that email.`;
  $('admin-invite-form').reset();
  await loadAdminAccounts();
 });
 $('admin-profile-image').onchange=run(async()=>{
  const file=$('admin-profile-image').files[0];
  if(!file)return;
  if(!['image/jpeg','image/png'].includes(file.type)||file.size>1_000_000)
   throw Error('Choose a JPEG or PNG image under 1 MB.');
  $('admin-profile-avatar').src=await fileAsDataUrl(file);
 });
 $('admin-profile-form').onsubmit=run(async event=>{
  event.preventDefault();
  if(demoMode)throw Error('Profile changes require the live server.');
  const name=$('admin-profile-name').value.trim();
  if(!name)throw Error('Enter your name.');
  const file=$('admin-profile-image').files[0];
  if(file&&(!['image/jpeg','image/png'].includes(file.type)||file.size>1_000_000))
   throw Error('Choose a JPEG or PNG image under 1 MB.');
  const updated=await apiRequest('/api/users/me',{method:'PATCH',body:JSON.stringify({name})});
  user=updated.user;
  if(file){
   const dataUrl=await fileAsDataUrl(file);
   const image=await apiRequest('/api/users/me/avatar',{method:'POST',body:JSON.stringify({
    contentType:file.type,data:dataUrl.split(',')[1]
   })});
   user=image.user;
  }
  $('admin-profile-image').value='';
  $('admin-profile-status').textContent='Profile saved.';
  setProfileButton();renderAdminProfile();
 });
 $('admin-profile-remove-photo').onclick=run(async()=>{
  if(demoMode)throw Error('Profile changes require the live server.');
  await apiRequest('/api/users/me/avatar',{method:'DELETE'});
  user.profileImageURL=null;
  $('admin-profile-image').value='';
  $('admin-profile-status').textContent='Profile photo removed.';
  setProfileButton();renderAdminProfile();
 });
}
async function refreshRemoteData(){
 if(!user||demoMode)return;
 const [stationResult,bookingResult]=await Promise.all([
  apiRequest('/api/stations'),
  apiRequest('/api/bookings')
 ]);
 hosts=stationResult.items||[];
 const allBookings=bookingResult.items||[];
 requests=allBookings.filter(item=>item.driver===user.uid);
 received=isHostUser()&&user.roles?.includes('admin')
  ?allBookings
  :allBookings.filter(item=>item.host===user.uid);
 panels();showStations();
}
async function openAuthenticatedApp(){
 $('auth-screen').hidden=true;
 document.querySelector('header').hidden=false;
 document.querySelector('main').hidden=false;
 $('notice').textContent='';
 setProfileButton();
 showRoleDashboard(user);
 await refreshRemoteData();
 if(isAdminUser())await loadAdminAccounts();
 if(pollTimer)clearInterval(pollTimer);
 pollTimer=setInterval(()=>refreshRemoteData().catch(report),8000);
}
async function connect(){
 applySavedSettings();
 setupAuthForms();
 if(previewMode){
  panels();
  return;
 }
 if(apiConfigurationError){
  panels();
  return;
 }
 if(!window.isSecureContext){
  $('auth-config-warning').textContent='Sign-in requires HTTPS.';
  $('auth-config-warning').hidden=false;
  return;
 }
 if(sessionToken){
  try{
   const result=await apiRequest('/api/auth/me');
   user=result.user;
   await openAuthenticatedApp();
   return;
  }catch(error){
   window.localStorage.removeItem(sessionKey);
   sessionToken=null;
   if(!/session expired|sign in|account not found/i.test(error.message))report(error);
  }
 }
 $('auth-screen').hidden=false;
 document.querySelector('header').hidden=true;
 if($('workspace-nav'))$('workspace-nav').hidden=true;
 document.querySelector('main').hidden=true;
 panels();
}
setupAdminPages();
connect().catch(report);

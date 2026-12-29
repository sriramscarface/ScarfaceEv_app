const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs')
const src=fs.readFileSync(__dirname+'/Mobile/www/app.js','utf8');
const authHtml=fs.readFileSync(__dirname+'/Mobile/www/index.html','utf8');
const styleCss=fs.readFileSync(__dirname+'/Mobile/www/style.css','utf8');
for(const [name,content] of [['app.js',src],['index.html',authHtml],['style.css',styleCss]])assert.doesNotMatch(content,/^(?:<<<<<<<|=======|>>>>>>>|fontsize|main)$/m,`${name} contains unresolved merge text`);
assert.doesNotMatch(authHtml,/phone-auth|phone-login|otp-login|Login with mobile number/);
assert.match(authHtml,/ev-login-illustration\.png/);
assert.match(authHtml,/class="auth-visual"/);
assert.match(authHtml,/id="charger-details" class="admin-dashboard-stations"/);
assert.match(authHtml,/id="admin-station-search"/);
assert.match(authHtml,/id="admin-profile-image"/);
assert.match(authHtml,/id="admin-invite-form"/);
assert.doesNotMatch(authHtml,/data-admin-page="accounts"/);
assert.match(authHtml,/id="admin-profile-section"[\s\S]*?id="admin-accounts-section"[\s\S]*?id="admin-account-list"/);
assert.doesNotMatch(src,/accounts:'admin-accounts-section'|pageName==='accounts'/);
assert.match(src,/if\(pageName==='profile'\)\{[\s\S]*?loadAdminAccounts\(\)\.catch\(report\)/);
assert.match(authHtml,/class="admin-summary-card" data-admin-page="stations"/);
assert.match(authHtml,/id="admin-back-button"/);
assert.match(authHtml,/id="admin-back-button"[^>]*aria-label="Go back"[^>]*><\/button>/);
assert.match(authHtml,/id="admin-station-detail-back"[^>]*aria-label="Back to stations"[^>]*><\/button>/);
assert.match(authHtml,/id="admin-station-detail-back"/);
assert.match(authHtml,/id="admin-station-pending-requests"/);
assert.match(authHtml,/id="admin-station-active-requests"/);
assert.match(authHtml,/id="admin-station-previous-requests"/);
assert.match(authHtml,/id="admin-request-filters"/);
assert.match(authHtml,/id="customer-bottom-nav"/);
assert.doesNotMatch(authHtml,/mailto:.*scarfaceev\.com|tel:\+91/);
for(const filter of ['all','upcoming','active','completed','cancelled','pending'])assert.match(authHtml,new RegExp(`data-booking-filter="${filter}"`));
for(const setting of ['appearance','privacy','language','about','logout'])assert.match(authHtml,new RegExp(`data-setting-action="${setting}"`));
assert.doesNotMatch(authHtml,/data-setting-action="(?:account|notifications)"/);
assert.doesNotMatch(authHtml,/Map preferences|admin-map-preferences|admin-settings-form|admin-default-city|admin-default-radius/);
assert.doesNotMatch(src,/applyAdminPreferences|scarfaceDefaultSearchCity|scarfaceDefaultSearchRadius|admin-settings-form|admin-default-city|admin-default-radius|admin-settings-status/);
assert.doesNotMatch(authHtml,/data-setting-action="(?:account|notifications)"/);
const adminSettingsSection=authHtml.slice(authHtml.indexOf('id="admin-settings-section"'));
assert.doesNotMatch(adminSettingsSection,/Account Settings|>Notifications</);
const customerSettingsSection=authHtml.slice(authHtml.indexOf('<section id="settings-page"'),authHtml.indexOf('<section id="host"'));
assert.doesNotMatch(customerSettingsSection,/Account Settings|>Notifications<|settings-email-alerts|settings-push-alerts|settings-booking-alerts/);
for(const setting of ['Appearance','Privacy &amp; Security','Language','About','Logout'])assert.ok(customerSettingsSection.includes(setting));
assert.doesNotMatch(customerSettingsSection,/class="settings-icon">[^<]/);
assert.doesNotMatch(src,/settings-email-alerts|settings-push-alerts|settings-booking-alerts|settings-email|settings-phone/);
assert.match(styleCss,/\.settings-icon svg\{[^}]*stroke:currentColor/);
assert.match(styleCss,/body\.light-theme/);
assert.match(styleCss,/#080D12/);
assert.match(styleCss,/#F0F4F5/);
assert.match(src,/Estimated cost unavailable/);
assert.match(src,/booking-stepper/);
assert.match(src,/booking-step-two/);
assert.doesNotMatch(src,/₹500|booking-payment|₹0\.00|wallet top-up/i);
assert.match(authHtml,/id="request-page-title"/);
assert.match(authHtml,/data-request-filter="pending"/);
assert.match(styleCss,/body\.dashboard-mode #admin-sidebar \.side-link,[\s\S]*?\.side-logout\{background:transparent!important\}/);
assert.match(styleCss,/body\.dashboard-mode #admin-sidebar \.side-link:hover,[\s\S]*?\.side-logout:hover\{[\s\S]*?background:var\(--app-green-soft\)!important/);
assert.match(src,/id="booking-date"/);
assert.match(src,/id="booking-time" type="time" step="60" required/);
assert.match(src,/id="duration" type="number" min="1" step="1" value="1" required/);
assert.match(src,/id="duration-unit"/);
assert.doesNotMatch(src,/09:00 - 10:00|10:00 - 11:00|14:00 - 15:00|18:00 - 19:00|Charging duration<select/);
assert.doesNotMatch(authHtml,/admin-account-count-summary|Administrator profile/);
assert.doesNotMatch(authHtml,/admin-overview-(avatar|name|email)/);
assert.doesNotMatch(authHtml,/data-(?:admin|customer)-page="profile"/);
assert.match(authHtml,/class="sidebar-account-actions"[\s\S]*?id="admin-logout"[\s\S]*?id="sidebar-profile-button"/);
assert.match(src,/\$\('sidebar-profile-button'\)\.onclick=account/);
assert.match(styleCss,/\.sidebar-profile-button\{[^}]*border-radius:50%/);
assert.match(src,/querySelectorAll\('\.role-nav button'\)/);
assert.doesNotMatch(src,/querySelectorAll\('nav button'\)/);
const requestSection=authHtml.slice(authHtml.indexOf('id="service-requests-section"'),authHtml.indexOf('id="admin-stations-section"'));
assert.match(requestSection,/id="incoming"/);
assert.doesNotMatch(requestSection,/admin-account|profile-summary|charger-details/);
for(const [page,label] of [
 ['dashboard','Dashboard'],['requests','Booking Request'],['stations','Nearby Stations'],
 ['previous','Previous bookings'],['about','About Us'],['support','Support'],
 ['settings','Settings']
]){
 assert.match(authHtml,new RegExp(`data-customer-page="${page}"[^>]*>[\\s\\S]*?${label}`));
}
assert.ok(authHtml.indexOf('class="customer-search"')<authHtml.indexOf('id="map"'),'customer search should appear before the station map');
const missingElements=new Set(['customer-explore','customer-bookings']);
const nodes={},get=id=>missingElements.has(id)?null:(nodes[id]??={value:id==='radius'?'5':'',children:[],add(){},append(...items){this.children.push(...items)},replaceChildren(){this.children=[]},querySelector(){return get('booking-row')}});
const testState={fetchCount:0,otpRequests:0,reloadCount:0};
const storedValues=new Map();
const bodyClasses=new Set();
const context={document:{body:{classList:{contains:name=>bodyClasses.has(name),toggle(name,enabled){if(enabled)bodyClasses.add(name);else bodyClasses.delete(name)}}},querySelector:get,getElementById:get,querySelectorAll:()=>[],createElement:get},window:{isSecureContext:true,scrollTo(){},location:{origin:'http://localhost:5180',pathname:'/',hostname:'localhost',reload(){testState.reloadCount++}},localStorage:{
 setItem:(key,value)=>storedValues.set(key,value),getItem:key=>storedValues.get(key)||null,removeItem:key=>storedValues.delete(key)
}},L:null,storedValues,bodyClasses,navigator:{geolocation:{
 watchPosition(success){testState.locationSuccess=success;return 17},clearWatch(id){testState.clearedWatch=id}
}},confirm:()=>true,Option:class{},AbortController,URLSearchParams,setTimeout,clearTimeout,assert,testState,fetch:async(url,opt)=>{
 if(String(url).includes('/api/auth/request-otp')){
  testState.otpRequests++;
  assert.deepEqual(JSON.parse(opt.body),{email:'driver@example.com',name:'Test Driver'});
  return {ok:true,json:async()=>({message:'Code sent'})};
 }
 testState.fetchCount++;
 assert.match(opt.body.get('data'),/around:5000,17.3850,78.4867/)
 return {ok:true,json:async()=>({elements:[{lat:17.385,lon:78.4867,tags:{name:'A'}}]})}
}};
vm.runInNewContext(src+'\n'+`(async()=>{
 assert.equal(bookingDurationMinutes('90','minutes'),90);
 assert.equal(bookingDurationMinutes('2','hours'),120);
 assert.equal(bookingDurationMinutes('1.5','hours'),null);
 assert.equal(bookingDurationMinutes('1','days'),null);
 assert.equal(formatBookingDuration(90),'1 hour 30 min');
 assert.equal(formatBookingDuration(120),'2 hours');
 assert.equal(bodyClasses.has('light-theme'),true,'the new default appearance is light');
 assert.equal(bodyClasses.has('dark-theme'),false);
 setAppAppearance('dark');
 assert.equal(bodyClasses.has('dark-theme'),true);
 assert.equal(bodyClasses.has('light-theme'),false);
 setAppAppearance('light');
 assert.equal(bodyClasses.has('dark-theme'),false);
 assert.equal(bodyClasses.has('light-theme'),true);
 await nearby();
 const foundStation=directory[0];
 $('email-address').validity={valid:true};$('email-address').value='sriram@scarfaceev.com';$('email-address').oninput();
 assert.equal($('auth-title').textContent,'Welcome to admin dashboard');
 $('email-address').value='driver@example.com';$('email-address').oninput();
 assert.equal($('auth-title').textContent,'Welcome to customer dashboard');
 $('full-name').value='Test Driver';await requestOtp();
 assert.equal(testState.otpRequests,1);
 assert.equal(otpRequested,true);
 assert.equal($('otp-label').hidden,false);
 assert.match($('auth-status').textContent,/six-digit code/i);
 $('email-address').value='sriram@scarfaceev.com';startLocalDashboardPreview();
 assert.equal(demoMode,true);
 assert.equal(page,'host');
 assert.equal($('admin-back-button').hidden,true,'back control is hidden on the admin dashboard');
 assert.equal($('add').hidden,true,'local demo should not allow publishing');
 $('email-address').value='driver@example.com';startLocalDashboardPreview();
 assert.equal(page,'customer');
 assert.equal($('customer').hidden,false);
 assert.equal($('explore').hidden,false);
 navigate('trips');assert.equal($('trips').hidden,false);
 navigate('previous');assert.equal($('previous').hidden,false);
 navigate('customer');assert.equal($('customer').hidden,false);
 assert.equal($('register').hidden,true,'local demo should not allow publishing');
 assert.match($('notice').textContent,/demo preview only/i);
 addStation();
 assert.match($('notice').textContent,/Local demo preview only/);
 const demoRequest={id:'demo-request-1',station:'demo-station-1',state:'pending'};
 await change(demoRequest,'accepted');
 assert.equal(hosts[0].lock,demoRequest.id);
 await change(demoRequest,'completed');
 assert.equal(hosts[0].lock,'');
 demoMode=false;user=null;
 assert.equal(isHostUser({roles:['host']}),true);
 assert.equal(isHostUser({roles:['admin']}),true);
 assert.equal(isHostUser({roles:['driver']}),false);
 assert.equal(foundStation.name,'A');
 assert.equal(km(foundStation),0);
 assert.equal(openForBooking(foundStation),false);
 const route=new URLSearchParams(directionsUrl([17.12345,78.54321],{lat:17.45678,lon:78.98765}).split('?')[1]);
 assert.equal(route.get('origin'),'17.12345,78.54321');
 assert.equal(route.get('destination'),'17.45678,78.98765');
 assert.equal(route.get('travelmode'),'driving');
 const decoded=decode([{center:{lat:10,lon:11},tags:{'socket:type2':'2'}},{lat:2,lon:3,tags:{access:'private'}}]);
 assert.equal(decoded.length,1);assert.equal(decoded[0].connector,'type2');
 assert.equal(actions('pending',false).includes('accepted'),false);
 assert.equal(actions('pending',true).join(','),'accepted,cancelled');
 assert.equal(actions('accepted',true).includes('active'),false);
 const customerBookings=[
  {state:'pending'},
  {status:'accepted'},
  {state:'active'},
  {state:'completed'},
  {state:'declined'}
 ];
 assert.equal(bookingsForFilter(customerBookings,'upcoming').length,2,'upcoming includes pending and accepted bookings');
 assert.equal(bookingsForFilter(customerBookings,'active').length,1);
 assert.equal(bookingsForFilter(customerBookings,'completed').length,1);
 assert.equal(bookingsForFilter(customerBookings,'cancelled').length,1,'declined requests appear under cancelled');
 user={uid:'D',emailVerified:false};
 navigate('explore');
 const mapLayers={items:[],clearLayers(){this.items=[]}};
 L={circleMarker:(coords,options)=>({coords,options,addTo(target){if(target.items)target.items.push(this);return this},bindTooltip(){return this},on(){return this},remove(){}}),latLngBounds:points=>points};
 markers=mapLayers;map={setView(){},getZoom(){return 12},fitBounds(bounds){this.bounds=bounds}};
 hosts=[
  {id:'station000000000001',name:'Far A',address:'',connector:'DC Fast CCS2',lat:18,lon:78,owner:'X',enabled:true,lock:''},
  {id:'station000000000002',name:'Far B',address:'',connector:'CCS2',lat:19,lon:79,owner:'Y',enabled:false,lock:''}
 ];
 directory=[];$('radius').value='1000';hasLocationFix=false;showStations();
 assert.equal(mapLayers.items[0].options.fillColor,'#22C55E','available stations use the Nordic green semantic color');
 assert.equal(mapLayers.items[0].options.color,'#885CF6','DC fast stations use the Nordic violet charger-type accent');
 assert.equal(mapLayers.items[1].options.fillColor,'#EF4444','paused stations use the Nordic red semantic color');
 assert.equal(statusClass(stationStatus(hosts[0])),'status-available');
 assert.equal(statusClass(stationStatus(hosts[1])),'status-out-of-order');
$('radius').value='5';showStations();
 assert.equal(mapLayers.items.length,2,'registered chargers should be marked regardless of radius');
 fitAllStations();assert.equal(map.bounds.length,2,'map bounds should include every registered charger');
 assert.equal($('gps').textContent,'Stop location tracking');
 testState.locationSuccess({coords:{latitude:17.4,longitude:78.5,accuracy:4}});
 assert.match($('position').textContent,/±4 m/);
 const afterFirstLocation=testState.fetchCount;
 testState.locationSuccess({coords:{latitude:17.4001,longitude:78.5001,accuracy:5}});
 assert.equal(testState.fetchCount,afterFirstLocation,'location updates should not repeat public directory searches');
 const fixedLocation=currentLocation.slice(),locationLabel=$('position').textContent;
 moveSearchCentre(18,78,'Selected point',false,false);
 assert.equal(currentLocation[0],fixedLocation[0],'moving the search centre must not change GPS latitude');
 assert.equal(currentLocation[1],fixedLocation[1],'moving the search centre must not change GPS longitude');
 assert.equal($('position').textContent,locationLabel,'moving the search centre must not change GPS status');
 assert.match($('search-position').textContent,/18\.00000, 78\.00000/);
 $('gps').onclick();assert.equal(testState.clearedWatch,17);assert.equal($('gps').textContent,'◎ My location');
 user={uid:'admin',roles:['admin']};demoMode=false;
 hosts=[
  {id:'east',chargerId:'charger-east-1',owner:'owner-a',name:'East Hub',location:'East district',address:'East district',connector:'CCS2',enabled:true},
  {id:'east-2',chargerId:'charger-east-2',owner:'owner-a',name:'East Hub',location:'East district',address:'East district',connector:'Type 2',enabled:true},
  {id:'west',owner:'owner-b',name:'West Point',location:'West district',address:'West district',connector:'Type 2',enabled:true}
 ];
 $('admin-station-search').value='west';
 renderAdminStations();
 assert.equal($('admin-station-list').children.length,1,'admin station search filters the visible station rows');
 $('admin-station-search').value='no matching station';
 renderAdminStations();
 assert.equal($('admin-station-list').children.length,0);
 assert.match($('admin-station-list').textContent,/No stations match/);
 showAdminPage('stations');
 assert.equal($('admin-stations-section').hidden,false);
 assert.equal($('admin-dashboard-section').hidden,true);
 showAdminPage('requests');
 assert.equal($('service-requests-section').hidden,false);
 assert.equal($('admin-stations-section').hidden,true);
 adminPageHistory=[];currentAdminPage='dashboard';selectedAdminStationId=null;
 showAdminPage('requests');
 assert.equal($('admin-back-button').hidden,false);
 goBackAdminPage();
 assert.equal(currentAdminPage,'dashboard');
 received=[
  {id:'pending-1',station:'east',state:'pending',minutes:30,created:'2026-01-01T10:00:00Z'},
  {id:'previous-1',station:'east',state:'completed',minutes:60,created:'2026-01-02T10:00:00Z'},
  {id:'active-2',chargerId:'charger-east-2',state:'active',minutes:30,created:'2026-01-02T11:00:00Z'},
  {id:'other-1',station:'west',state:'pending',minutes:30,created:'2026-01-03T10:00:00Z'}
 ];
 setAdminRequestFilter('pending');
 assert.equal($('request-count-badge').textContent,'2 requests');
 assert.equal($('request-page-title').textContent,'Pending requests');
 setAdminRequestFilter('all');
 assert.equal($('request-count-badge').textContent,'4 requests');
 assert.equal($('request-page-title').textContent,'Customer Service Requests');
 const dashboardStations=groupDashboardStations(hosts);
 assert.equal(dashboardStations.length,2,'chargers at one site are grouped beneath one station');
 assert.equal(dashboardStations[0].chargers.length,2,'a station group retains each charger');
 const stationRequests=stationRequestsFor(hosts[0]);
 assert.equal(stationRequests.pending.length,1);
 assert.equal(stationRequests.active.length,0);
 assert.equal(stationRequests.previous.length,1);
 const secondChargerRequests=stationRequestsFor(hosts[1]);
 assert.equal(secondChargerRequests.active.length,1,'active sessions are counted against their charger');
 assert.equal(secondChargerRequests.previous.length,0,'active sessions are not mislabeled as previous requests');
 openAdminStationDetails(hosts[0]);
 assert.equal($('admin-station-detail').hidden,false);
 assert.equal($('admin-station-detail-name').textContent,'East Hub');
 assert.equal($('admin-station-pending-count').textContent,'1');
 assert.equal($('admin-station-active-count').textContent,'0');
 assert.equal($('admin-station-previous-count').textContent,'1');
 renderAdminStationDetails(hosts[1]);
 assert.equal($('admin-station-active-count').textContent,'1');
 showAdminStationList();
 assert.equal($('admin-station-detail').hidden,true);
 hosts=[{id:'east',chargerId:'charger-east-1',owner:'owner-a',name:'East Hub',location:'East district',address:'East district',connector:'CCS2',enabled:true}];
 received=[{id:'pending-charger-1',station:'east',state:'pending',minutes:30,created:'2026-01-03T10:00:00Z'}];
 user={uid:'outsider',roles:['driver']};$('incoming').children=[];setAdminRequestFilter('pending');
 assert.match($('incoming').children[0].innerHTML,/charger-east-1 · CCS2 · East district/,'pending request cards identify the charger, connector, and location');
 setAppAppearance('light');
 assert.equal(storedValues.get('scarfaceTheme'),'light');
 assert.equal(bodyClasses.has('light-theme'),true);
 setAppAppearance('dark');
 assert.equal(bodyClasses.has('light-theme'),false);
 user={uid:'admin',roles:['admin']};
 currentAdminPage='stations';adminPageHistory=['dashboard'];selectedAdminStationId=null;
 goBackAdminPage();
 assert.equal(currentAdminPage,'dashboard','admin back returns to the previous page');
 page='trips';pageHistory=['previous'];
 goBack();
 assert.equal(page,'previous','customer back returns to the previous page');
 currentAdminPage='dashboard';adminPageHistory=[];demoMode=true;
 goBackAdminPage();
 assert.equal(testState.reloadCount,1,'back from the dashboard root returns to login');
 demoMode=false;
})()`,context).then(()=>console.log('Frontend fixtures and admin navigation tests passed.')).catch(e=>{console.error(e);process.exitCode=1})

import urllib.request as req,urllib.error,types
def http(url,headers,json=None):
 import json as j
 try:r=req.urlopen(req.Request(url,data=j.dumps(json).encode() if json else None,headers={**headers,'Content-Type':'application/json'}))
 except urllib.error.HTTPError as e:r=e
 return types.SimpleNamespace(status_code=r.code,text=r.read().decode())
requests=types.SimpleNamespace(post=http,get=http)
import base64,json,time,random,string
project='demo-scarface'
prefix=f'projects/{project}/databases/(default)/documents/'
url='http://127.0.0.1:8085/v1/'+prefix
def tok(uid):
 def enc(d):return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
 t=int(time.time())
 claims=dict(sub=uid,user_id=uid,iss='https://securetoken.google.com/'+project,aud=project,iat=t,exp=t+3600,auth_time=t,firebase=dict(sign_in_provider='password'))
 if uid=='H':claims.update(email='sriram@scarfaceev.com',email_verified=True)
 if uid=='U':claims.update(email='sriram@scarfaceev.com',email_verified=False)
 if uid=='X':claims.update(email='someone@example.com',email_verified=True)
 return {'Authorization':'Bearer '+enc(dict(alg='none',typ='JWT'))+'.'+enc(claims)+'.'}
def write(path,values,create=False):
 def val(v):return {bool:'booleanValue',int:'integerValue',str:'stringValue'}[type(v)]
 d=dict(update=dict(name=prefix+path,fields={k:{val(v):v} for k,v in values.items()}))
 if not create:d['updateMask']={'fieldPaths':list(values)}
 if path.startswith('evBookings'):d['updateTransforms']=[dict(fieldPath=k,setToServerValue='REQUEST_TIME') for k in (['created','updated'] if create else ['updated'])]
 return d
def commit(user,*writes,ok=True):
 r=requests.post(url[:-1]+':commit',headers=tok(user),json=dict(writes=writes))
 assert r.status_code==(200 if ok else 403),(r.status_code,r.text[:1000])
ident=lambda:''.join(random.choices(string.ascii_letters,k=20))
sid,bid,bid2=ident(),ident(),ident()
s='evStations/'+sid;b='evBookings/'+bid;b2='evBookings/'+bid2
commit('H',write(s,dict(name='Station',address='A',connector='CCS',owner='H',enabled=True,lock='',lat=17,lon=78),True))
for uid in ('D','U','X'):
 commit(uid,write('evStations/'+ident(),dict(name='Blocked',address='A',connector='CCS',owner=uid,enabled=True,lock='',lat=17,lon=78),True),ok=False)
for path,u in [(b,'D'),(b2,'E')]:commit(u,write(path,dict(station=sid,host='H',driver=u,state='pending',minutes=60),True))
assert requests.get(url+b,headers=tok('X')).status_code==403
assert requests.get(url+b,headers=tok('H')).status_code==200
accept=write(b,dict(state='accepted'))
lock=write(s,dict(lock=bid))
commit('D',lock,accept,ok=False)
commit('H',accept,ok=False)
commit('H',lock,accept)
commit('H',write(s,dict(lock=bid2)),write(b2,dict(state='accepted')),ok=False)
commit('D',write(b,dict(state='active')))
commit('H',write(s,dict(lock='')),write(b,dict(state='completed')))
commit('E',write(b2,dict(state='cancelled')))
print('Emulator checks passed')

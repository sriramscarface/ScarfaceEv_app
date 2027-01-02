const http=require('node:http'),os=require('node:os'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib')
const types={'/vendor/leaflet.js':'text/javascript','/vendor/leaflet.css':'text/css','/vendor/LICENSE':'text/plain','/index.html':'text/html','/app.js':'text/javascript','/style.css':'text/css','/brand-mark.png':'image/png','/brand-mark.jpg':'image/jpeg','/ev-login-illustration.png':'image/png','/ev-login-illustration.jpg':'image/jpeg'};
const port=Number(process.env.PORT)||5180;
http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=pathname==='/'?'/index.html':pathname;
 if(!Object.hasOwn(types,file)){res.writeHead(404);return res.end()}
 const content=fs.readFileSync(path.join(__dirname,'www',file))
 const body=file==='/index.html'
  ?content.toString('utf8').replace('</head>','<script>window.SCARFACE_PREVIEW=true</script></head>')
  :content
 const acceptsGzip=(req.headers['accept-encoding']||'').split(',').some(value=>{
  const [encoding,...params]=value.trim().split(';')
  return encoding==='gzip'&&!params.some(param=>/^q=0(?:\.0*)?$/i.test(param.trim()))
 })
 const gzip=acceptsGzip&&types[file].startsWith('text/')
 const etag='"'+crypto.createHash('sha1').update(body).digest('hex')+(gzip?'-gzip':'')+'"'
 const headers={'Content-Type':types[file]+(types[file].startsWith('text/')?'; charset=utf-8':''),'Cache-Control':'no-cache','ETag':etag,'Vary':'Accept-Encoding'}
 if(req.headers['if-none-match']===etag){res.writeHead(304,headers);return res.end()}
 const send=output=>{res.writeHead(200,{...headers,...gzip?{'Content-Encoding':'gzip'}:{}});res.end(output)}
 if(gzip)zlib.gzip(body,(error,compressed)=>{if(error){res.writeHead(500,{'Cache-Control':'no-store'});return res.end('Failed to compress preview asset.')}send(compressed)})
 else send(body)
}).listen(port,'0.0.0.0',()=>{
 console.log('Scarface EV | On this PC open http://localhost:'+port)
 console.log('Phone map preview on trusted Wi-Fi only. Use HTTPS hosting for GPS and accounts.')
 try{for(const n of Object.values(os.networkInterfaces()).flat())if(n.family==='IPv4'&&!n.internal)console.log('http://'+n.address+':'+port)}catch{console.log('Use ipconfig to find your Wi-Fi IPv4 address.')}
 console.log('Press Ctrl+C to stop.')
})

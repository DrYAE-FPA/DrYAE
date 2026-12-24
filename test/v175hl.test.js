// 1.7.5 : surligner par le vrai menu du clic droit (cadre, composants, texte chargé tard, fond sombre) et nouvelle fenêtre (Ctrl+N).
const { _electron } = require('playwright'); const fs=require('fs'),http=require('http'),path=require('path'); const ROOT=path.resolve(__dirname,'..');
const ok=(n,v,x)=>console.log((v?'OK  ':'ÉCHEC ')+n,x!==undefined?JSON.stringify(x).slice(0,300):''); const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
const srv=http.createServer((q,r)=>{r.setHeader('content-type','text/html; charset=utf-8');
 const u=q.url;
 if(u==='/simple')r.end('<title>s</title><p id=p>Le premier paragraphe parle de foudre et de mise à la terre.</p>');
 else if(u==='/multi')r.end('<title>m</title><div id=p><p>Un <b>deux</b> trois</p><p>quatre <a href="#">cinq</a> six</p></div>');
 else if(u==='/frame')r.end('<title>f</title><iframe src="/simple" width=600 height=200></iframe>');
 else if(u==='/shadow')r.end('<title>sh</title><div id=h></div><script>h.attachShadow({mode:"open"}).innerHTML="<p id=p>Texte dans un composant du site</p>"</script>');
 else if(u==='/dyn')r.end('<title>d</title><div id=root></div><script>setInterval(()=>{if(!window.k){k=1;}},9);function R(){root.innerHTML="<p id=p>Texte écrit par le site bien après le chargement</p>"}setTimeout(R,7000)</script>');
 else if(u==='/css')r.end('<title>c</title><style>mark{all:unset!important;background:none!important} p span{background:#111;color:#fff}</style><p id=p><span>Texte clair sur fond sombre</span></p>');
 else r.end('x')}).listen(0);
const U='http://127.0.0.1:'+srv.address().port;
const HOME='/tmp/claude-0/v175hl';fs.rmSync(HOME,{recursive:true,force:true});fs.mkdirSync(HOME+'/.config/DrYAE',{recursive:true});
fs.writeFileSync(HOME+'/.config/DrYAE/settings.json',JSON.stringify({lang:'fr',langChosen:true,tray:true,v175def:true,browser:{httpsOnly:false}}));
const app=await _electron.launch({args:['.','--no-sandbox'],cwd:ROOT,executablePath:ROOT+'/node_modules/electron/dist/electron',env:{...process.env,HOME,XDG_CONFIG_HOME:HOME+'/.config'}});
await app.firstWindow();await wait(4500);
let b;for(let i=0;i<40&&!b;i++){b=app.windows().find(x=>x.url().includes('browser.html')&&!x.url().includes('win=extra'));await wait(200)}
await app.evaluate(({Menu})=>{const o=Menu.buildFromTemplate;Menu.buildFromTemplate=t=>{const m=o.call(Menu,t);m.popup=opt=>{global.__m=m;global.__pw=opt&&opt.window&&opt.window.id};return m}});
const evalWv=(u,js)=>app.evaluate(({webContents},[u,js])=>{const w=webContents.getAllWebContents().find(x=>x.getType()==='webview'&&x.getURL()===u);return w?w.executeJavaScript(js):'pas de page'},[u,js]);
const key=(u,k,m)=>app.evaluate(({webContents},[u,k,m])=>{const w=webContents.getAllWebContents().find(x=>x.getType()==='webview'&&x.getURL().startsWith(u));w.focus();w.sendInputEvent({type:'keyDown',keyCode:k,modifiers:m});w.sendInputEvent({type:'keyUp',keyCode:k,modifiers:m})},[u,k,m]);
async function hl(pg,page){const u=U+pg;await page.evaluate(u=>newTab(u),u);await wait(pg==='/dyn'?8500:1800);
 // sélection à la souris + clic droit réel
 const root=pg==='/shadow'?'h.shadowRoot':pg==='/frame'?'document.querySelector("iframe").contentDocument':'document';
 const r=await evalWv(u,`(()=>{const p=${root}.querySelector('#p').getBoundingClientRect();const f=document.querySelector('iframe')?.getBoundingClientRect();return {x:p.left+(f?f.left+2:0),y:p.top+(f?f.top+2:0),w:p.width,h:p.height}})()`);
 await app.evaluate(async({webContents},[u,r])=>{const w=webContents.getAllWebContents().find(x=>x.getType()==='webview'&&x.getURL()===u);const s=e=>w.sendInputEvent(e);const W=ms=>new Promise(z=>setTimeout(z,ms));global.__m=null;w.focus();
  const y0=Math.round(r.y+8),y1=Math.round(r.y+r.h-8),x0=Math.round(r.x+2),x1=Math.round(r.x+120);
  s({type:'mouseDown',x:x0,y:y0,button:'left',clickCount:1});await W(40);for(let k=1;k<=6;k++){s({type:'mouseMove',x:Math.round(x0+(x1-x0)*k/6),y:Math.round(y0+(y1-y0)*k/6),button:'left',modifiers:['leftButtonDown']});await W(30)}s({type:'mouseUp',x:x1,y:y1,button:'left',clickCount:1});await W(150);
  s({type:'mouseDown',x:x0+20,y:y0,button:'right',clickCount:1});s({type:'mouseUp',x:x0+20,y:y0,button:'right',clickCount:1});s({type:'contextMenu',x:x0+20,y:y0});await W(500)},[u,r]);
 const c=await app.evaluate(()=>{const m=global.__m;if(!m)return 'pas de menu';const i=m.items.find(x=>x.label==='Surligner');if(!i)return 'pas de Surligner: '+m.items.map(x=>x.label).join('/');const g=i.submenu.items.find(x=>x.label==='Vert');g.click();return 'clic vert'});
 await wait(600);const q=`(()=>{const m=[...${root}.querySelectorAll('mark')];return m.map(x=>x.textContent+'|'+getComputedStyle(x).backgroundColor+'|'+getComputedStyle(x).color)})()`;
 const a=await evalWv(u,q);await evalWv(u,'location.reload();1').catch(()=>{});await wait(pg==='/dyn'?9500:2500);const z=await evalWv(u,q).catch(e=>e.message);
 const g=x=>Array.isArray(x)&&x.length>0&&x.every(t=>/187, 247, 208\)\|rgb\(17, 24, 39/.test(t));ok('surligner '+pg+(page===b?'':' (2e fenêtre)'),g(a),{c,a});ok('retrouvé au retour '+pg,g(z),z);}
for(const p of ['/simple','/multi','/frame','/shadow','/dyn','/css'])await hl(p,b).catch(e=>console.log('ÉCHEC',p,e.message.slice(0,200)));
const W=()=>app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().map(w=>({id:w.id,vis:w.isVisible(),max:w.isMaximized(),b:Object.values(w.getBounds()),cs:w.getContentSize(),v:w.contentView.children.filter(c=>c.webContents).map(c=>c.getBounds().width)})));
await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].maximize());await wait(600);
await key(U+'/css','N',['control']);await wait(3000);const w1=await W();const x=app.windows().find(p=>p.url().includes('win=extra'));
ok('Ctrl+N : nouvelle fenêtre visible, entière',w1.length===2&&!!x&&w1.every(w=>w.vis&&w.v[0]===w.cs[0]),w1);
if(x){await hl('/simple',x);ok('le menu s\'ouvre dans la bonne fenêtre',await app.evaluate(()=>global.__pw)===Math.max(...w1.map(w=>w.id)));}
await b.evaluate(()=>{const e=[...document.querySelectorAll('#tabs .tab')].find((e,i)=>/multi/.test(tabs[i]?.url));const r=e.getBoundingClientRect();e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:r.left+20,clientY:r.top+10}))});await wait(500);
await b.evaluate(()=>[...document.querySelectorAll('#menu button,#menu .mi')].find(e=>/Déplacer vers une nouvelle/.test(e.textContent))?.click());
await wait(3000);ok('onglet déplacé vers une nouvelle fenêtre',(await W()).length===3&&!await b.evaluate(()=>tabs.some(t=>/multi/.test(t.url))));
app.process().kill('SIGKILL');process.exit(0)})().catch(e=>{console.log('ÉCHEC exception',e.message);process.exit(1)});

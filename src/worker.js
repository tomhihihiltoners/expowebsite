const COOKIE = "davlink_admin";
const TTL = 43200;

async function mac(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
}
function enc(value) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(value))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
}
function dec(value) {
  value=value.replace(/-/g,"+").replace(/_/g,"/");
  while(value.length%4)value+="=";
  return new TextDecoder().decode(Uint8Array.from(atob(value),c=>c.charCodeAt(0)));
}
async function makeSession(env) {
  const payload=enc(JSON.stringify({exp:Date.now()+TTL*1000}));
  return payload+"."+await mac(env.SESSION_SECRET,payload);
}
async function isAdmin(req,env) {
  const m=(req.headers.get("Cookie")||"").match(/(?:^|;\\s*)davlink_admin=([^;]+)/);
  if(!m)return false;
  const p=m[1].split(".");
  if(p.length!==2)return false;
  if(await mac(env.SESSION_SECRET,p[0])!==p[1])return false;
  try{return JSON.parse(dec(p[0])).exp>Date.now()}catch{return false}
}
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...extra}});
const originOK=req=>req.headers.get("Origin")===new URL(req.url).origin;
function validURL(value){try{const u=new URL(value);return ["http:","https:"].includes(u.protocol)?u.href:null}catch{return null}}
function newId(){const alphabet="abcdefghjkmnpqrstuvwxyz23456789";return Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>alphabet[b%alphabet.length]).join("")}

const HTML = '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Davlink</title><style>*{box-sizing:border-box}body{margin:0;background:#f5f6f8;color:#20242b;font:15px/1.45 system-ui,sans-serif}.wrap{max-width:850px;margin:40px auto;padding:0 18px}.card{background:white;border:1px solid #e5e7eb;border-radius:12px;padding:22px;margin:16px 0}h1{font-size:25px;margin:0 0 5px}h2{font-size:17px;margin:0 0 16px}.muted{color:#707782}.row{display:flex;gap:10px;flex-wrap:wrap}input{width:100%;padding:12px;border:1px solid #d8dce2;border-radius:8px;font:inherit;margin:6px 0 12px}button{border:0;border-radius:8px;padding:11px 16px;background:#20242b;color:white;font:inherit;cursor:pointer}.secondary{background:#eef0f3;color:#20242b}.danger{background:#fff0f0;color:#a32121}.item{border-top:1px solid #eceef1;padding:16px 0;display:flex;justify-content:space-between;gap:15px;align-items:center}.item a{color:#2459b2;overflow-wrap:anywhere}.actions{display:flex;gap:7px;flex-wrap:wrap}.small{font-size:13px}.hidden{display:none}.error{color:#b42318}@media(max-width:600px){.item{align-items:flex-start;flex-direction:column}.card{padding:17px}}</style></head><body><main class="wrap"><header><h1>Davlink</h1><div class="muted">Управление QR-переадресациями</div></header><section id="login" class="card hidden"><h2>Вход администратора</h2><form id="loginForm"><input id="password" type="password" placeholder="Пароль администратора" required><button>Войти</button></form><div id="loginMsg" class="error"></div></section><section id="app" class="hidden"><div class="card"><h2 id="formTitle">Новая ссылка</h2><form id="linkForm"><label>Адрес назначения</label><input id="destination" type="url" placeholder="https://example.com" required><label>Название (необязательно)</label><input id="label" maxlength="80" placeholder="Моя ссылка"><div class="row"><button id="saveBtn">Создать ссылку</button><button type="button" id="cancel" class="secondary hidden">Отмена</button></div><div id="formMsg" class="error"></div></form></div><div class="card"><div class="row" style="justify-content:space-between"><h2>Мои ссылки</h2><button id="logout" class="secondary">Выйти</button></div><div id="list" class="muted">Загрузка...</div></div></section></main><script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js" defer></script><script>
const $=id=>document.getElementById(id);let editing=null;
async function api(path,opts={}){const r=await fetch(path,{...opts,headers:{"Content-Type":"application/json",...(opts.headers||{})}});const d=await r.json().catch(()=>({error:"Ошибка сервера"}));if(!r.ok)throw Error(d.error||"Ошибка");return d}
function login(){ $("login").classList.remove("hidden");$("app").classList.add("hidden")}
function app(){ $("login").classList.add("hidden");$("app").classList.remove("hidden");load()}
$("loginForm").onsubmit=async e=>{e.preventDefault();try{await api("/api/login",{method:"POST",body:JSON.stringify({password:$("password").value})});$("password").value="";app()}catch(x){$("loginMsg").textContent=x.message}};
$("logout").onclick=async()=>{await api("/api/logout",{method:"POST",body:"{}"});login()};
function reset(){editing=null;$("linkForm").reset();$("formTitle").textContent="Новая ссылка";$("saveBtn").textContent="Создать ссылку";$("cancel").classList.add("hidden")}
$("cancel").onclick=reset;
$("linkForm").onsubmit=async e=>{e.preventDefault();try{const body={destination:$("destination").value,label:$("label").value};await api(editing?"/api/links/"+editing:"/api/links",{method:editing?"PUT":"POST",body:JSON.stringify(body)});reset();load()}catch(x){$("formMsg").textContent=x.message}};
async function load(){try{const {links}=await api("/api/links");const box=$("list");box.replaceChildren();if(!links.length){box.textContent="Пока ссылок нет.";return}for(const l of links){const row=document.createElement("div");row.className="item";const info=document.createElement("div"),title=document.createElement("strong"),dest=document.createElement("div"),a=document.createElement("a");title.textContent=l.label||"Без названия";dest.className="small muted";dest.textContent=l.destination;a.href=location.origin+"/"+l.id;a.textContent=a.href;a.target="_blank";a.rel="noopener";info.append(title,dest,a);const actions=document.createElement("div");actions.className="actions";const edit=document.createElement("button");edit.className="secondary";edit.textContent="Изменить";edit.onclick=()=>{editing=l.id;$("destination").value=l.destination;$("label").value=l.label||"";$("formTitle").textContent="Изменить ссылку";$("saveBtn").textContent="Сохранить";$("cancel").classList.remove("hidden");scrollTo(0,0)};const qr=document.createElement("button");qr.className="secondary";qr.textContent="QR-код";qr.onclick=()=>{const w=open("","_blank","width=340,height=410");if(!w)return;w.document.write("<title>QR</title><body style='font:16px system-ui;text-align:center;padding:20px'><h3>QR-код</h3><div id='q'></div><p>"+a.href+"</p><button onclick='print()'>Печать / PDF</button></body>");const s=w.document.createElement("script");s.src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";s.onload=()=>new w.QRCode(w.document.getElementById("q"),{text:a.href,width:240,height:240});w.document.head.append(s)};const del=document.createElement("button");del.className="danger";del.textContent="Удалить";del.onclick=async()=>{if(confirm("Удалить ссылку?")){await api("/api/links/"+l.id,{method:"DELETE"});load()}};actions.append(edit,qr,del);row.append(info,actions);box.append(row)}}catch(e){if(e.message==="Unauthorized")login();else $("list").textContent=e.message}}
(async()=>{try{await api("/api/links");app()}catch{login()}})();
</script></body></html>';

export default {
  async fetch(req,env) {
    const url=new URL(req.url),path=url.pathname;
    if(req.method==="GET"&&path==="/")return new Response(HTML,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
    if(path==="/api/login"&&req.method==="POST"){if(!originOK(req))return json({error:"Forbidden"},403);const b=await req.json().catch(()=>({}));const a=new TextEncoder().encode(String(b.password||"")),c=new TextEncoder().encode(env.ADMIN_PASSWORD||"");let diff=a.length^c.length;for(let i=0;i<Math.max(a.length,c.length);i++)diff|=(a[i]||0)^(c[i]||0);if(!env.ADMIN_PASSWORD||diff!==0)return json({error:"Неверный пароль"},401);return json({ok:true},200,{"Set-Cookie":COOKIE+"="+await makeSession(env)+"; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age="+TTL})}
    if(path==="/api/logout"&&req.method==="POST"){if(!originOK(req))return json({error:"Forbidden"},403);return json({ok:true},200,{"Set-Cookie":COOKIE+"=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0"})}
    if(path.startsWith("/api/")){if(!await isAdmin(req,env))return json({error:"Unauthorized"},401);if(!originOK(req))return json({error:"Forbidden"},403);
      if(path==="/api/links"&&req.method==="GET"){const result=[];let cursor;do{const page=await env.LINKS.list({prefix:"link:",limit:1000,...(cursor?{cursor}:{})});for(const key of page.keys){const v=await env.LINKS.get(key.name,"json");if(v)result.push(v)}cursor=page.list_complete?undefined:page.cursor}while(cursor);result.sort((a,b)=>b.createdAt-a.createdAt);return json({links:result})}
      if(path==="/api/links"&&req.method==="POST"){const b=await req.json().catch(()=>({})),dest=validURL(String(b.destination||""));if(!dest)return json({error:"Нужен корректный http:// или https:// адрес"},400);const key=newId(),item={id:key,label:String(b.label||"").slice(0,80),destination:dest,createdAt:Date.now()};await env.LINKS.put("link:"+key,JSON.stringify(item));return json({id:key})}
      const m=path.match(/^\/api\/links\/([a-z0-9]{8})$/);if(m){const key="link:"+m[1],item=await env.LINKS.get(key,"json");if(!item)return json({error:"Ссылка не найдена"},404);if(req.method==="PUT"){const b=await req.json().catch(()=>({})),dest=validURL(String(b.destination||""));if(!dest)return json({error:"Некорректный адрес"},400);item.destination=dest;item.label=String(b.label||"").slice(0,80);await env.LINKS.put(key,JSON.stringify(item));return json({ok:true})}if(req.method==="DELETE"){await env.LINKS.delete(key);return json({ok:true})}}
      return json({error:"Not found"},404)}
    if(req.method==="GET"&&/^\/[a-z0-9]{8}$/.test(path)){const item=await env.LINKS.get("link:"+path.slice(1),"json");if(!item)return new Response("Ссылка не найдена",{status:404});return new Response(null,{status:302,headers:{"Location":item.destination,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}})}
    return new Response("Not found",{status:404});
  }
};

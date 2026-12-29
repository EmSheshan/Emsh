// hub.js — the home page (see hub.css): a book for Andela and a Pokédex for
// Lacadia. They turn toward the pointer with their gold catching the light
// (shared/gild.js). Pressing one brings it forward, opens it, and its first
// page, which is that region's real dex page drawn small, grows to fill the
// screen before the browser goes there. Coming home plays that backwards.

import { parseCSV, buildDex, groupFamilies } from "./shared/pokeData.js";
import { fillTile } from "./shared/tile.js";
import { GILD } from "./shared/gild.js";

const REGIONS = ["lacadia", "andela"];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const text = (url) => fetch(url).then((r) => (r.ok ? r.text() : "")).catch(() => "");

// ---------------------------------------------------------------- each region's first page

/** The top of a region's real dex page: its bar, banner, search and first families. */
async function firstPage(key) {
  const [html, csv, js] = await Promise.all([text(`${key}/index.html`), text(`${key}/data/pokedex.csv`), text(`${key}/data/region.js`)]);
  // Links and pictures are written relative to the region's folder.
  const page = new DOMParser().parseFromString(html.replace(/(src|href)="(?!\.\.|#|http|data:)/g, `$1="${key}/`).replaceAll("../", ""), "text/html");
  const start = Number(js.match(/startNumber:\s*(\d+)/)?.[1] ?? 0);
  const dex = buildDex(parseCSV(csv), { start });
  const list = Object.values(dex).filter((p) => !p.isForme);
  const grid = page.getElementById("pokedex");
  for (const family of groupFamilies(list, dex).slice(0, 10)) {
    const run = document.createElement("div");
    run.className = "family-run";
    for (const p of family) {
      const card = fillTile(document.createElement("a"), p, { data: `${key}/data/`, shared: "shared/", page: `${key}/cardPage.html`, eager: true });
      card.classList.add("slide-in");
      run.append(card);
    }
    grid.append(run);
  }
  page.getElementById("resultCount").textContent = `${list.length} Pokémon`;
  const types = "Normal Fire Water Electric Grass Ice Fighting Poison Ground Flying Psychic Bug Rock Ghost Dragon Dark Steel Fairy".split(" ");
  page.getElementById("typeFilterContainer").innerHTML = types.map((t) => `<button class="type-filter-btn"><img src="shared/typeIcons/${t}.png" alt=""></button>`).join("");
  page.getElementById("megadex")?.remove();
  page.getElementById("mega-heading")?.remove();
  page.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  const parts = [".bar", ".banner", ".dex"].map((s) => page.querySelector(s).outerHTML).join("");
  return { key, whole: html, count: list.length, html: parts, mons: list };
}
// ---------------------------------------------------------------- folding the flat pieces into solids

const drive=(k,n)=>k.querySelector(`.drive[data-d=${n}]`),mat=el=>new DOMMatrix(getComputedStyle(el).transform);
/* Places every piece of a book for the pose its drivers hold (or `held`, for the body). A piece
   turned away from the eye is hidden, so page order is enough to paint them right. */
function solid(k,held){
  const book=k.querySelector('.book'),d=k._d||(k._d={W:book.offsetWidth,H:book.offsetHeight,T:parseFloat(getComputedStyle(k.querySelector('.sp,.plate')).width)/(k.dataset.r=='lacadia'?.8:1)});
  const {W,H,T}=d,t=H*.011,M=(x,y,z)=>new DOMMatrix().translate(x,y,z);
  const turned=held||mat(drive(k,'book')),body=M(W/2,H/2,0).multiply(turned).multiply(M(-W/2,-H/2,0));
  const lid=body.multiply(M(0,0,T/2+1)).multiply(mat(drive(k,'lid'))),hinge=k.querySelector('.plate')&&body.multiply(M(W+t,H*.5333,T/2+1));
  const flap=hinge&&hinge.multiply(mat(drive(k,'flap')));
  const put=(sel,m)=>{const el=typeof sel=='string'?k.querySelector(sel):sel;if(!el)return;
    const seen=m.m31*(W/2-m.m41)+m.m32*(H/2-m.m42)+m.m33*(2400-m.m43)>0;el.style.transform=m.toString();el.style.visibility=seen?'visible':'hidden';el._m=m};
  const at=(x,y,z)=>body.multiply(M(x,y,z));
  put('.bk',at(0,0,-T/2));k.querySelectorAll('.ly').forEach((el,i)=>put(el,at(0,0,T*(i/11-.5)-(i==11?1:0))));
  put('.sp',at(0,0,-T/2).rotate(0,-90,0));put('.eg.r',at(W*.982,H*.013,T/2-3).rotate(0,90,0));
  put('.eg.t',at(W*.008,H*.013,-T/2+3).rotateAxisAngle(1,0,0,90));put('.eg.b',at(W*.008,H*.987,T/2-3).rotateAxisAngle(1,0,0,-90));
  put('.pg',(flap?at(W*.05,H*.042,T/2):at(W*.008,H*.013,T/2-1)).scale(.5));
  if(Math.abs(lid.m13-body.m13)+Math.abs(lid.m11-body.m11)<.004)k.querySelector('.pg').style.visibility='hidden';   // the lid is shut
  put('.in',lid.multiply(M(W,0,0)).rotate(0,180,0));put('.cv',lid);
  if(flap){const w=H*.088;put('.plate',hinge.multiply(M(0,0,t)).rotate(0,90,0));put('.under',flap.multiply(M(0,0,0)).rotate(0,180,0));
    k.querySelectorAll('.rim').forEach((el,i)=>put(el,flap.multiply(M(-w,0,t*(.25+i*.27)))));put('.top',flap.multiply(M(-w,0,t)))}
  book.classList.add('solid');
}
document.querySelectorAll('.pick').forEach(k=>{drive(k,'book').style.transform='rotateY(24deg)';solid(k)});

const pages = await Promise.all(REGIONS.map(firstPage));
const pickOf = (r) => document.querySelector(`.pick[data-r="${r}"]`);

function fitPages() {
  for (const { key } of pages) {
    const k = pickOf(key), mini = k.querySelector(".mini");
    mini.style.width = `${innerWidth}px`;
    mini.style.transform = `scale(${k.querySelector(".pg").offsetWidth / innerWidth})`;
    k._b = k._d = null;
  }
}
for (const { key, count, html } of pages) {
  const k = pickOf(key), mini = k.querySelector(".mini");
  mini.innerHTML = html;
  mini.inert = true;
  k.querySelector(".lab").textContent = `${count} Pokémon`;
}
fitPages();

// ---------------------------------------------------------------- team maker: three Pokémon, new each visit

{
  const spot = document.querySelector(".toy-mons"), seen = new Set();
  const all = pages.flatMap((r) => r.mons.map((p) => ({ ...p, r: r.key }))).sort(() => Math.random() - 0.5);
  for (const p of all) {
    if (seen.size == 3) break;
    if (seen.has(p.types[0])) continue;
    seen.add(p.types[0]);
    const [one = "Normal", two = one] = p.types.map((t) => t.toLowerCase());
    spot.insertAdjacentHTML("beforeend", `<span class="toy-mon" style="--c: var(--type-${one}); --c2: var(--type-${two})"><span class="disc"></span><img src="${p.r}/data/pokemonArt/small/${p.id}.webp" alt="" onerror="this.parentNode.remove()"></span>`);
  }
}

// ---------------------------------------------------------------- opening, closing, turning

/* Opens a book into its dex; with `from`, plays the same thing backwards from that page. */
let running=false;
/* The Pokédex's clasp: a flap hinged on the body, held to the lid by a magnet. */
const FREE=158,FLAP=a=>`rotateY(${a}deg)`;
function turn(r,from){
  // The Pokédex's screen switches on once its lid is open, so its page grows later.
  const screen=r=='lacadia',Z=screen?1640:1300,TOTAL=Z+750;
  running=true;const k=document.querySelector(`.pick[data-r="${r}"]`),q=s=>k.querySelector(s),book=drive(k,'book'),cv=drive(k,'lid'),pg=q('.pg'),S=q('.slot').getBoundingClientRect(),W=innerWidth,H=innerHeight,small=W<700;
  const rest=from?'translate3d(0,0,0) rotateX(0deg) rotateY(24deg) scale3d(1,1,1)':getComputedStyle(book).transform,shut=from?'rotateY(0deg)':getComputedStyle(cv).transform;
  const s=Math.min(H*.88/S.height,W*(small?.84:.45)/S.width),dx=W/2-S.left-S.width/2+(small?0:S.width*s/2),dy=H/2-S.top-S.height/2,end=`translate3d(${dx}px,${dy}px,0) rotateX(0deg) rotateY(0deg) scale3d(${s},${s},${s})`;
  solid(k,new DOMMatrix(`translate3d(${dx}px,${dy}px,0) scale3d(${s},${s},${s})`));const P=pg.getBoundingClientRect();solid(k);
  const z=P.width/W,ph=P.height/z,vh=Math.max(H,ph),veil=document.createElement('div');veil.className='veil';veil.dataset.region=r;veil.inert=true;veil.style.height=vh+'px';
  const inner=document.createElement('div');inner.innerHTML=q('.mini').innerHTML;veil.append(inner);document.documentElement.append(veil);
  document.querySelector('.home').classList.add('busy');k.classList.add('act');const tint=document.querySelector('.tint');tint.dataset.region=r;
  const go=(el,f,delay,duration,easing='linear')=>el.animate(f,{delay,duration,endDelay:TOTAL-delay-duration,easing,fill:'both'});
  const list=[
    go(book,[{transform:rest},{transform:end}],0,1050,'cubic-bezier(.45,0,.15,1)'),
    go(cv,[{transform:shut},{transform:'rotateY(-179deg)'}],screen?300:430,screen?850:950,'cubic-bezier(.5,0,.25,1)'),
    go(tint,[{opacity:0},{opacity:1}],0,800),
    go(veil,[{opacity:0},{opacity:1}],from?Z-40:Z,from?100:60),
    go(veil,[{transform:`translate(${P.left}px,${P.top}px) scale(${z})`,clipPath:`inset(0 0 ${vh-ph}px 0)`},{transform:'none',clipPath:`inset(0 0 ${vh-H}px 0)`}],Z+60,690,'cubic-bezier(.6,0,.2,1)')];
  if(screen)list.push(
    // the clasp lets go before the lid moves; coming home it is pulled shut last, with one small bounce
    go(drive(k,'flap'),from?[{transform:FLAP(0)},{transform:FLAP(9),offset:.13,easing:'ease-in'},{transform:FLAP(0),offset:.24,easing:'cubic-bezier(.1,.6,.5,1)'},{transform:FLAP(FREE)}]:[{transform:getComputedStyle(drive(k,'flap')).transform},{transform:FLAP(FREE)}],0,from?560:380,from?'linear':'cubic-bezier(.3,0,.2,1)'),
    // a line, then the whole picture; and the white of it, which dips, blinks once more and clears
    go(q('.crt'),[{clipPath:'inset(49.6% 50% 49.6% 50%)'},{clipPath:'inset(49.6% 3% 49.6% 3%)',offset:.34},{clipPath:'inset(49.6% 0% 49.6% 0%)',offset:.48,easing:'cubic-bezier(.3,0,.1,1)'},{clipPath:'inset(0% 0% 0% 0%)'}],1010,330),
    go(q('.flash'),[{opacity:1},{opacity:1,offset:.45},{opacity:.12,offset:.66},{opacity:.6,offset:.76},{opacity:0}],1010,600));
  document.querySelectorAll('.pick').forEach(o=>o!=k&&list.push(go(o,[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(6%)'}],0,450)));
  if(from&&from.y)list.push(go(inner,[{transform:'none'},{transform:`translateY(${-from.y}px)`}],Z+60,690,'cubic-bezier(.6,0,.2,1)'));
  if(from)list.forEach(a=>{a.pause();a.currentTime=TOTAL;a.playbackRate=-1;a.play()});
  return Promise.all(list.map(a=>a.finished)).catch(()=>{}).then(()=>{running=false;if(from){veil.remove();list.forEach(a=>a.cancel());settle();document.querySelector('.home')?.classList.remove('busy');k.classList.remove('act')}});
}
/* Books turn toward the pointer, a dragging finger or a tilted phone; left alone they sway a little so the foil keeps catching light. */
const PAD=2,pose={},ptr={x:0,y:0,on:null},gyro={x:0,y:0};let t0=0,lit=0,drag=null;
const settle=()=>{t0=performance.now();ptr.on=null;for(const r of REGIONS)pose[r]={x:0,y:24,o:0,lid:0,flap:0,v:0}};settle();
/* Near the pointer the flap springs open and then the lid lifts. Away from it the lid
   drops first, and the flap falls until the magnet catches it and clicks it shut. */
function unclasp(p,near){
  p.lid+=((near&&p.flap>70?1:0)-p.lid)*(near?.1:.2);
  if(near)p.v=(p.v+(128-p.flap)*.035)*.74;
  else if(p.flap>0||p.v)p.v=p.lid>.12?p.v*.6:p.v-.5-34/(p.flap+9);
  p.flap+=p.v;
  if(p.flap<0){p.flap=0;p.v=p.v<-4?Math.min(-p.v*.3,4.6):0}
}
let was=0,pace=16,slow=0,tick=false;
function light(now){
  if(left)return;requestAnimationFrame(light);const ks=document.querySelectorAll('.pick');if(!ks.length)return;
  // A slow machine gets a lighter drawing of the foil; at rest it is lit on every other frame.
  if(was&&now-was<200&&(pace+=(now-was-pace)*.05)>21&&slow<2){slow++;pace=16;GILD.fine=false}
  was=now;const rest=!running&&!ptr.on&&(tick=!tick);
  const t=(now-t0)/1000,lx=ptr.lx=(ptr.lx||0)+((ptr.x-(ptr.lx||0))*.08),ly=ptr.ly=(ptr.ly||0)+((ptr.y-(ptr.ly||0))*.08);
  ks.forEach((k,i)=>{const r=k.dataset.r,p=pose[r],book=drive(k,'book'),cv=drive(k,'lid'),flap=drive(k,'flap'),hot=ptr.on==r;
    if(!running){
      const b=k._b||(k._b=k.querySelector('.slot').getBoundingClientRect()),mx=hot?Math.max(-1,Math.min(1,(ptr.px-b.left-b.width/2)/(b.width*.62))):0,my=hot?Math.max(-1,Math.min(1,(ptr.py-b.top-b.height/2)/(b.height*.6))):0;
      const sway=calm?0:1,gy=hot?mx*34:24+gyro.y+sway*Math.sin(t*.8+i*1.4-(i?1.4:0))*7*Math.min(1,t),gx=hot?-my*13:gyro.x;
      p.y+=(gy-p.y)*.11;p.x+=(gx-p.x)*.11;const near=hot&&!drag;p.o+=((near?1:0)-p.o)*.1;
      if(flap)unclasp(p,near);else p.lid=p.o;
      book.style.transform=`translate3d(0,${-2.2*p.o}%,0) rotateX(${p.x}deg) rotateY(${p.y}deg) scale3d(1,1,1)`;cv.style.transform=`rotateY(${-15*p.lid}deg)`;if(flap)flap.style.transform=FLAP(p.flap);
    }
    solid(k);if(rest)return;const d=Math.min(devicePixelRatio||1,2),q=slow?d:2;
    k.style.setProperty('--gl',(50+p.y*1.5+p.x*2+lx*20)+'%');
    if(!GILD.ok)return;const H=k.querySelector('.slot').offsetHeight,W=k.querySelector('.slot').offsetWidth,zoom=running&&k.classList.contains('act')?1.4:1;
    k.querySelectorAll('canvas').forEach(c=>{const key=c.dataset.k,face=c.parentNode,f=face._m;if(!f||face.style.visibility!='visible')return;
      // PAD: the canvas is that much larger than its face all round (hub.css), so the outline can be soft
      const cw=Math.round((face.offsetWidth+2*PAD)*q*zoom),ch=Math.round((face.offsetHeight+2*PAD)*q*zoom);if(c.width!=cw||c.height!=ch){c.width=cw;c.height=ch}
      GILD.face(c,r+'-'+key,f,key=='cover'?[0,0,0]:key=='clasp'?[W/H/2,.117,0]:[-W/H/2,0,0],[lx,ly],PAD*q*zoom,key=='clasp'?[.026,.003]:key=='spine'?[0,-1]:r=='lacadia'?[.045,.045]:[-1,.013],face.offsetHeight/H,q*zoom/Math.min(devicePixelRatio||1,2))})});
  if(GILD.ok)document.documentElement.classList.add('lit');
}
GILD.start('shared/book/',['andela-cover','andela-spine','lacadia-cover','lacadia-clasp']);if(calm){setTimeout(()=>{requestAnimationFrame(light)},0)}else requestAnimationFrame(light);
addEventListener('pointermove',e=>{ptr.x=e.clientX/innerWidth*2-1;ptr.y=e.clientY/innerHeight*2-1;ptr.px=e.clientX;ptr.py=e.clientY;const k=e.target.closest&&e.target.closest('.pick');if(e.pointerType=='mouse')ptr.on=k?k.dataset.r:null;else if(drag){if(Math.abs(e.clientX-drag.x)>8)drag.moved=true;ptr.on=drag.r}},{passive:true});
addEventListener('pointerdown',e=>{const k=e.target.closest('.pick');if(k&&e.pointerType!='mouse')drag={r:k.dataset.r,x:e.clientX}});
for(const n of['pointerup','pointercancel'])addEventListener(n,e=>{if(e.pointerType!='mouse'){const d=drag;ptr.on=null;ptr.x=ptr.y=0;setTimeout(()=>{if(drag==d)drag=null},60)}});
document.addEventListener('pointerleave',()=>{ptr.on=null});
let tilt0=null;addEventListener('deviceorientation',e=>{if(e.gamma==null||matchMedia('(hover:hover)').matches)return;tilt0=tilt0||[e.beta,e.gamma];const c=(v,m)=>Math.max(-m,Math.min(m,v));gyro.y=c((e.gamma-tilt0[1])*-1.1,26);gyro.x=c((e.beta-tilt0[0])*.5,10);ptr.x=c((e.gamma-tilt0[1])/22,1)});

/* The book is open and a picture of the dex page fills the screen. The page itself is now
   built right here, behind that picture, which goes once the page is complete: loading it
   the ordinary way would clear the screen and draw everything a second time. */
let left=false;
const CLOSING='emsh:closing';
addEventListener('popstate',e=>{if(!left&&e.state?.emsh&&e.state.emsh!='home')location.reload()});   // Forward, into a dex
async function go(r){
  const url=new URL(`${r}/index.html`,location.href),veil=document.querySelector('.veil');
  try{
    if(!veil)throw 0;
    const mods=['index.js','field.js'].map(f=>new URL('shared/'+f,location.href).href);
    const page=new DOMParser().parseFromString(pages.find(p=>p.key==r).whole,'text/html');
    page.querySelectorAll('body script').forEach(e=>e.remove());
    const sheets=[...document.querySelectorAll('link[rel=stylesheet]')],icon=document.querySelector('link[rel=icon]');
    left=true;document.documentElement.dataset.arriving='';
    // From here on this is the dex page, address included; Back closes the book again.
    history.replaceState({emsh:'home'},'');history.pushState({emsh:r},'',url);
    document.documentElement.dataset.region=r;document.title=page.title;icon.href=page.querySelector('link[rel=icon]').href;
    for(const l of sheets)if(/hub\.css|region\.css/.test(l.href)&&!l.href.includes(`/${r}/`))l.remove();
    document.body.replaceWith(document.adoptNode(page.body));scrollTo(0,0);
    await Promise.all(mods.map(m=>import(m)));
    const root=document.documentElement;
    await new Promise(ok=>{const done=()=>'arriving'in root.dataset||(o.disconnect(),ok()),o=new MutationObserver(done);o.observe(root,{attributes:true});done()});
    requestAnimationFrame(()=>requestAnimationFrame(()=>veil.remove()));
  }catch{location.href=url}
}
document.addEventListener('click',e=>{
  const k=e.target.closest('.pick');if(!k||(drag&&drag.moved)||running)return;
  if(calm)go(k.dataset.r);else{scrollTo(0,0);turn(k.dataset.r).then(()=>go(k.dataset.r))}
});
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(!running&&!left)fitPages()},150)});

/* Home from a dex: the page shrinks back into its book, which closes. */
function comeHome(r){
  document.querySelectorAll('.veil').forEach(v=>v.remove());document.getAnimations().forEach(a=>a.cancel());
  document.querySelector('.home').classList.remove('busy');document.querySelectorAll('.pick').forEach(k=>k.classList.remove('act'));
  running=false;delete document.documentElement.dataset.closing;
  if(REGIONS.includes(r)&&!calm){scrollTo(0,0);turn(r,{y:0})}else settle();
}
const taken=()=>{try{const r=sessionStorage.getItem(CLOSING);sessionStorage.removeItem(CLOSING);return r}catch{return null}};
const back=taken();if(back)comeHome(back);
/* The browser's Back button can bring this page back exactly as it was left: open. */
addEventListener('pageshow',e=>{if(e.persisted&&!left){const v=document.querySelector('.veil');comeHome(taken()||v?.dataset.region)}});

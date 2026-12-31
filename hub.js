// hub.js — the home page (see hub.css): a book for Andela and a Pokédex for
// Lacadia. They turn toward the pointer with their gold catching the light
// (shared/gild.js). Pressing one brings it forward, opens it, and its first
// page, which is that region's real dex page drawn small, grows to fill the
// screen before the browser goes there. Coming home plays that backwards, from the
// page as it was left.

import { parseCSV, buildDex, groupFamilies } from "./shared/pokeData.js";
import { fillTile } from "./shared/tile.js";
import { GILD } from "./shared/gild.js";
import { snapshot, cover, unpinch, SPARE } from "./shared/leave.js";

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
  for (const family of groupFamilies(list, dex).slice(0, 14)) {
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

/* The Pokédex's latch: its place on the lid (in lid widths and heights) and its width in book heights. */
const LATCH={x:1088/1200,y:802/1500,w:118/1500};
/* How far each one is turned when left alone: they stand facing each other. */
const REST={lacadia:24,andela:-24};
const drive=(k,n)=>k.querySelector(`.drive[data-d=${n}]`),mat=el=>new DOMMatrix(getComputedStyle(el).transform);
/* (The pieces are the book's own children: the page inside may use the same names.) */
/* Places every piece of a book for the pose its drivers hold (or `held`, for the body). A piece
   turned away from the eye is hidden, so page order is enough to paint them right. */
/* The pose is read for all books together, before anything is moved: reading after each move
   would make the browser work its styles out again every time. */
const read=k=>Object.fromEntries(['book','lid','latch','leaf'].map(n=>[n,drive(k,n)]).filter(([,el])=>el).map(([n,el])=>[n,mat(el)]));
const write=(el,name,value)=>{const was=el._w||(el._w={});if(was[name]!==value)el.style.setProperty(name,was[name]=value)};
function solid(k,held,now=read(k)){
  const book=k.querySelector('.book'),d=k._d||(k._d={W:book.offsetWidth,H:book.offsetHeight,T:parseFloat(getComputedStyle(k.querySelector('.book>.sp,.book>.plate')).width)/(k.dataset.r=='lacadia'?.5:1)});
  const {W,H,T}=d,t=H*.011,M=(x,y,z)=>new DOMMatrix().translate(x,y,z);
  const turned=held||now.book,body=M(W/2,H/2,0).multiply(turned).multiply(M(-W/2,-H/2,0));
  const lid=body.multiply(M(0,0,T/2+1)).multiply(now.lid),slide=now.latch;
  // the latch rides on the lid: a thick piece in its track that folds over the lid's edge
  const latch=slide&&lid.multiply(M(W*LATCH.x,H*LATCH.y,0)).multiply(slide);
  const put=(sel,m,both)=>{const el=typeof sel=='string'?k.querySelector('.book>'+sel):sel;if(!el)return;
    const seen=m.m31*(W/2-m.m41)+m.m32*(H/2-m.m42)+m.m33*(2400-m.m43)>0;if(seen||both)write(el,'transform',m.toString());write(el,'visibility',seen||both?'visible':'hidden');el._m=m};
  const at=(x,y,z)=>body.multiply(M(x,y,z));
  put('.bk',at(0,0,-T/2));k.querySelectorAll('.book>.ly').forEach((el,i)=>put(el,at(0,0,T*(i/11-.5)-(i==11?1:0))));
  put('.sp',at(0,0,-T/2).rotate(0,-90,0));put('.eg.r',at(W*.982,H*.013,T/2-3).rotate(0,90,0));
  put('.eg.t',at(W*.008,H*.013,-T/2+3).rotateAxisAngle(1,0,0,90));put('.eg.b',at(W*.008,H*.987,T/2-3).rotateAxisAngle(1,0,0,-90));
  put('.pg',(latch?at(W*.07,H*.055,T/2):at(W*.008,H*.013,T/2-1)).scale(.5));
  // The lid is a board with some thickness: its outside, slices of its edge, and its inside.
  const turn=now.lid,open=Math.atan2(-turn.m13,turn.m11)*180/Math.PI,shut=Math.abs(open)<.12&&!k.classList.contains('act'),thick=H*(latch?.022:.011),all=s=>[...k.querySelectorAll('.book>'+s)];
  const inside=lid.multiply(M(W,0,-thick)).rotate(0,180,0),away=Math.abs(open)>90;
  all('.slab').forEach((el,i,a)=>put(el,away?lid.multiply(M(W,0,-thick*(i+.5)/a.length)).rotate(0,180,0):lid.multiply(M(0,0,-thick*(1-(i+.5)/a.length))),true));
  put('.in',inside);put('.cv',lid);
  if(latch){
    // the frame stands up round the screen, and the controls stand up off the lid
    const rise=H*.013,tall=H*.021;all('.wall').forEach((el,i)=>put(el,at(0,0,T/2+rise*i/4)));put('.bed',at(0,0,T/2+rise));
    all('.stem').forEach((el,i)=>put(el,inside.multiply(M(0,0,tall*i/6))));put('.nubs',inside.multiply(M(0,0,tall)));
  }else{
    // more pages show under the first as the book is laid open, and its first leaf follows the cover over
    const lie=Math.min(1,Math.abs(open)/170)**2;all('.sheet').forEach((el,i)=>put(el,at(W*(.008+(4-i)*.0032*lie),H*(.013+(4-i)*.0009*lie),T/2-1.4+i*.3)));
    const leaf=at(W*.008,H*.013,T/2+.5).multiply(now.leaf),w=W*.974;put('.leaf.front',leaf);put('.leaf.back',leaf.multiply(M(w,0,0)).rotate(0,180,0));
    all('.leaf').forEach(el=>write(el,'--bend',Math.abs(leaf.m13).toFixed(3)));
  }
  // While it is closed the insides aren't laid out or painted at all, which saves a lot of memory.
  k.classList.toggle('shut',shut);if(shut)write(k.querySelector('.pg'),'visibility','hidden');
  if(latch){put('.plate',latch.multiply(M(H*LATCH.w,0,t)).rotate(0,90,0));
    k.querySelectorAll('.book>.rim').forEach((el,i)=>put(el,latch.multiply(M(0,0,t*(.25+i*.27)))));put('.top',latch.multiply(M(0,0,t)))}
  book.classList.add('solid');k._body=body;
}

/* The book's ribbon: a strip of satin fixed at the top of the spine. It marks a page
   further in, so the open page lies over it, and its tail hangs out at the bottom, swinging as the book moves: a chain of
   points under gravity. */
const LINKS=9;
function ribbon(k,now){
  const svg=k.querySelector('.ribbon');if(!svg||!k._body||!k._d)return;
  const {W,H,T}=k._d,b=k._body,see=(x,y,z)=>{const p=b.transformPoint(new DOMPoint(x,y,z)),s=2400/(2400-p.z);return[W/2+(p.x-W/2)*s,H/2+(p.y-H/2)*s,s]};
  const big=Math.hypot(b.m21,b.m22,b.m23),flat=Array.from({length:9},(_,i)=>see(W*(.03+.06*(i/9)**1.4),H*(.04+.95*i/9),T/2-2)),out=see(W*.09,H*.99,T/2-2),L=H*.0145*big,wide=H*.03*big;
  let r=k._rib;
  if(!r||Math.abs(r.big/big-1)>.25||calm)r=k._rib={big,p:Array.from({length:LINKS},(_,i)=>{const x=out[0],y=out[1]+i*L;return{x,y,u:x,v:y}})};
  r.big=big;const P=r.p,steps=calm?0:2,air=Math.sin(now/1700)*.5+Math.sin(now/930+1)*.3;
  for(let n=0;n<steps;n++){
    P.forEach((q,i)=>{const dx=(q.x-q.u)*.965,dy=(q.y-q.v)*.965;q.u=q.x;q.v=q.y;q.x+=dx+air*.03*big*i/LINKS*H/400;q.y+=dy+.16*big*H/400});
    for(let c=0;c<6;c++){P[0].x=out[0];P[0].y=out[1];for(let i=1;i<LINKS;i++){const a=P[i-1],q=P[i];let dx=q.x-a.x,dy=q.y-a.y;const d=Math.hypot(dx,dy)||1,e=(d-L)/d;if(i==1){q.x-=dx*e;q.y-=dy*e;q.x+=(out[0]-q.x)*.3}else{dx*=e/2;dy*=e/2;a.x+=dx;a.y+=dy;q.x-=dx;q.y-=dy}}}
  }
  // drawn as one smooth strip with a notched end, shaded along its length by the way it leans
  const line=[...flat,...P.map(q=>[q.x,q.y])],n=line.length,left=[],right=[],on=(i,t)=>{const a=line[Math.max(i-1,0)],b=line[i],c=line[i+1],d=line[Math.min(i+2,n-1)];
    return[0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t))};
  const pts=[];for(let i=0;i<n-1;i++)for(let t=0;t<5;t++)pts.push(on(i,t/5));pts.push(line[n-1]);
  const twist=i=>Math.sin(i*.16+now/1500),end=pts.length-1;
  pts.forEach((q,i)=>{const a=pts[Math.max(i-1,0)],c=pts[Math.min(i+1,end)],nx=c[1]-a[1],ny=a[0]-c[0],l=(Math.hypot(nx,ny)||1)/(wide/2);left.push([q[0]-nx/l,q[1]-ny/l]);right.unshift([q[0]+nx/l,q[1]+ny/l])});
  const f=q=>q[0].toFixed(1)+' '+q[1].toFixed(1);
  svg.querySelector('path').setAttribute('d','M'+[...left,pts[end-3],...right].map(f).join('L')+'z');
  const g=svg.querySelector('linearGradient'),y0=pts[0][1],y1=pts[end][1];g.setAttribute('y1',y0);g.setAttribute('y2',y1);
  [...g.children].forEach((el,i,all)=>{const j=Math.round(i/(all.length-1)*end),a=pts[Math.max(j-2,0)],c=pts[Math.min(j+2,end)],lean=(c[0]-a[0])/(Math.hypot(c[0]-a[0],c[1]-a[1])||1),v=Math.max(0,Math.min(1,.5+lean*.7+.32*twist(j)));
    el.setAttribute('offset',Math.max(0,Math.min(1,(pts[j][1]-y0)/(y1-y0||1))));el.style.stopColor=`color-mix(in srgb,#f39a63 ${Math.round(v*100)}%,#ad3d1c)`});
}
document.querySelectorAll('.pick').forEach(k=>{drive(k,'book').style.transform=`rotateY(${REST[k.dataset.r]}deg)`;solid(k)});

const pages = await Promise.all(REGIONS.map(firstPage));
const pickOf = (r, root = document) => root.querySelector(`.pick[data-r="${r}"]`);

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

// ---------------------------------------------------------------- opening, closing, turning

/* Opens a book into its dex, or with `back` plays all of that backwards. With `from` (coming home) the book fades in lying open, its
   screen still on, and the opening plays backwards from there. */
let running=false,opening=false;
/* The opening has a clock of its own, wound on by each drawn frame (light()): a phone that
   stalls for a moment shows it a little later instead of skipping part of it. */
let reel=null;
function play(list,total,way){
  return new Promise(done=>{reel={list,total,way,t:way>0?0:total,last:0,done}});
}
function wind(now){
  if(!reel)return;const c=reel;c.t+=c.way*(c.last?Math.min(50,Math.max(0,now-c.last)):0);c.last=now;
  const t=Math.max(0,Math.min(c.total,c.t));c.list.forEach(a=>{a.currentTime=t});
  if(c.way>0?c.t>=c.total:c.t<=0){reel=null;c.done()}
}
/* The big picture of the dex page that grows out of the book. It is made, with the inside of
   the book, once it is pressed, and nothing moves until both are
   unpacked: doing that along the way made phones stutter. */
let veil=null;
function prepare(r,home=document){
  if(veil?.dataset.region==r)return veil.ready;
  putAway();const k=pickOf(r,home);k.classList.add('act');
  veil=document.createElement('div');veil.className='veil';veil.dataset.region=r;veil.inert=true;veil.style.opacity=0;
  const inner=document.createElement('div');inner.innerHTML=k.querySelector('.mini').innerHTML;veil.append(inner);
  const pics=[...k.querySelectorAll('.mini img'),...inner.querySelectorAll('img')];
  pics.forEach(i=>{i.decoding='sync';i.loading='eager'});document.documentElement.append(veil);
  const near=pics.filter(i=>i.closest('.veil')&&i.getBoundingClientRect().top<innerHeight);
  return veil.ready=Promise.race([Promise.all([home==document?reach(r):0,...near.map(i=>i.decode().catch(()=>{}))]),new Promise(ok=>setTimeout(ok,700))])
    .then(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
}
function putAway(){
  if(veil){pickOf(veil.dataset.region).classList.remove('act');veil.remove();veil=null}
}
/* The other way round: the page as it stands (leave.js) covers the screen, and the same
   page is in the book, in place of its first one, until the book is shut. */
function inside(k,view){
  const mini=k.querySelector('.mini'),page=view.spare;k._first=[...mini.childNodes];mini.replaceChildren(page);
  mini.style.width=view.width+'px';mini.style.transform=`scale(${k.querySelector('.pg').offsetWidth/view.width})`;
  return Promise.race([Promise.all([...page.querySelectorAll('img')].map(i=>i.decode().catch(()=>{}))),new Promise(ok=>setTimeout(ok,500))]);
}
/* The Pokédex's latch slides down its track to let the lid go: 0 is locked, 1 is free. */
const SLIDE=a=>`translate3d(0,${a*6.4}%,0)`;
function turn(r,from,back){
  // The Pokédex's screen switches on once its lid is open, so its page grows later.
  const screen=r=='lacadia',Z=screen?1900:1520,TOTAL=from?(screen?Z:1490):Z+750;
  reach(r);running=true;const k=document.querySelector(`.pick[data-r="${r}"]`),q=s=>k.querySelector(s),book=drive(k,'book'),cv=drive(k,'lid'),pg=q('.pg'),S=q('.slot').getBoundingClientRect(),W=innerWidth,H=innerHeight,small=W<700;
  const rest=from||back?`translate3d(0,0,0) rotateX(0deg) rotateY(${REST[r]}deg) scale3d(1,1,1)`:getComputedStyle(book).transform,shut=from||back?'rotateY(0deg)':getComputedStyle(cv).transform;
  const s=Math.min(H*.88/S.height,W*(small?.84:.45)/S.width),dx=W/2-S.left-S.width/2+(small?0:S.width*s/2),dy=H/2-S.top-S.height/2,end=`translate3d(${dx}px,${dy}px,0) rotateX(0deg) rotateY(0deg) scale3d(${s},${s},${s})`;
  solid(k,new DOMMatrix(`translate3d(${dx}px,${dy}px,0) scale3d(${s},${s},${s})`));const P=pg.getBoundingClientRect();solid(k);
  const z=P.width/(back?veil.view.width:W),ph=P.height/z,F=H+SPARE,vh=Math.max(F,ph),near=back&&veil.view.pinch||{s:1,x:0,y:0};if(!from)veil.style.height=vh+'px';
  document.querySelector('.home').classList.add('busy');k.classList.add('act');const tint=document.querySelector('.tint');tint.dataset.region=r;
  const go=(el,f,delay,duration,easing='linear')=>{const a=el.animate(f,{delay,duration,endDelay:TOTAL-delay-duration,easing,fill:'both'});a.pause();return a};
  const list=[
    go(book,[{transform:rest},{transform:end}],0,1050,'cubic-bezier(.45,0,.15,1)'),
    go(cv,[{transform:shut},{transform:'rotateY(-179deg)'}],screen?300:430,screen?850:950,'cubic-bezier(.5,0,.25,1)'),
    go(tint,[{opacity:0},{opacity:1}],0,800)];
  if(!from)list.push(
    // the glass over the screen, or the shade of the page's fold, clears as the picture leaves it
    go(q('.glass'),[{opacity:1},{opacity:0}],Z-180,180),
    go(veil,[{opacity:0},{opacity:1}],Z,60),
    // it is cut off at the foot of the page: the frame moves up by that much and its contents
    // back down, which a phone can do without drawing the page again (a clip-path can't)
    go(veil,[{transform:`translate(${P.left}px,${P.top}px) scale(${z}) translateY(${ph-vh}px)`},{transform:`translate(${-near.x*near.s}px,${-near.y*near.s}px) scale(${near.s}) translateY(${F-vh}px)`}],Z+60,690,'cubic-bezier(.6,0,.2,1)'),
    go(veil.firstChild,[{transform:`translateY(${vh-ph}px)`},{transform:`translateY(${vh-F}px)`}],Z+60,690,'cubic-bezier(.6,0,.2,1)'));
  if(!screen)list.push(go(drive(k,'leaf'),[{transform:from||back?'rotateY(0deg)':getComputedStyle(drive(k,'leaf')).transform},{transform:'rotateY(-177deg)'}],700,780,'cubic-bezier(.5,0,.3,1)'));
  // the latch slides free before the lid moves; coming home it snaps back up last
  if(screen)list.push(go(drive(k,'latch'),[{transform:from||back?SLIDE(0):getComputedStyle(drive(k,'latch')).transform},{transform:SLIDE(1)}],0,from||back?340:260,from||back?'cubic-bezier(.1,.7,.6,1)':'cubic-bezier(.4,0,.2,1)'));
  if(screen)list.push(
    // a line, then the whole picture; and the white of it, which dips, blinks once more and clears
    go(q('.crt'),[{clipPath:'inset(49.6% 50% 49.6% 50%)'},{clipPath:'inset(49.6% 3% 49.6% 3%)',offset:.34},{clipPath:'inset(49.6% 0% 49.6% 0%)',offset:.48,easing:'cubic-bezier(.3,0,.1,1)'},{clipPath:'inset(0% 0% 0% 0%)'}],1010,330),
    go(q('.flash'),[{opacity:1},{opacity:1,offset:.45},{opacity:.12,offset:.66},{opacity:.6,offset:.76},{opacity:0}],1010,600));
  document.querySelectorAll('.pick').forEach(o=>o!=k&&list.push(go(o,[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(6%)'}],0,450)));
  const shutAgain=()=>{running=opening=false;list.forEach(a=>a.cancel());settle();document.querySelector('.home')?.classList.remove('busy');putAway();k.classList.remove('act');if(k._first){k.querySelector('.mini').replaceChildren(...k._first);k._first=null;fitPages()}};
  if(from){
    // laid open and drawn out of sight first, then it fades in and closes
    list.forEach(a=>{a.currentTime=TOTAL});k.style.opacity=0;solid(k);
    return from().then(()=>{k.style.opacity='';k.animate([{opacity:0},{opacity:1}],{duration:260,easing:'ease-out'});return play(list,TOTAL,-1)}).then(shutAgain);
  }
  if(back)list.forEach(a=>{a.currentTime=TOTAL});   // or one frame of it is drawn from its start, a flicker
  if(back)return play(list,TOTAL,-1.25).then(shutAgain);
  return play(list,TOTAL,4/3).then(()=>{running=false});   // a quarter shorter than the times above say
}
/* Books turn toward the pointer, a dragging finger or a tilted phone; left alone they sway a little so the foil keeps catching light. */
const PAD=2,pose={},ptr={x:0,y:0,on:null},gyro={x:0,y:0};let t0=0,lit=0,drag=null;
const settle=()=>{t0=performance.now();ptr.on=null;for(const r of REGIONS)pose[r]={x:0,y:REST[r],o:0,lid:0,slip:0,v:0}};settle();
/* Near the pointer the latch slides down and then the lid lifts. Away from it the lid
   drops first, and then the latch springs back up and locks. */
function unclasp(p,near,h){
  p.lid+=((near&&p.slip>.85?1:0)-p.lid)*ease(near?.1:.2,h);
  p.v=(p.v+((near||p.lid>.07?1:0)-p.slip)*.09*h)*.62**h;p.slip+=p.v*h;
  if(p.slip<0||p.slip>1){p.slip=p.slip<0?0:1;p.v=0}   // it stops dead against the end of its track
}
/* A step of `part` of the way at 60 frames a second, for a frame `h` times as long: the books
   answer the pointer equally fast on every screen, however many frames it manages. */
const ease=(part,h)=>1-(1-part)**h;
let was=0,pace=16,slow=0,turnOf=0,crawl=0,plain=false;
/* Lighting a face is the dearest thing on the page, so a phone lights them in turn, one at a time, and in
   a simpler way; the books themselves still move on every frame. */
const phone=matchMedia('(pointer: coarse)').matches;if(phone)GILD.fine=false;
/* The insides are only loaded for a book someone reaches for. */
const INSIDE={lacadia:['lacadia-in','lacadia-nubs','lacadia-bed'],andela:['andela-in']},reach=r=>Promise.all(INSIDE[r].map(f=>GILD.need(f)));
function light(now){
  if(left)return;requestAnimationFrame(light);wind(now);const ks=document.querySelectorAll('.pick');if(!ks.length)return;
  // A slow machine gets a lighter drawing of the foil; at rest it is lit on every other frame.
  if(was&&now-was<200&&(pace+=(now-was-pace)*.08)>21&&slow<2){slow++;pace=16;GILD.fine=false}
  // If even that is too much (no graphics card at work), the books keep to their still pictures.
  if(!phone&&!plain&&was&&now-was<400){crawl=slow>1&&now-was>40?crawl+now-was:Math.max(0,crawl-60);if(crawl>1500){plain=true;document.documentElement.classList.remove('lit');document.querySelectorAll('.lit-face').forEach(e=>e.classList.remove('lit-face'))}}
  const step=was?Math.min(4,(now-was)/16.67):1;was=now;if(phone)turnOf++;GILD.moving=running||!!ptr.on;
  const t=(now-t0)/1000,lx=ptr.lx=(ptr.lx||0)+((ptr.x-(ptr.lx||0))*ease(.08,step)),ly=ptr.ly=(ptr.ly||0)+((ptr.y-(ptr.ly||0))*ease(.08,step));
  const live=[...ks].map((k,i)=>[k,i]).filter(([k])=>!(running&&k._lit&&!k.classList.contains('act')));
  live.forEach(([k,i])=>{const r=k.dataset.r,p=pose[r],book=drive(k,'book'),cv=drive(k,'lid'),latch=drive(k,'latch'),leaf=drive(k,'leaf'),hot=ptr.on==r;
    if(!running){
      const b=k._b||(k._b=k.querySelector('.slot').getBoundingClientRect()),mx=hot?Math.max(-1,Math.min(1,(ptr.px-b.left-b.width/2)/(b.width*.62))):0,my=hot?Math.max(-1,Math.min(1,(ptr.py-b.top-b.height/2)/(b.height*.6))):0;
      const sway=calm?0:1,gy=hot?mx*34:REST[r]+gyro.y+(i?-1:1)*sway*Math.sin(t*.8)*7*Math.min(1,t),gx=hot?-my*13:gyro.x;
      p.y+=(gy-p.y)*ease(.11,step);p.x+=(gx-p.x)*ease(.11,step);const near=hot&&!drag;p.o+=((near?1:0)-p.o)*ease(.1,step);
      if(latch)unclasp(p,near,step);else p.lid=p.o;
      book.style.transform=`translate3d(0,${-2.2*p.o}%,0) rotateX(${p.x}deg) rotateY(${p.y}deg) scale3d(1,1,1)`;cv.style.transform=`rotateY(${-15*p.lid}deg)`;if(latch)latch.style.transform=SLIDE(p.slip);if(leaf)leaf.style.transform=`rotateY(${-5*p.lid}deg)`;
    }
  });
  const poses=live.map(([k])=>read(k));
  live.forEach(([k,i],n)=>{const r=k.dataset.r,p=pose[r];solid(k,null,poses[n]);ribbon(k,now);
    // the book in hand is lit up to 60 times a second, one that only sways 30 times
    const hot=running||ptr.on==r,rest=!phone&&now-(k._at||0)<(hot?13:29)*(slow?2:1);if(!rest)k._at=now;
    // a face that has just come into view is lit at once, whatever the pace
    if(rest&&!(GILD.ok&&!plain&&[...k.querySelectorAll('canvas')].some(c=>c.parentNode.style.visibility=='visible'&&!c.parentNode.classList.contains('lit-face'))))return;const d=Math.min(devicePixelRatio||1,2),q=slow>1?1:slow||phone?Math.min(d,1.5):Math.max(d,1.5);
    k.querySelectorAll('.eg').forEach(el=>el.style.visibility=='visible'&&write(el,'--gl',(50+p.y*1.5+p.x*2+lx*20).toFixed(1)+'%'));
    k._lit=true;if(!GILD.ok||plain)return;const H=k.querySelector('.slot').offsetHeight,W=k.querySelector('.slot').offsetWidth,zoom=running&&!slow?phone?1.25:1.4:1;
    const seen=[...k.querySelectorAll('canvas')].filter(c=>c.parentNode._m&&c.parentNode.style.visibility=='visible'&&GILD.has(r+'-'+c.dataset.k));
    seen.forEach((c,j)=>{const key=c.dataset.k,face=c.parentNode,f=face._m;
      if(!running&&/^(in|bed|nubs)$/.test(key)&&c.width>1&&face.classList.contains('lit-face'))return;   // only a sliver of it shows
      if(phone&&c.width>1&&face.classList.contains('lit-face')&&turnOf%(2*seen.length)!=2*j+(running?0:i))return;face.classList.add('lit-face');
      // PAD: the canvas is that much larger than its face all round (hub.css), so the outline can be soft
      // (Browsers keep a very small canvas off the graphics card, and copying to it then holds up everything: the latch gets a larger one.)
      const fw=face.offsetWidth+2*PAD,fh=face.offsetHeight+2*PAD,z=Math.max(q*zoom,Math.sqrt(20000/(fw*fh)));
      const cw=Math.round(fw*z),ch=Math.round(fh*z);if(c.width!=cw||c.height!=ch){c.width=cw;c.height=ch}
      GILD.face(c,r+'-'+key,f,key=='cover'?[0,0,0]:key=='clasp'?[W/H/2-.03,.093,0]:[-W/H/2,0,0],[lx,ly],PAD*z,key=='clasp'?[.028,-1]:key=='spine'?[0,-1]:r=='lacadia'?[.045,.045]:key=='in'?[.013,-1]:[-1,.013],face.offsetHeight/H,z/Math.min(devicePixelRatio||1,2))})});
  if(GILD.ok&&!plain)document.documentElement.classList.add('lit');
}
const HOME=new URL('./',location.href).href,ignite=()=>GILD.start(HOME+'shared/book/',['andela-cover','andela-spine','lacadia-cover','lacadia-clasp']);
const models=ignite();if(calm){setTimeout(()=>{requestAnimationFrame(light)},0)}else requestAnimationFrame(light);
addEventListener('pointermove',e=>{ptr.x=e.clientX/innerWidth*2-1;ptr.y=e.clientY/innerHeight*2-1;ptr.px=e.clientX;ptr.py=e.clientY;const k=e.target.closest&&e.target.closest('.pick');if(e.pointerType=='mouse'){ptr.on=k?k.dataset.r:null;if(ptr.on&&!left)reach(ptr.on)}else if(drag){if(Math.abs(e.clientX-drag.x)>8)drag.moved=true;ptr.on=drag.r}},{passive:true});
addEventListener('pointerdown',e=>{if(!e.isPrimary){drag=ptr.on=null;return}   // two fingers zoom; they don't turn the book
  const k=e.target.closest('.pick');if(k&&!opening&&!calm&&e.pointerType=='mouse')prepare(k.dataset.r);if(k&&e.pointerType!='mouse')drag={r:k.dataset.r,x:e.clientX}});
for(const n of['pointerup','pointercancel'])addEventListener(n,e=>{if(e.pointerType!='mouse'){const d=drag;ptr.on=null;ptr.x=ptr.y=0;setTimeout(()=>{if(drag==d)drag=null},60)}});
document.addEventListener('pointerleave',()=>{ptr.on=null});
let tilt0=null;addEventListener('deviceorientation',e=>{if(e.gamma==null||matchMedia('(hover:hover)').matches)return;tilt0=tilt0||[e.beta,e.gamma];const c=(v,m)=>Math.max(-m,Math.min(m,v));gyro.y=c((e.gamma-tilt0[1])*-1.1,26);gyro.x=c((e.beta-tilt0[0])*.5,10);ptr.x=c((e.gamma-tilt0[1])/22,1)});

/* The book is open and a picture of the dex page fills the screen. The page itself is now
   built right here, behind that picture, which goes once the page is complete: loading it
   the ordinary way would clear the screen and draw everything a second time. The home page
   is kept aside, and comes back the same way (home(), below). */
let left=false,kept=null;
const CLOSING='emsh:closing';
addEventListener('popstate',e=>{if(!left&&(e.state?.emsh&&e.state.emsh!='home'||new URL('./',location.href).href!=HOME))location.reload()});   // Forward, into a dex
/* Clouds and shimmer in one picture of a page go on from where the other has them. */
function keepTime(from,to){
  const list=el=>{const n={};return el.getAnimations({subtree:true}).filter(a=>a.animationName).map(a=>[a.animationName+(n[a.animationName]=(n[a.animationName]||0)+1),a])};
  const times=new Map(list(from).map(([k,a])=>[k,a.currentTime]));list(to).forEach(([k,a])=>{if(times.has(k))a.currentTime=times.get(k)});
}
/* Home again from a dex that was opened here. A picture of the screen covers the page,
   the home page is put back behind it, and the opening plays backwards. Nothing is loaded. */
async function home(r,popped){
  if(!kept||veil)return;const {body,title,icon,address,sheets}=kept;kept=null;window.emshHome=null;opening=true;
  const lamps=ignite();   // the covers' light takes a moment to start, so it goes first
  if(!popped)history.pushState({emsh:'home'},'',address);document.querySelector('head > base')?.remove();
  if(!calm){
    veil=await cover(snapshot());
  }
  for(const l of sheets)l.sheet.disabled=false;
  const root=document.documentElement;delete root.dataset.region;root.style.background=root.style.overflow='';
  document.title=title;document.querySelector('link[rel=icon]').href=icon;
  document.body.replaceWith(body);scrollTo(0,0);body.getAnimations({subtree:true}).forEach(a=>a.cancel());left=false;was=0;settle();fitPages();body.querySelectorAll('.pick').forEach(k=>{k._lit=false});
  const k=pickOf(r);if(!calm){k.classList.add('act');inside(k,veil.view)}
  requestAnimationFrame(light);
  await Promise.race([Promise.all([lamps,reach(r)]),new Promise(ok=>setTimeout(ok,800))]);
  if(calm){opening=false;body.querySelector('.home').classList.remove('busy');return}
  // the open book is drawn behind the picture before the picture starts to shrink into it
  for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);
  await turn(r,null,true);
}
async function go(r){
  const url=new URL(`${r}/index.html`,location.href);
  try{
    if(!veil)throw 0;
    const mods=['index.js','field.js'].map(f=>new URL('shared/'+f,location.href).href);
    const page=new DOMParser().parseFromString(pages.find(p=>p.key==r).whole,'text/html');
    page.querySelectorAll('body script').forEach(e=>e.remove());
    const sheets=[...document.querySelectorAll('link[rel=stylesheet]')].filter(l=>/hub\.css|region\.css/.test(l.href)&&!l.href.includes(`/${r}/`)),icon=document.querySelector('link[rel=icon]');
    left=true;document.documentElement.dataset.arriving='';GILD.stop();
    kept={body:document.body,title:document.title,icon:icon.href,address:location.href,sheets};
    document.documentElement.classList.remove('lit');kept.body.querySelectorAll('canvas').forEach(c=>{c.width=c.height=0;c.parentNode.classList.remove('lit-face')});
    // From here on this is the dex page, address included; Back closes the book again.
    history.replaceState({emsh:'home'},'');
    // Inside a frame (the draft's viewer) the address is left as it is, and only links are read from the dex's folder.
    if(self!==top){
      document.head.insertAdjacentHTML('afterbegin',`<base href="${url}">`);
    }
    history.pushState({emsh:r},'',self===top?url:location.href);
    document.documentElement.dataset.region=r;document.title=page.title;icon.href=page.querySelector('link[rel=icon]').href;
    for(const l of sheets)l.sheet.disabled=true;
    document.body.replaceWith(document.adoptNode(page.body));scrollTo(0,0);
    const ran=window.emshRan??=new Set(),had=mods.map(m=>ran.has(m.split('/').pop()));if(ran.has('region')&&!had[0])await(await import(new URL('shared/region.js',HOME).href)).loadRegion();
    await Promise.all(mods.map(async(m,i)=>{const n=await import(m);if(had[i])await n.again()}));
    window.emshHome=home;
    const root=document.documentElement;
    await new Promise(ok=>{const done=()=>'arriving'in root.dataset||(o.disconnect(),ok()),o=new MutationObserver(done);o.observe(root,{attributes:true});done()});
    keepTime(veil,document.body);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{veil?.remove();veil=null}));
  }catch{location.href=url}
}
document.addEventListener('click',e=>{
  const k=e.target.closest('.pick');if(!k||(drag&&drag.moved)||running||opening)return;const r=k.dataset.r;
  if(calm)return go(r);opening=true;scrollTo(0,0);unpinch().then(()=>prepare(r)).then(()=>turn(r)).then(()=>go(r))
});
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(!running&&!left)fitPages()},150)});

/* Home from a dex: the page shrinks back into its book, which closes. */
async function comeHome(r){
  document.querySelectorAll('.veil').forEach(v=>v.remove());veil=reel=null;opening=false;document.getAnimations().forEach(a=>a.cancel());
  document.querySelector('.home').classList.remove('busy');document.querySelectorAll('.pick').forEach(k=>k.classList.remove('act'));
  running=false;
  // nothing shows until everything in the first picture is there
  if(REGIONS.includes(r)&&!calm){
    const pics=[...pickOf(r).querySelectorAll('.mini img')].slice(0,60).map(i=>{i.loading='eager';return i.decode().catch(()=>{})});
    const scenes=[...pickOf(r).querySelectorAll('.mini .scene')].map(el=>getComputedStyle(el).backgroundImage.match(/url\("?(.+?)"?\)/)?.[1]).filter(Boolean).concat(['wash','wash-bleed'].map(w=>`environments/painted/${w}.webp`)).map(src=>{const i=new Image();i.src=src;return i.decode().catch(()=>{})});
    const fonts=['500 16px "DM Sans"','700 16px "DM Sans"','700 40px "Syne"','400 40px "Faculty Glyphic"'].map(f=>document.fonts.load(f).catch(()=>{}));
    await Promise.race([Promise.all([models,reach(r),...pics,...scenes,...fonts]),new Promise(ok=>setTimeout(ok,1600))]);
  }
  const shown=()=>{document.querySelector('.wait')?.remove();delete document.documentElement.dataset.closing};
  if(!(REGIONS.includes(r)&&!calm))shown();
  if(REGIONS.includes(r)&&!calm){scrollTo(0,0);turn(r,async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);shown()})}else settle();
}
const taken=()=>{try{const r=sessionStorage.getItem(CLOSING);sessionStorage.removeItem(CLOSING);return r||window.emshClosing}catch{return window.emshClosing}};
/* This page was a dex or a Pokémon a moment ago (leave.js), and its picture is still up. */
async function arrive({region:r,veil:v}){
  window.emshArrive=null;veil=v;opening=true;const k=pickOf(r);document.querySelector('.home').classList.add('busy');k.classList.add('act');
  const page=inside(k,v.view);
  await Promise.race([Promise.all([models,reach(r),page]),new Promise(ok=>setTimeout(ok,900))]);
  document.querySelector('.wait')?.remove();
  for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);
  await turn(r,null,true);
}
const back=taken();if(window.emshArrive)await arrive(window.emshArrive);else if(back)await comeHome(back);
/* The shelf shows once its models are lit and its type is there, all at once. */
await Promise.race([Promise.all([models,document.fonts.ready,...['700 24px "Syne"','500 16px "DM Sans"'].map(f=>document.fonts.load(f).catch(()=>{}))]),new Promise(ok=>setTimeout(ok,8000))]);
requestAnimationFrame(()=>requestAnimationFrame(()=>{const w=document.querySelector('.wait');if(!w)return;document.documentElement.classList.add('ready');w.addEventListener('transitionend',()=>w.remove(),{once:true});setTimeout(()=>w.remove(),900)}));
/* On a computer the insides are unpacked in a quiet moment, not under the pointer. */
if(!phone)setTimeout(async()=>{for(const f of Object.values(INSIDE).flat()){await new Promise(ok=>(window.requestIdleCallback??setTimeout)(ok));if(left||running)return;await GILD.need(f)}},1200);
/* The browser's Back button can bring this page back exactly as it was left: open. */
addEventListener('pageshow',e=>{if(e.persisted&&!left){const v=document.querySelector('.veil');comeHome(taken()||v?.dataset.region)}});

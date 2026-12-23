/* Discovery rails, viewing progress and provider collections. */
const baseRenderView = renderView;
const baseRenderHero = renderHero;
const baseBindCards = bindCards;
let watchHistory = [];
try {
  watchHistory = JSON.parse(localStorage.getItem("framehouse-history") || "[]");
  if (!Array.isArray(watchHistory)) watchHistory = [];
} catch {}
let selectedProvider = "", recommendationId = "", hoverTimer, hideTimer, popup;
const homeProviderPicks={movie:"Netflix",series:"Netflix"};

const providers = [
  {name:"Netflix",mark:"N",bg:"#100e10",fg:"#e50914",aliases:["netflix"],titles:["Wednesday","Stranger Things","The Witcher","One Piece [netflix]","Shadow and Bone","The Sandman","Avatar: The Last Airbender","Black Mirror","Squid Game","Cyberpunk: Edgerunners","Ray Gunn","Proxies","The Electric State","Carry-On","The Gray Man","Red Notice","Extraction","Extraction 2","The Adam Project","The Old Guard","The Mother","Enola Holmes","Enola Holmes 2","Luther: The Fallen Sun","Leave the World Behind","The Killer","Rebel Ridge","Society of the Snow","All Quiet on the Western Front","The Platform","The Platform 2","The Union","The Night Agent","Bridgerton","Outer Banks","Ginny & Georgia","You","Ozark","The Lincoln Lawyer","The Diplomat","Beef","Lupin","Money Heist","Alice in Borderland","The Queen's Gambit","Maid","The Gentlemen","The Umbrella Academy","The Crown","Dark","Baby Reindeer","The Recruit","The Watcher","3 Body Problem"]},
  {name:"Prime Video",mark:"prime\nvideo",bg:"#e8f8ff",fg:"#087bbd",aliases:["primevideo","amazonprimevideo","amazon"],titles:["The Lord of the Rings: The Rings of Power","The Boys","Fallout","Maxton Hall","Invincible","Reacher","The Wheel of Time","The Summer I Turned Pretty","The Accountant","Road House","The Tomorrow War","Another Disaster Holiday"]},
  {name:"Disney+",mark:"Disney+",bg:"#063b70",fg:"#fff",aliases:["disney","disneyplus"],titles:["Percy Jackson and the Olympians","Loki","The Mandalorian","Andor","The Acolyte","X-Men '97","Moon Knight","WandaVision","Avatar: Seven Havens","Inside Out","Moana","The Lion King","Deadpool"]},
  {name:"Apple TV+",mark:"●tv",bg:"#17171b",fg:"#fff",aliases:["appletv","appletvplus"],titles:["Severance","Silo","Slow Horses","Foundation","Ted Lasso","The Morning Show","For All Mankind","The Gorge","Wolfs","Finch","Napoleon"]},
  {name:"Hulu",mark:"hulu",bg:"#19a879",fg:"#fff",aliases:["hulu"],titles:["Abbott Elementary","The Bear","Only Murders in the Building","The Handmaid's Tale","Shogun","Paradise","Prey","The Menu","Poor Things"]},
  {name:"HBO Max",mark:"HBO\nmax",bg:"#211566",fg:"#fff",aliases:["hbomax","max","hbo"],titles:["Game of Thrones","House of the Dragon","The Last of Us","Mayfair Witches","The White Lotus","Euphoria","The Penguin","Succession","The Sandman","Dune","Barbie","The Batman","Wonka"]},
  {name:"Paramount+",mark:"Paramount+",bg:"#075aff",fg:"#fff",aliases:["paramount","paramountplus"],titles:["Tulsa King","Yellowstone","1923","Star Trek","Yellowjackets","Mayor of Kingstown","Lioness"]},
  {name:"Peacock",mark:"peacock",bg:"#242328",fg:"#fff",aliases:["peacock"],titles:["Poker Face","The Office","Twisted Metal","Bel-Air","The Day of the Jackal"]},
  {name:"Crunchyroll",mark:"◉",bg:"#f47713",fg:"#fff",aliases:["crunchyroll"],titles:["Solo Leveling","Demon Slayer","Jujutsu Kaisen","Attack on Titan","One Piece [English]","Black Clover","Mushoku Tensei"]},
  {name:"Starz",mark:"STARZ",bg:"#062e37",fg:"#7ce3d4",aliases:["starz"],titles:["Outlander","Power","Black Sails","American Gods"]},
  {name:"AMC+",mark:"AMC+",bg:"#1b2531",fg:"#5ee1e0",aliases:["amc","amcplus"],titles:["The Walking Dead","Interview with the Vampire","Dark Winds","Better Call Saul","Breaking Bad"]},
  {name:"Showmax",mark:"Showmax",bg:"#5228a8",fg:"#fff",aliases:["showmax"],titles:["The Wife","Adulting","Real Housewives"]},
  {name:"Viu",mark:"Viu",bg:"#ffce27",fg:"#242020",aliases:["viu"],titles:["Taxi Driver","The Penthouse","Running Man"]},
  {name:"ZEE5",mark:"ZEE5",bg:"#342068",fg:"#fff",aliases:["zee5"],titles:["Paatal Lok","The Broken News"]}
];
const providerKey = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g,"");
function providerItems(provider,type="") {
  if(!provider) return [];
  return catalog.filter(item=>{
    if(type && item.type!==type) return false;
    const title=item.title.toLowerCase();
    const tags=(item.providers || []).map(providerKey);
    return tags.some(t=>provider.aliases.includes(t)) ||
      provider.titles.some(t=>title.startsWith(t.toLowerCase()));
  });
}
function saveHistory() {
  try {localStorage.setItem("framehouse-history",JSON.stringify(watchHistory.slice(0,40)));} catch {}
}
function progressFor(id,se=0,ep=0) {
  return watchHistory.find(h=>h.item.id===id && h.season===se && h.episode===ep);
}
function trackPlayback(video,item,season=0,episode=0) {
  const previous=progressFor(item.id,season,episode);
  let lastSave=0;
  video.addEventListener("loadedmetadata",()=>{
    if(previous && previous.time>0 && previous.time<video.duration-5) video.currentTime=previous.time;
  });
  const record=()=>{
    if(!Number.isFinite(video.duration) || video.duration<=0 || video.currentTime<1 || video.ended) return;
    const entry={item,season,episode,time:video.currentTime,duration:video.duration,updated:Date.now()};
    watchHistory=[entry,...watchHistory.filter(h=>!(h.item.id===item.id && h.season===season && h.episode===episode))].slice(0,40);
    saveHistory();
  };
  video.addEventListener("timeupdate",()=>{if(Date.now()-lastSave>5000){record();lastSave=Date.now();}});
  video.addEventListener("pause",record);
  video.addEventListener("ended",()=>{
    watchHistory=watchHistory.filter(h=>!(h.item.id===item.id && h.season===season && h.episode===episode));
    saveHistory();
  });
}
function resumeTitle(entry) {
  hideContinue();
  openDetail(entry.item);
  playItem(entry.item,entry.season,entry.episode);
}
function playTitle(item) {
  const existing=watchHistory.find(h=>h.item.id===item.id);
  if(existing) return resumeTitle(existing);
  openDetail(item);
  if(!item.preview) choosePlayback(item);
}
function timeLeft(entry) {
  const mins=Math.max(1,Math.ceil((entry.duration-entry.time)/60));
  return (entry.season?"S"+entry.season+" E"+entry.episode+" · ":"")+mins+"m left";
}
function progressBar(entry) {
  const pct=Math.max(0,Math.min(100,entry.time/entry.duration*100));
  return '<span class="progress-track"><i style="width:'+pct+'%"></i></span>';
}
function artForWide(item) {
  return bannerFor(item,detailsCache.get(item.id)?.subject || {});
}
function rail(content,kind) {
  return '<div class="rail-wrap"><div class="'+kind+'">'+content+'</div>'+
    '<button class="rail-arrow prev" aria-label="Scroll left">‹</button>'+
    '<button class="rail-arrow next" aria-label="Scroll right">›</button></div>';
}
card = function(item) {
  return '<button class="movie-card" data-id="'+escapeHTML(item.id)+'" aria-label="View '+escapeHTML(item.title)+' details">'+
    '<span class="poster"><span class="poster-fallback" aria-hidden="true">FH</span>'+
    '<img loading="lazy" alt="" src="'+escapeHTML(imageFor(item))+'" data-fallback="'+escapeHTML(artwork(item))+'"/>'+
    '<span class="card-reveal"><span class="reveal-play" title="Play">'+icons.play+'</span>'+
    '<span class="reveal-title">'+escapeHTML(item.title)+'</span><span class="reveal-meta">'+
    escapeHTML(item.year)+(item.rating?' <span class="rating">★ '+escapeHTML(item.rating)+'</span>':"")+'</span></span></span>'+
    '<span class="card-title">'+escapeHTML(item.title)+'</span><span class="card-meta">'+
    escapeHTML([item.year,item.genre].filter(Boolean).join(" · "))+'</span></button>';
};
shelf = function(title,items,target) {
  if(!items.length) return "";
  return '<section class="shelf"><div class="shelf-heading"><h2>'+escapeHTML(title)+'</h2>'+
    (target?'<button class="view-all" data-view="'+target+'" aria-label="View all '+escapeHTML(title)+'">›</button>':"")+
    '</div>'+rail(items.map(card).join(""),"card-row")+'</section>';
};
function continueShelf() {
  const entries=watchHistory.filter(h=>h.item && h.duration>0 && h.time>0 && h.time<h.duration-1).slice(0,16);
  const heading='<div class="shelf-heading"><h2>Continue Watching</h2></div>';
  if(!entries.length) return '<section class="shelf">'+heading+
    '<div class="continue-empty"><span class="empty-play">'+icons.play+'</span><span><strong>Your watch progress will appear here</strong><small>Start a movie or episode to pick up where you left off.</small></span></div></section>';
  const content=entries.map((h,i)=>'<button class="continue-card" data-history="'+i+'"><span class="continue-art">'+
    '<img loading="lazy" alt="" src="'+escapeHTML(artForWide(h.item))+'" data-fallback="'+escapeHTML(imageFor(h.item))+'"/>'+
    progressBar(h)+'</span><span class="continue-label">'+escapeHTML(h.item.title)+'</span><span class="continue-time">'+
    escapeHTML(timeLeft(h))+'</span></button>').join("");
  return '<section class="shelf">'+heading+rail(content,"wide-row")+'</section>';
}
function providerShelf() {
  const tiles=providers.map((p,i)=>'<button class="provider-tile" data-provider="'+i+'">'+
    '<span class="provider-logo" style="background:'+p.bg+';color:'+p.fg+';white-space:pre-line;'+
    (p.name==="Netflix"?"font-size:44px;letter-spacing:-.08em":"")+'">'+escapeHTML(p.mark)+'</span>'+
    '<span>'+escapeHTML(p.name)+'</span></button>').join("");
  return '<section class="shelf"><div class="shelf-heading"><h2>Browse by Provider</h2></div>'+rail(tiles,"provider-row")+'</section>';
}
function homeProviderShelf(type) {
  if(!live) return "";
  const current=providers.find(p=>p.name===homeProviderPicks[type]) || providers[0];
  const items=providerItems(current,type).slice(0,20);
  const label=type==="series"?"TV Series":"Movies";
  const menu=providers.map(p=>'<button type="button" data-home-provider="'+type+':'+escapeHTML(p.name)+'" '+
    (p.name===current.name?'aria-current="true"':'')+'><span class="home-provider-mark" style="--provider-bg:'+p.bg+';--provider-fg:'+p.fg+'">'+
    escapeHTML(p.mark)+'</span><span>'+escapeHTML(p.name)+'</span>'+(p.name===current.name?'<b aria-hidden="true">✓</b>':'')+'</button>').join("");
  const content=items.length?rail(items.map(card).join(""),"card-row"):
    '<div class="provider-unavailable"><span aria-hidden="true">✦</span><div><strong>'+escapeHTML(current.name)+' '+label.toLowerCase()+'</strong>'+ 
    '<small>No matching '+label.toLowerCase()+' are in the current catalog.</small></div></div>';
  return '<section class="shelf provider-picks"><div class="shelf-heading provider-picks-heading"><h2>'+label+' on</h2>'+ 
    '<details class="home-provider-picker"><summary>'+escapeHTML(current.name)+'<span aria-hidden="true">⌄</span></summary>'+
    '<div class="home-provider-options">'+menu+'</div></details></div>'+content+'</section>';
}
function rankShelf() {
  if(!live) return "";
  const ranked=[...new Map(catalog.map(x=>[x.id,x])).values()].slice(0,10);
  if(!ranked.length) return "";
  return '<section class="shelf"><div class="shelf-heading"><h2>Top 10 on Framehouse today</h2></div>'+
    rail(ranked.map((x,i)=>'<div class="rank-item"><span class="rank-number" aria-hidden="true">'+(i+1)+'</span>'+card(x)+'</div>').join(""),"rank-row")+'</section>';
}
function similarShelf() {
  const choices=watchHistory.length
    ? [...new Map(watchHistory.filter(h=>h.item).map(h=>[h.item.id,h.item])).values()]
    : features;
  if(!choices.length) return "";
  const chosen=choices.find(x=>x.id===recommendationId) || choices[0];
  recommendationId=chosen.id;
  const genres=s=>String(s || "").toLowerCase().split(/[·,]/).map(x=>x.trim()).filter(Boolean);
  const wanted=genres(chosen.genre);
  const scored=catalog.filter(x=>x.id!==chosen.id).map(x=>({item:x,score:
    genres(x.genre).filter(g=>wanted.includes(g)).length*3+(x.type===chosen.type?1:0)}))
    .sort((a,b)=>b.score-a.score).slice(0,16).map(x=>x.item);
  const title=watchHistory.length?"Because you watched":"More like";
  return '<section class="shelf"><div class="shelf-heading"><label class="recommend-title">'+title+
    '<select class="title-select" id="recommend-select" aria-label="Choose a title for recommendations">'+
    choices.map(x=>'<option value="'+escapeHTML(x.id)+'"'+(x.id===chosen.id?" selected":"")+'>'+escapeHTML(x.title)+'</option>').join("")+
    '</select></label></div>'+rail(scored.map(card).join(""),"card-row")+'</section>';
}
renderHero = function() {
  baseRenderHero();
  const item=features[slide];
  if(!item) return;
  $("ambient").style.setProperty("--ambient-image",'url("'+artForWide(item).replace(/"/g,"%22")+'")');
  const primary=$("hero-details");
  if(!item.preview && primary) {
    const progress=watchHistory.find(h=>h.item.id===item.id);
    primary.innerHTML=icons.play+(progress?" Resume":" Play");
    primary.onclick=()=>playTitle(item);
    const actions=primary.parentElement;
    const info=document.createElement("button");
    info.className="secondary"; info.innerHTML=icons.info+" More info";
    info.onclick=()=>openDetail(item); actions.append(info);
  }
};
renderView = function(results) {
  hideContinue();
  if(view==="provider") {
    $("hero").hidden=true;
    document.querySelectorAll(".nav-link").forEach(b=>b.classList.remove("active"));
    const p=providers.find(x=>x.name===selectedProvider), items=providerItems(p);
    $("catalog").innerHTML='<div class="page-head"><h1 class="page-title">'+escapeHTML(selectedProvider)+'</h1>'+
      '<p class="page-sub">Curated matches from the current catalog. Availability may vary.</p></div>'+
      (items.length?'<div class="card-grid">'+items.map(card).join("")+'</div>':'<div class="empty">No matching titles in the current catalog.</div>');
    bindCards(); return;
  }
  if(view!=="home") {baseRenderView(results);return;}
  $("hero").hidden=false;
  document.querySelectorAll(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.view==="home"));
  renderHero();
  $("catalog").innerHTML=continueShelf()+providerShelf()+rankShelf()+similarShelf()+
    (live?homeShelves.map(s=>shelf(s.title,s.items,s.target)).join(""):shelf("Popular movies",catalog.filter(x=>x.type==="movie"),"movies"))+
    homeProviderShelf("movie")+homeProviderShelf("series");
  bindCards();
};
function hideContinue() {
  clearTimeout(hoverTimer); clearTimeout(hideTimer);
  if(popup) {popup.remove();popup=null;}
}
function showContinue(button,entry) {
  hideContinue();
  const rect=button.getBoundingClientRect();
  popup=document.createElement("div"); popup.className="continue-popover";
  popup.innerHTML='<img class="popover-art" alt="" src="'+escapeHTML(artForWide(entry.item))+'"/>'+
    '<strong>'+escapeHTML(entry.item.title)+'</strong><div style="margin:10px 0">'+progressBar(entry)+'</div>'+
    '<small class="notice">'+escapeHTML(timeLeft(entry))+'</small>'+
    '<div class="popover-actions"><button data-resume>'+icons.play+' Resume</button>'+
    '<button data-info>'+icons.info+' More info</button><button data-save aria-label="Toggle My List">'+
    (isSaved(entry.item.id)?icons.check:icons.plus)+'</button></div>';
  document.body.append(popup);
  const box=popup.getBoundingClientRect();
  popup.style.left=Math.max(12,Math.min(window.innerWidth-box.width-12,rect.left+(rect.width-box.width)/2))+"px";
  popup.style.top=Math.max(12,Math.min(window.innerHeight-box.height-12,rect.top-12))+"px";
  popup.onpointerenter=()=>clearTimeout(hideTimer);
  popup.onpointerleave=()=>{hideTimer=setTimeout(hideContinue,180);};
  popup.querySelector("[data-resume]").onclick=()=>resumeTitle(entry);
  popup.querySelector("[data-info]").onclick=()=>{hideContinue();openDetail(entry.item);};
  popup.querySelector("[data-save]").onclick=()=>{
    toggleSaved(entry.item);
    if(popup) popup.querySelector("[data-save]").innerHTML=isSaved(entry.item.id)?icons.check:icons.plus;
  };
}
bindCards = function() {
  baseBindCards();
  document.querySelectorAll(".movie-card").forEach(b=>{
    b.onclick=e=>{
      const item=[...catalog,...saved,...features,...lastResults].find(x=>x.id===b.dataset.id);
      if(!item) return;
      if(e.target.closest(".reveal-play")) playTitle(item); else openDetail(item);
    };
  });
  document.querySelectorAll(".rail-wrap").forEach(w=>{
    const row=w.firstElementChild;
    w.querySelector(".next").onclick=()=>row.scrollBy({left:row.clientWidth*.8,behavior:"smooth"});
    w.querySelector(".prev").onclick=()=>row.scrollBy({left:-row.clientWidth*.8,behavior:"smooth"});
  });
  const entries=watchHistory.filter(h=>h.item && h.duration>0 && h.time>0 && h.time<h.duration-1).slice(0,16);
  document.querySelectorAll("[data-history]").forEach(b=>{
    const entry=entries[Number(b.dataset.history)];
    b.onclick=()=>resumeTitle(entry);
    b.onpointerenter=e=>{if(e.pointerType==="mouse"){clearTimeout(hideTimer);hoverTimer=setTimeout(()=>showContinue(b,entry),220);}};
    b.onpointerleave=()=>{clearTimeout(hoverTimer);hideTimer=setTimeout(hideContinue,180);};
    b.onblur=()=>hideContinue();
  });
  document.querySelectorAll("[data-provider]").forEach(b=>b.onclick=()=>{
    selectedProvider=providers[Number(b.dataset.provider)].name; view="provider"; renderView(); window.scrollTo({top:0,behavior:"smooth"});
  });
  document.querySelectorAll("[data-home-provider]").forEach(button=>button.onclick=()=>{
    const [type,name]=button.dataset.homeProvider.split(":");
    if(type!=="movie" && type!=="series") return;
    homeProviderPicks[type]=name;
    const y=window.scrollY;renderView();window.scrollTo(0,y);
  });
  if($("recommend-select")) $("recommend-select").onchange=e=>{
    recommendationId=e.target.value;
    const y=window.scrollY; renderView(); window.scrollTo(0,y);
  };
};
$("detail-dialog").addEventListener("close",()=>{
  $("detail-content").querySelectorAll("video").forEach(v=>v.pause());
  if(view==="home") {const y=window.scrollY;renderView();window.scrollTo(0,y);}
});
window.addEventListener("scroll",hideContinue,{passive:true});
renderView();

/* Full-page discovery, title details, preferences and seasonal styling. */
const experienceRender = renderView;
const experienceHero = renderHero;
const experienceChange = changeView;
let pageStack=[], detailItem=null, searchText="", searchEpoch=0, searchDelay, settingsTab="Appearance";
const defaults={snow:true,motion:true,tvMode:false,quality:"auto",playerSpeed:1,playerFit:"contain",playerBrightness:100,playerContrast:100,autoplayNext:true,captionsEnabled:false,captionLanguage:"",captionSize:100,captionColor:"#ffffff",captionFont:"DM Sans",captionPosition:0,captionBackground:false,captionDelay:0,captionBlur:false,accent:"#efbf67"};
let preferences={...defaults};
try { preferences={...defaults,...JSON.parse(localStorage.getItem("framehouse-preferences") || "{}")}; } catch {}
if(preferences.accent==="#c4a2ff") preferences.accent=defaults.accent;
function applyPreferences() {
  document.body.classList.toggle("motion-off",!preferences.motion);
  document.body.classList.toggle("holiday-off",!preferences.snow);
  document.body.classList.toggle("tv-mode",Boolean(preferences.tvMode));
  document.documentElement.style.setProperty("--accent",preferences.accent);
  document.documentElement.style.setProperty("--caption-color",preferences.captionColor);
  document.documentElement.style.setProperty("--caption-size",preferences.captionSize+"%");
  document.documentElement.style.setProperty("--caption-bg",preferences.captionBackground?"rgba(0,0,0,.72)":"transparent");
  try {localStorage.setItem("framehouse-preferences",JSON.stringify(preferences));} catch {}
}
applyPreferences();
const uiIcon = name => {
  const paths={
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    appearance:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 7c-4 0-7 3-7 7"/>',
    playback:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>',
    subtitles:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M6 12h5m2 0h5M6 15h3m2 0h7"/>',
    about:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v1"/>'
  };
  return '<svg viewBox="0 0 24 24" aria-hidden="true">'+paths[name]+'</svg>';
};
const hat='<svg class="santa-hat" viewBox="0 0 32 24" aria-hidden="true"><path d="M4 17 10 4q9-4 15 9l-5 4z" fill="#d94969" stroke="#651e3e" stroke-width="1.5"/><path d="M3 16q10-3 20 1l-1 5q-10-3-20 0z" fill="#f7edff"/><circle cx="26" cy="15" r="4" fill="#f7edff"/></svg>';
document.querySelector(".brand").insertAdjacentHTML("beforeend",hat);
const nav=document.querySelector(".nav");
nav.classList.add("snow-cap");
nav.insertAdjacentHTML("beforeend",'<span class="holiday-lights" aria-hidden="true">'+
  Array.from({length:14},(_,i)=>'<i style="--bulb:'+["#f67189","#ffd478","#69dfc4","#83aaff"][i%4]+'"></i>').join("")+'</span>');
const backButton=document.createElement("button");
backButton.className="back-button";backButton.hidden=true;backButton.setAttribute("aria-label","Go back");backButton.textContent="‹";
document.querySelector(".topbar").prepend(backButton);
const snow=$("snowfall");
snow.innerHTML=Array.from({length:46},(_,i)=>{
  const x=(i*37.71)%100, size=i%11===0?8:i%4===0?4:3;
  return '<i class="snowflake '+(i%11===0?"cross":"")+'" style="--x:'+x+'%;--size:'+size+'px;--speed:'+(15+i%12)+'s;--delay:-'+(i*1.21)+'s;--drift:'+((i%5-2)*24)+'px;--opacity:'+(0.25+(i%5)*.045)+'"></i>';
}).join("");
const topButton=document.createElement("button");
topButton.className="scroll-top";topButton.textContent="↑";topButton.hidden=true;topButton.setAttribute("aria-label","Back to top");
topButton.onclick=()=>window.scrollTo({top:0,behavior:preferences.motion?"smooth":"auto"});
document.body.append(topButton);
window.addEventListener("scroll",()=>{topButton.hidden=window.scrollY<400;},{passive:true});
const footer=document.querySelector("footer");
footer.classList.add("holiday-footer");
footer.innerHTML='<svg class="footer-snow" viewBox="0 0 500 52" aria-hidden="true" shape-rendering="crispEdges">'+
  '<path d="M0 45h500v5H0z" fill="#d8d5ed"/><path d="M0 49h500v2H0z" fill="#806fa9"/>'+
  [38,76,407,448].map((x,i)=>'<g transform="translate('+x+' '+(i%2?3:13)+')"><path d="M0 31h24L12 4z" fill="#4cbd9c"/><path d="M3 24h18l-9-15z" fill="#77d2b3"/><path d="M7 15h10l-5-11z" fill="#a3e6d1"/><path d="M11 30h3v6h-3z" fill="#a37b75"/><path d="M10 0h4v4h-4z" fill="#ffd17a"/><path d="M7 22h3v3H7zm9-6h3v3h-3z" fill="#ff8da5"/></g>').join("")+
  '<g transform="translate(111 20)"><path d="M2 15h18v12H2zM6 8h10v9H6z" fill="#f2eaff"/><path d="M5 5h13v4H5zM8 0h8v7H8z" fill="#db5777"/><path d="M9 11h2v2H9zm5 0h2v2h-2z" fill="#2b213b"/></g>'+
  '<g transform="translate(360 34)"><path d="M0 0h22v12H0z" fill="#dc6689"/><path d="M9 0h4v12H9z" fill="#f7c673"/></g></svg>'+
  '<span>FRAMEHOUSE</span><p>Discover your next story.</p><small id="data-status">'+escapeHTML($("data-status").textContent)+'</small>';
function stopPageMedia() {
  document.querySelectorAll("#catalog video,#detail-content video").forEach(v=>v.pause());
  document.querySelectorAll("#catalog video[data-blob]").forEach(v=>URL.revokeObjectURL(v.dataset.blob));
}
function pushPage() {
  pageStack.push({view,results:lastResults,scroll:window.scrollY,detail:detailItem});
}
function updateChrome() {
  document.body.dataset.page=view;
  backButton.hidden=!["search","settings","detail","provider"].includes(view);
  $("search-toggle").classList.toggle("selected",view==="search");
  $("settings-toggle").classList.toggle("selected",view==="settings");
  if(view==="detail") document.querySelectorAll(".nav-link").forEach(b=>
    b.classList.toggle("active",b.dataset.view===(detailItem?.type==="series"?"series":"movies")));
  if(view==="search" || view==="settings") document.querySelectorAll(".nav-link").forEach(b=>b.classList.remove("active"));
}
backButton.onclick=()=>{
  stopPageMedia();
  const prev=pageStack.pop();
  if(!prev) {changeView("home");return;}
  view=prev.view;lastResults=prev.results;detailItem=prev.detail;
  renderView();window.scrollTo(0,prev.scroll);
};
changeView = function(next) {
  stopPageMedia();pageStack=[];return experienceChange(next);
};
function openPage(page) {
  if(view!==page) {pushPage();stopPageMedia();view=page;}
  renderView();window.scrollTo(0,0);
}
$("search-toggle").onclick=()=>{openPage("search");$("page-search")?.focus();};
$("settings-toggle").onclick=()=>openPage("settings");
renderHero = function() {
  experienceHero();
  const save=$("hero-save"), actions=save?.parentElement;
  if(!save || !actions || save.parentElement.classList.contains("hero-tools")) return;
  const info=Array.from(actions.querySelectorAll("button")).find(b=>b.textContent.includes("More info"));
  const tools=document.createElement("div");tools.className="hero-tools";
  save.className="";save.innerHTML=isSaved(features[slide].id)?icons.check:icons.plus;
  save.setAttribute("aria-label",isSaved(features[slide].id)?"Remove from My List":"Add to My List");
  save.title="My List";tools.append(save);
  if(info) {info.className="";info.innerHTML=icons.info;info.setAttribute("aria-label","More info");info.title="More info";tools.append(info);}
  actions.append(tools);
};
continueShelf = function() {
  const entries=watchHistory.filter(h=>h.item && h.duration>0 && h.time>0 && h.time<h.duration-1).slice(0,16);
  if(!entries.length) return "";
  const content=entries.map((h,i)=>'<button class="continue-card" data-history="'+i+'"><span class="continue-art">'+
    '<img loading="lazy" alt="" src="'+escapeHTML(artForWide(h.item))+'" data-fallback="'+escapeHTML(imageFor(h.item))+'"/>'+
    progressBar(h)+'</span><span class="continue-label">'+escapeHTML(h.item.title)+'</span><span class="continue-time">'+
    escapeHTML(timeLeft(h))+'</span></button>').join("");
  return '<section class="shelf"><div class="shelf-heading"><h2>Continue Watching</h2></div>'+rail(content,"wide-row")+'</section>';
};
trackPlayback = function(video,item,season=0,episode=0) {
  const previous=progressFor(item.id,season,episode);
  let lastSave=0;
  video.addEventListener("loadedmetadata",()=>{
    if(previous && previous.time<video.duration-1) video.currentTime=previous.time;
  });
  const remove=()=>{
    watchHistory=watchHistory.filter(h=>!(h.item.id===item.id && h.season===season && h.episode===episode));
    saveHistory();
  };
  const record=()=>{
    if(!Number.isFinite(video.duration) || video.duration<=0 || video.currentTime<1) return;
    if(video.ended || video.currentTime>=video.duration-1) {remove();return;}
    watchHistory=[{item,season,episode,time:video.currentTime,duration:video.duration,updated:Date.now()},
      ...watchHistory.filter(h=>!(h.item.id===item.id && h.season===season && h.episode===episode))].slice(0,40);
    saveHistory();
  };
  video.addEventListener("timeupdate",()=>{if(Date.now()-lastSave>5000){record();lastSave=Date.now();}});
  video.addEventListener("pause",record);video.addEventListener("ended",remove);
};
function renderSearchPage() {
  $("catalog").innerHTML='<div class="page-shell search-page"><div class="search-intro"><h1>What will you watch next?</h1>'+
    '<div class="search-box">'+uiIcon("search")+'<input id="page-search" type="search" placeholder="Search movies and series…" value="'+escapeHTML(searchText)+'" autocomplete="off" aria-label="Search movies and series"/>'+
    '<button id="clear-page-search" aria-label="Clear search">×</button></div></div><div class="search-results" id="page-results"></div></div>';
  const input=$("page-search");
  input.oninput=()=>{searchText=input.value.trim();runSearch();};
  $("clear-page-search").onclick=()=>{input.value="";searchText="";runSearch();input.focus();};
  drawSearchResults();
}
function drawSearchResults(items,status="") {
  if(view!=="search" || !$("page-results")) return;
  const list=items || catalog.slice(0,20);
  lastResults=list;
  $("page-results").innerHTML='<h2>'+escapeHTML(searchText?"Search results":"From the current catalog")+'</h2>'+
    (list.length?'<div class="card-grid">'+list.map(card).join("")+'</div>':
      (status.startsWith("Searching")?"":'<div class="empty">No titles found. Try another search.</div>'))+
    (status?'<p class="search-status" role="status">'+escapeHTML(status)+'</p>':"");
  bindCards();
}
const searchKey = value => String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
function searchScore(title,term) {
  const name=searchKey(title), key=searchKey(term);
  if(!key) return 0;
  if(name===key) return 100;
  if(name.startsWith(key)) return 85;
  if(name.includes(key)) return 70;
  const words=String(term).normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  return words.length>1 && words.every(word=>name.includes(word)) ? 40 : 0;
}
// The API documentation supplies these IDs. They also help when its search index is empty.
const documentedTitles=[
  {id:"3815343854912427320",title:"Spider-Man: Across the Spider-Verse"},
  {id:"8906247916759695608",title:"Avatar"},
  {id:"9028867555875774472",title:"Wednesday"}
];
function mergeTitles(...lists) {
  const result=new Map();
  for(const list of lists) for(const item of list) if(item && !result.has(item.id)) result.set(item.id,item);
  return [...result.values()].slice(0,60);
}
function runSearch() {
  const epoch=++searchEpoch, term=searchText;
  clearTimeout(searchDelay);
  if(!term) {drawSearchResults();return;}
  const key=searchKey(term);
  if(!key) {drawSearchResults([]);return;}
  const candidates=[...searchIndex.values(),...(!live?catalog:[])];
  const local=candidates.map(item=>({item,score:searchScore(item.title,term)}))
    .filter(entry=>entry.score>0).sort((a,b)=>b.score-a.score).slice(0,60).map(entry=>entry.item);
  drawSearchResults(local,"Searching titles…");
  searchDelay=setTimeout(async()=>{
    let remote=[], known=[], failed=false;
    const current=()=>epoch===searchEpoch && view==="search";
    const update=()=>{if(current()) drawSearchResults(mergeTitles(remote,known,local),"Searching titles…");};
    const matches=key.length>=3?documentedTitles.filter(x=>searchScore(x.title,term)>0 && !local.some(y=>y.id===x.id)).slice(0,2):[];
    let retryAfter=0;
    try {
      const data=await api(API_ROUTES.search(term),12000);
      remote=extractList(data);
      indexTitles(remote);
      update();
    } catch(error) {failed=true;retryAfter=error.retryAfterSeconds || 0;}
    if(!remote.length && !retryAfter && current()) {
      await Promise.all(matches.map(x=>getDetailData(x.id).then(data=>{
        const item=normalize(data.subject);
        if(item) {applyDetailData(item,data);known.push(item);indexTitles([item]);update();}
      }).catch(()=>{})));
    }
    if(current()) {
      const results=mergeTitles(remote,known,local);
      const status=retryAfter?"The movie service is busy. Try again in "+retryAfter+" seconds. Showing available matches.":failed?"Search is unavailable. Showing available catalog matches.":
        !remote.length?(results.length?"Showing matches from the available catalog.":"No matches returned. Try another title."):"";
      drawSearchResults(results,status);
    }
  },600);
}
const tabNames=["Appearance","Playback","Subtitles","About"];
function settingRow(title,description,control) {
  return '<div class="setting-row"><div><strong>'+escapeHTML(title)+'</strong><p>'+escapeHTML(description)+'</p></div>'+control+'</div>';
}
function switchControl(key) {
  return '<button class="switch" role="switch" aria-label="'+escapeHTML(key)+'" aria-checked="'+Boolean(preferences[key])+'" data-switch="'+key+'"></button>';
}
function swatches(key,colors) {
  return '<div class="color-options">'+colors.map(c=>'<button data-color-key="'+key+'" data-color="'+c+
    '" style="--swatch:'+c+'" class="'+(preferences[key]===c?"active":"")+'" aria-label="Select '+c+'"></button>').join("")+'</div>';
}
function renderSettingsPage() {
  let title=settingsTab, sub="", rows="";
  if(settingsTab==="Appearance") {
    sub="Personalize the look and feel of Framehouse.";
    rows=settingRow("Seasonal decorations","Show snowfall, festive lights and holiday artwork.",switchControl("snow"))+
      settingRow("Motion","Animate the flowing background and interface.",switchControl("motion"))+
      settingRow("TV mode","Use a remote-friendly sidebar and roomy screen layout.",switchControl("tvMode"))+
      settingRow("Accent color","Choose a highlight color for your controls.",swatches("accent",["#efbf67","#e6cba0","#c4a2ff","#69dfc4","#8eb5ff"]));
  } else if(settingsTab==="Playback") {
    sub="Choose how videos start playing.";
    rows=settingRow("Preferred quality","Use this quality when it is available.",
      '<select data-pref="quality" aria-label="Preferred quality">'+["auto","360","480","720","1080"].map(v=>
        '<option value="'+v+'"'+(preferences.quality===v?" selected":"")+'>'+(v==="auto"?"Auto":v+"p")+'</option>').join("")+'</select>');
  } else if(settingsTab==="Subtitles") {
    sub="Adjust the appearance of captions when available.";
    rows=settingRow("Text size","Adjust subtitle size for your display.",
      '<label><span id="caption-size-label">'+preferences.captionSize+'%</span> <input type="range" min="70" max="180" step="5" value="'+preferences.captionSize+'" data-pref="captionSize" aria-label="Subtitle text size"/></label>')+
      settingRow("Text color","Choose a high-contrast caption color.",swatches("captionColor",["#ffffff","#ffff00","#00ffff","#ff55dd"]))+
      settingRow("Caption font","Choose a readable subtitle font.",
        '<select data-pref="captionFont" aria-label="Caption font">'+["DM Sans","Arial","Georgia","monospace"].map(font=>
          '<option value="'+font+'"'+(preferences.captionFont===font?" selected":"")+'>'+font+'</option>').join("")+'</select>')+
      settingRow("Caption position","Move captions higher above the player controls.",
        '<label><span id="caption-position-label">'+preferences.captionPosition+'%</span> <input type="range" min="0" max="50" step="1" value="'+preferences.captionPosition+'" data-pref="captionPosition" aria-label="Caption position"/></label>')+
      settingRow("Caption background","Show a background behind subtitle text.",switchControl("captionBackground"))+
      settingRow("Subtitle delay","Adjust timing for captions that are out of sync.",
        '<label><span id="caption-delay-label">'+preferences.captionDelay+' s</span> <input type="range" min="-5" max="5" step="0.25" value="'+preferences.captionDelay+'" data-pref="captionDelay" aria-label="Subtitle delay"/></label>');
  } else {
    sub="Your local Framehouse experience.";
    rows=settingRow("Local preferences","Watch progress, saved titles and settings are stored in this browser.","");
  }
  $("catalog").innerHTML='<div class="page-shell settings-page"><h1 class="settings-title">Settings</h1>'+
    '<div class="settings-tabs" role="tablist">'+tabNames.map(t=>'<button role="tab" aria-selected="'+(t===settingsTab)+
      '" class="'+(t===settingsTab?"active":"")+'" data-tab="'+t+'">'+uiIcon(t.toLowerCase())+t+'</button>').join("")+'</div>'+
    '<section class="glass-panel"><h2>'+title+'</h2><p class="panel-sub">'+sub+'</p>'+rows+'</section></div>';
  document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{settingsTab=b.dataset.tab;renderSettingsPage();});
  document.querySelectorAll("[data-switch]").forEach(b=>b.onclick=()=>{
    const key=b.dataset.switch;preferences[key]=!preferences[key];applyPreferences();renderSettingsPage();
  });
  document.querySelectorAll("[data-color]").forEach(b=>b.onclick=()=>{
    preferences[b.dataset.colorKey]=b.dataset.color;applyPreferences();renderSettingsPage();
  });
  document.querySelectorAll("[data-pref]").forEach(el=>el.oninput=()=>{
    preferences[el.dataset.pref]=el.type==="range"?Number(el.value):el.value;
    if($("caption-size-label")) $("caption-size-label").textContent=preferences.captionSize+"%";
    if($("caption-position-label")) $("caption-position-label").textContent=preferences.captionPosition+"%";
    if($("caption-delay-label")) $("caption-delay-label").textContent=preferences.captionDelay+" s";
    applyPreferences();
  });
}
function detailRuntime(seconds) {
  if(!seconds) return "";
  const mins=Math.round(seconds/60), h=Math.floor(mins/60), m=mins%60;
  return (h?h+"h ":"")+(m?m+"m":"");
}
function detailFact(label,value) {
  return value?'<div><span>'+escapeHTML(label)+'</span><strong>'+escapeHTML(value)+'</strong></div>':"";
}
function setDetailArtwork(item,subject={}) {
  const image=bannerFor(item,subject).replace(/"/g,"%22");
  const value='url("'+image+'")';
  $("detail-hero")?.style.setProperty("--detail-image",value);
  $("ambient")?.style.setProperty("--ambient-image",value);
}
function renderDetailPage(item) {
  const data=detailsCache.get(item.id), subject=data?.subject || {};
  const description=subject.description || item.description || "";
  const runtime=detailRuntime(subject.duration || item.duration);
  const backdrop=bannerFor(item,subject);
  $("catalog").innerHTML='<div class="detail-page"><section class="detail-hero" id="detail-hero">'+
    '<div class="detail-hero-content"><div class="detail-copy"><h1>'+escapeHTML(item.title)+'</h1>'+
    '<div class="detail-genres" id="page-genres">'+escapeHTML(item.genre)+'</div>'+
    '<div class="detail-tools"><button class="primary" id="page-play">'+icons.play+
      (watchHistory.some(h=>h.item.id===item.id)?" Resume":" Play")+'</button>'+
    '<button id="page-save" aria-label="Toggle My List" title="My List">'+(isSaved(item.id)?icons.check:icons.plus)+'</button></div>'+
    '<div id="page-metadata">'+metadata(item)+'</div><p class="detail-description" id="page-description">'+
    escapeHTML(description || (data?"A synopsis isn’t available for this title yet.":"Loading title information…"))+'</p>'+ 
    '</div><aside class="detail-facts" id="page-facts">'+detailFact("Runtime",runtime)+detailFact("Release year",item.year)+
    detailFact("Rating",item.rating?"★ "+item.rating:"")+detailFact("Type",item.type==="series"?"TV Series":"Movie")+'</aside></div></section>'+
    '<div id="play-area"></div><div class="detail-sections"><div id="series-episodes"></div><div id="season-recaps"></div>'+
    '<div id="detail-extras"></div><div id="title-discussion"></div></div></div>';
  setDetailArtwork(item,subject);
  if(typeof renderDiscoverySections==="function") renderDiscoverySections(item,data);
  $("page-play").onclick=()=>{
    const entry=watchHistory.find(h=>h.item.id===item.id);
    if(entry) playItem(item,entry.season,entry.episode); else choosePlayback(item);
  };
  $("page-save").onclick=()=>{
    toggleSaved(item);$("page-save").innerHTML=isSaved(item.id)?icons.check:icons.plus;
  };
  renderDetailExtras(item);
}
function renderDetailExtras(item) {
  const target=$("detail-extras");if(!target) return;
  const data=detailsCache.get(item.id), subject=data?.subject || {};
  const cast=(data?.stars || []).filter(s=>Number(s.staffType)===1).slice(0,18);
  const trailer=safeURL(subject.trailer?.videoAddress?.url);
  const cover=safeURL(subject.trailer?.cover?.url) || artForWide(item);
  const prefix=item.title.split(/[:\[]/)[0].trim().toLowerCase();
  const cleanTitle=t=>String(t).toLowerCase().replace(/\s*\[[^\]]*\]/g,"").trim();
  const collection=prefix.length>4?catalog.filter(x=>x.id!==item.id &&
    cleanTitle(x.title)!==cleanTitle(item.title) && x.title.toLowerCase().startsWith(prefix)).slice(0,12):[];
  const genres=String(item.genre).toLowerCase().split(" · ");
  const related=catalog.filter(x=>x.id!==item.id && !collection.some(c=>c.id===x.id))
    .map(x=>({x,score:String(x.genre).toLowerCase().split(" · ").filter(g=>genres.includes(g)).length}))
    .sort((a,b)=>b.score-a.score).slice(0,14).map(o=>o.x);
  target.innerHTML=(cast.length?'<section class="shelf"><h2>Cast</h2><div class="cast-row">'+cast.map(s=>
    '<div class="cast-card"><img loading="lazy" alt="" src="'+escapeHTML(safeURL(s.avatarUrl))+'"/><strong>'+escapeHTML(s.name)+
    '</strong><small>'+escapeHTML(s.character || "")+'</small></div>').join("")+'</div></section>':"")+
    (trailer?'<section class="shelf"><h2>Trailers</h2><div class="trailer-row"><button class="trailer-card" id="play-trailer" aria-label="Play trailer">'+
      '<span>'+icons.play+'</span></button></div><div id="trailer-area"></div></section>':"")+
    shelf("Part of this collection",collection,null)+shelf("You Might Also Like",related,null);
  if($("play-trailer")) {
    $("play-trailer").style.backgroundImage='linear-gradient(0deg,#13101955,#13101922),url("'+cover.replace(/"/g,"%22")+'")';
    $("play-trailer").onclick=()=>{
      $("trailer-area").innerHTML='<video class="player" controls autoplay playsinline></video>';
      $("trailer-area").querySelector("video").src=trailer;
      $("trailer-area").scrollIntoView({behavior:"smooth",block:"center"});
    };
  }
  bindCards();
}
function bindDetailRetry(item) {
  const description=$("page-description");
  if(!description)return;
  description.innerHTML=(item.description?escapeHTML(item.description)+'<br/>':'Movie details did not load. ')+
    '<button type="button" class="metadata-retry">'+(item.description?'Refresh details':'Try again')+'</button>';
  description.querySelector("button").onclick=async()=>{
    description.textContent="Loading title information…";
    try {
      const data=await getDetailData(item.id);
      if(view!=="detail" || detailItem?.id!==item.id || !$("page-description"))return;
      applyDetailData(item,data);
      renderDetailPage(item);
    } catch {
      if(view==="detail" && detailItem?.id===item.id) bindDetailRetry(item);
    }
  };
}
openDetail = function(item) {
  if(detailsCache.has(item.id)) applyDetailData(item,detailsCache.get(item.id));
  if(view!=="detail") pushPage();
  stopPageMedia();detailItem=item;view="detail";renderView();window.scrollTo(0,0);
  if(!item.preview && !detailsCache.has(item.id)) {
    getDetailData(item.id).then(data=>{
      applyDetailData(item,data);
      if(view==="detail" && detailItem?.id===item.id) {
        setDetailArtwork(item,data.subject);
        if($("page-genres")) $("page-genres").textContent=item.genre;
        if($("page-metadata")) $("page-metadata").innerHTML=metadata(item);
        if($("page-facts")) $("page-facts").innerHTML=detailFact("Runtime",detailRuntime(item.duration))+
          detailFact("Release year",item.year)+detailFact("Rating",item.rating?"★ "+item.rating:"")+
          detailFact("Type",item.type==="series"?"TV Series":"Movie");
        const description=$("page-description");
        if(description) description.textContent=data.subject?.description || item.description || "A synopsis isn’t available for this title yet.";
        renderDetailExtras(item);
        if(typeof renderDiscoverySections==="function") renderDiscoverySections(item,data);
      }
    }).catch(()=>{
      if(view==="detail" && detailItem?.id===item.id && $("page-description")) {
        if(item.description) $("page-description").textContent=item.description;
        else bindDetailRetry(item);
        if(typeof renderDiscoverySections==="function") renderDiscoverySections(item,null,true);
      }
    });
  }
};
renderView = function(results) {
  if(view==="search" || view==="settings" || view==="detail") {
    $("hero").hidden=true;
    if(view==="search") {renderSearchPage();if(searchText) runSearch();}
    if(view==="settings") renderSettingsPage();
    if(view==="detail" && detailItem) renderDetailPage(detailItem);
  } else experienceRender(results);
  updateChrome();
};
function attachCaptions(video,area,captions) {
  const trackURL=c=>safeURL(c?.streamUrl || c?.url,API_BASE);
  const candidates=Array.isArray(captions)?captions:
    (captions && typeof captions==="object"?Object.entries(captions).map(([lan,value])=>typeof value==="string"?{lan,streamUrl:value}:value):[]);
  const tracks=candidates.filter(c=>trackURL(c));
  if(!tracks.length) {
    area.dataset.captionAvailability="unavailable";
    preferences.captionsEnabled=false;
    preferences.captionLanguage="";
    try{localStorage.setItem("framehouse-preferences",JSON.stringify(preferences));}catch{}
    area._syncCaptionButton?.();
    const empty=area.querySelector(".player-caption-empty");
    if(empty)empty.textContent="No subtitle tracks are available for this title.";
    return;
  }
  area.dataset.captionAvailability="available";
  const surface=area.querySelector(".video-surface");
  const captionLayer=surface?.querySelector(".player-caption-render");
  const renderCaptions=()=>{
    if(!captionLayer)return;
    const prefs=typeof preferences==="undefined"?{}:preferences;
    const selected=area._captionTrack;
    const cues=selected?.cues;
    const adjustedTime=video.currentTime-(Number(prefs.captionDelay)||0);
    const text=prefs.captionsEnabled&&cues?Array.from(cues).filter(cue=>cue.startTime<=adjustedTime && cue.endTime>adjustedTime)
      .map(cue=>String(cue.text||"").replace(/<[^>]*>/g,"").trim()).filter(Boolean).join("\n"):"";
    captionLayer.replaceChildren(...text.split("\n").filter(Boolean).flatMap((line,index)=>
      index?[document.createElement("br"),document.createTextNode(line)]:[document.createTextNode(line)]));
    const native=Boolean(prefs.nativeCaptions && prefs.captionsEnabled && selected);
    captionLayer.hidden=native || !text;
    captionLayer.style.color=prefs.captionColor || "#fff";
    captionLayer.style.fontFamily='"'+String(prefs.captionFont || "DM Sans").replace(/["\\]/g,"")+'",sans-serif';
    captionLayer.style.fontSize=Math.round(18*(Number(prefs.captionSize)||100)/100)+"px";
    captionLayer.style.bottom="calc(12% + "+Math.max(0,Math.min(50,Number(prefs.captionPosition)||0))+"%)";
    captionLayer.style.background=prefs.captionBackground?"rgba(0,0,0,.72)":"transparent";
    area._syncCaptionButton?.();
  };
  area._renderCaptions=renderCaptions;
  video.addEventListener("timeupdate",renderCaptions);
  const label=document.createElement("label");
  label.className="caption-picker";label.append(document.createTextNode("Track "));
  const select=document.createElement("select");
  select.setAttribute("aria-label","Subtitles");
  select.add(new Option("Off",""));
  tracks.forEach((c,i)=>select.add(new Option(c.lanName || c.lan || c.language || "Track "+(i+1),String(i))));
  label.append(select);(area.querySelector(".player-caption-slot")||area).append(label);
  let token=0;
  select.onchange=async()=>{
    const current=++token;
    Array.from(video.querySelectorAll("track")).forEach(t=>t.remove());
    if(video.dataset.blob) {URL.revokeObjectURL(video.dataset.blob);delete video.dataset.blob;}
    area._captionTrack=null;
    if(select.value==="") {
      preferences.captionsEnabled=false;preferences.captionLanguage="";
      try{localStorage.setItem("framehouse-preferences",JSON.stringify(preferences));}catch{}
      renderCaptions();return;
    }
    const c=tracks[Number(select.value)];
    preferences.captionLanguage=String(c.lan || c.code || c.lanName || "");
    preferences.captionsEnabled=true;
    try{localStorage.setItem("framehouse-preferences",JSON.stringify(preferences));}catch{}
    try {
      const streamUrl=trackURL(c);
      const captionTarget=new URL(streamUrl).pathname;
      const isSrt=String(c.format || c.type || "").toLowerCase().includes("srt") || /\.srt(?:$|[?#])/i.test(captionTarget);
      let trackSource=API_ROUTES.media(streamUrl,c.headers?.Referer,c.headers?.["User-Agent"]);
      if(isSrt) {
        const response=await fetch(trackSource);
        if(!response.ok) throw new Error("Caption unavailable");
        let content=await response.text();
        if(current!==token || !video.isConnected) return;
        if(!content.trimStart().startsWith("WEBVTT")) content="WEBVTT\n\n"+content.replace(/^\uFEFF/,"").replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g,"$1.$2");
        trackSource=URL.createObjectURL(new Blob([content],{type:"text/vtt"}));
        video.dataset.blob=trackSource;
      }
      if(current!==token || !video.isConnected) return;
      const track=document.createElement("track");track.kind="subtitles";track.label=c.lanName || c.lan || "Subtitles";
      track.srclang=(c.lan || "en").split("_")[0];track.src=trackSource;
      track.addEventListener("load",()=>{
        if(current!==token)return;
        area._captionTrack=track.track;
        track.track.mode=preferences.nativeCaptions&&preferences.captionsEnabled?"showing":"hidden";
        track.track.addEventListener("cuechange",renderCaptions);
        renderCaptions();
      });
      track.addEventListener("error",()=>{
        if(current===token) {
          select.value="";
          area._captionTrack=null;
          preferences.captionsEnabled=false;
          label.title="This subtitle track could not be loaded.";
          const status=area.querySelector(".play-status");
          if(status)status.textContent="That subtitle track could not be loaded.";
        }
      });
      video.append(track);
      track.track.mode="hidden";
    } catch(error) {
      if(current===token) {
        select.value="";
        preferences.captionsEnabled=false;
        label.title="This subtitle track could not be loaded.";
        const status=area.querySelector(".play-status");
        if(status)status.textContent="That subtitle track could not be loaded.";
      }
    }
  };
  const savedIndex=tracks.findIndex(track=>String(track.lan || track.code || track.lanName || "")===preferences.captionLanguage);
  if(savedIndex>=0)select.value=String(savedIndex);
  else if(preferences.captionsEnabled)select.value="0";
  if(select.value)select.dispatchEvent(new Event("change"));
}
const experienceBind=bindCards;
bindCards = function() {
  experienceBind();
  document.querySelectorAll(".rail-wrap").forEach(w=>{
    const row=w.firstElementChild, prev=w.querySelector(".prev"), next=w.querySelector(".next");
    const update=()=>{
      prev.hidden=row.scrollLeft<2;
      next.hidden=row.scrollWidth-row.clientWidth-row.scrollLeft<3;
    };
    row.addEventListener("scroll",update,{passive:true});requestAnimationFrame(update);
  });
};
playTitle = function(item) {
  const entry=watchHistory.find(h=>h.item.id===item.id);
  if(entry) return resumeTitle(entry);
  openDetail(item);
  if(!item.preview) choosePlayback(item);
};
resumeTitle = function(entry) {
  hideContinue();openDetail(entry.item);playItem(entry.item,entry.season,entry.episode);
};
renderView();

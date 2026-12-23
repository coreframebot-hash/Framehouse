/* Movie browsing, animated section changes and the shuffle picker. */
const standardMovieGenres=["Action","Adventure","Animation","Comedy","Crime","Drama","Fantasy","Horror","Mystery","Romance","Science Fiction","Thriller"];
const themeShelves=[
  {name:"Christmas",keys:["christmas","holiday","santa","winter"]},
  {name:"Crime stories",keys:["crime","gangster","detective","mafia"]},
  {name:"True story",keys:["true story","based on","biopic","real-life"]},
  {name:"Heist",keys:["heist","robbery","thief","steal"]},
  {name:"Whodunit",keys:["mystery","detective","murder","whodunit"]},
  {name:"Time travel",keys:["time travel","time loop","future","past"]},
  {name:"Space",keys:["space","planet","alien","galaxy"]},
  {name:"Superheroes",keys:["superhero","marvel","dc comics"]},
  {name:"Animation",keys:["animation","animated"]},
  {name:"Romance",keys:["romance","romantic","love story"]}
];
const movieBrowse={sort:"Popular",genre:"All",theme:"",year:"Any",rating:"Any",service:"Any",length:"Any",hideWatched:false};
let movieLibraryItems=[];
function movieCatalog() {
  const seen=new Map();
  for(const item of catalog||[]) {
    if(item && !item.preview && item.type==="movie" && !seen.has(String(item.id))) seen.set(String(item.id),item);
  }
  if(seen.size) return [...seen.values()];
  return [...new Map((catalog||[]).filter(x=>x.type==="movie").map(x=>[x.id,x])).values()];
}
function movieRating(item) {
  const value=Number.parseFloat(String(item.rating||"").replace(/[^\d.]/g,""));
  return Number.isFinite(value)?value:0;
}
function movieYear(item) {
  const value=Number.parseInt(item.year,10);
  return Number.isFinite(value)?value:0;
}
function hasMovieTerms(item,terms) {
  const text=(item.title+" "+item.genre+" "+item.description).toLowerCase();
  return terms.some(term=>text.includes(term.toLowerCase()));
}
function sortedMovies(items) {
  const popular=items.slice();
  const hot=new Set((catalog||[]).slice(0,10).map(i=>String(i.id)));
  const now=new Date().getFullYear();
  switch(movieBrowse.sort) {
    case "Top Rated": return popular.filter(i=>movieRating(i)>0).sort((a,b)=>movieRating(b)-movieRating(a));
    case "Hidden Gems": {
      const gems=popular.filter(i=>!hot.has(String(i.id))&&movieRating(i)>=7.5).sort((a,b)=>movieRating(b)-movieRating(a));
      return gems.length?gems:popular.filter(i=>movieRating(i)>=7).sort((a,b)=>movieRating(b)-movieRating(a));
    }
    case "Newest": return popular.sort((a,b)=>movieYear(b)-movieYear(a));
    case "Now Playing": return popular.filter(i=>movieYear(i)<=now&&movieYear(i)>=now-1);
    case "Upcoming": return popular.filter(i=>movieYear(i)>now).sort((a,b)=>movieYear(a)-movieYear(b));
    default: return popular;
  }
}
function filteredMovies() {
  const watched=new Set((watchHistory||[]).map(h=>String(h.item?.id)));
  let items=sortedMovies(movieCatalog());
  if(movieBrowse.genre!=="All") {
    const genre=movieBrowse.genre.toLowerCase();
    items=items.filter(i=>String(i.genre||"").toLowerCase().split(/[·,]/).some(g=>g.trim()===genre) ||
      (genre==="science fiction" && /sci.?fi|science fiction/i.test(i.genre)));
  }
  if(movieBrowse.theme) {
    const theme=themeShelves.find(t=>t.name===movieBrowse.theme);
    if(theme) items=items.filter(i=>hasMovieTerms(i,theme.keys));
  }
  if(movieBrowse.year!=="Any") items=items.filter(i=>String(movieYear(i))===movieBrowse.year);
  if(movieBrowse.rating!=="Any") items=items.filter(i=>movieRating(i)>=Number(movieBrowse.rating));
  if(movieBrowse.service!=="Any") items=items.filter(i=>(i.providers||[]).some(p=>String(p).toLowerCase()===movieBrowse.service.toLowerCase()));
  if(movieBrowse.length!=="Any") items=items.filter(i=>{
    const d=Number(i.duration)||0;
    if(movieBrowse.length==="Under 90 min") return d>0&&d<5400;
    if(movieBrowse.length==="90 min–2 hr") return d>=5400&&d<=7200;
    return d>7200;
  });
  if(movieBrowse.hideWatched) items=items.filter(i=>!watched.has(String(i.id)));
  return items;
}
function movieOption(value,label,selected) {
  return '<option value="'+escapeHTML(value)+'"'+(value===selected?" selected":"")+'>'+escapeHTML(label)+'</option>';
}
function themeArt(theme,index,items) {
  const exact=items.find(i=>hasMovieTerms(i,theme.keys));
  const fallback=items[index%Math.max(1,items.length)];
  return artForWide(exact||fallback||preview[index%preview.length]);
}
function renderMovieLibrary() {
  if(view!=="movies") return;
  const y=window.scrollY;
  movieLibraryItems=movieCatalog();
  const yearOptions=[...new Set(movieLibraryItems.map(movieYear).filter(Boolean))].sort((a,b)=>b-a);
  const services=[...new Set(movieLibraryItems.flatMap(i=>i.providers||[]).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const genres=["All",...standardMovieGenres];
  const result=filteredMovies();
  const featured=result[0] || movieLibraryItems[0];
  const featuredArt=featured?bannerFor(featured,detailsCache.get(featured.id)?.subject || {}):"";
  if(featuredArt) $("ambient").style.setProperty("--ambient-image",'url("'+featuredArt.replace(/"/g,"%22")+'")');
  const sortOptions=["Popular","Top Rated","Hidden Gems","Newest","Now Playing","Upcoming"];
  $("hero").hidden=true;
  document.querySelectorAll(".nav-link").forEach(button=>button.classList.toggle("active",button.dataset.view==="movies"));
  $("catalog").innerHTML='<div class="movie-library">'+
    (featured?'<section class="movie-feature-hero" aria-label="Featured movie" style="--feature-image:url(&quot;'+
      escapeHTML(featuredArt.replace(/"/g,"%22"))+'&quot;)"><div class="movie-feature-content">'+
      '<span class="section-eyebrow">Featured film</span><h2>'+escapeHTML(featured.title)+'</h2>'+metadata(featured)+
      '<p>'+escapeHTML(featured.description || "Find a seat for your next favorite story.")+'</p><div class="movie-feature-actions">'+
      '<button class="movie-feature-play" type="button" data-movie-feature-play>'+icons.play+'<span>Play</span></button>'+
      '<button class="movie-feature-info" type="button" data-movie-feature-info aria-label="More information" title="More information">'+icons.info+'</button>'+ 
      '</div></div></section>':"")+ 
    '<header class="movie-library-head"><div class="movie-library-heading"><span class="section-eyebrow">A little cinema, all yours</span>'+
      '<details class="movie-sort-menu"><summary><h1>'+escapeHTML(movieBrowse.sort==="Popular"?"Popular Movies":movieBrowse.sort)+'</h1><span>⌄</span></summary>'+
      '<div class="movie-sort-options">'+sortOptions.map(s=>'<button type="button" data-movie-sort="'+escapeHTML(s)+'" aria-pressed="'+(s===movieBrowse.sort)+'">'+
        '<span>'+escapeHTML(s)+'</span>'+(s===movieBrowse.sort?'<span class="movie-check">✓</span>':"")+'</button>').join("")+'</div></details>'+
      '<p>Find your next great watch from the current catalog.</p></div>'+
      '<div class="movie-toolbar"><label class="movie-select-label">Genre<select id="movie-genre">'+genres.map(g=>movieOption(g==="All"?"All":g.toLowerCase(),g,
        movieBrowse.genre==="All"?"All":movieBrowse.genre)).join("")+'</select></label>'+
        '<label class="movie-select-label">Year<select id="movie-year">'+movieOption("Any","Any year",movieBrowse.year)+
          yearOptions.map(y=>movieOption(String(y),String(y),movieBrowse.year)).join("")+'</select></label>'+
        '<label class="movie-select-label">Rating<select id="movie-rating">'+movieOption("Any","Rating",movieBrowse.rating)+
          [6,7,8].map(n=>movieOption(String(n),n+"+",movieBrowse.rating)).join("")+'</select></label>'+
        '<label class="movie-select-label service-select">Service<select id="movie-service">'+movieOption("Any","Service",movieBrowse.service)+
          services.map(s=>movieOption(s,s,movieBrowse.service)).join("")+'</select></label>'+
        '<button class="movie-shuffle-trigger" type="button" data-open-shuffle>'+icons.shuffle+'<span>Surprise me</span></button>'+
        '<details class="movie-filter-menu" id="movie-filter-menu"><summary>'+icons.info+'<span>All filters</span><span class="filter-chevron">⌄</span></summary>'+
          '<div class="movie-filter-panel"><h2>Filters</h2>'+
            '<label>Release year<select id="movie-year-panel">'+movieOption("Any","Any year",movieBrowse.year)+yearOptions.map(y=>movieOption(String(y),String(y),movieBrowse.year)).join("")+'</select></label>'+
            '<label>Rating<select id="movie-rating-panel">'+movieOption("Any","Any rating",movieBrowse.rating)+[6,7,8].map(n=>movieOption(String(n),n+"+",movieBrowse.rating)).join("")+'</select></label>'+
            '<label>Service<select id="movie-service-panel">'+movieOption("Any","Any service",movieBrowse.service)+services.map(s=>movieOption(s,s,movieBrowse.service)).join("")+'</select></label>'+
            '<label>Runtime<select id="movie-length">'+movieOption("Any","Any runtime",movieBrowse.length)+["Under 90 min","90 min–2 hr","Over 2 hr"].map(v=>movieOption(v,v,movieBrowse.length)).join("")+'</select></label>'+
            '<label class="hide-watched-label"><input id="hide-watched" type="checkbox" '+(movieBrowse.hideWatched?"checked":"")+'/>Hide movies I’ve watched</label>'+
            '<button class="reset-movie-filters" type="button">Clear filters</button></div></details>'+
      '</div></header>'+
    '<section class="movie-themes"><div class="movie-section-title"><div><span class="section-eyebrow">Follow a feeling</span><h2>Browse by theme</h2></div>'+
      '<div class="theme-scroll-buttons"><button type="button" aria-label="Scroll themes left" data-theme-dir="-1">‹</button><button type="button" aria-label="Scroll themes right" data-theme-dir="1">›</button></div></div>'+
      '<div class="theme-row">'+themeShelves.map((theme,index)=>{
        const art=themeArt(theme,index,movieLibraryItems);
        return '<button class="theme-card '+(movieBrowse.theme===theme.name?"selected":"")+'" data-theme="'+escapeHTML(theme.name)+'" style="--theme-art:url(&quot;'+
          escapeHTML(art.replace(/"/g,"%22"))+'&quot;)"><span>'+escapeHTML(theme.name)+'</span></button>';
      }).join("")+'</div></section>'+
    '<section class="movie-results" id="movie-results"><div class="movie-section-title"><div>'+
      '<span class="section-eyebrow">'+escapeHTML(movieBrowse.theme?"Selected theme":movieBrowse.genre==="All"?"The collection":"Your selection")+'</span>'+
      '<h2>'+escapeHTML(movieBrowse.theme||movieBrowse.genre!=="All"?movieBrowse.theme||movieBrowse.genre:"All movies")+
      ' <span class="movie-result-count">'+result.length+'</span></h2></div>'+
      (movieBrowse.theme||movieBrowse.genre!=="All"?'<button class="clear-movie-category" type="button">Show all movies</button>':"")+'</div>'+
      (result.length?'<div class="card-grid movie-card-grid">'+result.map(card).join("")+'</div>':
        '<div class="movie-empty"><span>✦</span><strong>No movies match these filters</strong><small>Try changing your genre, year, or service.</small>'+
          '<button type="button" class="reset-movie-filters">Clear filters</button></div>')+
    '</section></div>'+
    '<nav class="movie-genre-dock" id="movie-genre-dock" aria-label="Browse movie genres">'+
      '<button class="dock-filter" type="button" data-show-filters>'+icons.info+'<span>Filters</span></button>'+
      '<div class="dock-genres">'+["All","Action","Comedy","Horror","Thriller","Science Fiction","Romance","Drama","Crime"].map(g=>
        '<button type="button" data-dock-genre="'+escapeHTML(g==='All'?'All':g.toLowerCase())+'" class="'+
          ((movieBrowse.genre==="All"&&g==="All")||movieBrowse.genre===g.toLowerCase()?"active":"")+'">'+escapeHTML(g)+'</button>').join("")+'</div>'+
      '<button class="dock-shuffle" type="button" data-open-shuffle aria-label="Pick a random movie">'+icons.shuffle+'</button></nav>'+
    '<dialog class="shuffle-dialog" id="movie-shuffle-dialog" aria-labelledby="shuffle-heading"><section class="shuffle-window">'+
      '<header><div><small>Can’t decide?</small><h2 id="shuffle-heading">Picking from popular movies</h2></div>'+
      '<button class="shuffle-close" type="button" aria-label="Close picker">×</button></header>'+
      '<div class="shuffle-carousel" id="shuffle-carousel"></div><div class="shuffle-selection" id="shuffle-selection"></div>'+
      '<div class="shuffle-actions"><button class="primary shuffle-play">'+icons.play+' Play</button>'+
        '<button class="shuffle-info" type="button" aria-label="More information" title="More information">'+icons.info+'</button>'+
        '<button class="shuffle-next" type="button" aria-label="Pick another movie" title="Pick another movie">'+icons.shuffle+'</button></div>'+
    '</section></dialog>';
  bindCards();
  bindMovieControls();
  requestAnimationFrame(()=>{
    if(view==="movies"&&y>0) window.scrollTo(0,y);
    updateMovieDock();
    placeNavIndicator();
  });
}
function updateMovieResults() {
  const y=window.scrollY;
  renderMovieLibrary();
  window.scrollTo(0,y);
}
function bindMovieControls() {
  document.querySelector("[data-movie-feature-play]")?.addEventListener("click",()=>playTitle(featuredMovie()));
  document.querySelector("[data-movie-feature-info]")?.addEventListener("click",()=>openDetail(featuredMovie()));
  document.querySelectorAll("[data-movie-sort]").forEach(button=>button.onclick=()=>{
    movieBrowse.sort=button.dataset.movieSort;
    renderMovieLibrary();window.scrollTo(0,0);
  });
  const bindSelect=(id,key)=>{
    const select=$(id);if(select) select.onchange=()=>{movieBrowse[key]=select.value;updateMovieResults();};
  };
  bindSelect("movie-genre","genre");bindSelect("movie-year","year");bindSelect("movie-rating","rating");
  bindSelect("movie-service","service");bindSelect("movie-year-panel","year");bindSelect("movie-rating-panel","rating");
  bindSelect("movie-service-panel","service");bindSelect("movie-length","length");
  if($("hide-watched")) $("hide-watched").onchange=e=>{movieBrowse.hideWatched=e.target.checked;updateMovieResults();};
  document.querySelectorAll(".reset-movie-filters").forEach(button=>button.onclick=()=>{
    Object.assign(movieBrowse,{genre:"All",theme:"",year:"Any",rating:"Any",service:"Any",length:"Any",hideWatched:false});
    renderMovieLibrary();window.scrollTo(0,0);
  });
  document.querySelectorAll(".theme-card").forEach(button=>button.onclick=()=>{
    movieBrowse.theme=movieBrowse.theme===button.dataset.theme?"":button.dataset.theme;
    movieBrowse.genre="All";
    renderMovieLibrary();
    $("movie-results")?.scrollIntoView({behavior:preferences.motion?"smooth":"auto",block:"start"});
  });
  document.querySelectorAll("[data-dock-genre]").forEach(button=>button.onclick=()=>{
    movieBrowse.genre=button.dataset.dockGenre;movieBrowse.theme="";
    renderMovieLibrary();
    $("movie-results")?.scrollIntoView({behavior:preferences.motion?"smooth":"auto",block:"start"});
  });
  document.querySelectorAll("[data-theme-dir]").forEach(button=>button.onclick=()=>{
    document.querySelector(".theme-row")?.scrollBy({left:Number(button.dataset.themeDir)*420,behavior:"smooth"});
  });
  document.querySelectorAll("[data-open-shuffle]").forEach(button=>button.onclick=()=>openMovieShuffle());
  document.querySelector("[data-show-filters]")?.addEventListener("click",()=>{
    const panel=$("movie-filter-menu");
    if(panel) {panel.open=!panel.open;panel.querySelector("summary").scrollIntoView({behavior:"smooth",block:"center"});}
  });
  document.querySelector(".clear-movie-category")?.addEventListener("click",()=>{
    movieBrowse.genre="All";movieBrowse.theme="";renderMovieLibrary();
  });
  const dialog=$("movie-shuffle-dialog");
  dialog.querySelector(".shuffle-close").onclick=()=>dialog.close();
  dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();});
  dialog.querySelector(".shuffle-next").onclick=shuffleMovieNext;
  dialog.querySelector(".shuffle-play").onclick=()=>{
    const item=movieLibraryItems[shuffleMovieIndex];
    if(!item)return;
    dialog.close();playTitle(item);
  };
  dialog.querySelector(".shuffle-info").onclick=()=>{
    const item=movieLibraryItems[shuffleMovieIndex];
    if(!item)return;
    dialog.close();openDetail(item);
  };
  movieLibraryItems=movieCatalog();
}
function featuredMovie() {
  return filteredMovies()[0] || movieLibraryItems[0];
}
let shuffleMovieIndex=0;
function shuffleMovieIndices(count) {
  return [-2,-1,0,1,2].map(offset=>({offset,index:(shuffleMovieIndex+offset+count)%count}));
}
function drawMovieShuffle() {
  const dialog=$("movie-shuffle-dialog"), items=movieLibraryItems;
  if(!dialog||!items.length)return;
  const carousel=$("shuffle-carousel"), chosen=items[shuffleMovieIndex];
  carousel.innerHTML=shuffleMovieIndices(items.length).map(({offset,index})=>{
    const item=items[index];
    return '<button class="shuffle-poster '+(offset===0?"current":"")+'" data-shuffle-offset="'+offset+
      '" type="button" aria-label="Select '+escapeHTML(item.title)+'"><img alt="" src="'+escapeHTML(imageFor(item))+'"/></button>';
  }).join("");
  carousel.querySelectorAll("[data-shuffle-offset]").forEach(button=>button.onclick=()=>{
    shuffleMovieIndex=(shuffleMovieIndex+Number(button.dataset.shuffleOffset)+items.length)%items.length;
    drawMovieShuffle();
  });
  $("shuffle-selection").innerHTML='<strong>'+escapeHTML(chosen.title)+'</strong>'+
    '<span>'+escapeHTML([chosen.year,chosen.type==="series"?"TV Series":"Movie"].filter(Boolean).join(" · "))+'</span>';
}
function openMovieShuffle() {
  const items=movieCatalog();
  if(!items.length)return;
  movieLibraryItems=items;
  const current=filteredMovies();
  const pool=current.length?current:items;
  shuffleMovieIndex=items.indexOf(pool[Math.floor(Math.random()*pool.length)]);
  drawMovieShuffle();
  $("movie-shuffle-dialog").showModal();
}
function shuffleMovieNext() {
  const items=movieLibraryItems;if(items.length<2)return;
  const current=shuffleMovieIndex;
  shuffleMovieIndex=Math.floor(Math.random()*(items.length-1));
  if(shuffleMovieIndex>=current)shuffleMovieIndex++;
  drawMovieShuffle();
}
function updateMovieDock() {
  const dock=$("movie-genre-dock");
  if(!dock)return;
  const heading=document.querySelector(".movie-library-head");
  dock.hidden=view!=="movies" || !heading || heading.getBoundingClientRect().bottom>55;
}
window.addEventListener("scroll",updateMovieDock,{passive:true});
window.addEventListener("resize",()=>{placeNavIndicator();updateMovieDock();},{passive:true});
let navFrame=0;
function placeNavIndicator() {
  const nav=document.querySelector(".nav"), indicator=nav?.querySelector(".nav-indicator");
  if(!nav||!indicator)return;
  const active=nav.querySelector(".nav-link.active");
  if(!active){indicator.classList.remove("visible");return;}
  const navRect=nav.getBoundingClientRect(), buttonRect=active.getBoundingClientRect();
  indicator.style.width=buttonRect.width+"px";
  indicator.style.height=buttonRect.height+"px";
  indicator.style.transform="translate3d("+(buttonRect.left-navRect.left)+"px,"+(buttonRect.top-navRect.top)+"px,0)";
  indicator.classList.add("visible");
}
function scheduleNavIndicator() {
  cancelAnimationFrame(navFrame);
  navFrame=requestAnimationFrame(placeNavIndicator);
}
const animatedNav=document.querySelector(".nav");
if(animatedNav && !animatedNav.querySelector(".nav-indicator")) {
  const indicator=document.createElement("span");
  indicator.className="nav-indicator";
  indicator.setAttribute("aria-hidden","true");
  animatedNav.insertBefore(indicator,animatedNav.firstChild);
  const links=new MutationObserver(scheduleNavIndicator);
  animatedNav.querySelectorAll(".nav-link").forEach(link=>links.observe(link,{attributes:true,attributeFilter:["class"]}));
  new ResizeObserver(scheduleNavIndicator).observe(animatedNav);
  scheduleNavIndicator();
}
const baseMovieRenderView=renderView;
renderView=function(results) {
  if(view==="movies") {
    hideContinue();renderMovieLibrary();updateChrome();scheduleNavIndicator();return;
  }
  return baseMovieRenderView(results);
};
const baseMovieChangeView=changeView;
changeView=function(next) {
  if(view===next || !preferences.motion) return baseMovieChangeView(next);
  const transitionDirection=(["home","movies","series","saved","provider","search","settings","detail"].indexOf(next)-
    ["home","movies","series","saved","provider","search","settings","detail"].indexOf(view))>=0?1:-1;
  document.documentElement.style.setProperty("--section-travel-x",transitionDirection*42+"px");
  if(document.startViewTransition) {
    try {
      const transition=document.startViewTransition(()=>baseMovieChangeView(next));
      transition.finished.finally(scheduleNavIndicator);
      return transition;
    } catch {}
  }
  const main=document.querySelector("#catalog");
  baseMovieChangeView(next);
  if(main) {main.classList.remove("section-arrive");void main.offsetWidth;main.classList.add("section-arrive");}
  setTimeout(()=>main?.classList.remove("section-arrive"),650);
  scheduleNavIndicator();
};
scheduleNavIndicator();

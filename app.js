/* Framehouse catalog and interface. API routes can be adjusted in API_ROUTES. */
const API_BASE = "https://coreframemovies.up.railway.app";
const FRAMEHOUSE_SERVER_URL = String(window.FRAMEHOUSE_SERVER_URL || "").replace(/\/+$/, "");
const appServerURL = route => FRAMEHOUSE_SERVER_URL + route;
const bannerImages = new Map();
const bannerTitleKey = value => String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
  .toLowerCase().replace(/[^a-z0-9]+/g,"");
function matchCatalogTitle(title,items,requestedType="") {
  const key=bannerTitleKey(title);
  if(!key) return null;
  const exact=items.filter(item=>bannerTitleKey(item.title)===key);
  if(exact.length>1) {
    const sameType=exact.filter(item=>item.type===requestedType);
    if(sameType.length===1) return sameType[0];
  }
  if(exact.length===1) return exact[0];
  const close=items.filter(item=>{
    const candidate=bannerTitleKey(item.title);
    return Math.min(candidate.length,key.length)>=8 && (candidate.startsWith(key) || key.startsWith(candidate));
  });
  return close.length===1?close[0]:null;
}
const API_ROUTES = {
  home: "/home",
  search: q => "/search?q=" + encodeURIComponent(q),
  detail: id => "/detail/" + encodeURIComponent(id),
  episodes: id => "/episodes/" + encodeURIComponent(id),
  sources: (id,se=0,ep=0,detailPath="") => {
    const params=new URLSearchParams();
    if(detailPath) params.set("detail_path",detailPath);
    if(se) params.set("se",se);
    if(ep) params.set("ep",ep);
    const query=params.toString();
    return "/api/stream/"+encodeURIComponent(id)+(query?"?"+query:"");
  },
  captions: (id,se=0,ep=0) => {
    const params=new URLSearchParams();
    if(se) params.set("se",se);
    if(ep) params.set("ep",ep);
    const query=params.toString();
    return "/api/stream/"+encodeURIComponent(id)+"/captions"+(query?"?"+query:"");
  },
  media: (url,referer="",userAgent="") => {
    const endpoint=new URL("/api/stream",API_BASE);
    endpoint.searchParams.set("url",url);
    if(referer) endpoint.searchParams.set("referer",referer);
    if(userAgent) endpoint.searchParams.set("ua",userAgent);
    return endpoint.href;
  }
};
const $ = id => document.getElementById(id);
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeURL = (value,base=API_BASE) => {
  if (typeof value !== "string" || !value.trim()) return "";
  try { const u = new URL(value, base); return ["https:", "http:"].includes(u.protocol) ? u.href : ""; } catch { return ""; }
};
function landscapeURL(image,base=API_BASE) {
  if(!image) return "";
  if(typeof image === "string") return safeURL(image,base);
  if(image.width && image.height && Number(image.width) <= Number(image.height)) return "";
  return safeURL(image.url,base);
}
function bannerFor(item, subject={}) {
  const poster=safeURL(item.poster);
  return bannerImages.get(String(item.id)) || bannerImages.get("title:"+bannerTitleKey(item.title)) || landscapeURL(subject.stills,API_BASE) ||
    landscapeURL(subject.trailer?.cover,API_BASE) ||
    (safeURL(item.backdrop)!==poster ? safeURL(item.backdrop) : "") || artwork(item,true);
}
const icons = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v1"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3h4v4M3 7h2a5 5 0 0 1 4 2l6 8a5 5 0 0 0 4 2h2m-4 0h4v-4M3 17h2a5 5 0 0 0 4-2m2-6a5 5 0 0 1 4-2h2"/></svg>'
};
// Preview titles are illustrative. Playback is enabled only for titles returned by the API.
const preview = [
  ["Dune: Part Two",2024,"8.5","Sci-Fi · Adventure","Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.","1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg",["#e9944e","#713525","#211c29"]],
  ["Oppenheimer",2023,"8.3","Drama · History","The story of physicist J. Robert Oppenheimer and his role in the development of the atomic bomb.","8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg",["#ee994b","#8f3326","#231a1c"]],
  ["Interstellar",2014,"8.7","Sci-Fi · Adventure","A team of explorers travels beyond this galaxy to discover whether mankind has a future among the stars.","gEU2QniE6E77NI6lCU6MxlNBvIx.jpg",["#a8c7d0","#4b738c","#192633"]],
  ["The Batman",2022,"7.8","Action · Crime","A mysterious killer sends Gotham's dark detective into the shadows of the city's corruption.","74xTEgt7R36Fpooo50r9T25onhq.jpg",["#d7533b","#6c2426","#21151b"]],
  ["Inception",2010,"8.8","Sci-Fi · Thriller","A skilled thief who steals secrets through dreams is offered a chance at redemption.","oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg",["#8ab5c7","#49637e","#192330"]],
  ["The Grand Budapest Hotel",2014,"8.1","Comedy · Adventure","A legendary concierge and his trusted protégé become caught up in a remarkable inheritance.","eWdyYQreja6JGCzqHWXpWHDrrPo.jpg",["#df9f9f","#9b5968","#352638"]],
  ["The Dark Knight",2008,"9.0","Action · Crime","Batman faces a criminal mastermind who plunges Gotham into chaos.","qJ2tW6WMUDux911r6m7haRef0WH.jpg",["#669db6","#344d67","#151b27"]],
  ["Arrival",2016,"7.9","Sci-Fi · Drama","A linguist tries to communicate with mysterious visitors who have arrived on Earth.","x2FJsf1ElAgr63Y3PNPtJrcmpoe.jpg",["#b8c6c0","#586b70","#252b36"]],
  ["The Last of Us",2023,"8.7","Drama · Adventure","A hardened survivor escorts a teenager across a changed America.","uKvVjHNqB5VmOrdxqAt2F7J78ED.jpg",["#b59b71","#5e6146","#272b22"],"series"],
  ["Severance",2022,"8.7","Thriller · Sci-Fi","Office workers uncover unsettling truths about their divided lives.","pPHpeI2X1qY74fqzSi0s4ZjSUqb.jpg",["#89b7c8","#476c7f","#202633"],"series"],
  ["Game of Thrones",2011,"9.2","Fantasy · Drama","Noble families struggle for control of the Seven Kingdoms.","1XS1oqL89opfnbLl8WnZY1O1uJx.jpg",["#91aab7","#485765","#1c2129"],"series"],
  ["Stranger Things",2016,"8.7","Mystery · Sci-Fi","A group of friends encounters supernatural forces in a small town.","uOOtwVbSr4QDjAGIifLDwpb2Pdl.jpg",["#c54d47","#69334d","#201d32"],"series"]
].map((x,i) => ({id:"preview-"+i,title:x[0],year:x[1],rating:x[2],genre:x[3],description:x[4],poster:"https://image.tmdb.org/t/p/w500/"+x[5],palette:x[6],type:x[7]||"movie",preview:true}));
function artwork(item, wide=false) {
  if (wide && item.id === "preview-0") return "desert.svg";
  const colors = item.palette || ["#a78468","#5c4954","#242435"];
  const seed = [...item.title].reduce((a,c)=>a+c.charCodeAt(0),0);
  const cx = 90 + seed % 100;
  const words=item.title.split(" "), lines=[""];
  for(const word of words) {
    const n=lines.length-1;
    if((lines[n]+" "+word).trim().length>17 && lines[n]) lines.push(word);
    else lines[n]=(lines[n]+" "+word).trim();
  }
  const title=lines.map((line,i)=>'<tspan x="150" dy="'+(i?24:0)+'">'+escapeHTML(line.toUpperCase())+'</tspan>').join("");
  const city='<g fill="'+colors[2]+'">'+Array.from({length:15},(_,i)=>{
    const h=25+(seed*(i+3)*17)%95, x=i*22-8;
    return '<path d="M'+x+' '+(288-h)+'h18v'+h+'h-18z"/>';
  }).join("")+'</g>';
  const stars=Array.from({length:44},(_,i)=>'<circle cx="'+((seed*13+i*71)%300)+'" cy="'+((seed*7+i*43)%220)+'" r="'+(i%5===0?1.5:.7)+'" fill="#fff3d7" opacity=".7"/>').join("");
  const hotel='<g fill="'+colors[1]+'"><path d="M48 145h204v145H48zM67 122h166v25H67zM94 106h112v20H94z"/><path d="M130 89h40v22h-40z"/></g>'+Array.from({length:6},(_,i)=>Array.from({length:5},(_,j)=>'<rect x="'+(62+i*30)+'" y="'+(152+j*25)+'" width="13" height="15" rx="2" fill="'+colors[0]+'"/>').join("")).join("");
  let scene;
  if(item.title==="The Grand Budapest Hotel") scene=hotel;
  else if(/Batman|Knight|Oppenheimer|Severance|Stranger Things/i.test(item.title)) scene=city+'<path d="M0 302Q80 272 150 292T300 280V340H0z" fill="'+colors[2]+'"/>';
  else if(/Interstellar|Inception|Arrival/i.test(item.title)) scene=stars+'<ellipse cx="'+cx+'" cy="161" rx="86" ry="22" transform="rotate(-22 '+cx+' 161)" fill="none" stroke="'+colors[0]+'" stroke-width="8" opacity=".7"/><path d="M0 300Q85 270 155 293T300 277V340H0z" fill="'+colors[2]+'"/>';
  else if(/Last of Us|Thrones/i.test(item.title)) scene='<g fill="'+colors[2]+'">'+Array.from({length:18},(_,i)=>{const x=i*19-12,h=35+(seed*i*11)%90;return '<path d="m'+x+' 290 12 -'+h+' 12 '+h+'z"/>';}).join("")+'</g>';
  else scene='<path d="M0 273Q65 198 142 255T300 223V340H0Z" fill="'+colors[1]+'"/><path d="M0 306Q92 232 190 286T300 270V340H0Z" fill="'+colors[2]+'"/>';
  if(wide) {
    const landscape='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 400"><defs><linearGradient id="s" x2=".8" y2="1"><stop stop-color="'+colors[2]+'"/><stop offset=".55" stop-color="'+colors[1]+'"/><stop offset="1" stop-color="'+colors[0]+'"/></linearGradient><radialGradient id="g"><stop stop-color="'+colors[0]+'" stop-opacity=".8"/><stop offset="1" stop-color="'+colors[0]+'" stop-opacity="0"/></radialGradient></defs><path fill="url(#s)" d="M0 0h900v400H0z"/><ellipse cx="625" cy="140" rx="340" ry="230" fill="url(#g)"/><g transform="translate(360 -45) scale(1.75)"><circle cx="'+cx+'" cy="140" r="64" fill="'+colors[0]+'" opacity=".8"/>'+scene+'</g><path d="M0 330Q210 260 450 311T900 277V400H0z" fill="'+colors[2]+'"/></svg>';
    return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(landscape);
  }
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 450"><defs><linearGradient id="a" x2=".7" y2="1"><stop stop-color="'+colors[0]+'"/><stop offset=".5" stop-color="'+colors[1]+'"/><stop offset="1" stop-color="'+colors[2]+'"/></linearGradient><radialGradient id="b"><stop stop-color="#fff1c8" stop-opacity=".7"/><stop offset="1" stop-color="'+colors[0]+'" stop-opacity="0"/></radialGradient></defs><path fill="url(#a)" d="M0 0h300v450H0z"/><circle cx="'+cx+'" cy="140" r="125" fill="url(#b)"/><circle cx="'+cx+'" cy="140" r="64" fill="'+colors[0]+'" opacity=".8"/>'+scene+'<path d="M0 334Q92 280 190 315T300 306V450H0Z" fill="'+colors[2]+'"/><text x="150" y="'+(388-(lines.length-1)*12)+'" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" font-weight="bold" fill="#fff4e4">'+title+'</text><path d="M120 420h60" stroke="#efbf67" stroke-width="2"/></svg>';
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
function normalize(raw, type="movie") {
  if (!raw || typeof raw !== "object") return null;
  const wrapper=raw;
  if(raw._source && typeof raw._source==="object") raw=raw._source;
  if(raw.subject && typeof raw.subject==="object") raw=raw.subject;
  const title = raw.title || raw.name || raw.subjectTitle || wrapper.title || wrapper.name || wrapper.subjectTitle;
  const id = raw.subjectId || raw.subject_id || raw.id || wrapper.subjectId || wrapper.subject_id || wrapper.id;
  if (!title || !id) return null;
  const subjectType=raw.subjectType ?? wrapper.subjectType;
  const genre = raw.genre || raw.genres || raw.genreName || wrapper.genre || wrapper.genres || "";
  const imageBase=API_BASE;
  const image = raw.cover?.url || raw.poster?.url || raw.image?.url || raw.poster_url || raw.posterUrl || raw.coverUrl || raw.imageUrl || raw.poster || raw.cover ||
    wrapper.image?.url || wrapper.cover?.url || wrapper.poster?.url || wrapper.imageUrl || wrapper.posterUrl || wrapper.image;
  const kind = String(raw.type || subjectType || wrapper.type || type).toLowerCase();
  const durationValue=raw.duration || 0, numericDuration=Number(durationValue);
  const durationParts=String(durationValue).match(/(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?/i);
  const duration=Number.isFinite(numericDuration) && numericDuration>0 ? numericDuration :
    durationParts && (durationParts[1] || durationParts[2]) ?
      (Number(durationParts[1] || 0)*60+Number(durationParts[2] || 0))*60 : 0;
  const item={id:String(id),title:String(title),year:String(raw.year || raw.releaseDate || raw.release_date || raw.release_time || "").slice(0,4),
    rating:String(raw.imdbRatingValue || raw.imdb_rating || raw.rating?.value || raw.imdbRating || raw.rating || "").replace(/^0$/,""),
    genre:Array.isArray(genre)?genre.map(x=>typeof x==="string"?x:x.name).filter(Boolean).join(" · "):String(genre).split(",").map(s=>s.trim()).join(" · "),
    description:String(raw.description || raw.summary || raw.synopsis || raw.introduction || raw.overview || raw.plot ||
      wrapper.description || wrapper.summary || wrapper.overview || wrapper.plot || ""),
    poster:safeURL(image,imageBase), backdrop:(wrapper.subject ? landscapeURL(wrapper.image,imageBase) : "") ||
      landscapeURL(raw.backdrop,imageBase) || landscapeURL(raw.backgroundUrl,imageBase) || landscapeURL(raw.stills,imageBase) ||
      landscapeURL(raw.trailer?.cover,imageBase) || landscapeURL(raw.cover,imageBase),
    duration,
    providers:[raw.platform,raw.provider,raw.platformName,...(Array.isArray(raw.platformList)?raw.platformList:[])]
      .filter(Boolean).map(p=>typeof p==="string"?p:p.name).filter(Boolean),
    type:kind.includes("series") || kind.includes("tv") || kind==="2" ? "series" : "movie",
    slug:raw.detailPath || raw.detail_path || raw.slug || wrapper.detailPath || wrapper.detail_path || ""};
  Object.defineProperty(item,"rawSubject",{value:raw,enumerable:false});
  return item;
}
function extractList(data, type) {
  if (!data) return [];
  if (Array.isArray(data)) return data.map(x=>normalize(x,type)).filter(Boolean);
  const direct=normalize(data,type);
  if(direct) return [direct];
  if(Array.isArray(data.operatingList)) return data.operatingList.flatMap(s=>[
    ...extractList(s.banner?.items,type),
    ...extractList(s.subjects,type),
    ...extractList(s.customData?.items,type)
  ]);
  for (const key of ["movies","subjects","results","items","list","catalog","data","payload","response","featured","series","records","hits","searchResults","search_results","subjectList","subject_list","dataList"]) {
    if (data[key]) { const found=extractList(data[key],type); if(found.length) return found; }
  }
  if (Array.isArray(data.sections)) return data.sections.flatMap(s=>{
    const label=String(s.section || s.name || "").toLowerCase();
    return extractList(s,/tv|series|drama/.test(label)?"series":type);
  });
  return [];
}
const movieApiCache=new Map(), movieApiRequests=new Map();
let movieApiRetryAt=0;
function movieRateError(seconds) {
  const error=new Error("API returned 429: the movie service is busy. Retry in "+seconds+" seconds.");
  error.rateLimited=true;error.retryAfterSeconds=seconds;
  return error;
}
async function api(route,timeout=25000) {
  const url=/^https?:\/\//i.test(route)?route:API_BASE+route;
  const requestUrl=/^https?:\/\//i.test(route)?route:appServerURL("/api/coreframe"+route);
  const cacheable=!/^\/api\/stream\//.test(route);
  const cached=cacheable?movieApiCache.get(url):null, now=Date.now();
  if(cached && cached.expires>now) return cached.data;
  if(movieApiRequests.has(url)) return movieApiRequests.get(url);
  if(movieApiRetryAt>now) {
    if(cached && cached.expires>now-3600000) return cached.data;
    throw movieRateError(Math.ceil((movieApiRetryAt-now)/1000));
  }
  const request=(async()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),timeout);
    try {
      const response=await fetch(requestUrl,{
        signal:controller.signal,
        cache:cacheable?"default":"no-store",
        headers:{Accept:"application/json",...(!cacheable?{"Cache-Control":"no-cache"}:{})}
      });
      const body=await response.text();
      let data;
      try {data=body?JSON.parse(body):{};} catch {data={};}
      if(response.status===429) {
        const header=response.headers.get("Retry-After");
        const seconds=header && /^\d+$/.test(header)?Number(header):
          Number(data.retryAfterSeconds)||((header && Number.isFinite(Date.parse(header)))?Math.ceil((Date.parse(header)-Date.now())/1000):30);
        const wait=Math.max(1,seconds);
        movieApiRetryAt=Math.max(movieApiRetryAt,Date.now()+wait*1000);
        if(cached && cached.expires>Date.now()-3600000) return cached.data;
        throw movieRateError(wait);
      }
      if(!response.ok) {
        const detail=String(data.message || data.reason || data.error || body || "").replace(/\s+/g," ").slice(0,220);
        throw new Error("API returned "+response.status+(detail?": "+detail:""));
      }
      if(route.startsWith("/detail/") && data?.subject_id && !data?.data)
        data={data:{subject:data}};
      if(data.status==="error" || data.success===false || Number(data.data?.code)>=400) throw new Error("Movie service could not complete the request");
      if(cacheable) {
        movieApiCache.delete(url);
        movieApiCache.set(url,{data,expires:Date.now()+600000});
        while(movieApiCache.size>128) movieApiCache.delete(movieApiCache.keys().next().value);
      }
      return data;
    } finally {clearTimeout(timer);}
  })();
  movieApiRequests.set(url,request);
  try {return await request;} finally {if(movieApiRequests.get(url)===request) movieApiRequests.delete(url);}
}
let catalog = [...preview], features = preview.slice(0,5), slide = 0, view = "home", live = false, catalogReady = false, query = "", searchVersion = 0;
let heroAutoplayTimer=0, heroSlideDirection=1, renderedHeroId="";
const HERO_ROTATION_MS=7000;
const searchIndex=new Map();
let indexSaveTimer;
function indexTitles(items,persist=true) {
  for(const item of items || []) {
    if(!item || item.preview || !item.id || !item.title || /^\d{1,4}$/.test(String(item.id))) continue;
    const previous=searchIndex.get(item.id) || {};
    const values=Object.fromEntries(Object.entries(item).filter(([,value])=>value!=="" && value!=null && value!==0));
    searchIndex.set(item.id,{...previous,...values});
  }
  if(persist) {
    clearTimeout(indexSaveTimer);
    indexSaveTimer=setTimeout(()=>{
      try {localStorage.setItem("framehouse-movie-index-v1",JSON.stringify([...searchIndex.values()].slice(-3000)));} catch {}
    },600);
  }
}
try {
  const cached=JSON.parse(localStorage.getItem("framehouse-movie-index-v1") || "[]");
  if(Array.isArray(cached)) indexTitles(cached,false);
} catch {}
fetch("/movie-index.json").then(response=>response.ok?response.json():[]).then(records=>{
  indexTitles(extractList(records));
  if(view==="search" && typeof runSearch==="function") runSearch();
}).catch(()=>{});
let homeShelves = [];
let platformNames = [];
const detailsCache = new Map();
const detailRequests = new Map();
const subjectIdAliases = new Map();
const episodeDataCache = new Map();
function itemForSubjectId(id) {
  const historyItems=typeof watchHistory!=="undefined"?watchHistory.map(entry=>entry.item):[];
  const sources=[catalog,features,lastResults || [],historyItems,[...searchIndex.values()]];
  return sources.flat().find(item=>String(item?.id)===String(id));
}
function getDetailData(id) {
  id=String(id);
  const knownId=subjectIdAliases.get(id) || id;
  if(detailsCache.has(knownId)) return Promise.resolve(detailsCache.get(knownId));
  if(!detailRequests.has(id)) {
    const request=(async()=>{
      let response,firstError,resolvedId=knownId;
      const item=itemForSubjectId(id) || itemForSubjectId(knownId);
      if(item?.title && !item.slug) {
        try {
          const result=await api(API_ROUTES.search(item.title),15000);
          const candidates=extractList(result);
          const found=matchCatalogTitle(item.title,candidates,item.type) ||
            candidates.find(candidate=>String(candidate.id)===knownId || String(candidate.id)===id);
          if(found) {
            const raw=found.rawSubject || {};
          const subject={...raw,subjectId:found.id,
              title:raw.title || raw.name || found.title,detailPath:raw.detailPath || raw.detail_path || raw.slug || found.slug,
              description:raw.description || raw.summary || raw.synopsis || raw.introduction || raw.overview || raw.plot || found.description,
              genre:raw.genre || raw.genres || raw.genreName || found.genre,
              year:raw.year || raw.releaseDate || raw.release_time || found.year,
              imdbRatingValue:raw.imdbRatingValue || raw.imdbRating || raw.rating || found.rating,
              cover:raw.cover || raw.poster || raw.image || (found.poster?{url:found.poster}:undefined),
              stills:raw.stills || raw.backdrop || raw.backgroundUrl || (found.backdrop?{url:found.backdrop}:undefined)};
            response={data:{subject}};
            resolvedId=String(found.id);
            if(!subject.detailPath) {
              try {
                const info=await api(API_ROUTES.detail(found.id),12000);
                const full=info.data?.subject || info.data?.data?.subject || info.data?.result?.subject || info.subject || info.data;
                if(full && typeof full==="object") Object.assign(subject,full,{subjectId:found.id,
                  detailPath:full.detailPath || full.detail_path || full.slug || subject.detailPath || ""});
              } catch(error) {if(!firstError)firstError=error;}
            }
          } else throw new Error("No matching title in the movie catalog");
        } catch(error) {firstError=error;}
      }
      if(!response?.data?.subject && firstError?.rateLimited) throw firstError;
      if(!response?.data?.subject) {
        try {response=await api(API_ROUTES.detail(knownId),12000);}
        catch(error) {if(!firstError)firstError=error;}
      }
      if(!response?.data?.subject && firstError?.rateLimited) throw firstError;
      if(!response?.data?.subject && item?.title) {
        response={data:{subject:{subjectId:item.id,title:item.title,detailPath:item.slug,description:item.description,
          genre:item.genre,year:item.year,imdbRatingValue:item.rating,cover:item.poster?{url:item.poster}:undefined,
          stills:item.backdrop?{url:item.backdrop}:undefined}}};
      }
      if(!response?.data?.subject) throw firstError || new Error("Title information unavailable");
      const subject=response.data.subject;
      const actualId=String(subject.subjectId || subject.subject_id || subject.id || resolvedId);
      subjectIdAliases.set(id,actualId);subjectIdAliases.set(knownId,actualId);subjectIdAliases.set(actualId,actualId);
      detailsCache.set(id,response.data);detailsCache.set(knownId,response.data);detailsCache.set(actualId,response.data);
      return response.data;
    })().finally(()=>detailRequests.delete(id));
    detailRequests.set(id,request);
  }
  return detailRequests.get(id);
}
function applyDetailData(item,data) {
  const subject=data?.subject;
  if(!subject) return;
  const detail=normalize(subject,item.type);
  const actualId=subjectIdAliases.get(String(item.id)) || String(detail?.id || item.id);
  if(detail && detail.id===actualId && bannerTitleKey(detail.title)===bannerTitleKey(item.title)) {
    if(String(item.id)!==actualId) item.id=actualId;
    detailsCache.set(actualId,data);
    for(const key of ["description","genre","year","rating","duration"]) {
      if(detail[key]) item[key]=detail[key];
    }
  }
  const art=bannerImages.get(item.id) || bannerImages.get("title:"+bannerTitleKey(item.title)) ||
    landscapeURL(subject.stills,API_BASE) || landscapeURL(subject.trailer?.cover,API_BASE);
  if(art) item.backdrop=art;
}
let saved = [];
try { saved = JSON.parse(localStorage.getItem("framehouse-list") || "[]"); if(!Array.isArray(saved)) saved=[]; } catch {}
const isSaved = id => saved.some(x=>x.id===id);
function saveList() { try { localStorage.setItem("framehouse-list",JSON.stringify(saved)); } catch {} updateCount(); }
function updateCount() { $("saved-count").hidden=!saved.length; $("saved-count").textContent=saved.length; }
function toggleSaved(item) {
  if(isSaved(item.id)) saved=saved.filter(x=>x.id!==item.id); else saved.push(item);
  saveList();
  if(view==="saved") renderView(); else if(view==="home") renderHero();
}
function metadata(item) {
  return '<div class="metadata">'+(item.rating?'<span class="rating">★ '+escapeHTML(item.rating)+'</span>':"")+
    (item.year?'<span>'+escapeHTML(item.year)+'</span>':"")+
    '<span class="badge">'+(item.type==="series"?"TV Series":"Movie")+'</span>'+
    (item.genre?'<span>'+escapeHTML(item.genre)+'</span>':"")+'</div>';
}
function imageFor(item) { return safeURL(item.poster) || artwork(item); }
function card(item) {
  const fallback = artwork(item);
  return '<button class="movie-card" data-id="'+escapeHTML(item.id)+'" aria-label="View '+escapeHTML(item.title)+' details">'+
    '<span class="poster"><span class="poster-fallback" aria-hidden="true">FH</span><img loading="lazy" alt="" src="'+escapeHTML(imageFor(item))+'" data-fallback="'+escapeHTML(fallback)+'"/>'+
    (item.rating?'<span class="poster-rating">★ '+escapeHTML(item.rating)+'</span>':"")+'</span>'+
    '<span class="card-title">'+escapeHTML(item.title)+'</span><span class="card-meta">'+escapeHTML([item.year,item.genre].filter(Boolean).join(" · ") || (item.type==="series"?"TV Series":"Movie"))+'</span></button>';
}
function renderHero() {
  const item=features[slide]; if(!item) return;
  const hero=$("hero-image");
  const content=$("hero-content");
  const changed=!!renderedHeroId && renderedHeroId!==String(item.id);
  renderedHeroId=String(item.id);
  const art=item.id==="preview-0" ? "desert.svg" : (safeURL(item.backdrop) || artwork(item,true));
  hero.style.backgroundImage='url("'+art.replace(/"/g,"%22")+'")';
  content.innerHTML='<div class="eyebrow">Featured spotlight</div><h1>'+escapeHTML(item.title)+'</h1>'+metadata(item)+
    '<p class="hero-description">'+escapeHTML(item.description || [item.genre,item.type==="series"?"TV series":"Movie"].filter(Boolean).join(" · "))+'</p>'+
    '<div class="hero-actions"><button class="primary" id="hero-details">'+icons.play+' View details</button>'+
    '<button class="secondary" id="hero-save">'+(isSaved(item.id)?icons.check+" In My List":icons.plus+" My List")+'</button></div>';
  $("hero-details").onclick=()=>openDetail(item);
  $("hero-save").onclick=()=>toggleSaved(item);
  $("slide-dots").innerHTML=features.map((x,i)=>'<button class="'+(i===slide?"active":"")+'" data-slide="'+i+'" aria-label="Feature '+(i+1)+'" aria-current="'+(i===slide)+'"></button>').join("");
  $("slide-dots").querySelectorAll("button").forEach(b=>b.onclick=()=>{
    const next=Number(b.dataset.slide);
    moveHeroSlide(next,next>=slide?1:-1);
  });
  if(changed) {
    const from=heroSlideDirection>0?"5.5%":"-5.5%";
    hero.style.setProperty("--hero-from-x",from);
    content.style.setProperty("--hero-from-x",heroSlideDirection>0?"24px":"-24px");
    hero.classList.remove("slide-arrive");content.classList.remove("slide-arrive");
    void hero.offsetWidth;
    hero.classList.add("slide-arrive");content.classList.add("slide-arrive");
  }
  if(live && !item.description && !detailsCache.has(item.id)) {
    getDetailData(item.id).then(data=>{
      applyDetailData(item,data);
      if(item.description && view==="home" && features[slide]===item) {
        const description=$("hero-content").querySelector(".hero-description");
        if(description) description.textContent=item.description;
      }
    }).catch(()=>{});
  }
  scheduleHeroAutoplay();
}
function scheduleHeroAutoplay() {
  clearTimeout(heroAutoplayTimer);
  if(view!=="home" || features.length<2) return;
  heroAutoplayTimer=setTimeout(()=>{
    if(view!=="home") return;
    if(document.hidden) {scheduleHeroAutoplay();return;}
    moveHeroSlide((slide+1)%features.length,1);
  },HERO_ROTATION_MS);
}
function moveHeroSlide(next,direction=1) {
  if(features.length<2) return;
  const target=(Number(next)+features.length)%features.length;
  if(target===slide) {renderHero();return;}
  heroSlideDirection=direction<0?-1:1;
  slide=target;
  renderHero();
}
function shelf(title, items, target) {
  if(!items.length) return "";
  return '<section class="shelf"><div class="shelf-heading"><h2>'+escapeHTML(title)+'</h2>'+
    (target?'<button class="view-all" data-view="'+target+'">View all →</button>':"")+
    '</div><div class="card-row">'+items.map(card).join("")+'</div></section>';
}
function renderView(results) {
  $("hero").hidden=view!=="home";
  document.querySelectorAll(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.view===view));
  if(view==="home") {
    renderHero();
    const movies=catalog.filter(x=>x.type==="movie"), series=catalog.filter(x=>x.type==="series");
    $("catalog").innerHTML=live
      ? homeShelves.map(s=>shelf(s.title,s.items,s.target)).join("")
      : shelf("Trending now",catalog.slice(1,13),null)+shelf("Popular movies",movies,"movies")+shelf("TV series",series,"series");
  } else {
    const titles={movies:"Movies",series:"TV Series",saved:"My List",search:"Search results"};
    const items= view==="saved"?saved : view==="search"?(results||[]) : catalog.filter(x=>x.type===(view==="series"?"series":"movie"));
    const sub=view==="saved"?"Your saved titles, kept on this device.":view==="search"?'Results for “'+query+'”':"Explore the collection.";
    $("catalog").innerHTML='<div class="page-head"><h1 class="page-title">'+titles[view]+'</h1><p class="page-sub">'+escapeHTML(sub)+'</p></div>'+
      (items.length?'<div class="card-grid">'+items.map(card).join("")+'</div>':'<div class="empty">'+(view==="saved"?"Your list is empty. Save a title to find it here.":"No titles found.")+'</div>');
  }
  bindCards();
}
function bindCards() {
  document.querySelectorAll(".movie-card").forEach(b=>b.onclick=()=>{
    const item=[...catalog,...saved,...features,...(lastResults||[])].find(x=>x.id===b.dataset.id);
    if(item) openDetail(item);
  });
  document.querySelectorAll("img[data-fallback]").forEach(img=>{
    img.onerror=()=>{img.onerror=null;img.src=img.dataset.fallback;};
    if(img.complete && !img.naturalWidth) img.onerror();
  });
}
let lastResults=[];
window.FramehouseCore = {
  get catalog() { return catalog; },
  get features() { return features; },
  get homeShelves() { return homeShelves; },
  get saved() { return saved; },
  get watchHistory() { return typeof watchHistory === "undefined" ? [] : watchHistory; },
  get catalogReady() { return catalogReady; },
  image: imageFor,
  heroArt: item => bannerFor(item,detailsCache.get(item.id)?.subject || {}),
  search: async text => extractList(await api(API_ROUTES.search(text))),
  detail: getDetailData,
  episodes: id => api(API_ROUTES.episodes(id)),
  play: (item,season=0,episode=0) => playItem(item,season,episode),
  isSaved,
  toggleSaved,
  setSaved(items) { saved=items; updateCount(); },
  setWatchHistory(items) { if (typeof watchHistory !== "undefined") watchHistory=items; },
  findTitle(id) {
    const history=typeof watchHistory === "undefined" ? [] : watchHistory.map(entry=>entry.item);
    return [...catalog,...saved,...features,...(lastResults||[]),...history]
      .find(item=>String(item?.id)===String(id));
  }
};
async function changeView(next) {
  view=next; $("search-panel").hidden=true; $("search-input").value="";
  document.querySelector(".nav").classList.remove("open"); $("menu-toggle").setAttribute("aria-expanded","false");
  renderView(); window.scrollTo({top:0,behavior:"smooth"});
}
async function openDetail(item) {
  const dialog=$("detail-dialog");
  const art=safeURL(item.backdrop) || (item.id==="preview-0"?"desert.svg":imageFor(item));
  const savedState=isSaved(item.id);
  $("detail-content").innerHTML='<div class="detail-art" id="detail-art"><button class="detail-close" aria-label="Close details">×</button></div>'+
    '<div class="detail-body"><h2>'+escapeHTML(item.title)+'</h2>'+metadata(item)+'<p>'+escapeHTML(item.description||"Movie details are loading…")+'</p>'+ 
    '<div class="hero-actions"><button class="secondary" id="detail-save">'+(savedState?icons.check+" In My List":icons.plus+" My List")+'</button>'+
    (!item.preview?'<button class="primary" id="watch-button">'+icons.play+' Play</button>':"")+'</div>'+
    '<div id="play-area">'+(item.preview?'<p class="notice">Preview title. Playback is available when the movie service connects.</p>':"")+'</div></div>';
  $("detail-art").style.backgroundImage='linear-gradient(0deg,#1a1a2044,transparent),url("'+art.replace(/"/g,"%22")+'")';
  $("detail-content").querySelector(".detail-close").onclick=()=>dialog.close();
  $("detail-save").onclick=()=>{toggleSaved(item);$("detail-save").innerHTML=isSaved(item.id)?icons.check+" In My List":icons.plus+" My List";};
  if(!dialog.open) dialog.showModal();
  if($("watch-button")) $("watch-button").onclick=()=>choosePlayback(item);
  if(!item.preview) {
    try {
      const data=detailsCache.get(item.id) || (await api(API_ROUTES.detail(item.id))).data;
      detailsCache.set(item.id,data);
      const detail=normalize(data?.subject || data,item.type);
    if(detail && dialog.open && detail.id===item.id && detail.description) {
        const p=$("detail-content").querySelector(".detail-body > p");
        if(p && p.textContent==="Movie details are loading…") p.textContent=detail.description;
      }
    } catch {}
  }
}
async function choosePlayback(item) {
  if(item.type!=="series") return playItem(item);
  const area=$("play-area");
  area.innerHTML='<p class="notice">Loading episodes…</p>';
  try {
    const data=episodeDataCache.get(item.id) || await api(API_ROUTES.episodes(item.id));
    episodeDataCache.set(item.id,data);
    const seasons=data?.seasons;
    if(!Array.isArray(seasons) || !seasons.length) throw new Error("No seasons");
    area.innerHTML='<div class="episode-picker"><label>Season <select id="season-select"></select></label><label>Episode <select id="episode-select"></select></label><button class="primary" id="episode-play">Play episode</button></div><div id="episode-player"></div>';
    const seasonSelect=$("season-select"), episodeSelect=$("episode-select");
    seasons.forEach((s,i)=>seasonSelect.add(new Option(String(s.se || s.season || i+1),String(s.se || s.season || i+1))));
    const fillEpisodes=()=>{
      const s=seasons[seasonSelect.selectedIndex];
      const count=Math.min(500,Number(s.maxEp || s.episode_count || s.totalEpisode || s.episodesAvailable || s.episodes?.length || 1));
      episodeSelect.replaceChildren();
      for(let i=1;i<=count;i++) episodeSelect.add(new Option(String(i),String(i)));
    };
    seasonSelect.onchange=fillEpisodes; fillEpisodes();
    $("episode-play").onclick=()=>playItem(item,Number(seasonSelect.value),Number(episodeSelect.value),$("episode-player"));
  } catch { area.innerHTML='<p class="notice">Episode information is unavailable from the service right now.</p>'; }
}
async function playItem(item,season=0,episode=0,target) {
  const area=target || $("play-area"); area.innerHTML='<p class="notice">Loading playback options…</p>';
  try {
    const data=await api(API_ROUTES.sources(item.id,season,episode,item.slug));
    const streams=(data?.streams || []).filter(s=>window.FramehousePlayback?.isSupported(s))
      .map(s=>({url:API_ROUTES.media(s.url,s.headers?.Referer,s.headers?.["User-Agent"]),
        label:s.quality || (s.quality_value?s.quality_value+"p":"Original")})).filter(s=>safeURL(s.url,location.href));
    if(!streams.length) throw new Error("No streams");
    if(!area.isConnected) return;
    area.innerHTML='<video class="player" controls autoplay playsinline></video>'+
      (streams.length>1?'<p><label>Quality <select id="quality-select">'+streams.map((s,i)=>'<option value="'+i+'">'+escapeHTML(s.label)+'</option>').join("")+'</select></label></p>':"");
    const preferred=typeof preferences!=="undefined"?streams.findIndex(s=>s.label===preferences.quality+"p"):-1;
    const initial=preferred>=0?preferred:0;
    const video=area.querySelector("video"); video.src=streams[initial].url;
    if(typeof trackPlayback==="function") trackPlayback(video,item,season,episode);
    if(typeof attachCaptions==="function") attachCaptions(video,area,data.captions || []);
    if($("quality-select")) $("quality-select").value=String(initial);
    if($("quality-select")) $("quality-select").onchange=e=>{video.src=streams[Number(e.target.value)].url;video.play().catch(()=>{});};
  } catch { area.innerHTML='<p class="notice">Playback is unavailable from the service right now. Please try again.</p>'; }
}
let searchTimer;
function openSearch() { $("search-panel").hidden=false; $("search-input").focus(); }
$("search-toggle").onclick=openSearch;
$("search-close").onclick=()=>{$("search-panel").hidden=true;$("search-input").value="";};
$("search-input").oninput=e=>{
  query=e.target.value.trim(); const version=++searchVersion; clearTimeout(searchTimer);
  if(!query) {if(typeof searchText!=="undefined")searchText="";if(view==="search") changeView("home");return;}
  searchTimer=setTimeout(()=>{
    if(version!==searchVersion)return;
    if(typeof searchText!=="undefined")searchText=query;
    lastResults=catalog.filter(x=>x.title.toLowerCase().includes(query.toLowerCase()));
    view="search";renderView(lastResults);
  },220);
};
$("menu-toggle").onclick=()=>{
  const open=document.querySelector(".nav").classList.toggle("open");$("menu-toggle").setAttribute("aria-expanded",String(open));
};
document.addEventListener("click",e=>{
  const link=e.target.closest("[data-view]"); if(link) changeView(link.dataset.view);
  if(e.target.closest(".brand")) {e.preventDefault();changeView("home");}
});
$("list-toggle").onclick=()=>changeView("saved");
$("prev-slide").onclick=()=>moveHeroSlide((slide+features.length-1)%features.length,-1);
$("next-slide").onclick=()=>moveHeroSlide((slide+1)%features.length,1);
$("detail-dialog").addEventListener("click",e=>{if(e.target===$("detail-dialog")) $("detail-dialog").close();});
document.addEventListener("keydown",e=>{if(e.key==="Escape") $("search-panel").hidden=true;});
updateCount(); renderView();
// Keep the preview usable while the service is loading or unavailable.
(async()=>{
  $("data-status").textContent="Connecting to movie service…";
  try {
    const data=await api(API_ROUTES.home);
    const sections=data.data?.operatingList || [];
    const banners=sections.filter(s=>s.type==="BANNER").flatMap(s=>s.banner?.items || []);
    for(const entry of banners) {
      const id=String(entry.subjectId || entry.subject?.subjectId || entry.id || "");
      const image=landscapeURL(entry.image);
      if(id && image && !bannerImages.has(id)) bannerImages.set(id,image);
      const title=entry.subject?.title || entry.subject?.name || entry.title || entry.name || "";
      const titleKey=bannerTitleKey(title);
      if(titleKey && image && !bannerImages.has("title:"+titleKey)) bannerImages.set("title:"+titleKey,image);
    }
    const items=extractList(data).filter(item=>!/^\d{1,4}$/.test(item.id));
    if(!items.length) throw new Error("No recognizable titles");
    indexTitles(items);
    if(view==="search" && typeof runSearch==="function") runSearch();
    catalog=[...new Map(items.map(x=>[x.id,x])).values()];
    for(const entry of banners) {
      const image=landscapeURL(entry.image);
      const title=entry.subject?.title || entry.subject?.name || entry.title || entry.name || "";
      const match=catalog.find(item=>String(item.id)===String(entry.subjectId || entry.subject?.subjectId || entry.id)) ||
        matchCatalogTitle(title,catalog);
      if(match && image) {bannerImages.set(match.id,image);match.backdrop=image;}
    }
    for(const item of catalog) {
      const art=bannerImages.get(item.id) || bannerImages.get("title:"+bannerTitleKey(item.title));
      if(art) item.backdrop=art;
    }
    platformNames=(data.data?.platformList || []).map(p=>p.name).filter(Boolean);
    features=extractList(banners).map(feature=>catalog.find(item=>item.id===feature.id) ||
      matchCatalogTitle(feature.title,catalog) || feature)
      .filter(item=>item && !/^\d{1,4}$/.test(item.id)).slice(0,5);
    if(!features.length) features=catalog.filter(x=>x.backdrop).slice(0,5);
    if(!features.length) features=catalog.slice(0,5);
    const preferred=["Popular Movie","Popular Series"];
    const collections=sections.filter(s=>s.type==="SUBJECTS_MOVIE" || s.type==="PLAY_LIST")
      .sort((a,b)=>(preferred.includes(a.title)?0:1)-(preferred.includes(b.title)?0:1));
    homeShelves=collections.slice(0,6).map(s=>({
      title:s.title,items:extractList(s.subjects).slice(0,12),
      target:s.title==="Popular Movie"?"movies":s.title==="Popular Series"?"series":null
    })).filter(s=>s.items.length);
    slide=0; live=true;
    $("data-status").textContent="Movie service connected";
    if(view==="home") renderView();
  } catch { $("data-status").textContent="Preview catalog · movie service unavailable"; }
  finally {
    catalogReady=true;
    window.dispatchEvent(new Event("framehouse:catalog-ready"));
  }
})();

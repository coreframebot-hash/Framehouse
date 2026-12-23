/* Playback, seasons and title discussions. */
let playerSleepTimer={deadline:0,endOfEpisode:false};
function playerModalArea() {
  let dialog=$("player-dialog");
  if(!dialog) {
    dialog=document.createElement("dialog");
    dialog.className="watch-dialog";
    dialog.id="player-dialog";
    dialog.setAttribute("aria-label","Video player");
    dialog.innerHTML='<section class="watch-player-shell"><button class="player-modal-close" type="button" aria-label="Back to title">←</button>'+
      '<div class="player-modal-content"></div></section>';
    document.body.append(dialog);
    dialog.querySelector(".player-modal-close").onclick=()=>dialog.close();
    dialog.addEventListener("close",()=>{
      const area=dialog.querySelector(".player-modal-content");
      if(area) area.dataset.playRequest=String((Number(area.dataset.playRequest)||0)+1);
      area?._disposePlayer?.();area?.replaceChildren();
    });
  }
  if(!dialog.open) dialog.showModal();
  return dialog.querySelector(".player-modal-content");
}
const scrollToPlayer = () => playerModalArea();

function mediaResponseRoots(data) {
  const roots=[],seen=new Set();
  const collect=(value,depth=0)=>{
    if(!value || typeof value!=="object" || depth>4 || seen.has(value))return;
    seen.add(value);roots.push(value);
    for(const key of ["media","result","data","payload","playback","sourceInfo","source_info"])
      collect(value[key],depth+1);
  };
  collect(data);
  return roots;
}
function mediaSourceList(roots) {
  const keys=["processedSources","processed_sources","sources","streams","sourceList","source_list","playbackSources",
    "playback_sources","videoSources","video_sources","videos","links","streamList","stream_list","playList","play_list","source","playback"];
  return roots.flatMap(root=>{
    if(Array.isArray(root))return root;
    const listed=keys.flatMap(key=>{
      const value=root?.[key];
      if(Array.isArray(value))return value;
      if(value && typeof value==="object")return Object.entries(value).map(([quality,source])=>
        typeof source==="string"?{streamUrl:source,quality}:source);
      return [];
    });
    return listed.concat(root?.streamUrl?[root]:[]);
  }).filter(Boolean);
}
function nativeStreamURL(value,headers={}) {
  const streamUrl=safeURL(value,API_BASE);
  if(!streamUrl)return "";
  return API_ROUTES.media(streamUrl,headers.Referer || headers.referer || "https://123moviesfree.club/",
    headers["User-Agent"] || headers["user-agent"] || "Mozilla/5.0");
}
function playbackStreams(data) {
  return [...new Map(mediaSourceList(mediaResponseRoots(data)).flatMap(source=>{
    if(String(source?.format || "").toUpperCase()!=="MP4" ||
        /mobile native cdn/i.test(source?.source || "") || /\.mpd(?:$|[?#])/i.test(source?.url || "")) return [];
    const streamUrl=nativeStreamURL(source?.url || source?.streamUrl,source?.headers);
    if(!streamUrl)return [];
    const quality=Number(source.quality_value || String(source.quality || source.resolution || "").match(/\d+/)?.[0]) || 0;
    let serverLabel=String(source.source || source.server || "");
    if(!serverLabel){try{serverLabel=new URL(streamUrl,location.href).hostname;}catch{}}
    return [[quality+":"+streamUrl,{quality,label:source.quality || (quality?quality+"p":"Original"),serverLabel,streamUrl}]];
  })).values()].sort((a,b)=>a.quality-b.quality);
}
function playbackDownloads(data) {
  const roots=mediaResponseRoots(data), all=mediaSourceList(roots);
  for(const root of roots) {
    if(root?.downloadUrl)all.push(root);
    for(const key of ["downloads","downloadSources","download_sources"]) {
      const value=root?.[key];
      if(Array.isArray(value))all.push(...value);
      else if(value && typeof value==="object")all.push(...Object.entries(value).map(([quality,source])=>
        typeof source==="string"?{downloadUrl:source,quality}:source));
    }
  }
  return [...new Map(all.flatMap(source=>{
    const supplied=safeURL(source?.downloadUrl,API_BASE);
    if(!supplied)return [];
    const downloadUrl=API_ROUTES.media(supplied,source?.headers?.Referer,source?.headers?.["User-Agent"]);
    const quality=Number(String(source.quality || source.resolution || "").match(/\d+/)?.[0]) || 0;
    return [[downloadUrl,{downloadUrl,label:quality?quality+"p download":"Download"}]];
  })).values()];
}
function playbackCaptions(data) {
  for(const root of mediaResponseRoots(data)) {
    for(const key of ["captions","subtitles","subtitleList","subtitle_list"])
      if(Array.isArray(root?.[key])) return root[key].map(c=>({...c,streamUrl:c.streamUrl || c.url,
        lan:c.lan || c.code,lanName:c.lanName || c.language || c.lang_name,format:c.format || "srt"}));
  }
  return [];
}

playItem = async function(item, season=0, episode=0, target) {
  const area = playerModalArea();
  if (!area) return;
  if (area._disposePlayer) area._disposePlayer();
  const request = (Number(area.dataset.playRequest) || 0) + 1;
  area.dataset.playRequest = String(request);
  if(item.preview) {
    area.innerHTML='<p class="notice" role="status">Looking for this title in the live catalog…</p>';
    try {
      const catalog=extractList(await api(API_ROUTES.search(item.title),12000));
      if(!area.isConnected || area.dataset.playRequest!==String(request))return;
      const match=matchCatalogTitle(item.title,catalog,item.type);
      if(!match) throw new Error("Title not found");
      item=match;indexTitles([item]);
    } catch {
      if(!area.isConnected || area.dataset.playRequest!==String(request))return;
      area.innerHTML='<p class="notice" role="status">This sample title is not available in the live catalog, so it has no stream to play.</p>';
      return;
    }
  }
  area.innerHTML = '<p class="notice" role="status">Loading playback options…</p>';
  try {
    const originalId=String(item.id);
    let subjectId=subjectIdAliases.get(originalId) || originalId;
    const detail=detailsCache.get(originalId) || await getDetailData(originalId);
    const subject=detail?.subject || {};
    subjectId=subjectIdAliases.get(originalId) || String(subject.subjectId || subject.subject_id || subject.id || subjectId);
    const detailPath=subject.detailPath || subject.detail_path || subject.slug || item.slug || "";
    if(!area.isConnected || area.dataset.playRequest!==String(request)) return;
    if(subjectId!==originalId) item.id=subjectId;
    let result=await api(API_ROUTES.sources(subjectId,season,episode,detailPath),70000);
    let data=result.data?.media || result.data?.result || result.data || result;
    if (!area.isConnected || area.dataset.playRequest!==String(request)) return;
    const streams = playbackStreams(data);
    const downloads = playbackDownloads(data);
    if(!streams.length && downloads.length) {
      area.innerHTML='<section class="watch-panel" aria-label="Downloads"><div class="watch-heading"><strong>'+escapeHTML(item.title)+
        '</strong><button class="watch-close" type="button" aria-label="Close player">×</button></div>'+downloads.map(d=>
        '<a class="download-link" href="'+escapeHTML(d.downloadUrl)+'">'+escapeHTML(d.label)+'</a>').join(" ")+'</section>';
      area.querySelector(".watch-close").onclick=()=>{$("player-dialog")?.close();};
      return;
    }
    if (!streams.length) throw new Error("No playable sources");
    const playerSubject=detailsCache.get(item.id)?.subject || {};
    const episodeSeason=episode && item.type==="series"?
      seasonList(episodeDataCache.get(item.id),item).find(s=>s.number===Number(season)):null;
    const playerEpisode=episodeSeason?episodeInfo(episodeSeason,Number(episode)):null;
    const playerDescription=playerEpisode?.description || playerSubject.description || item.description || "";
    const playerMetadata=[playerSubject.releaseDate?.slice?.(0,4) || item.year,
      item.rating?"★ "+item.rating:"",playerSubject.genre || item.genre || ""].filter(Boolean).join(" · ");
    area.innerHTML = '<section class="watch-panel" aria-label="Video player">'+
      '<div class="video-surface is-loading"><video class="player" playsinline preload="metadata" poster="'+
      escapeHTML(bannerFor(item,detailsCache.get(item.id)?.subject || {}))+'"></video>'+
      '<div class="player-loading" role="status" aria-live="polite"><span></span><strong>Starting playback…</strong></div>'+
      '<div class="watch-heading"><div><strong>'+escapeHTML(item.title)+'</strong>'+
      (episode ? '<small>S'+season+' E'+episode+'</small>' : '')+'</div></div>'+
      '<div class="player-paused-info"><strong>'+escapeHTML(playerEpisode?.title || item.title)+'</strong>'+
      (playerMetadata?'<span>'+escapeHTML(playerMetadata)+'</span>':'')+
      (playerDescription?'<p>'+escapeHTML(playerDescription)+'</p>':'')+'</div>'+
      '<div class="player-caption-render" aria-live="off" hidden></div>'+
      '<div class="player-chrome"><div class="player-seek-wrap"><span class="player-buffered"></span><input class="player-seek" type="range" min="0" max="1000" value="0" aria-label="Seek"/>'+
      '<div class="player-seek-preview" hidden><video muted playsinline preload="metadata"></video><span>0:00</span></div></div>'+
      '<div class="player-control-row"><div class="player-control-group">'+
      '<button class="player-control player-toggle" type="button" aria-label="Play">▶</button>'+
      '<button class="player-control player-skip-back" type="button" aria-label="Back 10 seconds">↶<small>10</small></button>'+
      '<button class="player-control player-skip-forward" type="button" aria-label="Forward 10 seconds">↷<small>10</small></button>'+
      '<span class="player-time"><span class="player-current-time">0:00</span> / <span class="player-duration">0:00</span></span>'+
      '</div><div class="player-control-group player-right-controls">'+
      '<button class="player-control player-mute" type="button" aria-label="Mute">🔊</button><input class="player-volume" type="range" min="0" max="1" step="0.05" value="1" aria-label="Volume"/>'+
      (item.type==="series"?'<button class="player-control player-episodes-button" type="button" aria-label="Episodes" aria-expanded="false">▤</button>':'')+
      '<button class="player-control player-subtitles-button" type="button" aria-label="Subtitles">CC</button>'+
      '<button class="player-control player-settings-button" type="button" aria-label="Player settings" aria-expanded="false">⚙</button>'+
      '<button class="player-control player-fullscreen" type="button" aria-label="Enter fullscreen">⛶</button>'+
      '</div></div></div><div class="player-settings" hidden>'+
      '<div class="player-settings-head"><button class="player-settings-back" type="button" aria-label="Back to settings" hidden>←</button><strong class="player-settings-title">Settings</strong><button class="player-settings-close" type="button" aria-label="Close settings">×</button></div>'+
      '<div class="player-settings-body"></div><div class="player-caption-slot" hidden></div></div>'+
      (item.type==="series"?'<div class="player-episodes-panel" hidden></div>':'')+
      '<div class="stream-unavailable" hidden><strong>Video unavailable</strong><span>All available streams failed. Retry playback below.</span></div></div>'+
      '<div class="watch-controls"><p class="play-status" role="status" aria-live="polite">Connecting to the video…</p>'+
      (episode && item.type==="series" ? '<button class="play-next-episode" type="button" hidden>Next episode <span>→</span></button>' : '')+
      '<button class="play-retry" type="button" hidden>Retry playback</button></div></section>';
    const video = area.querySelector("video");
    const surface = area.querySelector(".video-surface");
    const status = area.querySelector(".play-status");
    const loading = area.querySelector(".player-loading");
    const retry = area.querySelector(".play-retry");
    const unavailable = area.querySelector(".stream-unavailable");
    const playToggle=area.querySelector(".player-toggle"),seek=area.querySelector(".player-seek");
    const currentTime=area.querySelector(".player-current-time"),durationTime=area.querySelector(".player-duration");
    const settingsButton=area.querySelector(".player-settings-button"),settingsPanel=area.querySelector(".player-settings");
    const settingsBody=settingsPanel.querySelector(".player-settings-body");
    const settingsTitle=settingsPanel.querySelector(".player-settings-title");
    const settingsBack=settingsPanel.querySelector(".player-settings-back");
    const captionSlot=settingsPanel.querySelector(".player-caption-slot");
    const episodesButton=area.querySelector(".player-episodes-button"),episodesPanel=area.querySelector(".player-episodes-panel");
    const subtitlesButton=area.querySelector(".player-subtitles-button");
    const volume=area.querySelector(".player-volume"),mute=area.querySelector(".player-mute");
    const fullscreen=area.querySelector(".player-fullscreen");
    const seekPreview=area.querySelector(".player-seek-preview"),previewVideo=seekPreview.querySelector("video");
    const nextEpisode=area.querySelector(".play-next-episode");
    const mediaKey=String(item.id)+":"+(Number(season)||0)+":"+(Number(episode)||0);
    let party=null,partyPollTimer=0,sleepInterval=0,lastPartySync=0,previewSeekTimer=0,lastPreviewTime=-1;
    const persistPreferences=()=>{
      try{localStorage.setItem("framehouse-preferences",JSON.stringify(preferences));}catch{}
      if(typeof applyPreferences==="function")applyPreferences();
      area._renderCaptions?.();
    };
    const preferenceValue=(key,fallback)=>preferences[key]===undefined?fallback:preferences[key];
    const captionTrackSelect=()=>captionSlot.querySelector("select");
    const audioTrackList=()=>video.audioTracks&&typeof video.audioTracks.length==="number"?video.audioTracks:null;
    const sourceLabels=[...new Set(streams.map(s=>s.serverLabel || "Default source"))];
    const selectedSource=()=>streams[selected]?.serverLabel || "Default source";
    const selectedCaption=()=>captionTrackSelect()?.selectedOptions?.[0]?.textContent || "Off";
    const settingRow=(label,control)=>'<label class="player-setting-row"><span>'+label+'</span>'+control+'</label>';
    const settingSelect=(className,label,options,value)=>'<select class="'+className+'" aria-label="'+label+'">'+options.map(option=>
      '<option value="'+escapeHTML(option.value)+'"'+(String(option.value)===String(value)?' selected':'')+'>'+escapeHTML(option.label)+'</option>').join("")+'</select>';
    const settingRange=(key,label,min,max,step,value,suffix="%")=>'<label class="player-setting-row"><span>'+label+' <output data-output="'+key+'">'+value+suffix+'</output></span><input type="range" data-pref="'+key+'" aria-label="'+label+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"/></label>';
    const settingSwitch=(key,label,value)=>'<label class="player-setting-row"><span>'+label+'</span><input type="checkbox" data-pref="'+key+'" aria-label="'+label+'" '+(value?'checked':'')+'/></label>';
    const optionCard=(page,label,value,icon)=>'<button class="player-setting-card" type="button" data-open-page="'+page+'"><small>'+icon+' '+label+'</small><strong>'+escapeHTML(value)+'</strong></button>';
    const settingLink=(page,label,icon,detail="")=>'<button class="player-setting-link" type="button" data-open-page="'+page+'"><span>'+icon+' '+label+'</span><span>'+escapeHTML(detail)+' ›</span></button>';
    let selected=preferences.quality==="auto"?streams.findIndex(s=>s.quality===720):streams.findIndex(s=>s.quality===Number(preferences.quality));
    if(selected<0)selected=[1080,480,360].map(q=>streams.findIndex(s=>s.quality===q)).find(i=>i>=0) ?? 0;
    const renderSettingsPage=(page="home")=>{
      settingsPanel.dataset.page=page;
      settingsBack.hidden=page==="home";
      captionSlot.hidden=page!=="subtitles";
      const names={home:"Settings",quality:"Quality",server:"Source",audio:"Audio",sleep:"Sleep Timer",
        party:"Watch Party",playback:"Playback Settings",subtitles:"Subtitle Settings",app:"Framehouse Settings"};
      settingsTitle.textContent=names[page]||"Settings";
      if(page==="home") {
        const audio=audioTrackList();
        settingsBody.innerHTML='<div class="player-setting-grid">'+
          optionCard("quality","QUALITY",streams[selected]?.label || "Auto","▣")+
          optionCard("server","SOURCE",selectedSource(),"▤")+
          optionCard("subtitles","SUBTITLES",selectedCaption(),"CC")+
          optionCard("audio","AUDIO",audio?.length?audio[Array.from(audio).findIndex(t=>t.enabled)]?.label || "Track":"Default","♫")+
          '</div>'+settingSwitch("captionsEnabled","Enable Subtitles",Boolean(preferenceValue("captionsEnabled",false)))+
          settingLink("sleep","Sleep Timer","☾",playerSleepTimer.deadline?new Date(Math.max(0,playerSleepTimer.deadline-Date.now())).toISOString().slice(14,19):"Off")+
          settingLink("party","Watch Party","♟",party?"In a party":"Create or join")+
          '<div class="player-settings-divider"></div>'+settingLink("playback","Playback Settings","◴")+
          settingLink("subtitles","Subtitle Settings","Tt")+
          settingLink("app","Framehouse Settings","⚙")+
          (downloads.length?'<div class="player-downloads"><strong>Download options</strong>'+downloads.map(d=>
            '<a class="download-link" href="'+escapeHTML(d.downloadUrl)+'">'+escapeHTML(d.label)+'</a>').join("")+'</div>':'');
      } else if(page==="quality") {
        settingsBody.innerHTML='<p class="player-settings-hint">Choose a stream quality. Auto uses the best available option first.</p>'+
          settingRow("Video quality",settingSelect("quality-picker","Video quality",streams.map((s,i)=>({value:i,label:s.label})),selected))+
          '<button class="player-setting-link" type="button" data-pref-quality="auto"><span>Auto</span><span>Recommended ›</span></button>';
      } else if(page==="server") {
        settingsBody.innerHTML='<p class="player-settings-hint">Choose a source supplied for this title. If it fails, Framehouse will try the other available sources.</p>'+
          settingRow("Streaming source",settingSelect("server-picker","Streaming source",sourceLabels.map((label,i)=>({value:i,label})),Math.max(0,sourceLabels.indexOf(selectedSource()))))+
          '<p class="player-settings-note">Sources are provided by the movie service.</p>';
      } else if(page==="audio") {
        const audio=audioTrackList();
        settingsBody.innerHTML=audio?.length?
          settingRow("Audio track",settingSelect("audio-picker","Audio track",Array.from(audio,(track,index)=>({value:index,label:track.label || track.language || "Track "+(index+1)})),Array.from(audio).findIndex(track=>track.enabled)))+
          '<p class="player-settings-note">Audio track choices are controlled by the stream.</p>':
          '<p class="player-settings-hint">This stream does not expose selectable audio tracks. Audio language is controlled by the source.</p>';
      } else if(page==="playback") {
        settingsBody.innerHTML=settingRow("Playback speed",settingSelect("player-speed","Playback speed",["0.5","0.75","1","1.25","1.5","1.75","2"].map(v=>({value:v,label:v+"×"})),preferenceValue("playerSpeed",1)))+
          settingRow("Picture fit",settingSelect("player-fit","Picture fit",[{value:"contain",label:"Original"},{value:"cover",label:"Fill"},{value:"fill",label:"Stretch"}],preferenceValue("playerFit","contain")))+
          settingRange("playerBrightness","Brightness",50,150,5,preferenceValue("playerBrightness",100))+
          settingRange("playerContrast","Contrast",50,150,5,preferenceValue("playerContrast",100))+
          settingRow("Volume",'<input class="player-settings-volume" type="range" min="0" max="1" step="0.05" value="'+(video.muted?0:video.volume)+'" aria-label="Volume"/>');
      } else if(page==="subtitles") {
        const colors=["#ffffff","#80b7ff","#ffff55","#20cf68"];
        settingsBody.innerHTML=settingSwitch("captionsEnabled","Enable subtitles",Boolean(preferenceValue("captionsEnabled",false)))+
          '<p class="player-caption-empty">'+(area.dataset.captionAvailability==="unavailable"?
            "No subtitle tracks are available for this title.":"Choose a subtitle track below to turn captions on.")+'</p>'+
          settingSwitch("nativeCaptions","Use native subtitles",Boolean(preferenceValue("nativeCaptions",false)))+
          '<p class="player-settings-note">Native subtitles use the browser style. Turn this off to use Framehouse caption customization.</p>'+
          settingRow("Font",settingSelect("caption-font","Caption font",["DM Sans","Arial","Georgia","monospace"].map(v=>({value:v,label:v})),preferenceValue("captionFont","DM Sans")))+
          settingRange("captionSize","Text size",70,180,5,preferenceValue("captionSize",100))+
          settingRange("captionPosition","Position",0,50,1,preferenceValue("captionPosition",0),"")+
          settingRow("Text color",'<div class="player-caption-colors">'+colors.map(color=>'<button type="button" data-caption-color="'+color+'" aria-label="Caption color '+color+'" style="--caption-swatch:'+color+'"></button>').join("")+'<input type="color" data-caption-color-picker value="'+escapeHTML(preferenceValue("captionColor","#ffffff"))+'" aria-label="Custom caption color"/></div>')+
          settingSwitch("captionBackground","Caption background",Boolean(preferenceValue("captionBackground",false)))+
          settingRange("captionDelay","Subtitle delay",-5,5,0.25,preferenceValue("captionDelay",0)," s");
      } else if(page==="sleep") {
        const remaining=playerSleepTimer.deadline?Math.max(0,Math.ceil((playerSleepTimer.deadline-Date.now())/60000)):0;
        settingsBody.innerHTML='<p class="player-settings-hint">Pause playback after a set time or when this episode ends.</p>'+
          '<div class="player-sleep-choices">'+[0,15,30,45,60,90].map(minutes=>'<button type="button" data-sleep-minutes="'+minutes+'" class="'+(remaining===minutes?"active":"")+'">'+(minutes?"+"+minutes:"Off")+'</button>').join("")+'</div>'+
          '<p class="player-settings-note">'+(playerSleepTimer.deadline?"Pauses in "+Math.max(0,Math.ceil((playerSleepTimer.deadline-Date.now())/60000))+" min":"Timer is off")+'</p>'+
          settingSwitch("sleepAtEpisodeEnd","End of episode",playerSleepTimer.endOfEpisode);
      } else if(page==="party") {
        settingsBody.innerHTML=party?
          '<p class="player-settings-hint">Share this code with friends. Playback is synchronized to the host.</p><div class="player-party-code"><span>Party code</span><strong>'+escapeHTML(party.code)+'</strong><button type="button" data-party-copy>Copy</button></div>'+
          '<p class="player-party-status" role="status">Connecting participants…</p><ul class="player-party-members"></ul><button class="player-setting-action" type="button" data-party-leave>Leave watch party</button>':
          '<p class="player-settings-hint">Everyone must open the same movie or episode before joining.</p>'+
          '<form class="player-party-form" data-party-form="create"><label>Your name<input name="name" maxlength="32" value="'+escapeHTML(preferenceValue("partyName","Guest"))+'" required/></label><button class="player-setting-action" type="submit">♟ Start a Watch Party</button></form>'+
          '<div class="player-party-separator">or join one</div>'+
          '<form class="player-party-form player-party-join" data-party-form="join"><input name="name" maxlength="32" value="'+escapeHTML(preferenceValue("partyName","Guest"))+'" aria-label="Your name" required/><input name="code" maxlength="6" placeholder="Enter party code" aria-label="Party code" required/><button class="player-setting-action" type="submit">Join</button></form>'+
          '<p class="player-party-status" role="status"></p>';
      } else if(page==="app") {
        settingsBody.innerHTML='<p class="player-settings-hint">These settings are saved on this device.</p>'+
          settingSwitch("autoplayNext","Autoplay next episode",preferences.autoplayNext!==false)+
          settingSwitch("keyboardShortcuts","Keyboard shortcuts",preferenceValue("keyboardShortcuts",true))+
          '<p class="player-settings-note">Space/K: play or pause · ←/→: skip 10 seconds · M: mute · F: fullscreen</p>'+
          '<button class="player-setting-link" type="button" data-open-page="home"><span>Player settings</span><span>Open ›</span></button>';
      }
    };
    renderSettingsPage();
    area._syncCaptionButton=()=>{
      const enabled=Boolean(preferences.captionsEnabled&&area._captionTrack);
      subtitlesButton.setAttribute("aria-pressed",String(enabled));
      subtitlesButton.classList.toggle("is-active",enabled);
      const toggle=settingsBody.querySelector('[data-pref="captionsEnabled"]');
      if(toggle)toggle.checked=Boolean(preferences.captionsEnabled);
      const empty=settingsBody.querySelector(".player-caption-empty");
      if(empty&&captionTrackSelect()?.options.length>1)empty.hidden=true;
    };
    area._syncCaptionButton();
    const nextEpisodeTarget=()=>{
      const seasons=typeof seasonList==="function"?seasonList(data,item).sort((a,b)=>a.number-b.number):[];
      const current=seasons.find(s=>s.number===Number(season));
      if(current && episode>=current.count) {
        const nextSeason=seasons.find(s=>s.number>current.number);
        if(nextSeason)return {season:nextSeason.number,episode:1};
      }
      return {season:Number(season)||1,episode:Number(episode)+1};
    };
    const renderEpisodesPanel=(source=episodeDataCache.get(item.id),seasonNumber=Number(season)||1)=>{
      if(!episodesPanel)return;
      const seasons=seasonList(source,item).sort((a,b)=>a.number-b.number);
      if(!seasons.length) {
        episodesPanel.innerHTML='<div class="player-episode-panel-header"><strong>Episodes</strong><button type="button" class="player-panel-close" aria-label="Close episodes">×</button></div><p class="player-panel-message">Episode information is unavailable.</p>';
        episodesPanel.querySelector(".player-panel-close").onclick=()=>{episodesPanel.hidden=true;episodesButton.setAttribute("aria-expanded","false");};
        return;
      }
      const chosen=seasons.find(s=>s.number===Number(seasonNumber)) || seasons[0];
      episodesPanel.innerHTML='<div class="player-episode-panel-header"><strong>Episodes</strong><label>Season <select class="player-season-picker" aria-label="Choose season">'+
        seasons.map(s=>'<option value="'+s.number+'" '+(s.number===chosen.number?'selected':'')+'>'+escapeHTML(seasonName(s.number))+'</option>').join("")+
        '</select></label><button type="button" class="player-panel-close" aria-label="Close episodes">×</button></div>'+
        '<div class="player-episode-list">'+Array.from({length:chosen.count},(_,i)=>{
          const info=episodeInfo(chosen,i+1),active=chosen.number===Number(season)&&info.number===Number(episode);
          const art=info.image || bannerFor(item,playerSubject);
          return '<button class="player-episode-card'+(active?' is-current':'')+'" type="button" data-player-season="'+chosen.number+'" data-player-episode="'+info.number+'" aria-label="Play '+escapeHTML(info.title)+'">'+
            '<span class="player-episode-art"><img loading="lazy" src="'+escapeHTML(art)+'" alt=""/><span>'+(active?'Now playing':'S'+chosen.number+' E'+info.number)+'</span></span>'+
            '<strong>'+escapeHTML(info.title)+'</strong>'+(info.description?'<small>'+escapeHTML(info.description)+'</small>':'')+'</button>';
        }).join("")+'</div>';
      episodesPanel.querySelector(".player-panel-close").onclick=()=>{episodesPanel.hidden=true;episodesButton.setAttribute("aria-expanded","false");showChrome();};
      episodesPanel.querySelector(".player-season-picker").onchange=event=>renderEpisodesPanel(source,Number(event.target.value));
      episodesPanel.querySelectorAll("[data-player-episode]").forEach(button=>button.onclick=()=>{
        episodesPanel.hidden=true;
        playItem(item,Number(button.dataset.playerSeason),Number(button.dataset.playerEpisode));
      });
    };
    const openEpisodes=async()=>{
      episodesPanel.hidden=false;
      episodesButton.setAttribute("aria-expanded","true");
      settingsPanel.hidden=true;
      settingsButton.setAttribute("aria-expanded","false");
      showChrome();
      let episodeData=episodeDataCache.get(item.id);
      if(!episodeData) {
        episodesPanel.innerHTML='<div class="player-episode-panel-header"><strong>Episodes</strong></div><p class="player-panel-message">Loading episodes…</p>';
        try {
          episodeData=await api(API_ROUTES.episodes(item.id));
          episodeDataCache.set(item.id,episodeData);
        } catch(error) {
          episodesPanel.innerHTML='<div class="player-episode-panel-header"><strong>Episodes</strong><button type="button" class="player-panel-close" aria-label="Close episodes">×</button></div><p class="player-panel-message">Episodes could not be loaded. Try again.</p><button type="button" class="player-episode-retry">Retry</button>';
          episodesPanel.querySelector(".player-panel-close").onclick=()=>{episodesPanel.hidden=true;episodesButton.setAttribute("aria-expanded","false");};
          episodesPanel.querySelector(".player-episode-retry").onclick=()=>openEpisodes();
          console.warn("[Framehouse] Player episode list unavailable:",error.message);
          return;
        }
      }
      if(area.isConnected&&!episodesPanel.hidden)renderEpisodesPanel(episodeData);
    };
    const syncNextEpisode=()=>{
      if(nextEpisode)nextEpisode.hidden=!(video.duration && video.duration-video.currentTime<=45);
    };
    const formatTime=value=>{if(!Number.isFinite(value)||value<0)return "0:00";const sec=Math.floor(value);return Math.floor(sec/3600)?Math.floor(sec/3600)+":"+String(Math.floor(sec%3600/60)).padStart(2,"0")+":"+String(sec%60).padStart(2,"0"):Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0");};
    const syncPlay=()=>{const playing=!video.paused;playToggle.textContent=playing?"❚❚":"▶";playToggle.setAttribute("aria-label",playing?"Pause":"Play");};
    const syncTime=()=>{const duration=video.duration||0,position=video.currentTime||0;currentTime.textContent=formatTime(position);durationTime.textContent=formatTime(duration);seek.value=String(duration?Math.round(position/duration*1000):0);seek.style.setProperty("--seek-progress",(duration?position/duration*100:0)+"%");const ranges=video.buffered;if(ranges.length&&duration){try{area.querySelector(".player-buffered").style.width=(ranges.end(ranges.length-1)/duration*100)+"%";}catch{}}};
    const hideSeekPreview=()=>{seekPreview.hidden=true;clearTimeout(previewSeekTimer);};
    const updateSeekPreview=event=>{
      if(!video.duration)return;
      const bounds=seek.getBoundingClientRect(),ratio=Math.max(0,Math.min(1,(event.clientX-bounds.left)/bounds.width));
      lastPreviewTime=ratio*video.duration;
      seekPreview.style.left=(ratio*100)+"%";
      seekPreview.querySelector("span").textContent=formatTime(lastPreviewTime);
      seekPreview.hidden=false;
      const source=streams[selected]?.streamUrl;
      if(source && previewVideo.dataset.source!==source) {
        previewVideo.dataset.source=source;previewVideo.src=source;previewVideo.load();
      }
      clearTimeout(previewSeekTimer);
      previewSeekTimer=setTimeout(()=>{
        if(previewVideo.readyState>=1 && Math.abs(previewVideo.currentTime-lastPreviewTime)>.5) {
          try{previewVideo.currentTime=lastPreviewTime;}catch{}
        }
      },100);
    };
    previewVideo.addEventListener("loadedmetadata",()=>{
      if(lastPreviewTime>=0)try{previewVideo.currentTime=lastPreviewTime;}catch{}
    });
    seek.addEventListener("pointermove",updateSeekPreview);
    seek.addEventListener("pointerleave",hideSeekPreview);
    seek.addEventListener("pointerdown",updateSeekPreview);
    const updatePlaybackVisuals=()=>{
      video.style.objectFit=preferenceValue("playerFit","contain");
      video.style.filter="brightness("+preferenceValue("playerBrightness",100)+"%) contrast("+preferenceValue("playerContrast",100)+"%)";
    };
    updatePlaybackVisuals();
    const updatePartyMembers=members=>{
      const list=settingsBody.querySelector(".player-party-members");
      if(list)list.innerHTML=members.map(member=>'<li>'+escapeHTML(member.name)+'</li>').join("");
      const partyStatus=settingsBody.querySelector(".player-party-status");
      if(partyStatus)partyStatus.textContent=members.length+" watching · "+(party?.host?"You are hosting":"Synced to host");
    };
    const partyRequest=async(path,method="GET",payload)=>{
      const response=await fetch(appServerURL(path),{method,headers:payload?{"Content-Type":"application/json"}:{},body:payload?JSON.stringify(payload):undefined});
      const result=await response.json().catch(()=>({}));
      if(!response.ok){const error=new Error(result.error || "Watch party request failed.");error.status=response.status;throw error;}
      return result;
    };
    const applyPartyState=state=>{
      if(!party || party.host || state.mediaKey!==mediaKey)return;
      const target=state.state.currentTime+(state.state.paused?0:Math.max(0,Date.now()-state.state.updatedAt)/1000);
      if(Number.isFinite(target)&&Math.abs(video.currentTime-target)>1.8)video.currentTime=target;
      if(state.state.paused&&!video.paused)video.pause();
      else if(!state.state.paused&&video.paused)requestPlay();
    };
    const pollParty=async()=>{
      if(!party)return;
      try {
        const snapshot=await partyRequest("/api/watch-party/"+party.code+"?participant="+encodeURIComponent(party.participantId));
        updatePartyMembers(snapshot.participants);
        applyPartyState(snapshot);
      } catch(error) {
        if(error.status===403||error.status===404) {
          party=null;clearInterval(partyPollTimer);partyPollTimer=0;
          if(settingsPanel.dataset.page==="party")renderSettingsPage("party");
          const message=settingsBody.querySelector(".player-party-status");
          if(message)message.textContent=error.message;
          return;
        }
        const partyStatus=settingsBody.querySelector(".player-party-status");
        if(partyStatus)partyStatus.textContent=error.message;
      }
    };
    const syncParty=(force=false)=>{
      if(!party?.host || (!force && Date.now()-lastPartySync<1200))return;
      lastPartySync=Date.now();
      partyRequest("/api/watch-party/"+party.code+"/sync?participant="+encodeURIComponent(party.participantId),"POST",{
        mediaKey,currentTime:Math.max(0,video.currentTime||0),paused:video.paused
      }).catch(error=>{
        const partyStatus=settingsBody.querySelector(".player-party-status");
        if(partyStatus)partyStatus.textContent=error.message;
      });
    };
    const enterParty=result=>{
      party={code:result.code,participantId:result.participantId,host:Boolean(result.host)};
      renderSettingsPage("party");
      clearInterval(partyPollTimer);
      partyPollTimer=setInterval(pollParty,1500);
      updatePartyMembers(result.participants||[]);
      applyPartyState(result);
      showChrome();
    };
    const leaveParty=async()=>{
      const current=party;
      if(!current)return;
      party=null;clearInterval(partyPollTimer);partyPollTimer=0;
      try{await partyRequest("/api/watch-party/"+current.code+"/leave?participant="+encodeURIComponent(current.participantId),"POST");}
      catch(error){console.warn("[Framehouse] Could not leave watch party:",error.message);}
      if(settingsPanel.dataset.page==="party")renderSettingsPage("party");
    };
    const updateSleepTimer=()=>{
      if(!playerSleepTimer.deadline)return;
      if(Date.now()>=playerSleepTimer.deadline) {
        playerSleepTimer.deadline=0;
        video.pause();
        status.textContent="Sleep timer ended. Playback paused.";
      }
      if(settingsPanel.dataset.page==="sleep") {
        const note=settingsBody.querySelector(".player-settings-note");
        if(note)note.textContent=playerSleepTimer.deadline?
          "Pauses in "+Math.max(0,Math.ceil((playerSleepTimer.deadline-Date.now())/60000))+" min":"Timer is off";
      }
    };
    let hideChromeTimer;
    let pauseInfoTimer;
    const showChrome=()=>{surface.classList.remove("controls-hidden");clearTimeout(hideChromeTimer);if(!video.paused&&(!settingsPanel.hidden||episodesPanel&&!episodesPanel.hidden))return;if(!video.paused)hideChromeTimer=setTimeout(()=>{if(settingsPanel.hidden&&(!episodesPanel||episodesPanel.hidden))surface.classList.add("controls-hidden");},3200);};
    const schedulePauseInfo=()=>{
      clearTimeout(pauseInfoTimer);
      surface.classList.remove("show-pause-info");
      if(video.paused)pauseInfoTimer=setTimeout(()=>{if(video.paused)surface.classList.add("show-pause-info");},2500);
    };
    let autoplayBlocked=false, autoplayMutedFallback=false;
    const requestPlay=()=>video.play().catch(error=>{
      if(error.name==="NotAllowedError"&&!video.muted) {
        autoplayBlocked=true;
        autoplayMutedFallback=true;
        video.muted=true;
        status.textContent="Starting playback…";
        video.play().catch(mutedError=>{
          if(autoplayMutedFallback){video.muted=false;autoplayMutedFallback=false;}
          if(mutedError.name==="NotAllowedError") {
            status.textContent="Ready. Press play to start.";
            showChrome();
          } else if(mutedError.name!=="AbortError"&&!video.error) {
            status.textContent="Playback could not start. Press play to try again.";
          }
        });
      } else if(error.name==="NotAllowedError") {
        autoplayBlocked=true;
        status.textContent="Ready. Press play to start.";
        showChrome();
      } else if(error.name!=="AbortError"&&!video.error) {
        status.textContent="Playback could not start. Press play to try again.";
      }
    });
    const togglePlayback=()=>video.paused?requestPlay():video.pause();
    const toggleFullscreen=()=>{if(document.fullscreenElement)document.exitFullscreen?.();else surface.requestFullscreen?.();};
    const keyHandler=event=>{if(preferences.keyboardShortcuts===false||!area.isConnected||!$("player-dialog")?.open)return;const tag=event.target?.tagName;if(["INPUT","SELECT","TEXTAREA"].includes(tag))return;let handled=true;switch(event.key.toLowerCase()){case " ":case "k":togglePlayback();break;case "arrowleft":video.currentTime=Math.max(0,(video.currentTime||0)-10);break;case "arrowright":video.currentTime=Math.min(video.duration||Infinity,(video.currentTime||0)+10);break;case "m":video.muted=!video.muted;break;case "f":toggleFullscreen();break;case "c":{const track=area._captionTrack;if(track){preferences.nativeCaptions=!preferences.nativeCaptions;track.mode=preferences.nativeCaptions?"showing":"hidden";persistPreferences();}else handled=false;break;}default:handled=false;}if(handled){event.preventDefault();showChrome();}};
    const pointerHandler=()=>showChrome();
    document.addEventListener("keydown",keyHandler);
    surface.addEventListener("mousemove",pointerHandler);surface.addEventListener("touchstart",pointerHandler,{passive:true});
    playToggle.onclick=togglePlayback;
    area.querySelector(".player-skip-back").onclick=()=>{video.currentTime=Math.max(0,(video.currentTime||0)-10);showChrome();};
    area.querySelector(".player-skip-forward").onclick=()=>{video.currentTime=Math.min(video.duration||Infinity,(video.currentTime||0)+10);showChrome();};
    seek.oninput=()=>{if(video.duration){video.currentTime=Number(seek.value)/1000*video.duration;syncTime();}};
    volume.oninput=()=>{video.volume=Number(volume.value);video.muted=video.volume===0;};
    mute.onclick=()=>{video.muted=!video.muted;};
    settingsPanel.addEventListener("click",async event=>{
      const button=event.target.closest("button");
      if(!button)return;
      if(button.dataset.openPage){renderSettingsPage(button.dataset.openPage);showChrome();return;}
      if(button.classList.contains("player-settings-back")){renderSettingsPage("home");return;}
      if(button.classList.contains("player-settings-close")){settingsPanel.hidden=true;settingsButton.setAttribute("aria-expanded","false");showChrome();return;}
      if(button.dataset.prefQuality==="auto") {
        preferences.quality="auto";persistPreferences();
        const preferred=streams.findIndex(s=>s.quality===720);
        shouldPlay=!video.paused;
        selectStream(preferred>=0?preferred:streams.length-1,true);
        renderSettingsPage("quality");return;
      }
      if(button.dataset.sleepMinutes!==undefined) {
        const minutes=Number(button.dataset.sleepMinutes);
        playerSleepTimer.deadline=minutes?Date.now()+minutes*60000:0;
        renderSettingsPage("sleep");return;
      }
      if(button.dataset.captionColor) {
        preferences.captionColor=button.dataset.captionColor;persistPreferences();renderSettingsPage("subtitles");return;
      }
      if(button.hasAttribute("data-party-copy")&&party) {
        try{await navigator.clipboard.writeText(party.code);const message=settingsBody.querySelector(".player-party-status");if(message)message.textContent="Party code copied.";}
        catch{const message=settingsBody.querySelector(".player-party-status");if(message)message.textContent="Copy unavailable. Share code "+party.code+" manually.";}
        return;
      }
      if(button.hasAttribute("data-party-leave")){await leaveParty();return;}
    });
    settingsPanel.addEventListener("input",event=>{
      const input=event.target;
      if(input.matches("[data-pref][type=range]")) {
        preferences[input.dataset.pref]=Number(input.value);
        const output=settingsBody.querySelector('[data-output="'+input.dataset.pref+'"]');
        if(output)output.textContent=input.dataset.pref==="captionDelay"?input.value+" s":input.dataset.pref==="captionPosition"?input.value+"%":input.value+"%";
        persistPreferences();
        if(input.dataset.pref==="playerBrightness"||input.dataset.pref==="playerContrast")updatePlaybackVisuals();
      }
      if(input.matches("[data-caption-color-picker]")) {
        preferences.captionColor=input.value;persistPreferences();
      }
    });
    settingsPanel.addEventListener("change",event=>{
      const input=event.target;
      if(input.matches("[data-pref]")) {
        const key=input.dataset.pref;
        preferences[key]=input.type==="checkbox"?input.checked:input.value;
        if(key==="playerSpeed")video.playbackRate=Number(input.value);
        if(key==="autoplayNext")preferences.autoplayNext=input.checked;
        if(key==="sleepAtEpisodeEnd")playerSleepTimer.endOfEpisode=input.checked;
        if(key==="nativeCaptions"&&area._captionTrack)area._captionTrack.mode=input.checked?"showing":"hidden";
        if(key==="captionsEnabled") {
          const select=captionTrackSelect();
          if(input.checked&&select&&!select.value&&select.options.length>1) {
            select.value=select.options[1].value;select.dispatchEvent(new Event("change",{bubbles:true}));
          } else if(area._captionTrack)area._captionTrack.mode=input.checked&&preferences.nativeCaptions?"showing":"hidden";
          area._renderCaptions?.();
          area._syncCaptionButton();
        }
        persistPreferences();
        return;
      }
      if(input.matches(".quality-picker")) {
        const index=Number(input.value);
        shouldPlay=!video.paused;preferences.quality=streams[index]?.quality || "auto";persistPreferences();selectStream(index,true);
      } else if(input.matches(".server-picker")) {
        const server=sourceLabels[Number(input.value)];
        const matching=streams.map((stream,index)=>({stream,index})).filter(entry=>entry.stream.serverLabel===server);
        const best=matching.find(entry=>entry.stream.quality===streams[selected]?.quality)||matching[0];
        if(best){shouldPlay=!video.paused;selectStream(best.index,true);}
      } else if(input.matches(".audio-picker")) {
        const tracks=audioTrackList();
        if(tracks)Array.from(tracks).forEach((track,index)=>{track.enabled=index===Number(input.value);});
      } else if(input.matches(".player-speed")) {
        preferences.playerSpeed=Number(input.value);video.playbackRate=Number(input.value);persistPreferences();
      } else if(input.matches(".player-fit")) {
        preferences.playerFit=input.value;persistPreferences();updatePlaybackVisuals();
      } else if(input.matches(".caption-font")) {
        preferences.captionFont=input.value;persistPreferences();
      } else if(input.matches(".player-settings-volume")) {
        video.volume=Number(input.value);video.muted=video.volume===0;volume.value=input.value;
      }
    });
    settingsPanel.addEventListener("submit",async event=>{
      const form=event.target.closest("[data-party-form]");
      if(!form)return;
      event.preventDefault();
      const values=new FormData(form),name=String(values.get("name")||"").trim();
      preferences.partyName=name;persistPreferences();
      const feedback=settingsBody.querySelector(".player-party-status");
      if(feedback)feedback.textContent="Connecting to watch party…";
      try {
        const isCreate=form.dataset.partyForm==="create";
        const code=String(values.get("code")||"").trim().toUpperCase();
        const endpoint=isCreate?"/api/watch-party":"/api/watch-party/"+encodeURIComponent(code)+"/join";
        const result=await partyRequest(endpoint,"POST",{name,mediaKey,currentTime:video.currentTime||0,paused:video.paused});
        enterParty(result);
      } catch(error) {
        if(feedback)feedback.textContent=error.message;
      }
    });
    settingsButton.onclick=()=>{
      settingsPanel.hidden=!settingsPanel.hidden;
      settingsButton.setAttribute("aria-expanded",String(!settingsPanel.hidden));
      if(!settingsPanel.hidden)renderSettingsPage("home");
      if(episodesPanel){episodesPanel.hidden=true;episodesButton.setAttribute("aria-expanded","false");}
      showChrome();
    };
    if(episodesButton)episodesButton.onclick=()=>{
      if(!episodesPanel.hidden){episodesPanel.hidden=true;episodesButton.setAttribute("aria-expanded","false");showChrome();return;}
      openEpisodes();
    };
    subtitlesButton.onclick=()=>{
      const captionSelect=captionTrackSelect();
      if(captionSelect?.value) {
        preferences.captionsEnabled=!preferences.captionsEnabled;
        if(area._captionTrack)area._captionTrack.mode=preferences.captionsEnabled&&preferences.nativeCaptions?"showing":"hidden";
        persistPreferences();area._renderCaptions?.();area._syncCaptionButton();
        status.textContent=preferences.captionsEnabled?"Subtitles on.":"Subtitles off.";
        return;
      }
      if(captionSelect&&captionSelect.options.length>1) {
        captionSelect.value=captionSelect.options[1].value;captionSelect.dispatchEvent(new Event("change",{bubbles:true}));
        status.textContent="Subtitles on.";
        return;
      }
      if(episodesPanel){episodesPanel.hidden=true;episodesButton.setAttribute("aria-expanded","false");}
      settingsPanel.hidden=false;settingsButton.setAttribute("aria-expanded","true");renderSettingsPage("subtitles");showChrome();
      status.textContent="No subtitle tracks are available for this title.";
    };
    fullscreen.onclick=toggleFullscreen;
    const fullscreenHandler=()=>fullscreen.setAttribute("aria-label",document.fullscreenElement?"Exit fullscreen":"Enter fullscreen");
    document.addEventListener("fullscreenchange",fullscreenHandler);
    if(nextEpisode)nextEpisode.onclick=()=>{const next=nextEpisodeTarget();playItem(item,next.season,next.episode);};
    video.addEventListener("click",togglePlayback);
    video.addEventListener("play",()=>{clearTimeout(pauseInfoTimer);surface.classList.remove("show-pause-info");syncPlay();showChrome();syncParty(true);});
    video.addEventListener("pause",()=>{syncPlay();schedulePauseInfo();showChrome();syncParty(true);});
    video.addEventListener("timeupdate",()=>{syncTime();syncNextEpisode();syncParty();});
    video.addEventListener("durationchange",()=>{syncTime();syncNextEpisode();});video.addEventListener("progress",syncTime);
    video.addEventListener("volumechange",()=>{volume.value=String(video.muted?0:video.volume);mute.textContent=video.muted||video.volume===0?"🔇":"🔊";mute.setAttribute("aria-label",video.muted?"Unmute":"Mute");});
    video.addEventListener("loadedmetadata",syncTime);
    sleepInterval=setInterval(updateSleepTimer,1000);
    let candidates = [], attempt = 0, timer, position = 0, shouldPlay = true;
    const clearWait = () => clearTimeout(timer);
    const fail = () => {
      clearWait();
      surface.classList.remove("is-loading");
      loading.hidden = true;
      const code=video.error?.code;
      const mediaReason={1:"playback was interrupted",2:"the stream request failed",3:"the video could not be decoded",4:"the stream format is unsupported"}[code] || "the stream could not be opened";
      surface.classList.add("has-stream-error");
      unavailable.hidden = false;
      unavailable.querySelector("span").textContent=code?"Browser media error "+code+": "+mediaReason+".":"Check the Media request status in DevTools.";
      video.classList.add("failed-stream");
      status.textContent = code?"Playback failed: "+mediaReason+".":"The video service could not deliver this stream.";
      retry.hidden = false;
    };
    const start = () => {
      if (!area.isConnected) return;
      retry.disabled=false;retry.textContent="Retry playback";
      if (attempt >= candidates.length) { fail(); return; }
      unavailable.hidden = true;
      surface.classList.remove("has-stream-error");
      surface.classList.add("is-loading");
      loading.hidden = false;
      loading.querySelector("strong").textContent=attempt?"Trying another stream…":"Starting playback…";
      video.classList.remove("failed-stream");
      status.textContent = attempt ? "Trying another available stream…" : "Connecting to the video…";
      retry.hidden = true;
      if(nextEpisode)nextEpisode.hidden=true;
      clearWait();
      const candidate=candidates[attempt++];
      selected=candidate.index;
      const quality= settingsBody.querySelector(".quality-picker");
      if(quality)quality.value=String(selected);
      video.src = candidate.streamUrl;
      video.load();
      timer = setTimeout(()=>{
        if (video.readyState < 2) start();
      }, 25000);
      if (shouldPlay) requestPlay();
    };
    const selectStream = (index, preserve=false) => {
      if (!streams[index]) return;
      if (preserve && Number.isFinite(video.currentTime)) position = video.currentTime;
      selected = index;
      const quality=settingsBody.querySelector(".quality-picker");
      if(quality)quality.value=String(index);
      candidates = [index,...streams.map((_,i)=>i).filter(i=>i!==index)]
        .map(i=>({index:i,streamUrl:streams[i].streamUrl}));
      attempt = 0;
      start();
      if(settingsPanel.dataset.page==="home"||settingsPanel.dataset.page==="quality"||settingsPanel.dataset.page==="server")renderSettingsPage(settingsPanel.dataset.page);
    };
    video.addEventListener("loadedmetadata", ()=>{
      if (position > 0 && Number.isFinite(video.duration) && position < video.duration) video.currentTime = position;
    });
    video.addEventListener("loadeddata", ()=>{clearWait();surface.classList.remove("is-loading");loading.hidden=true;status.textContent=autoplayBlocked&&!autoplayMutedFallback?"Ready. Press play to start.":autoplayMutedFallback?"Starting playback…":"Video ready.";});
    video.addEventListener("waiting", ()=>{
      if(!video.paused) {
        surface.classList.add("is-loading");loading.hidden=false;loading.querySelector("strong").textContent="Buffering…";
        clearWait();
        timer=setTimeout(()=>{if(video.readyState<3)start();},20000);
      }
    });
    video.addEventListener("playing", ()=>{clearWait();autoplayBlocked=false;if(autoplayMutedFallback){autoplayMutedFallback=false;video.muted=false;}surface.classList.remove("is-loading");loading.hidden=true;status.textContent = "Playing";retry.hidden = true;});
    let disposed = false;
    video.addEventListener("error", ()=>{
      if (disposed || !area.isConnected) return;
      clearWait();
      if(attempt<candidates.length)start();
      else fail();
    });
    video.addEventListener("ended", ()=>{
      clearWait();status.textContent = "Finished";
      if(nextEpisode)nextEpisode.hidden=false;
      const stopAtEnd=playerSleepTimer.endOfEpisode;
      if(stopAtEnd){playerSleepTimer.endOfEpisode=false;video.pause();status.textContent="Episode ended. Playback stopped by Sleep Timer.";if(settingsPanel.dataset.page==="sleep"&&!settingsPanel.hidden)renderSettingsPage("sleep");}
      if (episode && item.type==="series") {
        setEpisodeWatched(item.id,season,episode,true);
        renderEpisodeGrid(item);updateSeasonWatchButton(item);
        if(!stopAtEnd&&preferences.autoplayNext!==false) setTimeout(()=>{if(!disposed&&$("player-dialog")?.open){const next=nextEpisodeTarget();playItem(item,next.season,next.episode);}},900);
      }
    });
    if (typeof trackPlayback === "function") trackPlayback(video,item,season,episode);
    if (typeof attachCaptions === "function") {
      const captions=playbackCaptions(data);
      if(captions.length) attachCaptions(video,area,captions);
      else api(API_ROUTES.captions(subjectId,season,episode),12000).then(result=>{
        if(video.isConnected && area.isConnected) attachCaptions(video,area,playbackCaptions(result));
      }).catch(error=>console.warn("[Framehouse] Subtitle list unavailable:",error.message));
    }
    retry.onclick = ()=>{
      if (retry.disabled) return;
      shouldPlay=true;selectStream(selected,true);
    };
    area._disposePlayer = ()=>{
      disposed = true;
      document.removeEventListener("keydown",keyHandler);surface.removeEventListener("mousemove",pointerHandler);surface.removeEventListener("touchstart",pointerHandler);
      document.removeEventListener("fullscreenchange",fullscreenHandler);
      clearTimeout(hideChromeTimer);
      clearTimeout(pauseInfoTimer);
      clearTimeout(previewSeekTimer);
      clearInterval(sleepInterval);
      clearInterval(partyPollTimer);
      if(party) {
        const currentParty=party;party=null;
        partyRequest("/api/watch-party/"+currentParty.code+"/leave?participant="+encodeURIComponent(currentParty.participantId),"POST")
          .catch(error=>console.warn("[Framehouse] Could not leave watch party:",error.message));
      }
      clearWait();video.pause();
      if (video.dataset.blob) URL.revokeObjectURL(video.dataset.blob);
      video.removeAttribute("src");video.load();previewVideo.removeAttribute("src");previewVideo.load();delete area._disposePlayer;
    };
    syncPlay();
    selectStream(selected);
  } catch(error) {
    if (!area.isConnected || area.dataset.playRequest!==String(request)) return;
    const detail=String(error?.message || "").replace(/\s+/g," ").slice(0,180);
    const reason=error?.name==="AbortError" ? "The movie service took too long to return playback links." :
      error?.message==="No playable sources" ? "The movie service returned no playable stream links for this title." :
      /^API returned \d+/.test(error?.message||"") ? "The movie service rejected the playback request ("+escapeHTML(error.message)+")." :
      "The movie service could not provide playback links"+(detail?": "+escapeHTML(detail):". Check the connection and try again.");
    console.warn("[Framehouse] Playback links unavailable:",error?.message || "Unknown error");
    area.innerHTML = '<div class="notice" role="status">'+reason+' '+
      '<button class="play-retry" type="button">Try again</button></div>';
    area.querySelector("button").onclick = ()=>playItem(item,season,episode,target);
  }
};

let seriesBrowser = null;
const seriesMetadata = new Map();
const seriesRequests = new Map();
function plainSummary(value) {
  if (!value) return "";
  return new DOMParser().parseFromString(String(value),"text/html").body.textContent.trim();
}
async function tvmazeJSON(path) {
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),12000);
  try {
    const response = await fetch("https://api.tvmaze.com"+path,{signal:controller.signal});
    if (!response.ok) throw new Error("Episode details unavailable");
    return await response.json();
  } finally {clearTimeout(timeout);}
}
function loadSeriesMetadata(item) {
  if (seriesRequests.has(item.id)) return seriesRequests.get(item.id);
  const request = (async()=>{
    const title = item.title.replace(/\s*\[[^\]]*\]\s*$/,"").trim();
    const results = await tvmazeJSON("/search/shows?q="+encodeURIComponent(title));
    const shows = results.map(r=>r.show).filter(Boolean);
    const key = searchKey(title);
    let matches = shows.filter(s=>searchKey(s.name)===key);
    if (!matches.length && key.length>=6 && item.year) {
      matches = shows.filter(s=>searchKey(s.name).endsWith(key) && s.premiered &&
        Math.abs(Number(s.premiered.slice(0,4))-Number(item.year))<=2);
      if (matches.length!==1) return;
    }
    if (!matches.length) return;
    const year = Number(item.year);
    const distance = s=>year && s.premiered ? Math.abs(Number(s.premiered.slice(0,4))-year) : 99;
    matches.sort((a,b)=>distance(a)-distance(b));
    if (year && matches.length>1 && distance(matches[0])>2) return;
    if (year && distance(matches[0])>10) return;
    const show = matches[0];
    const [episodes,seasons] = await Promise.all([
      tvmazeJSON("/shows/"+show.id+"/episodes"),tvmazeJSON("/shows/"+show.id+"/seasons")
    ]);
    const metadata = {show, episodes, seasons};
    seriesMetadata.set(item.id,metadata);
    return metadata;
  })().catch(()=>null);
  seriesRequests.set(item.id,request);
  request.then(result=>{if (!result) seriesRequests.delete(item.id);});
  return request;
}
const watchedKey = "framehouse-watched-episodes";
let watchedEpisodes = {};
try { watchedEpisodes = JSON.parse(localStorage.getItem(watchedKey) || "{}"); } catch {}
function episodeKey(id,season,episode) { return id + ":" + season + ":" + episode; }
function setEpisodeWatched(id,season,episode,watched) {
  const key = episodeKey(id,season,episode);
  if (watched) watchedEpisodes[key] = true; else delete watchedEpisodes[key];
  try { localStorage.setItem(watchedKey,JSON.stringify(watchedEpisodes)); } catch {}
}
function isEpisodeWatched(id,season,episode) {
  return Boolean(watchedEpisodes[episodeKey(id,season,episode)]);
}
function seasonList(data,item) {
  const source = data?.seasons || data?.resource?.seasons || episodeDataCache.get(item?.id)?.seasons;
  if (!Array.isArray(source)) return [];
  const extra = item && seriesMetadata.get(item.id);
  return source.map((s,i)=>{
    const number = Number(s.se ?? s.season ?? s.number ?? i+1);
    const tvSeason = extra?.seasons.find(v=>v.number===number);
    const tvEpisodes = extra?.episodes.filter(e=>e.season===number && Number.isInteger(e.number)).map(e=>({
      number:e.number, name:e.name, airDate:e.airdate, duration:(e.runtime || 0)*60,
      rating:e.rating?.average, image:e.image?.original || e.image?.medium, description:plainSummary(e.summary)
    })) || [];
    const episodes = Array.isArray(s.episodes) && s.episodes.length ? s.episodes : tvEpisodes;
    const count = Math.min(500,Math.max(0,Number(s.maxEp || s.episodeCount || s.episode_count ||
      s.totalEpisode || episodes.length || Math.max(0,...(s.resolutions || []).map(r=>Number(r.epNum)||0))) || 0));
    return {number, count, episodes, description:plainSummary(s.description || s.overview || tvSeason?.summary || ""),
      image:safeURL(s.image?.url || s.cover?.url || s.image || tvSeason?.image?.medium)};
  }).filter(s=>Number.isFinite(s.number) && s.number>=0 && s.count>0);
}
function episodeInfo(season,number) {
  const item = season.episodes.find((e,i)=>Number(e.episodeNumber ?? e.episode ?? e.number ?? e.ep ?? i+1)===number) || {};
  const image = safeURL(item.still?.url || item.thumbnail?.url || item.image?.url || item.still || item.thumbnail || item.image);
  const date = item.airDate || item.air_date || item.airdate || item.releaseDate || "";
  let formattedDate = "";
  if (date) {
    const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(date) ? date+"T12:00:00" : date);
    formattedDate = Number.isNaN(parsed.valueOf()) ? String(date) : parsed.toLocaleDateString(undefined,{month:"long",day:"numeric",year:"numeric"});
  }
  return {number, title:item.title || item.name || "Episode "+number, image, date:formattedDate,
    runtime:Number(item.duration || item.runtime || 0), rating:item.rating?.value || item.imdbRatingValue || item.rating || "",
    description:item.description || item.overview || item.summary || ""};
}
function seasonName(n) { return n === 0 ? "Specials" : "Season " + n; }
function renderEpisodeGrid(item) {
  const grid = $("episode-grid");
  if (!grid || !seriesBrowser || seriesBrowser.id !== item.id) return;
  const season = seriesBrowser.seasons.find(s=>s.number===seriesBrowser.season);
  if (!season) return;
  let episodes = Array.from({length:season.count},(_,i)=>episodeInfo(season,i+1));
  const query = seriesBrowser.query.toLowerCase().trim();
  if (query) episodes = episodes.filter(e=>[e.title,e.description,"S"+season.number+"E"+e.number].join(" ").toLowerCase().includes(query));
  if (seriesBrowser.newest) episodes.reverse();
  grid.innerHTML = episodes.length ? episodes.map(e=>{
    const watched = isEpisodeWatched(item.id,season.number,e.number);
    const art = e.image || bannerFor(item,detailsCache.get(item.id)?.subject || {});
    const meta = [e.date,e.runtime ? detailRuntime(e.runtime) : ""].filter(Boolean).join(" · ");
    return '<article class="episode-card"><div class="episode-picture">'+
      '<button class="episode-play" data-play-episode="'+e.number+'" aria-label="Play '+escapeHTML(e.title)+'">'+
      '<img loading="lazy" src="'+escapeHTML(art)+'" alt=""/><span class="episode-play-icon">'+icons.play+'</span>'+
      (!e.image ? '<span class="episode-badge">E'+e.number+'</span>' : '')+'</button>'+
      (e.rating ? '<span class="episode-rating">★ '+escapeHTML(e.rating)+'</span>' : '')+
      '<button class="episode-watch" data-watch-episode="'+e.number+'" aria-label="'+(watched?'Mark unwatched':'Mark watched')+
      '" title="'+(watched?'Mark unwatched':'Mark watched')+'" aria-pressed="'+watched+'">'+(watched?icons.check:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>')+'</button></div>'+
      '<small class="episode-code">S'+season.number+'E'+e.number+'</small><strong>'+escapeHTML(e.title)+'</strong>'+
      (meta?'<small>'+escapeHTML(meta)+'</small>':'')+
      (e.description?'<p>'+escapeHTML(e.description)+'</p>':'')+'</article>';
  }).join("") : '<p class="notice">No episodes match your search.</p>';
  grid.querySelectorAll("[data-play-episode]").forEach(button=>button.onclick=()=>{
    playItem(item,season.number,Number(button.dataset.playEpisode));
    scrollToPlayer();
  });
  grid.querySelectorAll("[data-watch-episode]").forEach(button=>button.onclick=()=>{
    const n = Number(button.dataset.watchEpisode);
    setEpisodeWatched(item.id,season.number,n,!isEpisodeWatched(item.id,season.number,n));
    renderEpisodeGrid(item);updateSeasonWatchButton(item);
  });
}
function updateSeasonWatchButton(item) {
  const button = $("watch-season");
  const season = seriesBrowser?.seasons.find(s=>s.number===seriesBrowser.season);
  if (!button || !season) return;
  const all = Array.from({length:season.count},(_,i)=>isEpisodeWatched(item.id,season.number,i+1)).every(Boolean);
  button.textContent = all ? "Mark unwatched" : "Mark watched";
  button.onclick=()=>{
    for(let n=1;n<=season.count;n++) setEpisodeWatched(item.id,season.number,n,!all);
    renderEpisodeGrid(item);updateSeasonWatchButton(item);
  };
}
function renderRecaps(item) {
  const target = $("season-recaps");
  if (!target || !seriesBrowser || seriesBrowser.id!==item.id) return;
  const selected = seriesBrowser.recapSeason ?? seriesBrowser.season;
  const season = seriesBrowser.seasons.find(s=>s.number===selected);
  const label = selected==="all" ? "the whole show" : seasonName(season?.number ?? seriesBrowser.season);
  const query = encodeURIComponent(item.title+" "+(selected==="all"?"":label+" ")+"recap");
  const episodes = (season?.episodes || []).map((e,i)=>episodeInfo(season,Number(e.episodeNumber ?? e.episode ?? e.number ?? e.ep ?? i+1)));
  const summaries = episodes.filter(e=>e.description).slice(0,3);
  const summary = selected==="all" ? (detailsCache.get(item.id)?.subject?.description || item.description) :
    (season?.description || (summaries.length ? summaries.map(e=>e.title+": "+e.description).join(" ") : ""));
  target.innerHTML = '<section class="discovery-section recap-section"><div class="discovery-heading">'+
    '<div><span class="section-eyebrow">Behind the story</span><details class="season-menu recap-menu">'+
    '<summary><h2>Recaps for '+escapeHTML(label)+'</h2><span>⌄</span></summary><div class="season-options">'+
    '<button data-recap-season="all" aria-pressed="'+(selected==="all")+'"><span class="season-number">✦</span><span><strong>Whole show</strong><small>'+
    seriesBrowser.seasons.length+' seasons</small></span></button>'+
    seriesBrowser.seasons.map(s=>'<button data-recap-season="'+s.number+'" aria-pressed="'+(selected===s.number)+'">'+
      (s.image?'<img alt="" src="'+escapeHTML(s.image)+'"/>':'<span class="season-number">'+s.number+'</span>')+
      '<span><strong>'+escapeHTML(seasonName(s.number))+'</strong><small>'+s.count+' episodes</small></span></button>').join("")+
    '</div></details></div></div>'+
    '<div class="recap-card"><div class="recap-art" style="background-image:linear-gradient(0deg,#17141be0,#17141b20),url(&quot;'+
    escapeHTML(bannerFor(item,detailsCache.get(item.id)?.subject || {}).replace(/"/g,"%22"))+'&quot;)">'+
    '<span>'+escapeHTML(selected==="all"?"Whole show":seasonName(season?.number ?? seriesBrowser.season))+'</span></div>'+
    '<div class="recap-copy"><strong>'+(selected==="all"?"Series overview":"Season recap")+'</strong>'+
    '<p>'+escapeHTML(summary || "Find video recaps for this season on YouTube. Recap videos are supplied by YouTube.")+'</p>'+ 
    (summary ? '<small>'+(!season?.description && selected!=="all"?'Summary assembled from episode descriptions. ':'')+
      'May contain spoilers.</small>' : '')+
    '<a class="recap-link" href="https://www.youtube.com/results?search_query='+query+
    '" target="_blank" rel="noopener noreferrer">Find video recaps ↗</a></div></div></section>';
  target.querySelectorAll("[data-recap-season]").forEach(button=>button.onclick=()=>{
    seriesBrowser.recapSeason=button.dataset.recapSeason==="all"?"all":Number(button.dataset.recapSeason);
    renderRecaps(item);
  });
}
function renderSeriesPanel(item,data,failed=false) {
  const target = $("series-episodes");
  if (!target) return;
  if (item.type!=="series" || item.preview) {target.replaceChildren();return;}
  const seasons = seasonList(data,item);
  if (!seasons.length) {
    target.innerHTML = '<section class="discovery-section"><h2>Episodes</h2><p class="notice">'+
      (failed || data ? "Season information is unavailable right now." : "Loading seasons…")+'</p></section>';
    return;
  }
  if (!seriesBrowser || seriesBrowser.id!==item.id) seriesBrowser = {
    id:item.id, season:seasons[0].number, seasons, query:"", newest:false
  };
  else seriesBrowser.seasons=seasons;
  const current = seasons.find(s=>s.number===seriesBrowser.season) || seasons[0];
  seriesBrowser.season=current.number;
  target.innerHTML = '<section class="discovery-section"><div class="episode-toolbar">'+
    '<details class="season-menu"><summary>'+escapeHTML(seasonName(current.number))+' <span>⌄</span></summary>'+
    '<div class="season-options">'+seasons.map(s=>'<button data-season="'+s.number+'" aria-pressed="'+(s.number===current.number)+'">'+
      (s.image ? '<img alt="" src="'+escapeHTML(s.image)+'"/>' : '<span class="season-number">'+s.number+'</span>')+
      '<span><strong>'+escapeHTML(seasonName(s.number))+'</strong><small>'+s.count+' episodes</small></span>'+
      (s.number===current.number?icons.check:'')+'</button>').join("")+'</div></details>'+
    '<div class="episode-filters"><label class="episode-search">'+uiIcon("search")+
      '<input id="episode-search" type="search" placeholder="Search episodes" aria-label="Search episodes" value="'+escapeHTML(seriesBrowser.query)+'"/></label>'+
    '<button id="episode-sort" type="button">'+(seriesBrowser.newest?"Newest":"Oldest")+' ↕</button>'+
    '<button id="watch-season" type="button">Mark watched</button></div></div>'+
    '<div id="episode-grid" class="episode-grid"></div>'+
    (seriesMetadata.has(item.id) ? '<p class="metadata-credit">Episode information from <a href="'+
      escapeHTML(seriesMetadata.get(item.id).show.url)+'" target="_blank" rel="noopener noreferrer">TVmaze</a>'+
      ' · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA</a></p>' :
      '<p class="metadata-credit" id="episode-metadata-status" role="status">Loading episode details…</p>')+
    '</section>';
  target.querySelectorAll("[data-season]").forEach(button=>button.onclick=()=>{
    seriesBrowser.season=Number(button.dataset.season);seriesBrowser.recapSeason=seriesBrowser.season;seriesBrowser.query="";
    renderSeriesPanel(item,data);renderRecaps(item);
  });
  $("episode-search").oninput=e=>{seriesBrowser.query=e.target.value;renderEpisodeGrid(item);};
  $("episode-sort").onclick=()=>{
    seriesBrowser.newest=!seriesBrowser.newest;
    $("episode-sort").textContent=(seriesBrowser.newest?"Newest":"Oldest")+" ↕";renderEpisodeGrid(item);
  };
  renderEpisodeGrid(item);updateSeasonWatchButton(item);renderRecaps(item);
}
choosePlayback = async function(item) {
  if (item.type!=="series") return playItem(item);
  const area=playerModalArea();
  if (!area) return;
  const request=(Number(area.dataset.playRequest)||0)+1;
  area.dataset.playRequest=String(request);
  area.innerHTML='<p class="notice" role="status">Finding the next episode…</p>';
  try {
    const data = episodeDataCache.get(item.id) || await api(API_ROUTES.episodes(item.id));
    episodeDataCache.set(item.id,data);
    if (!area.isConnected || area.dataset.playRequest!==String(request)) return;
    const seasons = seasonList(data,item);
    const season = seasons.find(s=>s.number===seriesBrowser?.season && seriesBrowser?.id===item.id) || seasons[0] || {number:1,count:1};
    let episode=1;
    while(episode<season.count && isEpisodeWatched(item.id,season.number,episode)) episode++;
    return playItem(item,season.number,episode);
  } catch {
    if (area.isConnected && area.dataset.playRequest===String(request))
      area.innerHTML='<p class="notice" role="status">Episode information is unavailable right now.</p>';
  }
};
const previousStopPageMedia=stopPageMedia;
stopPageMedia=function(){
  $("player-dialog")?.close();
  return previousStopPageMedia();
};

function discussionEndpoint(item) { return appServerURL("/api/comments?titleId="+encodeURIComponent(item.id)); }
function renderDiscussion(item) {
  const target = $("title-discussion");
  if (!target || target.dataset.titleId===item.id) return;
  target.dataset.titleId=item.id;
  target.innerHTML = '<section class="discovery-section discussion"><div class="discovery-heading">'+
    '<div><span class="section-eyebrow">Community</span><h2>Comments <span id="comment-count"></span></h2></div></div>'+
    '<div class="generated-prompt"><span class="prompt-icon">✦</span><div><strong>Generated discussion prompt</strong>'+
    '<small>Created from the title details · not a viewer post</small><p>'+escapeHTML(generatedDiscussionComment(item))+
    '</p></div></div>'+
    '<form class="comment-form"><label>Display name <input name="name" maxlength="32" required placeholder="Your name"/></label>'+
    '<label>Your comment <textarea name="body" maxlength="1000" required placeholder="Join the discussion…"></textarea></label>'+
    '<div class="comment-actions"><span class="comment-reply-label" hidden></span><button type="button" class="cancel-reply" hidden>Cancel reply</button>'+
    '<button class="comment-submit" type="submit">Post comment</button></div><p class="comment-status" role="status"></p></form>'+
    '<div class="comment-list"><p class="notice">Loading discussion…</p></div></section>';
  const form=target.querySelector("form"), list=target.querySelector(".comment-list");
  const status=target.querySelector(".comment-status"), replyLabel=target.querySelector(".comment-reply-label");
  const cancel=target.querySelector(".cancel-reply"), submit=target.querySelector(".comment-submit");
  let parentId="", lastData="";
  try {form.elements.name.value=localStorage.getItem("framehouse-display-name") || "";} catch {}
  const clearReply=()=>{parentId="";replyLabel.hidden=true;cancel.hidden=true;submit.textContent="Post comment";};
  cancel.onclick=clearReply;
  const draw = comments => {
    $("comment-count").textContent=comments.length ? "("+comments.length+")" : "";
    if (!comments.length) {list.innerHTML='<p class="notice">No comments yet. Start the conversation.</p>';return;}
    const renderComment=c=>'<article class="comment"><span class="comment-avatar">'+escapeHTML(c.name.charAt(0).toUpperCase())+
      '</span><div class="comment-content"><strong>'+escapeHTML(c.name)+'</strong> <small>'+escapeHTML(new Date(c.createdAt).toLocaleDateString())+
      '</small><p>'+escapeHTML(c.body)+'</p></div></article>';
    const roots=comments.filter(c=>!c.parentId);
    list.innerHTML=roots.map(c=>'<div class="comment-thread">'+
      renderComment(c).replace('</div></article>','<button class="reply-button" data-reply="'+escapeHTML(c.id)+'">Reply</button></div></article>')+
      '<div class="comment-replies">'+comments.filter(r=>r.parentId===c.id).map(renderComment).join("")+'</div></div>').join("");
    list.querySelectorAll("[data-reply]").forEach(button=>button.onclick=()=>{
      const c=comments.find(x=>x.id===button.dataset.reply);
      if (!c) return;
      parentId=c.id;replyLabel.textContent="Replying to "+c.name;replyLabel.hidden=false;cancel.hidden=false;
      submit.textContent="Post reply";form.elements.body.focus();
    });
  };
  const refresh=async()=>{
    try {
      const response=await fetch(discussionEndpoint(item));
      if (!response.ok) throw new Error();
      const result=await response.json();
      if (!target.isConnected || target.dataset.titleId!==item.id) return;
      const encoded=JSON.stringify(result.comments || []);
      if (encoded!==lastData) {lastData=encoded;draw(result.comments || []);}
    } catch {
      if (target.isConnected && !lastData) list.innerHTML='<p class="notice">Discussion is unavailable. Please try again later.</p>';
    }
  };
  form.onsubmit=async event=>{
    event.preventDefault();submit.disabled=true;status.textContent="Posting…";
    try {
      const response=await fetch(discussionEndpoint(item),{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({name:form.elements.name.value,body:form.elements.body.value,parentId})});
      const result=await response.json();
      if (!response.ok) throw new Error(result.error || "Could not post your comment.");
      try {localStorage.setItem("framehouse-display-name",form.elements.name.value.trim());} catch {}
      form.elements.body.value="";clearReply();status.textContent="Posted.";await refresh();
    } catch(error) {status.textContent=error.message || "Could not post your comment.";}
    finally {submit.disabled=false;}
  };
  refresh();
  const polling=setInterval(()=>{
    if (!target.isConnected || target.dataset.titleId!==item.id) {clearInterval(polling);return;}
    if (!document.hidden) refresh();
  },20000);
}
function generatedDiscussionComment(item) {
  const description=String(detailsCache.get(item.id)?.subject?.description || item.description || "").replace(/\s+/g," ").trim();
  const first=description ? description.split(/(?<=[.!?])\s+/)[0] : "";
  const short=first.length>175?first.slice(0,172).replace(/\s+\S*$/,"")+"…":first;
  const genres=String(item.genre||"").split(/[·,]/).map(g=>g.trim()).filter(Boolean).slice(0,2).join(" and ");
  if(short) return short+" What part of "+item.title+" would you most like to discuss?";
  if(genres) return "The "+genres.toLowerCase()+" setup makes "+item.title+" an interesting pick. Which moment or character stood out to you?";
  return "What part of "+item.title+" would you most like to discuss with other viewers?";
}
function renderDiscoverySections(item,data,failed=false) {
  const page = $("detail-hero")?.closest(".detail-page");
  if (page) {
    const art = bannerFor(item,data?.subject || {});
    page.style.setProperty("--detail-art",'url("'+art.replace(/"/g,"%22")+'")');
    const hue = data?.subject?.stills?.avgHueDark || data?.subject?.cover?.avgHueDark;
    const light = data?.subject?.stills?.avgHueLight || data?.subject?.cover?.avgHueLight;
    if (typeof hue==="string" && /^#[0-9a-f]{6}$/i.test(hue)) page.style.setProperty("--detail-tint",hue);
    if (typeof light==="string" && /^#[0-9a-f]{6}$/i.test(light)) page.style.setProperty("--detail-light",light);
  }
  if(item.type==="series" && !item.preview && !episodeDataCache.has(item.id)) {
    renderSeriesPanel(item,null);
    api(API_ROUTES.episodes(item.id)).then(episodes=>{
      episodeDataCache.set(item.id,episodes);
      if(view==="detail" && detailItem?.id===item.id) {
        renderSeriesPanel(item,episodes);
        updateSeriesMetadata(item,episodes);
      }
    }).catch(error=>{
      console.warn("[Framehouse] Episode list unavailable:",error.message);
      if(view==="detail" && detailItem?.id===item.id) renderSeriesPanel(item,data,true);
    });
  } else renderSeriesPanel(item,episodeDataCache.get(item.id) || data,failed);
  renderDiscussion(item);
  if (item.type==="series" && !item.preview && episodeDataCache.has(item.id)) {
    updateSeriesMetadata(item,episodeDataCache.get(item.id));
  }
}
function updateSeriesMetadata(item,data) {
  loadSeriesMetadata(item).then(extra=>{
    if (view!=="detail" || detailItem?.id!==item.id || !$("series-episodes")) return;
    if (extra) {renderSeriesPanel(item,data);return;}
    const status=$("episode-metadata-status");
    if (!status) return;
    status.innerHTML='Episode details are unavailable. <button type="button" class="metadata-retry">Retry details</button>';
    status.querySelector("button").onclick=()=>{
      status.textContent="Loading episode details…";updateSeriesMetadata(item,data);
    };
  });
}

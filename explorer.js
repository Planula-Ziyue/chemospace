const COMPOUND_CLASS_GROUPS = [
  {
    key: "aliphatic", label: "Aliphatic",
    subclasses: [
      ["aliphatic_alkane", "Alkanes / cycloalkanes"],
      ["aliphatic_unsaturated_hydrocarbon", "Alkenes / alkynes"],
      ["aliphatic_fatty_acid", "Fatty acids"],
      ["aliphatic_fatty_acid_ester", "Fatty acid esters"],
      ["aliphatic_aldehyde", "Aldehydes"],
      ["aliphatic_ketone", "Ketones"],
      ["aliphatic_alcohol", "Alcohols"],
      ["aliphatic_ether", "Ethers"],
      ["aliphatic_other", "Other aliphatics"],
    ],
  },
  {
    key: "aromatic", label: "Aromatic",
    subclasses: [
      ["aromatic_hydrocarbon", "Aromatic hydrocarbons"],
      ["aromatic_acid", "Aromatic acids"],
      ["aromatic_ester", "Aromatic esters"],
      ["aromatic_aldehyde", "Aromatic aldehydes"],
      ["aromatic_ketone", "Aromatic ketones"],
      ["aromatic_phenol_alcohol", "Phenols / aromatic alcohols"],
      ["aromatic_ether", "Aromatic ethers"],
      ["aromatic_other", "Other aromatics"],
    ],
  },
  {
    key: "terpenoid", label: "Terpenoids",
    subclasses: [
      ["terpenoid_monoterpene", "Monoterpenes (C10)"],
      ["terpenoid_sesquiterpene", "Sesquiterpenes (C15)"],
      ["terpenoid_diterpene", "Diterpenes (C20)"],
    ],
  },
];
const classes=new Map(COMPOUND_CLASS_GROUPS.flatMap(c=>c.subclasses));
const groups={all:'All lineages',angiosperm:'Angiosperms',gymnosperm:'Gymnosperms',pteridophyte:'Pteridophytes',bryophyte:'Bryophytes'};
const levelNames={root:'Roots',order:'Orders',family:'Families'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>v.toLocaleString('en-US');
const tidy=s=>s.replace(/[_\s]+/g,' ').toLowerCase().trim();
const dot=k=>'<i class="dot" style="--dot:var(--'+k+')"></i>';
const keyLabel=k=>'<span class="key">'+dot(k)+names[k]+'</span>';
const mol=id=>ATLAS.molecules[id];
const params=new URLSearchParams(location.search);
const read=(key,valid,other)=>valid.includes(params.get(key))?params.get(key):other;
let mode=read('space',['current','ancestor','time'],'current'), dim=read('mode',['2d','3d'],'3d');
if (dim==='3d') {
  const context=document.createElement('canvas').getContext('webgl2');
  if (!context) dim='2d';
  else context.getExtension('WEBGL_lose_context')?.loseContext();
}
let organ=read('tissue',Object.keys(ATLAS.sets),'main'), group=organ==='main'?read('lineage',Object.keys(groups),'all'):'all';
let selection=null, timer=null;
const filters=new Set(),expanded=new Set();
let node=ANCESTORS.find(t=>t.name===params.get('target'))||ANCESTORS[0];
const data=()=>ATLAS.sets[organ];
const organName=()=>$('organ').selectedOptions[0].textContent;
const age=()=>Number($('timeSlider').value);
const collection=()=>['pteridophyte','bryophyte'].includes(group);
const subFilter=id=>!filters.size||filters.has(mol(id).major_class)||filters.has(mol(id).subclass);
const groupRows=()=>data().taxa.filter(s=>group==='all'||s.group===group);
const distinct=rows=>Array.from(new Set(rows.flatMap(row=>row.members))).sort((a,b)=>a-b);
const allIds=()=>group==='all'?data().points.map(p=>p[0]):data().lineages[group];
const mobile=()=>matchMedia('(max-width:700px)').matches;
function button(parent,markup,callback,active=false,cl='row'){
  const el=document.createElement('button');
  el.className=cl+(active?' active':'');
  el.innerHTML=markup;
  el.onclick=callback;
  parent.appendChild(el);
  return el;
}
function row(parent,label,n,callback,active=false,cl='row'){
  return button(parent,'<span>'+label+'</span><small>'+esc(n)+'</small>',callback,active,cl);
}
function section(parent,cl=''){
  const el=document.createElement('div');el.className=cl;parent.appendChild(el);return el;
}
function choose(record) {
  selection=record;
  $('search').value='';$('browse').open=false;
  if(mobile())document.body.classList.add('noFilters');
  viewVersion++;
  render();
}
function clearTaxon() {
  selection=null;$('search').value='';$('browse').open=false;expanded.clear();
}
function makeIndex(){
  const rows=groupRows(), entries=[], root=new Map();
  for(const r of rows){
    const item={kind:'species',name:r.name,rows:[r]};
    entries.push(item);
    if (organ!=='main'||r.group==='gymnosperm') continue;
    if(!root.has(r.order))root.set(r.order,{kind:'order',name:r.order,rows:[],children:new Map()});
    const order=root.get(r.order);order.rows.push(r);
    if(!order.children.has(r.family))order.children.set(r.family,{kind:'family',name:r.family,rows:[],children:[]});
    const family=order.children.get(r.family);
    family.rows.push(r);family.children.push(item);
  }
  const alpha=(a,b)=>a.name.localeCompare(b.name);
  const orders=[...root.values()].sort(alpha);
  for(const order of orders){
    order.children=[...order.children.values()].sort(alpha);
    entries.push(order,...order.children);
  }
  const loose=entries.filter(e=>e.kind==='species' && (organ!=='main'||e.rows[0].group==='gymnosperm'));
  return {rows,entries,tree:[...orders,...loose]};
}
let index;
function renderMatches(){
  const q=tidy($('search').value);
  const list=$('matches');
  list.replaceChildren();list.hidden=!q;$('browse').hidden=!!q||collection();
  document.body.classList.toggle('searching',!!q);
  if(!q)return;
  const result=index.entries.filter(e=>tidy(e.name).includes(q))
    .sort((a,b)=>Number(tidy(b.name).startsWith(q))-Number(tidy(a.name).startsWith(q)));
  if(!result.length)list.innerHTML='<p>No matches in this group.</p>';
  for(const e of result) {
    const label=e.kind==='species'?'<i>'+esc(e.name)+'</i>':esc(e.name);
    row(list,label,organ!=='main'?'Sample':e.kind,()=>choose(e),false,'row taxon');
  }
  list.scrollTop=0;
}
function renderTree() {
  if(!$('browse').open)return;
  const parent=$('tree');
  parent.replaceChildren();
  function branch(items,holder) {
    for(const item of items) {
      const line=section(holder,'inline'),key=item.kind+item.name;
      if(item.children) {
        const toggle=button(line,expanded.has(key)?'−':'+',()=>{
          expanded.has(key)?expanded.delete(key):expanded.add(key);renderTree();
        },false,'icon');
        toggle.setAttribute('aria-label','Expand or collapse '+item.name);
      }
      const label=item.kind==='species'?'<i>'+esc(item.name)+'</i>':esc(item.name);
      row(line,label,item.children?item.rows.length:'',()=>choose(item),selection?.name===item.name,'row taxon');
      if(expanded.has(key))branch(item.children,section(holder,'indent'));
    }
  }
  branch(index.tree,parent);
}
function currentFilters(ids){
  index=makeIndex();
  $('organ').value=organ;
  $('lineageBlock').hidden=organ!=='main';
  $('lineages').replaceChildren();
  if(organ==='main')for(const [key,name] of Object.entries(groups)) {
    const count=key==='all'?data().taxa.length:data().taxa.filter(r=>r.group===key).length;
    const text=count?num(count)+' species':num(data().lineages[key].length)+' compounds';
    row($('lineages'),name,text,()=>{
      group=key;clearTaxon();viewVersion++;render();
    },group===key);
  }
  $('chosen').replaceChildren();$('chosen').hidden=!selection;
  if(selection)button($('chosen'),'<i>'+esc(selection.name)+'</i><span>×</span>',()=>choose(null)).title='Clear selection';
  $('indexCount').textContent=num(index.rows.length);
  $('search').disabled=collection();
  $('search').placeholder=collection()?'Collection only':organ==='main'?'Species, family or order':'Search samples';
  renderMatches();renderTree();
  const kinds=$('classes');kinds.replaceChildren();
  $('clearClasses').hidden=!filters.size;
  for(const k of COMPOUND_CLASS_GROUPS){
    const parent=k.key,open=expanded.has(parent);
    const line=section(kinds,'inline');
    const label=keyLabel(parent);
    row(line,label,num(ids.filter(i=>mol(i).major_class===parent).length),()=>{
      k.subclasses.forEach(([key])=>filters.delete(key));
      filters.has(parent)?filters.delete(parent):filters.add(parent);render();
    },filters.has(parent));
    const toggle=button(line,open?'−':'+',()=>{
      open?expanded.delete(parent):expanded.add(parent);currentFilters(ids);
    },false,'icon');
    toggle.setAttribute('aria-label','Show or hide '+names[parent]+' subclasses');
    if(open) {
      const child=section(kinds,'indent');
      for(const [key,label] of k.subclasses) {
        row(child,esc(label),num(ids.filter(i=>mol(i).subclass===key).length),()=>{
          filters.delete(parent);filters.has(key)?filters.delete(key):filters.add(key);render();
        },filters.has(key),'row taxon');
      }
    }
  }
}
function nodeName(t) {return t.name.replace('embryophyta_root','Land plant root').replace('angiosperms_root','Angiosperm root');}
function renderNodes(){
  const q=tidy($('findNode').value), box=$('nodes');
  box.replaceChildren();
  const nodes=ANCESTORS.filter(t=>t.level===node.level && tidy(t.name+' '+nodeName(t)).includes(q));
  for(const t of nodes)row(box,esc(nodeName(t)),'',()=>{node=t;render();},node===t);
  if(!nodes.length)box.innerHTML='<p>No matching target at this level.</p>';
}
function structure(id) {
  const paths=Object.entries(STRUCTURES[id]).map(([k,d])=>{
    const style=k[0]==='f'?'fill="'+k.slice(1)+'"':'stroke="'+k.slice(1)+'" fill="none" stroke-width="2"';
    return '<path '+style+' d="'+esc(d)+'"/>';
  });
  return '<svg class="mol" viewBox="0 0 220 220" role="img" aria-label="Structure of '+esc(mol(id).key)+'">'+paths.join('')+'</svg>';
}
function formula(id){return esc(mol(id).formula).replace(/(\d+)/g,'<sub>$1</sub>');}
function moleculeCard(holder,id,rank='',onOpen=openMolecule) {
  const c=mol(id);
  const mark=rank?'<span class="rank">#'+rank+'</span>':'';
  const tile=button(holder,structure(id)+'<span><b>'+mark+formula(id)+'</b><code>'+esc(c.key)+'</code><small>'+esc(classes.get(c.subclass))+'</small></span>',()=>onOpen(id),false,'molecule');
  tile.dataset.id=id;tile.title='Inspect '+c.key;
}
const dialog=$('dialog');
function modal(title,gallery=false) {
  stop();hideTooltip();
  $('dialogTitle').textContent=title;
  dialog.classList.toggle('gallery',gallery);
  $('dialogBody').replaceChildren();
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  return $('dialogBody');
}
function openMolecule(id,back=null) {
  const c=mol(id),holder=modal(c.key);
  holder.innerHTML=structure(id)+'<h2>'+formula(id)+'</h2><p>'+esc(names[c.major_class])+' · '+esc(classes.get(c.subclass))+'</p><h3>SMILES</h3><code>'+esc(c.smiles)+'</code>';
  if(back)button(holder,'← Peak structures',back,false,'save');
}
function gallery() {
  const holder=modal('Peak structures',true);
  holder.innerHTML='<p>Representative molecules near the five density peaks of the full current space.</p>';
  ATLAS.peaks.forEach((p,i)=>{
    const heading=section(holder,'block');
    heading.innerHTML='<h3>Peak '+(i+1)+' · '+esc(p.name||names[p.dominant])+'</h3>';
    const grid=section(holder,'galleryGrid');
    for (const id of p.items)moleculeCard(grid,id,'',id=>{
      const y=dialog.scrollTop;
      openMolecule(id,()=>{gallery();dialog.scrollTop=y;});
    });
  });
}
function hideTooltip(){$('tooltip').hidden=true;}
function hoverMol(ev){
  const id=ev.points.find(p=>Number.isInteger(p.customdata))?.customdata;
  if(id==null||mobile()||dialog.open)return hideTooltip();
  const el=$('tooltip'),c=mol(id);
  el.innerHTML=structure(id)+'<strong>'+formula(id)+'</strong> · <code>'+esc(c.key)+'</code><p>'+esc(classes.get(c.subclass))+'</p>';
  el.hidden=false;
  const x=ev.event.clientX,y=ev.event.clientY;
  el.style.left=(x+242>innerWidth?x-234:x+16)+'px';
  el.style.top=Math.max(10,Math.min(y+14,innerHeight-el.offsetHeight-12))+'px';
}
function overview(title,note) {
  $('overview').innerHTML='<div class="eyebrow">'+(mode==='current'?'Selection':'Map details')+'</div><h2>'+esc(title)+'</h2><p>'+esc(note)+'</p>';
  $('cards').replaceChildren();
  if(mode!=='time'&&$('details').dataset.prev!==title)$('details').scrollTop=0;
  $('details').dataset.prev=title;
}
function note(title,text) {
  section($('cards'),'block').innerHTML='<h3>'+esc(title)+'</h3><p>'+esc(text)+'</p>';
}
function breakdown(ids) {
  const counts=majors.map(k=>ids.filter(id=>mol(id).major_class===k).length);
  const holder=section($('cards'),'block');
  holder.innerHTML='<h3>Compound diversity</h3><div class="big">'+num(ids.length)+'</div><p>Distinct molecular skeletons</p>';
  if(!ids.length)return;
  const stack=section(holder,'stack');
  majors.forEach((key,i)=>{
    const part=section(stack);part.style.background='var(--'+key+')';
    part.style.flex=counts[i];part.hidden=!counts[i];
    section(holder,'keyline').innerHTML=keyLabel(key)+'<small>'+num(counts[i])+' · '+(100*counts[i]/ids.length).toFixed(1)+'%</small>';
  });
}
function currentDetails(title,ids) {
  const rows=selection?.rows;
  const single=selection?.kind==='species';
  let text=collection()?'Literature collection · pooled records':organ!=='main'?organName():num(rows?.length??index.rows.length)+' species';
  if(single&&organ==='main'){
    const s=rows[0];
    text=s.group==='gymnosperm'?'Gymnosperms':s.order+' · '+s.family;
  }
  overview(title,text);
  if(!ids.length) {
    note('No mapped compounds',filters.size?'Try clearing the class filters.':'There are no mapped compounds for this selection.');
    return;
  }
  if(single){
    const top=rows[0].top.map((id,i)=>[id,i+1]).filter(([id])=>subFilter(id));
    $('cards').innerHTML='<h3>Top 20 molecules</h3><p>'+num(ids.length)+' mapped · '+top.length+' ranked molecules shown'+(filters.size?' within these classes':'')+'</p>';
    for(const [id,rank] of top)moleculeCard($('cards'),id,rank);
    if(!top.length)note('No ranked match','The map still shows the selected compounds outside the top 20.');
    breakdown(ids);
  }else{
    breakdown(ids);
    if(rows){
      const counts=new Map();
      rows.forEach(s=>s.members.forEach(i=>counts.set(i,(counts.get(i)||0)+1)));
      const sorted=[...ids].sort((a,b)=>counts.get(b)-counts.get(a)||a-b).slice(0,20);
      note('Most frequent molecules','Ordered by the number of species in this group that contain each molecule. Ties use the molecular identifier.');
      sorted.forEach(id=>moleculeCard($('cards'),id));
    }else if(collection()){
      note('Collection','This lineage is represented by a pooled compound list. Individual species are unavailable.');
      ids.slice(0,20).forEach(id=>moleculeCard($('cards'),id));
    }else{
      note('Explore the map','Choose a species to see its full set of points and up to 20 ranked molecules. In 2D, hover over a point or tap it to inspect its structure.');
      note('Reading the contours','Nearby points represent structurally similar compounds. Denser regions contain more distinct molecular skeletons.');
      button($('cards'),'View peak structures ↗',gallery,false,'blockLink');
    }
  }
}
function period(t) {
  return [[2.58,'Quaternary'],[23.03,'Neogene'],[66,'Paleogene'],[145,'Cretaceous'],[201.36,'Jurassic'],[251.902,'Triassic'],[298.9,'Permian'],[358.9,'Carboniferous'],[419.2,'Devonian'],[443.8,'Silurian'],[485.4,'Ordovician'],[Infinity,'Cambrian']].find(([end])=>t<end)[1];
}
function stage(t) {
  return t>420?'Early land plants':t>348?'Vascular plants':t>153.12?'Seed plants':t>0?'Angiosperms to present':'Present';
}
function playLabel(){
  $('play').textContent=timer?'Pause':age()===0?'Replay evolution':'Play evolution';
}
function stop(){clearInterval(timer);timer=null;playLabel();}
function play(){
  if(timer)return stop();
  if(!age())$('timeSlider').value=494;
  timer=setInterval(()=>{
    if(drawing||document.hidden)return;
    $('timeSlider').value=Math.max(0,age()-2.5);
    if(!age())stop();
    render();
  },150);
  render();
}
function sync(){
  const p=new URLSearchParams({space:mode,mode:dim});
  if(isDay())p.set('theme','day');
  if(mode==='current'){
    if(organ!=='main')p.set('tissue',organ);
    if(group!=='all')p.set('lineage',group);
    if(selection){p.set('kind',selection.kind);p.set('taxon',selection.name);}
    if(filters.size)p.set('classes',[...filters].join(','));
  }else if(mode==='ancestor')p.set('target',node.name);
  else{p.set('time',age());p.set('timeclass',$('timeClass').value);}
  if(!$('regions').checked)p.set('classregions','off');
  if($('shared').checked)p.set('height','shared');
  if(location.protocol!=='file:')history.replaceState(null,'','?'+p.toString());
}
function panels(){
  $('detailToggle').setAttribute('aria-pressed',!document.body.classList.contains('noDetails'));
  $('filterToggle').setAttribute('aria-pressed',!document.body.classList.contains('noFilters'));
}
function render(){
  hideTooltip();
  for(const el of $('spaces').children){
    const active=el.dataset.mode===mode;
    el.classList.toggle('active',active);el.setAttribute('aria-pressed',active);
    $(el.dataset.mode).hidden=!active;
  }
  for(const el of $('dimension').children){
    const active=el.dataset.dim===dim;
    el.classList.toggle('active',active);el.setAttribute('aria-pressed',active);
  }
  const d3=dim==='3d',colored=d3&&$('regions').checked;
  $('surfaceOpts').hidden=!d3;
  $('scaleLabel').hidden=mode!=='current';
  $('filterTitle').textContent={current:'Filters',ancestor:'Ancestral targets',time:'Time Machine'}[mode];
  $('themeToggle').title=isDay()?'Dark theme':'Light theme';
  $('themeToggle').setAttribute('aria-label',$('themeToggle').title);
  let title,subtitle,map,ids=[],single=false;
  if(mode==='current'){
    let unfiltered=selection?distinct(selection.rows):allIds();
    currentFilters(unfiltered);
    ids=unfiltered.filter(subFilter);
    single=selection?.kind==='species';
    title=selection?.name || (organ==='main'?groups[group]:organName());
    const count=selection?.rows.length??index.rows.length;
    subtitle=(collection()?'Literature collection':num(count)+(organ==='main'?' species':(count===1?' sample':' samples')))+' · '+num(ids.length)+' compounds';
    if(organ!=='main'&&selection)subtitle=organName()+' · '+num(ids.length)+' compounds';
    if(filters.size)subtitle+=' · Filtered';
    currentDetails(title,ids);
    if(ids.length)map=currentSurface(organ,ids);
  } else if(mode==='ancestor') {
    $('level').value=node.level;renderNodes();
    title=nodeName(node);
    subtitle='Estimated ancestral space · '+node.level;
    map=ancestralSurface(node);
    overview(title,'Reconstructed ancestral distribution');
    note('Reading the map','The model weights each molecule by its estimated probability of being present at this node. The highest peaks mark regions of high density.');
    note('Comparing ancestors','Each map is scaled to its own peak. Compare the locations and shapes of the peaks across ancestors.');
    note('Reference space','The coordinates match the main current space. The reconstruction uses a subset of the mapped compounds.');
  } else {
    const t=age(),kind=$('timeClass').value;
    title=t.toFixed(1)+' Ma · '+period(t);
    subtitle=stage(t)+' · '+(names[kind]||'All compound classes');
    $('age').textContent=t.toFixed(1);$('period').textContent=period(t);
    playLabel();map=timeSurface(t,kind);
    overview(stage(t),title);
    note('Evolution through time','The map weights molecular skeletons by their inferred probability of having emerged by the selected time. Ages are model estimates.');
    note('Reading the map','Color intensity is scaled to each frame. In 3D, the height scale stays fixed to the present-day peak of the chosen class.');
    note('Time scale','Ma means millions of years ago. Drag the slider toward the present or play through the reconstruction.');
  }
  $('plotTitle').textContent=title;
  $('plotTitle').style.fontStyle=single?'italic':'normal';
  $('subtitle').textContent=subtitle;
  $('legend').innerHTML=colored?[...majors,'mixed'].map(keyLabel).join(''):'<span>Relative density</span><span>Low</span><i class="ramp"></i><span>High</span>';
  $('legend').title=colored?'Hue indicates the dominant class. Height encodes density.':'Density increases from left to right.';
  $('hint').textContent=d3?'Drag to rotate':'Drag to pan · Scroll to zoom';
  draw({map,ids,single,dim,mode,organ:mode==='current'?organ:'main'});
  panels();sync();
}
function exportView(){
  const holder=modal('Export map');
  holder.innerHTML='<p>'+esc($('plotTitle').textContent)+' · '+dim.toUpperCase()+'</p><p>Save the current view as an image. Raster exports use 4,096 pixels on the longer side.</p>';
  for(const format of (dim==='2d'?['png','jpeg','svg']:['png','jpeg'])){
    button(holder,format.toUpperCase(),async()=>{
      const buttons=[...holder.querySelectorAll('button')];
      buttons.forEach(el=>el.disabled=true);
      const svg=format==='svg',aspect=graph.clientWidth/graph.clientHeight;
      const size=svg?Math.max(graph.clientWidth,graph.clientHeight):4096;
      const width=Math.round(size*Math.min(aspect,1)),height=Math.round(size*Math.min(1/aspect,1));
      const filename=('chemospace-'+mode+'-'+$('plotTitle').textContent+'-'+dim).replace(/[^a-z0-9-]+/gi,'_');
  
      try{
        await Plotly.downloadImage(graph,{format,filename,width,height,scale:1});
        dialog.close();
      }catch(e){
        console.error(e);
        section(holder).textContent='Unable to export this view. Try PNG in 2D.';
      }finally{
        buttons.forEach(el=>el.disabled=false);
      }
    },false,'save');
  }
}
$('themeToggle').onclick=()=>{document.documentElement.classList.toggle('day');render();};
$('peaks').onclick=gallery;$('export').onclick=exportView;
$('close').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{
  const r=dialog.getBoundingClientRect();
  if(e.target===dialog && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();
});
for(const el of $('spaces').children)el.onclick=()=>{
  stop();mode=el.dataset.mode;viewVersion++;
  if(mobile())document.body.classList.remove('noFilters');
  $('filters').scrollTop=0;render();
};
for(const el of $('dimension').children)el.onclick=()=>{dim=el.dataset.dim;render();};
$('filterToggle').onclick=()=>{document.body.classList.toggle('noFilters');panels();};
$('detailToggle').onclick=()=>{document.body.classList.toggle('noDetails');panels();};
$('search').oninput=renderMatches;
$('search').onkeydown=e=>{if(e.key==='Enter')$('matches').querySelector('button')?.click();};
$('browse').ontoggle=renderTree;
$('organ').onchange=()=>{organ=$('organ').value;group='all';clearTaxon();filters.clear();viewVersion++;render();};
$('clearClasses').onclick=()=>{filters.clear();render();};
$('regions').onchange=$('shared').onchange=render;
$('reset').onclick=()=>{
  stop();viewVersion++;
  if(mode==='current'){
    clearTaxon();organ='main';group='all';filters.clear();$('shared').checked=false;
  }else if(mode==='ancestor'){node=ANCESTORS[0];$('findNode').value='';}
  else{$('timeSlider').value=494;$('timeClass').value='all';}
  render();
};
$('findNode').oninput=renderNodes;
$('level').onchange=()=>{node=ANCESTORS.find(t=>t.level===$('level').value);$('findNode').value='';render();};
$('play').onclick=play;
$('timeSlider').oninput=()=>{stop();render();};
$('timeClass').onchange=render;
$('level').innerHTML=Object.keys(levelNames).map(k=>'<option value="'+k+'">'+levelNames[k]+' ('+ANCESTORS.filter(t=>t.level===k).length+')</option>').join('');
$('timeClass').value=read('timeclass',['all',...majors],'all');
if(params.has('time') && Number.isFinite(Number(params.get('time'))))$('timeSlider').value=params.get('time');
$('regions').checked=params.get('classregions')!=='off';
$('shared').checked=params.get('height')==='shared';
document.documentElement.classList.toggle('day',params.get('theme')==='day');
for(const k of (params.get('classes')||'').split(','))if(classes.has(k)||majors.includes(k))filters.add(k);
if(params.get('taxon'))selection=makeIndex().entries.find(e=>e.name===params.get('taxon')&&e.kind===params.get('kind'))||null;
render();


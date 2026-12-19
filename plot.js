'use strict';
const $ = id => document.getElementById(id);
const majors = ['aliphatic','aromatic','terpenoid'];
const names = {aliphatic:'Aliphatic', aromatic:'Aromatic', terpenoid:'Terpenoids', mixed:'Mixed / low density'};
const HUES = ['#C7C7E3','#6780A8','#6B7F5A','#101718'];
const HIGHS = ['#E0E0F0','#ABB9CF','#AEB9A4','#74787A'];
const n = 70;
const array = (length,fn) => Array.from({length},(_,i)=>fn(i));
const matrix = fn => array(n,y=>array(n,x=>fn(y,x)));
const maximum = grid => Math.max(...grid.map(row=>Math.max(...row)));
const camera = {eye:{x:1.11,y:1.11,z:.69},up:{x:0,y:0,z:1},center:{x:0,y:0,z:-.125}};
const isDay = () => document.documentElement.classList.contains('day');
const coord = new Map();
const sharedPeaks = new Map();
function axis(points,i) {
  const values=points.map(row=>row[i]), a=Math.min(...values), b=Math.max(...values);
  return array(n,j=>a+(b-a)*(1.16*j/(n-1)-.08));
}
for(const [name,data] of Object.entries(ATLAS.sets)) {
  const x=axis(data.points,1), y=axis(data.points,2);
  const bin=(p,a)=>Math.round((p-a[0])/(a[1]-a[0]));
  const points=new Map(data.points.map(([id,u,v])=>[id,{u,v,x:bin(u,x),y:bin(v,y),c:majors.indexOf(ATLAS.molecules[id].major_class)}]));
  coord.set(name,{x,y,points});
}
function smooth(a) {
  for(let pass=0;pass<2;pass++) {
    a=matrix((y,x)=>{
      if(!x || !y || y===n-1 || x===n-1) return 0;
      const p=a[y-1],q=a[y],r=a[y+1];
      return (p[x-1]+p[x]+p[x+1]+q[x-1]+4*q[x]+q[x+1]+r[x-1]+r[x]+r[x+1])/12;
    });
  }
  return a;
}
function currentMap(set,ids) {
  const axes=coord.get(set);
  const layers=majors.map(()=>matrix(()=>0));
  for (const id of ids) {
    const {c,x,y}=axes.points.get(id);
    layers[c][y][x]++;
  }
  const [a,b,c]=layers.map(smooth);
  const z=matrix((y,x)=>a[y][x]+b[y][x]+c[y][x]);
  const peak=maximum(z);
  const regions=matrix((y,x)=>{
    const scores=[a[y][x],b[y][x],c[y][x]], best=Math.max(...scores);
    return z[y][x] < .015*peak || best < z[y][x]/2 ? 'M':'ABT'[scores.indexOf(best)];
  });
  return {z,regions,axes,peak,limit:peak};
}
function currentSurface(set,ids) {
  const result=currentMap(set,ids);
  if ($('shared').checked) {
    if(!sharedPeaks.has(set)){
      const sets=Object.values(ATLAS.sets[set].lineages);
      sharedPeaks.set(set,Math.max(...sets.map(group=>currentMap(set,group).peak)));
    }
    result.limit=Math.max(result.peak,sharedPeaks.get(set));
  }
  return result;
}
function timeSurface(age,kind) {
  const frames=TIMELINE[kind];
  const i=Math.max(1,frames.findIndex(f=>f.age<=age));
  const a=frames[i-1], b=frames[i], t=Math.min(1,Math.max(0,(a.age-age)/(a.age-b.age)));
  const z=matrix((y,x)=>((1-t)*a.grid[y][x]*a.height+t*b.grid[y][x]*b.height)/1000);
  const peak=maximum(z);
  const regions=kind==='all' ? (t<.5?a:b).regions : matrix((y,x)=>z[y][x] < .015*peak?'M':'ABT'[majors.indexOf(kind)]);
  return {z,regions,axes:coord.get('main'),peak,limit:100};
}
function ancestralSurface(node) {
  return {z:node.grid,regions:node.regions,axes:coord.get('main'),peak:100,limit:100};
}
function palette() {
  return isDay()?[[0,'#ffffff'],[.05,'#eff6d5'],[.17,'#dcf1a4'],[.38,'#86ce83'],[.75,'#22864b'],[1,'#004529']]:
    [[0,'#0a1111'],[.055,'#102923'],[.16,'#125243'],[.32,'#148265'],[.54,'#57be74'],[.8,'#b5e461'],[1,'#ffda71']];
}
function surfacePlot(s) {
  const {axes,z,regions,peak,limit}=s, colored=$('regions').checked;
  const scale=[];
  HUES.forEach((lo,i)=>{
    scale.push([i/4,i===3 && isDay()?'#f7faf8':lo],[(i+1)/4-(i===3?0:.00001),HIGHS[i]]);
  });
  const surface={
    type:'surface',x:axes.x,y:axes.y,z,colorscale:colored?scale:palette(),
    cmin:0,cmax:colored?4:limit,showscale:false,
    lighting:{ambient:1,diffuse:0,specular:0,roughness:1,fresnel:0},
    hoverinfo:'skip',contours:{z:{show:true,color:isDay()?'#435b50':'#eef5f2',width:2,
      start:peak/12,end:peak,size:peak/12,usecolormap:false,highlight:false}}
  };
  if(colored) surface.surfacecolor=matrix((y,x)=>'ABTM'.indexOf(regions[y][x])+Math.min(.996,z[y][x]/peak));
  return [surface];
}
function contourPlot(s,ids,single) {
  const {axes,z,peak}=s;
  const traces=[{
    type:'contour',x:axes.x,y:axes.y,z,colorscale:palette(),zmin:0,zmax:peak,
    autocontour:false,contours:{start:peak/16,end:peak,size:peak/16,coloring:'heatmap',showlines:true},
    line:{color:isDay()?'rgba(20,69,48,.5)':'rgba(224,255,236,.58)',width:.95,smoothing:1},
    hoverinfo:'skip',showscale:false
  }];
  if(ids.length) traces.push({
    type:'scatter',mode:'markers',x:ids.map(id=>axes.points.get(id).u),y:ids.map(id=>axes.points.get(id).v),
    customdata:ids,hoverinfo:'none',name:'Compounds',
    marker:{size:single?8:ids.length<500?5:3.4,color:isDay()?'#124d33':'#dcf9e2',opacity:single?.92:ids.length<500?.72:.46,
      line:{color:isDay()?'#fff':'#153a2e',width:single?1.1:0}}
  });
  return traces;
}
const graph=$('plot');
let viewVersion=0, lastPlot, drawing=false, pending;
function draw(req) {
  lastPlot=req;
  pending=req;
  if(!drawing) paint();
}
async function paint() {
  drawing=true;
  while(pending) {
    const {map,ids,single,dim,mode,organ}=pending;
    pending=null;
    $('navigation').hidden=!map;
    $('export').disabled=!map;
    $('notice').hidden=!!map;
    $('notice').textContent='No mapped compounds in this selection.';
    if(!map) { if(graph.data) await Plotly.react(graph,[],{}, {displayModeBar:false}); continue; }
    try {
      const {axes,limit}=map;
      const d3=dim==='3d';
      const plots=d3?surfacePlot(map):contourPlot(map,ids,single);
      const startCamera=structuredClone(camera);
      const zoomOut=Math.max(1,.89*graph.clientHeight/Math.max(1,graph.clientWidth));
      for(const k of ['x','y','z'])startCamera.eye[k]*=zoomOut;
      const range=a=>[a[0],a.at(-1)];
      const bg=isDay()?'#ffffff':'#0a1111';
      const base={visible:false,showspikes:false,autorange:false,showgrid:false,zeroline:false};
      const xaxis={...base,range:range(axes.x)},yaxis={...base,range:range(axes.y)};
      const revision=[mode,dim,organ,viewVersion].join('-');
      // Keep the chosen angle through time frames, theme changes and class filters.
      const previous=graph._fullLayout?.scene;
      const activeCamera=d3 && previous?.uirevision===revision && previous._scene
        ? previous._scene.getCamera() : startCamera;
      const layout={autosize:true,margin:{l:10,r:10,t:5,b:5},paper_bgcolor:bg,plot_bgcolor:bg,
        xaxis:{...xaxis,constrain:'domain'},yaxis:{...yaxis,scaleanchor:'x',scaleratio:1,constrain:'domain'},
        showlegend:false,dragmode:d3?'turntable':'pan',hovermode:'closest',hoverdistance:10,uirevision:revision};
      if(d3) layout.scene={xaxis,yaxis,zaxis:{...base,range:[0,limit*1.05]},bgcolor:bg,
        dragmode:'turntable',camera:activeCamera,aspectmode:'manual',aspectratio:{x:1,y:1,z:.5},uirevision:revision};
      await Plotly.react(graph,plots,layout,{displayModeBar:false,scrollZoom:true,doubleClick:'reset',responsive:true});
      if(d3 && /WebGL is not supported/i.test(graph.textContent)) {
        $('notice').textContent='3D requires WebGL. Switch to 2D to view the same map.';
        $('notice').hidden=false;
        $('export').disabled=true;
      }
      if(!graph.bound) {
        graph.on('plotly_hover',ev=>hoverMol(ev));
        graph.on('plotly_unhover',hideTooltip);
        graph.on('plotly_click',ev=>{
          const id=ev.points.find(p=>Number.isInteger(p.customdata))?.customdata;
          if(Number.isInteger(id)) openMolecule(id);
        });
        graph.bound=true;
      }
    } catch(e) {
      console.error(e);
      $('notice').textContent='This view could not be drawn. Try 2D or a browser with WebGL enabled.';
      $('notice').hidden=false;
    }
  }
  drawing=false;
}
function zoom(factor) {
  if(lastPlot.dim==='3d') {
    const cur=graph._fullLayout.scene._scene.getCamera();
    const next=structuredClone(cur);
    // Zoom along the viewing direction, including when the rotation center is offset.
    for(const k of ['x','y','z']) next.eye[k]=cur.center[k]+(cur.eye[k]-cur.center[k])*factor;
    Plotly.relayout(graph,{'scene.camera':next});
  } else {
    const change={};
    for(const axis of ['xaxis','yaxis']){
      const [a,b]=graph._fullLayout[axis].range, c=(a+b)/2;
      change[axis+'.range']=[c+(a-c)*factor,c+(b-c)*factor];
    }
    Plotly.relayout(graph,change);
  }
}
$('plus').onclick=()=>zoom(.8);
$('minus').onclick=()=>zoom(1.25);
$('home').onclick=()=>{viewVersion++;draw(lastPlot)};
new ResizeObserver(()=>{if(graph.data && graph.clientWidth)Plotly.Plots.resize(graph).catch(()=>{});}).observe($('canvas'));


(()=>{
const el=id=>document.getElementById(id);
const svg=el('diagram'), answer=el('answer');
const colors=['#155a57','#b9401b','#415693'];
const [green,red,blue]=colors;
const points=[];
for(let i=1;i<=4;i++)for(let j=1;j<=i;j++){
  points.push({i,j,x:j-(i+1)/2,y:(i-3)*Math.sqrt(3)/2});
}
const label=(x,y,v,c=green,size=29,cls='')=>
  '<text x="'+x+'" y="'+y+'" text-anchor="middle" dy=".34em" fill="'+c+'" font-size="'+size+'" class="'+cls+'">'+v+'</text>';
const note=(x,y,v,c)=>label(x,y,v,c,21,'note');
const cell=(x,y,fill)=>'<rect x="'+(x-68)+'" y="'+(y-25)+'" width="136" height="50" rx="25" fill="'+fill+'"/>';
function paint(html,description){
  svg.innerHTML=html;svg.setAttribute('aria-label',description);
}
function startTriangle(){
  let html='';
  for(const p of points){
    const x=400+94*p.x,y=194+94*p.y;
    html+='<circle cx="'+x+'" cy="'+y+'" r="29" fill="#deebe3"/>'+label(x,y,p.i,green,39);
  }
  paint(html,'一个四行三角形，每行有与行号相同个数的数字。');
  answer.innerHTML=tex('1^2+2^2+3^2+4^2=?');
}
function sums(general=false){
  let html='';
  for(const {i,j,x} of points){
    const cx=400+x*157,cy=43+(i-1)*75;
    html+=cell(cx,cy,general&&i===1?'#f5dfc9':'#eeeade');
    [i,5-j,4-i+j].forEach((v,k)=>html+=label(cx+(k-1)*38,cy,v,colors[k],32,'value'));
    for(const dx of [-19,19])html+=label(cx+dx,cy,'+','#59645e',22);
  }
  if(general){
    html+='<path d="M318 23 l-10 -10 L40 279 l10 10 M495 43 H474 l9 -6 M474 43 l9 6" stroke-width="2.5" fill="none" stroke="'+green+'"/>';
    html+=note(106,49,'n 行的位置数',green)+label(106,87,'1 + 2 + ⋯ + n',green,25)+label(106,121,'= n(n + 1) / 2',green,26);
    html+=note(646,18,'第 i 行，第 j 个位置',red);
    html+=label(646,52,'<tspan fill="'+green+'">i</tspan> + <tspan fill="'+red+'">(n + 1 − j)</tspan> + <tspan fill="'+blue+'">(n − i + j)</tspan>','#243d40',24);
    html+=label(663,90,'= 2n + 1',red,30);
    html+=note(634,139,'÷ 3',blue);
    colors.forEach((c,k)=>html+='<path d="M'+(692+k*34)+' 146 l-9 0 9 -15 9 15 Z" fill="'+c+'"/>');
  }
  paint(html,general?'每处三数之和为 2n+1，共 n(n+1)/2 个位置，三份相同的和需除以三。':'三个三角形叠加，十个位置各有三个加数。');
}
function nines(){
  paint(points.map(p=>label(400+p.x*157,43+(p.i-1)*75,9,red,53,'nine')).join(''),'十个位置的和都是九。');
  answer.innerHTML=tex(String.raw`1^2+2^2+3^2+4^2=\textcolor{#155a57}{10}\times\textcolor{#b9401b}{9}\div\textcolor{#415693}{3}=30`);
}
function generalize(){
  sums(true);
  answer.innerHTML=`<span>${tex(String.raw`1^2+\cdots+n^2=`)}</span><span class="term green">${tex('n(n+1)/2')}<small>位置数</small></span> × <span class="term red">${tex('(2n+1)')}<small>每处之和</small></span> ÷ <span class="term blue">3<small>三份</small></span>`;
}
function smooth(t){
  t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);
}
// Rotate the positions around the centroid. Keep the digits upright.
function motion(ms){
  const split=smooth(ms/900),turn=smooth((ms-1150)/1500),merge=smooth((ms-3000)/1200);
  let html='';
  for(const k of [1,2,0]){
    const angle=k*turn*2*Math.PI/3;
    const center=400+(k===1?-260:k===2?260:0)*split*(1-merge);
    const step=94-30*split;
    if(k)html+='<g opacity="'+split+'">';
    if(k&&merge===0)html+=label(center,24,'↻ '+(120*k)+'°',colors[k],23);
    for(const p of points){
      const x=p.x*Math.cos(angle)-p.y*Math.sin(angle);
      const y=p.x*Math.sin(angle)+p.y*Math.cos(angle);
      const px=center+x*(step+93*merge)+(k-1)*38*merge;
      const py=194-split+y*(step+(75*2/Math.sqrt(3)-64)*merge);
      html+=label(px,py,p.i,colors[k],39-7*split);
    }
    if(k)html+='</g>';
  }
  paint(html,'三份三角形分别旋转后叠加。');
}
let frame,playing=false;
function run(){
  playing=true;
  const start=performance.now();
  function tick(now){
    const ms=now-start;
    if(ms<4200)motion(ms);
    else if(ms<6000){if(!svg.querySelector('.value'))sums()}
    else {nines();playing=false;return}
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
}
const page=el('squares');
page.draw=(step,animate)=>{
  cancelAnimationFrame(frame);playing=false;
  answer.innerHTML='';
  if(step===1 && animate){ run(); return }
  [startTriangle,nines,generalize][step]();
};
page.finish=()=>{if(playing){page.draw(1,false);return true}};
page.draw(0,false);
})();

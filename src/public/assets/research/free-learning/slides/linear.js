(()=>{
// The nine Reveal slides share two layouts and the same drawing routines.
let page,c;
const $=key=>page.querySelector('[data-key="'+key+'"]');

const red='#ff806e',green='#98e6a2',gold='#ffda70',cyan='#60d8fa',white='#edf5fc',dim='#9bb3bf';
const O=[0,0],X=[2,-1],E=[1,0],F=[0,1],U=[1,1],V=[1,-1];
const add=([a,b],[x,y])=>[a+x,b+y],mul=(k,[x,y])=>[k*x,k*y];
const mix=(a,b,t)=>add(mul(1-t,a),mul(t,b));
const A=([x,y])=>[2*x+y,x+2*y], B=([x,y])=>[x+y,x+y];
const linear=t=>v=>mix(v,A(v),t);
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
let cx,cy,unit;
function point([x,y]){return [cx+x*unit,cy-y*unit]}
function line(a,b,color,width=2,dash=[]){
 c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.beginPath();c.moveTo(...point(a));c.lineTo(...point(b));c.stroke();c.setLineDash([]);
}
function dot(v,color,r=7){c.fillStyle=color;c.beginPath();c.arc(...point(v),r,0,Math.PI*2);c.fill()}
function arrow(v,color,w=6,base=O){
 const end=add(base,v),len=Math.hypot(...v)*unit;
 if(len<1)return;
 const size=Math.min(3.5*w+4,len*.55),d=mul(size/len,v),n=mul(.43,[-d[1],d[0]]);
 const p=add(end,mul(-1,d));
 line(base,add(p,mul(.1,d)),color,w);
 c.beginPath();c.moveTo(...point(end));c.lineTo(...point(add(p,n)));c.lineTo(...point(add(p,mul(-1,n))));c.closePath();c.fillStyle=color;c.fill();
}
function label(str,v,color=white,dx=0,dy=0,size=27){
 const [x,y]=point(v);c.textAlign='center';c.textBaseline='middle';
 c.font='500 '+size+'px "PingFang SC","Noto Sans CJK SC",sans-serif';
 c.lineJoin='round';c.lineWidth=8;c.strokeStyle='#070d13';c.strokeText(str,x+dx,y+dy);c.fillStyle=color;c.fillText(str,x+dx,y+dy);
}
function plane(x=800,s=88){
 cx=x;cy=360;unit=s;
 for(let i=-17;i<=17;i++){
  const col=i===0?'#68808e':'#30404d';
  line([i,-8],[i,8],col,i===0?2:1.3);line([-17,i],[17,i],col,i===0?2:1.3);
 }
}
function grid(T){
 for(let i=-15;i<=15;i++){
  const col=i===0?'#bceaf7':'#38b6d8cf';
  line(T([i,-18]),T([i,18]),col,i===0?2.6:1.8);
  line(T([-18,i]),T([18,i]),col,i===0?2.6:1.8);
 }
}
function square(T){
 c.beginPath();[O,E,U,F].forEach(v=>c.lineTo(...point(T(v))));c.closePath();c.fillStyle='#ffcf4b38';c.fill();c.lineWidth=3;c.strokeStyle=gold;c.stroke();
}
function basis(T){arrow(T(E),red);arrow(T(F),green)}
function hue(text,color){return '<span style="color:'+color+'">'+tex(text)+'</span>'}
function mat(a,b,d,e){
 const pair=(n,col)=>String.raw`\textcolor{${col}}{${n}}`;
 const row=(x,y)=>d===undefined?x:pair(x,red)+'&'+pair(y,green);
 return tex(String.raw`\begin{bmatrix}${row(a,d)}\\${row(b,e)}\end{bmatrix}`);
}
const m=mat(2,1,1,2),singular=mat(1,1,1,1),x=mat(2,'−1');
const titles=['一个矩阵到底做了什么？','空间发生了什么变化？','还能从结果找回起点吗？','换个角度，能不能更简单？'];
const infoA='A = '+m+tex(String.raw`\det A=3\quad\text{秩 }2`),infoB='B = '+singular+tex(String.raw`\det B=0\quad\text{秩 }1`);
const scenes=[
 [0,2200,'先看一个向量。虚线留下它原来的位置。',m+x+' = '+mat(3,0)],
 [0,4600,'每支箭头只留下终点。所有点都按同一条规则移动。',tex('A(x,y)=(2x+y,x+2y)')],
 [0,2800,'把点连成网格，就能看见整个平面怎样变化。',m+tex('x=b')],
 [1,2300,'矩阵的两列，分别是两个标准基向量变换后的坐标。',m+' = [ '+hue('Ae_1',red)+'　'+hue('Ae_2',green)+' ]'],
 [1,3400,'组合系数不变。只要知道两根基向量去了哪里，其他向量也就确定了。',hue('Ax',gold)+' = '+hue('2Ae_1',red)+' − '+hue('Ae_2',green)],
 [2,5700,'沿虚线往回看，每个终点都只对应一个起点。',m+'　A⁻¹Ax = x'],
 [2,1700,'平面虽然变形了，但仍然是一个二维平面。','A = '+m+'　rank A = 2'],
 [2,8300,'换一个矩阵 B。观察两根基向量和它们围出的单位正方形。','B = '+singular],
 [3,500,'目标 (2, 1) 在蓝线之外，没有起点能到达。',singular+mat('x','y')+' = '+mat(2,1)],
 [3,5200,'跟着网格上的五个黄点走，看看它们最后落在哪里。',singular+mat('x','y')+' = '+mat(2,2)],
 [3,5100,'把起点连成一条直线。线上每个点的两个坐标之和都是 2。','B(x, y) = (x + y, x + y)'],
 [3,6900,'黄色直线映到 (2, 2)，绿色直线映到原点。倒放后，看看两条线有什么关系。','B(x, y) = (x + y, x + y)'],
 [3,3900,'加上齐次解，输出不变。任意两解之差也都在零空间里。',hue('x',gold)+' = '+hue('x_p',red)+' + '+hue('x_h',green)],
 [4,3200,'回到最初的矩阵。哪两条直线上的向量只发生伸缩？',m+tex(String.raw`v=\lambda v`)],
 [4,4200,'沿一个方向放大三倍，另一个方向保持不变。合起来就是最初的结果。',m+x+' = '+mat(3,0)]
];
// Each act ends on the same map. Scene IDs identify drawing routines.
scenes.push(
 [1,3600,'看两根基向量围出的单位正方形。', 'A = '+m],
 [1,3800,'行列式的绝对值，就是面积的缩放倍数。','A = '+m+tex(String.raw`|\det A|=3`)],
 [2,1200,'已知终点，能找到起点吗？',infoA],
 [2,0,'平面压成直线后，哪些目标还能到达？',''],
 [3,3000,'回到变换前。保持向量不动，把坐标轴对准两个特征方向。','A = '+m],
 [3,3200,'同一个变换，沿两个新坐标轴分别伸缩。','标准基'+m+' → 特征向量基'+mat(3,0,0,1)],
 [3,3400,'再看单位正方形。现在能看出面积为什么变成三倍了吗？',tex(String.raw`\det A=3\times1=3`)]
);
const acts=[[0,1,2,3,4],[15,16,6,7],[17,5,8,9,10,11,12,18],[13,14,19,20,21]];
function ring(v,color,r=10){
 c.beginPath();c.arc(...point(v),r,0,2*Math.PI);c.strokeStyle=color;c.lineWidth=3;c.stroke();
}
const examples=[[[2,-1],gold],[[-2,1],cyan],[[-1,2],green],[[1,-2],red],[[.8,.65],'#dda6ff']];
function inverse(t){
 const back=ease((t-.12)/.30)-ease((t-.59)/.31);
 grid(linear(1-back));
 for(const [a,col] of examples){
  const b=A(a);
  line(a,b,col+'b0',2.5,[7,6]);
  ring(a,col,12);dot(mix(b,a,back),col,8);
 }
 label('○  起点      ●  终点',[-7,2.8],white);
 label(t<.12?'选取五个终点':t<.59?'逆变换   A⁻¹':'正向变换   A',[-7,2.15],cyan);
}
function rankScene(t){
 grid(A);basis(A);
 label('两个独立的方向',[2,1],white,152,6);
 if(t>.36)label('二维平面　秩为 2',[-6,2.6],cyan);
}
// The parameter is playback time, never a live matrix entry.
const flowB=u=>v=>mix(v,B(v),u);
function movingPlane(u){
 const T=flowB(u);
 if(u===1)line([-6,-6],[6,6],cyan,4);
 else grid(T);
 return T;
}
function compression(t){
 const header=t<.18?infoA:t<.93?'B = '+singular:infoB;
 const status=t<.18?'先回到原始平面。':t<.93?'换一个矩阵 B。观察两根基向量和单位正方形怎样变化。':'平面被压成一条直线，单位正方形的面积变成了零。';
 if($('caption').textContent!==status){$('caption').textContent=status;$('formula').innerHTML=header}
 if(t<.18){
  const T=linear(1-ease(t/.18));grid(T);square(T);basis(T);
  label('回到原来的网格',[-6,2.6],dim);
  return;
 }
 const u=ease((t-.29)/.28)-.24*ease((t-.65)/.1)+.24*ease((t-.81)/.12);
 const T=movingPlane(u);
 if(u<1){square(T);basis(T)}
 else{
  line(O,[2,2],gold,6);dot(U,white);
  label('两列重合  (1, 1)',U,white,148,8);
 }
 if(t>=.93){
  label('面积为 0',[-6,2.6],gold,0,0,34);
  label('一维直线　秩为 1',[-6,1.93],cyan);
 }
}
function fiber(base,color){
 line(add(base,mul(-9,V)),add(base,mul(9,V)),color,4);
}
// Map both endpoints of a visible segment with the very same map as the grid.
function carry(T,base,col,connect){
 if(connect)line(T(add(base,mul(-9,V))),T(add(base,mul(9,V))),col,5);
 for(let k=-2;k<=2;k++){
  const a=add(base,mul(k,V));
  ring(a,col+'91',8);dot(T(a),col,8);
 }
}
function solutions(i,t){
 const q=i===9?ease(t/.16):i>9?1:0;
 const target=[2,1+q],orange='#ff9f54';
 if(i===8){
  movingPlane(1);
  label('所有输出都在蓝线上',[-2.4,-2.4],cyan,-182,0);
  label('无解',target,orange,65,56,35);
 }else if(i<=11){
  const both=i===11;
  // Rewind the preceding pass, mark the sources, compress and pause.
  let u=1-ease(t/.23)+ease((t-.41)/.38);
  if(both)u-=ease((t-.86)/.14);
  u=Math.max(0,Math.min(1,u));
  const T=movingPlane(u);
  if(i>9||t>.23)carry(T,U,gold,i===11||i===10&&t>=.23);
  if(both&&t>=.23){
   carry(T,O,green,true);
   ring(O,green,13);
   if(u===0)label('零空间   x + y = 0',[-2,2],green,-157,4);
  }
  if(u===0&&i>=10)label('x + y = 2',[3,-1],gold,109,2);
  if(u===1&&t>.75)label(both?'两条直线，各自缩成一个点':i===10?'整条黄线缩成一个点':'五个起点，同一个终点',[-6,2.5],gold);
 }else{
  fiber(U,gold);
  fiber(O,green);
  label('零空间   x + y = 0',[-2,2],green,-150,4);
  const p=[2*ease((t-.14)/.58),0];
  if(p[0]<2)fiber(p,green);
  arrow(p,red,7);
  if(p[0]===2){
   const r=ease((t-.72)/.2);
   arrow(mul(r,[1,-1]),green,6,p);
   if(r===1){
    arrow([3,-1],gold,6);
    label('齐次解 (1, −1)',[2.5,-.5],green,122,-12,24);
    label('特解 (2, 0)',p,red,93,-23,24);
    label('解 (3, −1)',[3,-1],gold,-85,48,24);
   }
  }
 }
 ring(target,orange,16);
 if(i<=8)dot(target,orange,8);
 if(q===1||q===0)label(q?'目标 (2, 2)':'目标 (2, 1)',target,orange,110,0);
}
function areaScene(t,many){
 const u=1-ease(t/.23)+ease((t-.42)/.48),T=linear(u);
 grid(T);
 const cells=many?[O,[-3,1],[2,-2],[-1,-1]]:[O];
 for(const a of cells){
  square(v=>T(add(a,v)));
  if(u===0||u===1)label(u===0?'1':'3',T(add(a,[.5,.5])),gold,0,0,24);
 }
 basis(T);
 if(!many){
  label(u===0?'单位正方形':u===1?'面积 = 3':'',[-6,2.4],gold);
  if(t>.9&&!$('formula').textContent.includes('det'))$('formula').innerHTML='A = '+m+tex(String.raw`\det A=3`);
 }
}
function compare(){
 for(const right of [false,true]){
  c.save();c.beginPath();c.rect(right?815:25,0,760,410);c.clip();
  plane(right?1195:405,61);cy=205;
  if(right){movingPlane(1);line(O,[2,2],gold,6)}
  else{grid(A);square(A);basis(A)}
  c.restore();cy=477;
  const rows=right?['B     det B = 0    ·    秩 1','不可逆','无解或无穷多解']:['A     det A = 3    ·    秩 2','可逆','唯一解'];
  rows.forEach((str,j)=>label(str,O,j===0?cyan:j===2?gold:white,0,j*87,35));
 }
}
function eigenGrid(i,t){
 const u=ease((t-.24)/.64);
 const f=i===19?0:i===20?u:1-ease(t/.22)+ease((t-.38)/.53);
 const T=linear(f),Q=([x,y])=>mul(Math.SQRT1_2,[x+y,x-y]),R=v=>T(Q(v));
 if(i===19){
  const rewind=1-ease(t/.24);
  plane();c.globalAlpha=rewind;grid(linear(rewind));c.globalAlpha=1;
  if(u){c.fillStyle='rgba(7,13,19,'+u+')';c.fillRect(0,0,1600,720)}
  c.globalAlpha=u;
 }
 grid(R);c.globalAlpha=1;
 line(mul(-6,U),mul(6,U),red,3);line(mul(-6,V),mul(6,V),green,3);
 if(i===21){
  square(R);
  if(f===1||f===0){
   label(f?'3':'1',R([.5,0]),red,-26,-22);
   label('1',R([0,.5]),green,-22,23);
   label(f?'面积 = 3':'面积 = 1',R(U),gold,118,0,32);
  }
 }else{
  arrow(R(E),red);arrow(R(F),green);const v=i===19?linear(1-ease(t/.24))(X):T(X);
  arrow(v,gold,7);
  label(i===19&&t<.24?'':i===19?'x':f===1?'Ax':'',v,gold,38,22);
 }
}
function render(i,t){
 c.clearRect(0,0,1600,720);
 cx=800;cy=360;unit=88;
 if(i>=19)return eigenGrid(i,t);
 if(i===18)return compare();
 plane();
 if(i===15||i===16)return areaScene(t,i===16);
 if(i===17){
  grid(A);dot(A(X),gold,10);label('b',A(X),gold,30,-24);
  label(t<.45?'x    →    b':'?    →    b',[-5,2],white,0,0,46);return
 }
 if(i>=8&&i<=12){solutions(i,t);return}
 const u=ease((t-.13)/.77);
 if(i===0){
  const v=linear(u)(X);
  line(O,X,dim,3,[8,7]);label('x = (2, −1)',X,dim,56,38);
  arrow(v,gold,8);
  if(u===1)label('b = (3, 0)',v,gold,85,-30);
 }else if(i===1){
  const T=linear(ease((t-.62)/.36));
  const fade=ease((t-.22)/.19);
  if(t<.41){
   arrow(X,gold);arrow([-1,2],green);
   c.globalAlpha=1-fade;
   for(let a=-3;a<=3;a++)for(let b=-2;b<=2;b++)if(a*b!==0)arrow([a,b],'#79d4ef88',2);
   c.globalAlpha=1;
  }
  if(fade){
   c.globalAlpha=fade;
   for(let a=-12;a<=12;a++)for(let b=-8;b<=8;b++)dot(T([a,b]),cyan,4);
   dot(T(X),gold,9);dot(T([-1,2]),green,9);c.globalAlpha=1;
  }
 }else if(i===2){
  // Join the transformed points before replaying the full grid motion.
  const T=linear(1-ease((t-.18)/.32)+ease((t-.55)/.45));
  c.globalAlpha=ease(t/.18);grid(T);c.globalAlpha=1;
  if(t<.33)for(let a=-12;a<=12;a++)for(let b=-8;b<=8;b++)dot(T([a,b]),cyan,4);
  arrow(T(X),gold);dot(T(X),gold,7);
 }else if(i===3||i===4){
  const T=linear(u);grid(T);basis(T);
  if(i===3){
   label(u===1?'Ae₁ = (2, 1)':'e₁',T(E),red,100,3);
   label(u===1?'Ae₂ = (1, 2)':'e₂',T(F),green,-95,-26);
  }else{
   c.globalAlpha=1-ease((t-.89)/.11);const p=T([2,0]);arrow(p,red,4);arrow(T([0,-1]),green,5,p);arrow(T(X),gold);
   label(u===1?'2Ae₁':'2e₁',p,red,48,-12);
   label(u===1?'−Ae₂':'−e₂',mix(p,T(X),.5),green,60,5);
   label(u===1?'Ax':'x',T(X),gold,34,27);c.globalAlpha=1;
  }
 }else if(i===5)inverse(t);
 else if(i===6)rankScene(t);
 else if(i===7)compression(t);
 else{
  const f=i===13?u:ease((t-.32)/.52);
  const T=linear(f);
  grid(T);
  line(mul(-6,U),mul(6,U),red,3);line(mul(-6,V),mul(6,V),green,3);
  if(i===13){
   for(let j=0;j<24;j++){
    const a=j*Math.PI/12;
    if(j%6!==3)arrow(T([Math.cos(a),Math.sin(a)]),'#cedfedaa',2.4);
   }
   for(const k of [-1,1]){arrow(T(mul(k,U)),red);arrow(T(mul(k,V)),green)}
   if(f===1){label('λ = 3',T(U),red,72,0);label('λ = 1',V,green,60,12)}
  }else{
   const a=T(mul(.5,U)),b=mul(1.5,V);
   line(b,add(a,b),red,3,[7,7]);line(O,b,green,3,[7,7]);
   arrow(a,red);arrow(b,green,5,a);arrow(add(a,b),gold,7);
   if(f===0||f===1)label(f===1?'1.5 (1, 1)':'0.5 (1, 1)',a,red,-98,-18);
   label('1.5 (1, −1)',mix(a,add(a,b),.5),green,124,-9);
   if(f===0||f===1)label(f===1?'Ax = (3, 0)':'x = (2, −1)',add(a,b),gold,95,25);
  }
 }
}
// Original and connected positions, followed by the act that introduces each node.
const nodes=[
 ['matrix','矩阵乘法',[350,254],[183,258],1],
 ['area','行列式',[1190,78],[1050,66],2],
 ['rank','秩',[1360,315],[1300,258],2],
 ['system','线性方程组',[960,389],[1050,437],3],
 ['kernel','零空间',[171,445],[434,437],3],
 ['eigen','特征向量',[555,92],[434,66],4]
];
const questions=['向量去哪里？','面积变几倍？','还剩几维？','哪些起点能到达？','谁被送到原点？','哪些方向只伸缩？'];
const notes=['合上书，你会从哪里开始讲？','从一个线性变换出发，试着把它们串起来。','知道两根基向量去了哪里，就能确定整个平面的变化。','同一次变换，行列式记录有向面积的变化，秩告诉我们输出空间的维数。','能否到达，看目标是否在像空间里。能到达时，全部解是零空间的一次平移。','同样的六个知识点，你能沿着其中一条线，讲出它们的联系吗？'];
const cross=[
 [3,'M1140 65 Q1750 243 1150 440','可逆性',1370,148],
 [3,'M1250 330 L1140 410','有解条件',1230,396],
 [3,'M940 456 H545','特解 + 齐次通解',742,448],
 [4,'M530 65 H950','特征值的乘积',742,56]
];
function mapFrame(k,t){
 const a=ease(t/.67),b=ease((t-.33)/.67);
 $('hub').style.opacity=k<0?0:k===0?a:1;
 let paths='',items='';
 nodes.forEach(([id,name,start,end,act],j)=>{
  const active=k>=act,p=act===k?a:active?1:0;
  const [x,y]=mix(start,end,p);
  const opacity=k<0?1:.55+.45*p;
  items+='<g transform="translate('+x+' '+y+')" opacity="'+opacity+'"><use href="#'+page.id+'-'+id+'"/><text class="name" text-anchor="middle" y="65">'+name+'</text></g>';
  if(!active)return;
  const [sx,sy]=mix([742,269],end,j===0||j===2?.185:.29);
  const [ex,ey]=mix([742,269],end,j===0||j===2?.82:y<269?.61:.72);
  const [mx,my]=mix([sx,sy],[ex,ey],.5);
  const v=act===k?b:1;
  paths+='<path d="M'+sx+' '+sy+' L'+ex+' '+ey+'" stroke="#39837b" stroke-width="3" pathLength="1" stroke-dasharray="1" stroke-dashoffset="'+(1-v)+'"/><text class="ask" text-anchor="middle" x="'+mx+'" y="'+(my+7)+'" opacity="'+v+'" style="paint-order:stroke;stroke:#faf7ed;stroke-width:12px">'+questions[j]+'</text>';
 });
 for(const [act,d,msg,x,y] of cross)if(k>=act){
  paths+='<g opacity="'+(act===k?b:1)+'"><path d="'+d+'" fill="none" stroke="#c6714c" stroke-dasharray="7 6" stroke-width="2"/><text x="'+x+'" y="'+y+'" text-anchor="middle" style="font-size:21px;fill:#a74521;paint-order:stroke;stroke:#faf7ed;stroke-width:9px">'+msg+'</text></g>';
 }
 $('links').innerHTML=paths;$('nodes').innerHTML=items;
}
function mapPage(k){
 page.querySelector('h1').innerHTML=k===4?'现在，这些知识<em>联系起来了。</em>':k<0?'每个知识点都听懂了，<em>然后呢？</em>':k===0?'从哪里开始，能把它们<em>串起来？</em>':titles[k-1];
 page.querySelector('aside').textContent=notes[k+1];
}
function mount(id,type,steps,preview){
 const slide=document.createElement('section');
 slide.id=id;
 slide.className='linear';
 slide.innerHTML=document.getElementById(type+'-template').innerHTML
   .replace(/id="(\w+)"/g,'id="'+id+'-$1"').replace(/url\(#/g,'url(#'+id+'-');
 slide.insertAdjacentHTML('beforeend','<i class="fragment marker"></i>'.repeat(steps.length-1));
 document.getElementById('comparison').before(slide);
 const ctx=slide.querySelector('canvas')?.getContext('2d');
 ctx?.scale(1.5,1.5);
 page=slide;
 if(!ctx){
for(let n=-5;n<=5;n++){
 const y=n*30;
 $('mesh').innerHTML+='<path d="M-180 '+(y+90)+'L180 '+(y-90)+'M'+(y-90)+' 180L'+(y+90)+' -180" stroke="#6bd3c8" stroke-width="1.7"/>';
}
 }
 let frame,playing=false,step=0;
 slide.draw=(n,animate)=>{
  cancelAnimationFrame(frame);
  step=n;page=slide;c=ctx;
  const {map,id,act}=steps[n];
  let duration;
  if(map!==undefined){
   mapPage(map);duration=map<0?0:1050;
  }else{
   const [,ms,caption,formula]=scenes[id];duration=ms;
   $('title').textContent=titles[act];
   $('formula').innerHTML=id===6||id===5?infoA:id>=8&&id<=11?infoB:formula;
   $('caption').textContent=caption;
  }
  playing=!!duration&&animate;
  const start=performance.now();
  function tick(time){
   page=slide;c=ctx;
   const t=playing?Math.min(1,Math.max(0,(time-start)/duration)):1;
   if(map!==undefined)mapFrame(map,t);else render(id,t);
   if(t<1)frame=requestAnimationFrame(tick);else playing=false;
  }
  tick(start);
 };
 slide.finish=()=>{if(playing){slide.draw(step,false);return true}};
 slide.draw(preview,false);
}
mount('knowledge','map',[{map:-1},{map:0}],0);
acts.forEach((ids,act)=>{
 mount('act-'+(act+1),'act',ids.map(id=>({id,act})),[3,1,7,3][act]);
 mount('map-'+(act+1),'map',[{map:act+1}],0);
});
})();

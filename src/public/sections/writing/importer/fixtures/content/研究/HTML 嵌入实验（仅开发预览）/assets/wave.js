const canvas=document.querySelector('canvas'),input=document.querySelector('input'),out=document.querySelector('output');
function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight,d=devicePixelRatio||1;
  if(!w)return;
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
  const c=canvas.getContext('2d');c.scale(d,d);
  // Canvas needs resolved colors; a DOM probe resolves light-dark() as well.
  const p=document.createElement('span');p.style.color='var(--ann-border,#aaa)';document.body.append(p);
  c.strokeStyle=getComputedStyle(p).color;c.beginPath();c.moveTo(0,h/2);c.lineTo(w,h/2);c.stroke();
  p.style.color='var(--ann-accent,#345)';c.strokeStyle=getComputedStyle(p).color;p.remove();
  c.lineWidth=2;c.beginPath();for(let x=0;x<=w;x++){const y=h/2-0.37*h*Math.sin(x/w*4*Math.PI+Number(input.value));if(x===0)c.moveTo(x,y);else c.lineTo(x,y);}c.stroke();
  out.value=Number(input.value).toFixed(2);
}
input.addEventListener('input',draw);document.querySelector('button').onclick=()=>{input.value=0;draw();};new ResizeObserver(draw).observe(canvas);matchMedia('(prefers-color-scheme: dark)').addEventListener('change',draw);draw();

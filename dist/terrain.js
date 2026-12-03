const canvas=document.querySelector('#terrain');
function draw(){
  const {width:w,height:h}=canvas.getBoundingClientRect();
  const ratio=Math.min(devicePixelRatio||1,2);
  canvas.width=w*ratio;canvas.height=h*ratio;
  const ctx=canvas.getContext('2d');
  ctx.scale(ratio,ratio);
  const scale=Math.min(w/610,h/250);
  ctx.translate(w/2-290*scale,h/2-122*scale);ctx.scale(scale,scale);
  // Draw a folded survey map in perspective, then trace elevation contours.
  const height=(x,y)=>0.36*Math.sin(3*x-4*y)+0.26*Math.cos(6*y+2*x)+0.16*Math.sin(8*x+4*y)+0.12*Math.cos(14*x-8*y);
  const folds=[0,0.334,0.667,1];
  const lift=x=> x<folds[1]?x*60:x<folds[2]?20-(x-folds[1])*82:-7.3+(x-folds[2])*43;
  const point=(x,y)=>[93+340*x+116*y,105-81*x+108*y-lift(x)];
  const poly=(points,fill,stroke)=>{
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill();} if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
  };
  ctx.lineWidth=1;
  for(let i=0;i<3;i++){
    const a=folds[i],b=folds[i+1],corners=[point(a,0),point(b,0),point(b,1),point(a,1)];
    poly(corners.map(([x,y])=>[x,y+10]),'#302c66','#6c60a8');
    const g=ctx.createLinearGradient(...point(a,1),...point(b,0));
    g.addColorStop(0,['#58548e','#7567b3','#655a9b'][i]);g.addColorStop(1,['#a598d5','#524d8e','#a399d3'][i]);
    poly(corners,g,'#c2b9eb');
  }
  const n=48;
  for(let k=-20;k<=20;k++){
    const z=k/20;
    ctx.beginPath();
    for(let a=0;a<n;a++)for(let b=0;b<n;b++){
      const x=a/n,y=b/n,t=1/n,c=[[x,y],[x+t,y],[x+t,y+t],[x,y+t]];
      const v=c.map(([xx,yy])=>height(xx,yy));let hits=0;
      for(let j=0;j<4;j++){
        const l=(j+1)%4;
        if((v[j]>z)===(v[l]>z)) continue;
        const u=(z-v[j])/(v[l]-v[j]);const p=point(c[j][0]+u*(c[l][0]-c[j][0]),c[j][1]+u*(c[l][1]-c[j][1]));
        if(hits++%2===0)ctx.moveTo(...p);else ctx.lineTo(...p);
      }
    }
    ctx.strokeStyle=k%4===0?'#ded6ffb8':'#e8defb64';ctx.lineWidth=k%4===0?0.95:0.65;ctx.stroke();
  }
  const pts=[[.10,.63],[.46,.38],[.79,.53]].map(p=>point(...p));
  ctx.beginPath();ctx.moveTo(...pts[0]);ctx.bezierCurveTo(240,174,216,95,...pts[1]);ctx.bezierCurveTo(338,68,345,127,...pts[2]);
  ctx.strokeStyle='#332f68';ctx.lineWidth=4.5;ctx.stroke();ctx.setLineDash([4,4]);ctx.lineWidth=2;ctx.strokeStyle='#f8f6ff';ctx.stroke();ctx.setLineDash([]);
  function pin([x,y],size,color,shade){
    ctx.save();ctx.translate(x,y);ctx.scale(size,size);
    ctx.fillStyle='#25204466';ctx.beginPath();ctx.ellipse(6,2,15,5,-0.12,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-5,-5,-18,-18,-18,-29);ctx.bezierCurveTo(-18,-53,17,-53,17,-29);ctx.bezierCurveTo(17,-19,6,-5,0,0);
    const g=ctx.createLinearGradient(-18,-35,18,-16);g.addColorStop(0,color);g.addColorStop(1,shade);ctx.fillStyle=g;ctx.fill();
    ctx.beginPath();ctx.arc(0,-29,6.5,0,Math.PI*2);ctx.fillStyle='#282449';ctx.fill();ctx.restore();
  }
  pin(pts[0],.62,'#e2dcff','#aca2e5');pin(pts[1],.76,'#aaa4fe','#8b83e4');pin(pts[2],1.14,'#edffb6','#b4db78');
  // Small registration crosses sit around the map's extent.
  ctx.strokeStyle='#b2a8ce66';ctx.lineWidth=1;
  for(const [x,y] of [[58,67],[201,41],[525,57],[489,196],[129,208]]){
    ctx.beginPath();ctx.moveTo(x-3,y);ctx.lineTo(x+3,y);ctx.moveTo(x,y-3);ctx.lineTo(x,y+3);ctx.stroke();
  }
}
new ResizeObserver(draw).observe(canvas);


export async function paletteFromImage(source){
 const image=new Image();image.src=source;await image.decode();const canvas=document.createElement('canvas');canvas.width=96;canvas.height=96;const g=canvas.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(0,0,96,96);const ratio=Math.min(96/image.naturalWidth,96/image.naturalHeight);g.drawImage(image,(96-image.naturalWidth*ratio)/2,(96-image.naturalHeight*ratio)/2,image.naturalWidth*ratio,image.naturalHeight*ratio);
 const pixels=g.getImageData(0,0,96,96).data,counts=new Map();for(let i=0;i<pixels.length;i+=16){const r=pixels[i],g=pixels[i+1],b=pixels[i+2];if(Math.max(r,g,b)>245&&Math.min(r,g,b)>245||Math.max(r,g,b)<20)continue;const key=[r,g,b].map(n=>Math.min(255,Math.round(n/32)*32));const saturation=Math.max(...key)-Math.min(...key);if(saturation<18)continue;const hex='#'+key.map(n=>n.toString(16).padStart(2,'0')).join('');counts.set(hex,(counts.get(hex)||0)+1);}
 return [...counts].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([hex])=>hex);
}
export function makeLogo(name,subtitle,color,shape='circle'){
 const c=document.createElement('canvas');c.width=c.height=720;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,720,720);g.fillStyle=color;
 if(shape==='circle'){g.beginPath();g.arc(360,320,235,0,Math.PI*2);g.fill();}else{g.beginPath();g.roundRect(130,90,460,460,90);g.fill();}
 g.fillStyle='#fff';g.textAlign='center';g.font='bold 255px Arial';g.fillText(name.trim().slice(0,2).toUpperCase(),360,410,400);g.fillStyle=color;g.font='bold 33px Arial';g.fillText(name.trim().slice(0,28),360,635,650);if(subtitle){g.font='21px Arial';g.fillText(subtitle.trim().slice(0,45),360,675,660);}return c.toDataURL('image/png');
}

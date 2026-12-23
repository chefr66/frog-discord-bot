const {createCanvas,Path2D}=require('@napi-rs/canvas');
const {H,M,date}=require('./stats.cjs');
const ink='#152e25',paper='#f6edd4',red='#ad3d25',sage='#8a9b79';
function duration(n=0){
 if(!n)return '—';
 if(n<M)return '< 1 мин';
 return (n>=H?Math.floor(n/H)+' ч ':'')+Math.floor(n%H/M)+' мин'
}
const stamp=t=>date(t).split('-').reverse().join('.');
function newspaper(rows,start,end,test=false){
 const c=createCanvas(1440,1610),x=c.getContext('2d');
 function rect(a,b,w,h,color=ink){x.fillStyle=color;x.fillRect(a,b,w,h)}
 function line(a,b,u,v,w=2,color=ink){x.strokeStyle=color;x.lineWidth=w;x.beginPath();x.moveTo(a,b);x.lineTo(u,v);x.stroke()}
 function oval(a,b,w,h,color=ink,angle=0){x.fillStyle=color;x.beginPath();x.ellipse(a,b,w,h,angle,0,Math.PI*2);x.fill()}
 function draw(path,color=ink,stroke=0){const p=new Path2D(path);x.fillStyle=color;x.fill(p);if(stroke){x.strokeStyle=ink;x.lineWidth=stroke;x.stroke(p)}}
 function text(s,a,b,size,width,align='left',color=ink,font='bold',family='Georgia'){
 x.font=font+' '+size+'px "'+family+'", "Segoe UI Emoji", Arial';x.textAlign=align;x.fillStyle=color;
 let v=String(s).replace(/[\r\n]/g,' ');
 if(x.measureText(v).width>width*1.35){while(v.length&&x.measureText(v+'…').width>width*1.28)v=v.slice(0,-1);v+='…'}
 x.fillText(v,a,b,width)
 }
 const label=(s,a,b,w,align='left',color=ink)=>text(s,a,b,24,w,align,color,'bold','Arial');
 let seed=812;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 rect(0,0,1440,1610,paper);
 rect(54,47,1332,6);rect(54,59,1332,2);
 label(test?'ПРОБНЫЙ ВЫПУСК':'ВОСКРЕСНЫЙ ВЫПУСК',56,100,390,'left',red);
 text('Еженедельник Лягушачьего отряда',720,100,28,530,'center',ink,'italic');
 label(stamp(start)===stamp(end-1)?stamp(start):stamp(start)+' — '+stamp(end-1),1384,100,382,'right');
 rect(54,121,1332,2);
 text('Болотные вести',720,279,165,1335,'center',ink,'bold');
 rect(54,312,1332,7);rect(54,326,1332,2);
 const total=k=>rows.reduce((n,r)=>n+(r.s[k]||0),0);
 const games=new Map(),pairs=[];
 for(const a of rows){
 for(const [k,v] of Object.entries(a.s.titles))games.set(k,(games.get(k)||0)+v);
 for(const b of rows)if(a.id<b.id&&a.s.peers[b.id])pairs.push([a.name+' и '+b.name,a.s.peers[b.id]])
 }
 const first=items=>[...items].sort((a,b)=>b[1]-a[1])[0];
 const game=first(games),duo=first(pairs);
 const lead=k=>first(rows.filter(r=>r.s[k]).map(r=>[r.name,r.s[k]]));
 const peak=Math.max(0,...rows.map(r=>r.s.peak||0));
 const count=rows.filter(r=>r.s.days).length;
 // Engraved pond scene.
 x.save();x.translate(54,359);x.beginPath();x.rect(0,0,744,510);x.clip();
 oval(394,225,182,182,red);
 for(let j=120;j<335;j+=9)rect(0,j,744,1+(j-120)/60,paper);
 for(let i=0;i<34;i++)rect(rand()*744,rand()*210,rand()*110,2,ink);
 for(let i=0;i<100;i++){const a=rand()*744;oval(a,339,rand()*55,rand()*70,ink)}
 rect(0,339,744,171,sage);
 for(let i=0;i<150;i++)rect(rand()*744,339+rand()*172,rand()*114,rand()*4,i%3?ink:paper);
 for(const side of [0,1]){
 x.save();if(side){x.translate(744,0);x.scale(-1,1)}
 for(let j=0;j<20;j++){
 const a=rand()*96,b=rand()*224+110,d=rand()*130-55;
 draw('M'+a+' 475 Q'+(a+30)+' 300 '+(a+d)+' '+b+' Q'+(a+60)+' 300 '+(a+12)+' 480');
 if(j%5===0)oval(a+d,b,10,49,ink,-d/290)
 }x.restore()
 }
 oval(377,465,296,37);oval(374,455,284,33,sage);
 oval(370,359,206,117);oval(370,335,163,122,sage);
 for(const a of [266,475]){oval(a,173,82,86);oval(a,173,73,78,sage)}
 oval(370,224,202,105);oval(370,220,194,98,sage);
 oval(370,250,169,63,paper);
 for(const a of [266,475]){
 oval(a,167,61,60);oval(a,167,54,53,paper);oval(a,177,34,32);oval(a-10,163,9,9,paper);
 x.beginPath();x.arc(a,175,71,0,7);x.lineWidth=7;x.strokeStyle=ink;x.stroke()
 }
 line(337,167,404,167,7);
 for(const a of [351,389])oval(a,210,4,7);
 draw('M228 232 Q365 293 513 232 Q378 310 228 232');
 for(let i=0;i<40;i++){const a=rand()*68;oval(i%2?211+a:530-a,215+rand()*15,rand()*3,2)}
 draw('M110 260 L366 310 L618 259 L589 436 L370 476 L149 435Z',paper,9);
 line(366,310,370,476,5);
 for(const side of [0,1]){
 x.save();x.translate(side?385:147,side?324:286);x.transform(1,side?-.19:.19,0,1,0,0);
 if(!side)text('ВЕСТИ',100,39,42,188,'center');
 else rect(4,1,188,12);
 for(let j=side?2:5;j<14;j++){rect(18,j*10,74,4);rect(100,j*10,80,4)}
 x.restore();
 for(let j=0;j<3;j++){const a=side?604:135;oval(a,349+21*j,36-j*3,15);oval(a,349+21*j,31-j*3,10,sage)}
 }
 x.restore();
 rect(54,359,744,4);rect(54,866,744,4);
 label('С В Я З Ь   С   Б Е Р Е Г О М',843,397,525,'left',red);
 text('В эфире',838,504,85,533);
 text(duration(total('voice')),838,612,95,537,'left',red);
 text('Суммарное время участников',843,675,34,530,'left',ink,'italic');
 text('в голосовых каналах',843,719,34,530,'left',ink,'italic');
 rect(843,760,538,2);
 label('ПИК В ОДНОМ ВОЙСЕ',843,822,395);
 text(peak||'—',1376,833,61,118,'right');
 rect(54,902,1332,4);
 const numbers=[[count,'АКТИВНЫХ УЧАСТНИКОВ'],[total('messages'),'СООБЩЕНИЙ'],[rows.reduce((n,r)=>n+r.s.badges.length,0),'НОВЫХ НАГРАД'],[duration(total('game')),'ВРЕМЯ В ИГРАХ']];
 numbers.forEach(([n,k],j)=>{const a=54+333*j;if(j)rect(a,933,2,104);text(n,a+166,987,57,302,'center');label(k,a+166,1030,294,'center')});
 rect(54,1064,1332,4);
 const cols=[['Голоса болота',[['Король болота',lead('voice')],['Ночной гоблин',lead('night')],['Одинокая жаба',lead('solo')],['Неразлучники',duo]]],['Игры и общение',[['Игра недели',game],['Игроман',lead('game')],['Главный балабол',lead('messages')],['Самый долгий заход',lead('session')]]]];
 rect(719,1095,2,370);
 cols.forEach(([title,items],j)=>{
 const a=55+j*697;text(title,a,1140,48,628);rect(a,1160,630,3);
 items.forEach(([k,item],i)=>{
 const b=1200+75*i;
 text(k,a,b,26,595,'left',red,'italic');
 text(item?.[0]||'—',a,b+35,32,423);
 if(item)text(k==='Главный балабол'?item[1]:duration(item[1]),a+626,b+35,29,183,'right',ink,'normal')
 })
 });
 rect(54,1489,1332,5);rect(54,1499,1332,2);
 text('Учтены войсы и игры за время работы бота. Время московское.',56,1547,26,1050,'left',ink,'italic');
 label('frog-bot   /   01',1382,1547,275,'right',red);
 for(let i=0;i<80000;i++){x.fillStyle=i%2?'#361f0c12':'#fffad41a';x.fillRect(rand()*1440,rand()*1610,1.5,1.5)}
 return c.toBuffer('image/png')
}
module.exports={newspaper};

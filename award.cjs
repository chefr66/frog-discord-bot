const {createCanvas,Path2D}=require('@napi-rs/canvas');
const {H,date,awards}=require('./stats.cjs');
const tiers={
 50:['Обычное','#bbccc6'],100:['Необычное','#aedd86'],150:['Редкое','#81c9fa'],
 250:['Эпическое','#d6aeff'],350:['Легендарное','#ffcc62'],500:['Мифическое','#ff9079']
};
function condition(a){
 const n=a.limit,h=n/H+' ч';
 return {
 voice:h+' в голосовых каналах',joins:n===1?'Первый вход в голосовой канал':'Подключений к войсам — '+n,
 session:h+' в войсе без перерыва',alone:h+' в войсе в одиночестве',companyDay:h+' в компании за сутки',
 night:h+' в войсе с полуночи до шести утра',deep:h+' в войсе с 03:00 до 06:00',dawn:'Два часа в войсе с 05:00 до 07:00',
 nightStreak:'Семь ночей подряд в войсе',morning:'Вход в войс с 06:00 до 07:00',
 messages:n===1?'Первое сообщение в чате':'Сообщений в чате — '+n,media:'Сообщений с медиа — '+n,
 popular:'Реакции разных людей на одно сообщение — '+n,crowd:h+' в войсе вчетвером или больше',
 duo:h+' вместе с одним и тем же участником',game:h+' в играх',favorite:h+' в одной игре',
 dota:h+' в Dota 2',gta:h+' в GTA V',games:'Разных игр — '+n,streak:'Дней активности подряд — '+n,
 return:'Возвращение после 30 дней тишины',bounce:'Шесть входов в войс за десять минут',
 last:'Последний в войсе после компании из пяти',streamWeek:h+' демонстрации экрана за неделю',
 fridays:'Четыре пятничных вечера подряд в войсе',gang:'Семь дней подряд одной компанией'
 }[a.key]
}
function awardCard(name,a,t,test=false){
 const [tier,accent]=tiers[a.xp],gold='#f3cd81',white='#fff4d6',ink='#092d28',green='#a1cc89';
 const c=createCanvas(1200,540),x=c.getContext('2d');
 function oval(u,v,w,h,col,rot=0){x.fillStyle=col;x.beginPath();x.ellipse(u,v,w,h,rot,0,Math.PI*2);x.fill()}
 function path(d,col){x.fillStyle=col;x.fill(new Path2D(d))}
 function line(u,v,w,h,col=gold){x.fillStyle=col;x.fillRect(u,v,w,h)}
 function type(str,u,v,size,width,color=white,font='bold',family='Georgia',align='left'){
 x.font=font+' '+size+'px "'+family+'","Segoe UI Emoji",Arial';x.textAlign=align;x.fillStyle=color;
 let s=String(str).replace(/[\r\n]/g,' ');
 while(size>26&&x.measureText(s).width>width)x.font=font+' '+(--size)+'px "'+family+'","Segoe UI Emoji",Arial';
 if(x.measureText(s).width>width){const chars=Array.from(s);while(chars.length&&x.measureText(chars.join('')+'…').width>width)chars.pop();s=chars.join('')+'…'}
 x.fillText(s,u,v,width)
 }
 const bg=x.createRadialGradient(250,238,12,250,238,960);
 bg.addColorStop(0,'#286358');bg.addColorStop(.52,'#103a33');bg.addColorStop(1,'#061f1e');line(0,0,1200,540,bg);
 for(let j=0;j<90;j++){x.save();x.translate(247,260);x.rotate(j*Math.PI/45);path('M0 0 L550 -5 L550 5Z','#f4e3ad09');x.restore()}
 for(const r of [18,26]){x.strokeStyle=gold;x.lineWidth=r===18?3:1;x.strokeRect(r,r,1200-2*r,540-2*r)}
 function star(a,b,s,col){x.save();x.translate(a,b);x.scale(s,s);path('M0 -1 Q.1 -.1 1 0 Q.1 .1 0 1 Q-.1 .1 -1 0 Q-.1 -.1 0 -1',col);x.restore()}
 for(const u of [26,1174])for(const v of [26,514])star(u,v,17,gold);
 for(const side of [-1,1]){
 x.save();x.translate(246,246);x.scale(side,1);
 path('M17 204 Q232 135 151 -86 Q240 144 18 211Z',gold);
 for(let j=0;j<12;j++){
 const z=j*.155-.36,u=Math.cos(z)*170,v=Math.sin(z)*198;
 oval(u+11,v,23,7,gold,z-.72);oval(u-12,v-2,20,6,gold,z+.85)
 }
 path('M15 144 L103 117 L133 228 L79 210 L41 243Z',accent);
 x.restore()
 }
 oval(246,246,152,152,gold);oval(246,246,145,145,ink);oval(246,246,138,138,accent);oval(246,246,134,134,ink);
 for(let j=0;j<64;j++){const z=j*Math.PI/32;oval(246+125*Math.cos(z),246+125*Math.sin(z),2,2,gold)}
 oval(246,276,101,68,green);oval(246,303,82,39,'#e4e6ab');
 for(const u of [192,300]){oval(u,222,45,46,green);oval(u,222,34,35,white);oval(u,224,22,25,ink);oval(u-6,215,7,7,white)}
 path('M167 267 Q246 302 325 267 Q246 335 167 267',ink);
 path('M214 298 Q246 282 278 298 Q246 312 214 298','#ee9572');
 for(const u of [235,257])oval(u,257,3,5,ink);
 for(const u of [165,327])oval(u,258,10,5,'#ea9972');
 path('M201 181 L183 115 L221 138 L246 86 L271 138 L309 115 L291 181Z',gold);
 line(201,184,90,6,gold);for(const [u,v] of [[183,115],[246,86],[309,115]])oval(u,v,7,7,white);
 star(246,151,16,ink);star(109,106,16,gold);star(383,106,16,gold);star(246,423,13,gold);
 type(test?'ТЕСТОВОЕ ДОСТИЖЕНИЕ':'ДОСТИЖЕНИЕ ПОЛУЧЕНО',480,100,24,490,gold,'bold','Arial');
 type('№ '+String(awards.indexOf(a)+1).padStart(2,'0'),1125,100,23,110,gold,'bold','Georgia','right');
 line(480,123,645,1,gold);
 type(tier.toUpperCase(),480,180,25,610,accent,'bold','Arial');
 type(a.name,476,265,76,659);
 type(condition(a),480,325,35,650,white,'italic');
 line(480,366,645,1,gold);
 type(name,480,422,36,422);type('+'+a.xp+' XP',1125,424,45,205,accent,'bold','Georgia','right');
 type(test?'ОБРАЗЕЦ   /   БЕЗ НАЧИСЛЕНИЯ XP':'ЛЯГУШАЧИЙ ОТРЯД',480,468,20,440,gold,'bold','Arial');
 type(date(t).split('-').reverse().join('.'),1125,468,21,200,gold,'normal','Georgia','right');
 return c.toBuffer('image/png')
}
function awardFile(name,a,t,test=false){
 return {attachment:awardCard(name,a,t,test),name:'award-'+(awards.indexOf(a)+1)+'.png',description:[test?'Тестовый образец':name,a.name,tiers[a.xp][0],condition(a),test?'Без начисления XP':'+'+a.xp+' XP'].join(' · ')}
}
module.exports={awardFile,condition};

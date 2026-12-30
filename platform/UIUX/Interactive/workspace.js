// Local, synthetic demo. Changes live only for this browser tab.
const space=$('#space'), dashboard=$('main'), nav=$('nav')
const urls={8:'queue',16:'overview',17:'report'}
const href=n=>'#'+(urls[n]||n)
const title=n=>n===1?'Đăng nhập':screens[n][2]
const escapeText=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const chunk=(list,n)=>Array.from({length:Math.floor(list.length/n)},(_,i)=>list.slice(i*n,i*n+n))
const state={role:'Quản lý',rate:80,amount:108,events:[],feedback:'',memo:'Cần đối chiếu khoản trễ KV-2068.',reason:'Giảm gánh nặng trả hàng tháng',draft:{},status:'',pending:[],runs:3}
let page,a,timer
function toast(message){
 clearTimeout(timer)
 $('#toast').textContent=message
 $('#toast').hidden=false
 timer=setTimeout(()=>$('#toast').hidden=true,3500)
}
const link=(n,label=title(n),primary=false)=>`<a class="btn ${primary?'primary':''}" href="${href(n)}">${label}${primary?icon('ArrowRight'):''}</a>`
const btn=(id,label,primary=false)=>`<button type="button" class="btn ${primary?'primary':''}" data-do="${id}">${label}</button>`
const card=(name,body)=>`<article class="panel"><h2>${name}</h2>${body}</article>`
const pair=(x,y)=>`<section class="pair">${x}${y}</section>`
const info=list=>`<dl>${chunk(list,2).map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`
const note=(head,body)=>`<div class="callout"><strong>${head}</strong><p>${body}</p></div>`
const field=(label,name,value,type='text')=>`<label>${label}<input required name="${name}" type="${type}" ${name==="demo"||name==="user"?"readonly":""} value="${escapeText(value)}" ${type==='number'?'min="1" step="1"':''}></label>`
const select=(label,name,values,value)=>`<label>${label}<select name="${name}">${values.map(v=>`<option ${v===value?'selected':''}>${v}</option>`).join('')}</select></label>`
const numeric=v=>/tiền|rủi ro|thu|thiếu|vốn|trả|dư nợ|triệu|regret|hạn mức|tỷ lệ|số khoản/i.test(v)?'numeric':''
const tone=v=>/Quá hạn|ngày$|Thiếu dữ liệu|Chậm|Cần theo|khóa/.test(v)?'warning':/Thẩm định|Chờ|Bổ sung/i.test(v)?'reviewing':/Đủ căn|Giữ nguyên|Đã trả|Sẵn sàng|Hoạt động/.test(v)?'good':''
const table=(cols,rows,action='',chosen=-1)=>`<div class="gridtable"><table><thead><tr>${cols.map(c=>`<th class="${numeric(c)}">${c}</th>`).join('')}</tr></thead><tbody>${rows.map((row,i)=>`<tr class="${i===chosen?'chosen':''}" ${action?`data-do="${action}:${i}"`:''}>${row.map((cell,j)=>`<td class="${numeric(cols[j])}" data-label="${cols[j]}">${!j&&action?`<button type="button">${cell}</button>`:j===cols.length-1?`<span class="pill ${tone(cell)}">${cell}</span>`:cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
const mainMenu=[[16,'Tổng quan','LayoutGrid'],[2,'Công việc','ClipboardList'],[3,'Khách hàng','Users'],[5,'Hồ sơ','Layers'],[8,'Hàng đợi','Clock'],[13,'Khoản vay','Wallet'],[17,'Báo cáo','ChartNoAxesCombined']]
const adminMenu=[[20,'Truy cập','ShieldCheck'],[21,'Mô hình','Layers'],[22,'Hệ thống','SlidersHorizontal']]
const logo=nav.firstElementChild.outerHTML
function menu(){
 let items=page>=20?adminMenu:mainMenu
 if(state.role==='Nhân viên tín dụng'&&page<20)items=items.filter(([n])=>![8,16,17].includes(n))
 if(state.role==='Ban lãnh đạo'&&page<20)items=items.filter(([n])=>[13,16,17].includes(n))
 const active=({4:3,6:5,7:5,9:5,10:8,12:5,14:13,15:13,18:17,19:17})[page]||page
 nav.hidden=page===1||page===11
 nav.innerHTML=logo+items.map(([n,l,i])=>`<a href="${href(n)}" ${active===n?'aria-current="page"':''}>${icon(i)}${l}</a>`).join('')+`<button data-do="menu">${icon('PanelsTopLeft')}Tất cả</button><a href="#1" title="Đổi vai trò">${icon('UserRound')}Tài khoản</a>`
}
function directory(){
 show('22 màn hình',`<section class="directory">${Object.keys(screens).slice(1).map(n=>link(+n,`${n.padStart(2,'0')} · ${title(+n)}`)).join('')}</section>`)
}
const paths={2:[6,5],3:[6,5],4:[6,3],5:[6,3],6:[0,5],7:[9,12],9:[0,7],10:[0,9],11:[12],12:[7,4],13:[15],14:[15,13],15:[14,13],17:[19,18],18:[8,17],19:[13,17],20:[21,22],21:[22,20],22:[21]}
function shell(body){
 const [primary,back]=paths[page]
 const kpi=chunk(a.slice(6,14),2)
 if(page===9||page===10)kpi[1][1]=page===10?state.rate*1.2+' triệu ₫':a[9]
 if(page===11&&state.status&&state.status!=='Đã duyệt'){kpi[0][1]=kpi[2][1]='Chưa xác nhận'}
 else if(page===11){ kpi[0][1]=state.amount+' triệu ₫';kpi[2][1]=(150-state.amount)+' triệu ₫' }
 if(page===12){kpi[0][1]=kpi[1][1]=String(state.runs).padStart(2,'0');kpi[2][1]=state.status==='Từ chối'?'Không cấp':state.status==='Đã duyệt'||state.feedback?state.amount+' triệu ₫':'Chưa xác nhận';kpi[3][1]=state.feedback||'Chưa ghi nhận'}
 if(page===6&&state.draft.base)kpi[2][1]=money(state.draft.base/1e6)
 space.innerHTML=`<header><div class="top"><strong>${icon('Landmark')} ${a[0]}</strong><span class="demo">Mô phỏng</span><span class="date">${page===11?'Báo giá minh họa':'Đối soát · 13/12/2026'}</span></div>
 <div class="hero"><div><h1>${a[2]}</h1><p>${page===6?'Nguyễn Minh Khang · KH-10826':a[3].replace('Phiên bản 03','Phiên bản '+String(state.runs).padStart(2,'0'))}</p></div><div class="actions">${back?link(back,a[5]):''}${primary?link(primary,a[4],true):page===10?btn('supplement',a[4]):''}</div></div></header>
 <section class="stats">${kpi.map(([key,val],i)=>`<div><span>${icon(['Layers','Wallet','ChartNoAxesCombined','Clock'][i])}${key}</span><b>${val}</b></div>`).join('')}</section>
 ${body}<p class="note">${page===11?a[14]:'Dữ liệu mô phỏng · Thay đổi chỉ lưu đến khi tải lại trang'}</p>`
}
function openScreen(){
 $('dialog').close()
 page=Number(Object.keys(urls).find(n=>urls[n]===location.hash.slice(1))||location.hash.slice(1))||1
 if(!screens[page]||page<1)page=16
 a=screens[page]
 document.body.dataset.screen=page
 dashboard.hidden=![8,16].includes(page)
 space.hidden=!dashboard.hidden
 space.className=page===1||page===11?'private':''
 if(space.hidden){route(); if(page===8&&state.status)$('#work h2').textContent='HS-10284 · '+state.status}
 else if(page===1)login()
 else shell(content())
 menu()
 document.title=title(page)+' · Tín dụng tiêu dùng'
 window.scrollTo(0,0)
 const h=(space.hidden?dashboard:space).querySelector('h1')
 h.tabIndex=-1
 h.focus({preventScroll:true})
}
function login(){
 space.innerHTML=`<div class="login"><div>${logo}<h1>${a[0]}<br>${a[1]}</h1><p>${a[2]}</p></div>
 ${card(a[4],`<p>${a[5]}</p><form id="login" autocomplete="off">${field(a[6],'user',a[7],'email')}
 <div class="password">${field('Mật khẩu mẫu','demo','demo2026','password')}${btn('reveal','Hiện')}</div>
 ${select('Vai trò','role',['Quản lý',...a.slice(12,15)],state.role)}
 <p>${a[15]}</p><button class="btn primary">Đăng nhập mô phỏng ${icon('ArrowRight')}</button><a class="btn" href="portfolio.html">Tra cứu Home Credit · Dữ liệu gốc</a></form>`)}</div>`
}
function list(){
 const w=[3,20].includes(page)?6:7
 const headers=a.slice(18,18+w)
 const rows=chunk(a.slice(18+w,-2),w)
 if(page===5&&state.status)rows[0][6]=state.status
 if(page===20)state.pending.forEach(i=>rows[i][5]='Chờ duyệt')
 const col=page===13||page===15?5:w-1
 return card(a[14],`<div class="filters">${field('Tìm kiếm','find','','search') +select(headers[col],'filter',['Tất cả',...new Set(rows.map(r=>r[col]))])}
 ${btn('sortList',headers.at(-1)+' ↕')}${btn('clear','Đặt lại')}</div>
 <div id="listing" data-column="${col}">${table(headers,rows,'item')}</div><p id="result" role="status">8 hồ sơ mẫu · ${a.at(-2).split('/')[1]}</p>`)
}
function filterList(){
 const col=+$('#listing').dataset.column
 const q=normalize($('[name=find]').value)
 const value=$('[name=filter]').value
 let count=0
 for(const row of $('#listing tbody').rows){
  row.hidden=!normalize(row.textContent).includes(q)||(value!=='Tất cả'&&row.cells[col].textContent!==value)
  if(!row.hidden)count++
 }
 $('#result').textContent=count?count+' / 8 dòng mẫu':'Không có kết quả. Hãy đổi từ khóa hoặc đặt lại bộ lọc.'
}
function item(i){
 if(!i&&page!==20){location.hash=href(({3:4,5:7,13:14,15:14})[page]);return}
 const row=$('[data-do="item:'+i+'"]')
 const values=[...row.cells].flatMap(c=>[c.dataset.label,c.textContent])
 show(values[3],info(values)+(page===20?btn('access:'+i,'Gửi yêu cầu đổi trạng thái',true):btn('related:'+i,'Xem hồ sơ tín dụng',true)))
}

const defaults={need:150000000,base:120000000,income:32000000,payment:5650000,term:24,interest:12}
const quotes={96:4520000,108:5080000,120:5650000}
const amountAt=rate=>120*rate/100
const tag=(k,v)=>`<p><strong>${k}</strong> · ${v}</p>`
const timeline=events=>`<ol class="timeline">${events.map(([time,name,description])=>`<li><small>${time}</small><strong>${name}</strong><p>${description}</p></li>`).join('')}</ol>`
function compare(){
 const cols=a.slice(15,19), rows=chunk(a.slice(19,43),4)
 const index={80:3,90:2,100:1}[state.rate]
 rows.forEach(row=>row[3]=row[index])
 return table(cols,rows)+note('Mức đang chọn · '+state.rate+'%',state.rate===80?a[44]:state.rate===90?'Trùng khuyến nghị AI. Khoản trả dự kiến 5,08 triệu ₫ mỗi tháng.':'Giữ nguyên phương án cơ sở. Khoản trả dự kiến cao hơn AI 570.000 ₫ mỗi tháng.')
}
function bars(data,max,unit){
 return `<div class="bars">${data.map(([name,n])=>`<button data-do="bar"><span>${name}</span><span class="track"><i style="width:${n*100/max}%"></i></span><b>${n.toLocaleString('vi-VN')} ${unit}</b></button>`).join('')}</div>`
}
function content(){
 const details=(start,end)=>info(a.slice(start,end))
 const grid=(start,width,count,action,chosen)=>table(a.slice(start,start+width),chunk(a.slice(start+width,start+(count+1)*width),width),action,chosen)
 const notice=i=>note(a[i],a[i+1])
 switch(page){
 case 2:return pair(card(a[14],`<div class="actions">${btn('myTasks','Chỉ việc của Hà My')}${link(5,a[45])}</div>`+grid(17,4,6,'related')),card(a[46],timeline(chunk(a.slice(47,56),3))+notice(56)+link(11,a[58],true)))
 case 3:case 5:case 13:case 15:case 20:return list()
 case 4:return pair(card(a[14],details(18,28)+`<h3>${a[28]}</h3>`+grid(29,4,2,'reference')+link(12,a[17])),card(a[41],notice(42)+link(14,a[44])+timeline(chunk(a.slice(45,53),2).map(([v,k])=>[k,v,'']))+link(7,a[53],true)))
 case 6:return pair(card(a[14],`<form id="loan"><div class="fields">${Object.keys(defaults).map((k,i)=>field(a[15+i*2]+(i<4?' (₫)':i===4?' (tháng)':' (%/năm)'),k,state.draft[k]||defaults[k],'number')).join('')}</div>${details(27,35)}<p id="validation" role="alert"></p><div class="actions">${btn('resetLoan','Khôi phục mẫu')}${btn('save',a[35])}<button class="btn primary">${a[36]}</button></div></form>`),card(a[37],details(38,48)+notice(48)+link(14,a[50])+`<p>${a[51]}</p>`))
 case 7:return pair(card(a[15],grid(16,5,7,'level',5)+`<p>${a[56]}</p>`),card(a[57],`<div class="amount">${a[58]}</div><p>${a[59]}</p>`+notice(60)+tag(a[62],a[63]+' · '+a[64])+`<p>${a[65]}</p>`+link(14,a[66])+link(9,a[4],true)))
 case 9:return pair(card(a[14],`<div id="compare">${compare()}</div>`),card(a[45],`<form id="proposal">${select(a[46],'rate',['80%','90%','100%'],state.rate+'%')}${field(a[48],'reason',state.reason)}${field(a[50],'memo',state.memo)}${notice(52)}<button class="btn primary">${a[54]}</button></form>`))
 case 10:return pair(card(a[14],details(15,25)+info([a[25],escapeText(state.reason),a[27],a[28],'Ghi chú',escapeText(state.memo)])+notice(29)+link(14,a[31])+link(7,a[32])+btn('escalate',a[33])),card(a[34],`<form id="decision">${['Theo AI · 108 triệu ₫','Theo nhân viên · '+amountAt(state.rate)+' triệu ₫',a[40],a[42]].map((v,i)=>`<label class="choice"><input type="radio" name="choice" value="${i}" ${!i?'checked':''}>${v}</label>`).join('')}<div id="custom" hidden>${select('Mức có báo giá','custom',['96','108','120'],'108')}</div>${field(a[43],'basis',a[44])}<output class="amount">108.000.000 ₫</output><p>${a[47]}</p><button class="btn primary">Xem lại quyết định</button></form>`))
 case 11:{
  if(state.status&&state.status!=='Đã duyệt')return card('Chưa có phương án được duyệt',link(10,'Quay lại thẩm định'))
  const rows=chunk(a.slice(20,35),3)
  rows[0][2]=money(state.amount)
  rows[1][2]=money(quotes[state.amount]/1e6)
  rows[4][2]=money(150-state.amount)
  return pair(card(a[16],table([a[17],a[18],state.status?a[19]:'Đề nghị mẫu'],rows)+note('Chênh lệch mỗi tháng · '+money((5650000-quotes[state.amount])/1e6),a[36])),card(a[37],`<div class="amount">${rows[1][2]}</div><p>${a[39]}</p>${details(40,44)}<h3>${a[44]}</h3><div class="stack">${a.slice(45).map((v,i)=>btn('response:'+i,v,!i)).join('')}</div>`))
 }
 case 12:return pair(card(a[14],timeline([...state.events,...chunk(a.slice(24,36),3)])),card(a[36],info(['Mã hồ sơ','HS-10284','Mã phân tích','RUN-10284-'+String(state.runs).padStart(2,'0'),...a.slice(43,47)])+note('Chưa giải ngân',state.status||'Đang thẩm định')+link(7,'Mở lần phân tích')+link(11,'Bản tư vấn')))
 case 14:return pair(card(a[14],grid(15,5,6,'record',3)+tag(a[50],a[51])+'<progress max="100" value="60" aria-label="Đã thu kỳ tháng 12"></progress>'),card(a[52],details(53,63)+notice(63)+link(4,a[65])+link(7,a[66],true)))
 case 17:return pair(card(a[14],btn('cumulative','Xem lũy kế')+'<div id="profit">'+profit(false)+'</div>'+notice(35)),card(a[37],details(38,50)+tag('Đối soát','Hoàn tất')+link(19,a[51],true)))
 case 18:return pair(card(a[14],`<p>${a[15]}</p>`+bars([45760,21005,3282,120,0,0].map((n,i)=>[(100-i*10)+'%',n]),55647,'hồ sơ')+notice(35)),card(a[37],details(39,47)+`<h3>${a[47]}</h3>`+details(48,52)+notice(52)+link(21,'Phiên bản mô hình')))
 case 19:return pair(card(a[14],grid(15,4,6,'cohort',1)+notice(43)),card(a[45],`<div id="cohort">${cohort(1)}</div>`+notice(55)+link(15,a[57],true)))
 case 21:return pair(card(a[14],details(15,27)+`<h3>${a[27]}</h3>`+grid(28,4,2,'record',0)),card(a[40],details(41,49)+notice(49)+`<button class="btn" disabled>${a[51]}</button><p>${a[52]}</p>`+link(18,'Xem kiểm định')))
 case 22:return pair(card(a[14],grid(15,4,5,'record',0)+notice(39)),card(a[41],tag(a[42],a[44])+details(45,53)+`<p>${a[53]}</p>`+link(20,a[54])+btn('incident','Xem tác vụ lỗi',true)))
 }
}
function profit(cumulative){
 let total=0
 return bars(chunk(a.slice(21,35),2).map(([n,date])=>[date,cumulative?(total+=Number(n)):+n]),cumulative?2600:500,'triệu ₫')
}
function cohort(i){
 const [name,count,value,pct]=a.slice(19+i*4,23+i*4)
 const delta=(parseFloat(pct.replace(',','.'))-2.5).toLocaleString('vi-VN',{signDisplay:'always',maximumFractionDigits:1})
 return info(['Nhóm',name,'Số khoản',count,'Dư nợ',value,'Trễ ≥ 30 ngày',pct,'Ngưỡng nội bộ','2,5%','Chênh lệch',delta+' điểm %'])
}
function logEvent(name,detail){
 state.events.unshift(['Phiên này',name,escapeText(detail)])
 toast(name)
}
function decisionAmount(){
 const form=$('#decision').elements
 return [108,amountAt(state.rate),Number(form.custom.value),0][form.choice.value]
}
function transition(status,detail,next){
 state.status=status
 state.feedback=''
 logEvent(status,detail)
 location.hash=href(next)
}
document.addEventListener('submit',event=>{
 const form=event.target
 if(!form.id)return
 event.preventDefault()
 const data=Object.fromEntries(new FormData(form))
 if(form.id==='login'){
  state.role=data.role
  location.hash=href({'Quản lý':16,'Nhân viên tín dụng':2,'Ban lãnh đạo':17,'Quản trị viên':20}[data.role])
 }
 if(form.id==='loan'){
  state.draft=data
  if(Object.keys(defaults).some(k=>+data[k]!==defaults[k])){
   $('#validation').textContent=+data.base>+data.need?'Số tiền cơ sở vượt nhu cầu.':'Đã lưu nháp. Chưa có kết quả AI cho dữ liệu mới. Khôi phục mẫu để chạy lại kết quả có sẵn.'
   return
  }
  state.runs++
  transition('Đã phân tích','Phát lại dữ liệu mẫu · RUN-10284-'+String(state.runs).padStart(2,'0'),7)
 }
 if(form.id==='proposal'){
  state.rate=parseInt(data.rate)
  state.reason=data.reason
  state.memo=data.memo
  transition('Chờ duyệt',amountAt(state.rate)+' triệu ₫ · '+state.reason,8)
 }
 if(form.id==='decision'){
  const value=decisionAmount()
  show('Xác nhận quyết định',note(value?money(value):'Không cấp vay',escapeText(data.basis))+btn('cancel','Quay lại')+btn('confirm',value?'Duyệt và mở tư vấn':'Xác nhận không cấp',true))
 }
})
document.addEventListener('input',e=>{
 const el=e.target
 if(['find','filter'].includes(el.name))filterList()
 if(el.name==='rate'){
  state.rate=parseInt(el.value)
  $('#compare').innerHTML=compare()
 }
 if(el.name==='choice'||el.name==='custom'){
  $('#custom').hidden=$('#decision').elements.choice.value!=='2'
  $('output').textContent=money(decisionAmount())
 }
})
document.addEventListener('click',e=>{
 const target=e.target.closest('[data-do]')
 if(!target)return
 const [cmd,arg]=target.dataset.do.split(':'),i=Number(arg)
 switch(cmd){
 case 'menu':directory();break
 case 'reveal':{
  const pw=$('[name=demo]')
  pw.type=pw.type==='text'?'password':'text'
  target.textContent=pw.type==='text'?'Ẩn':'Hiện'
  target.setAttribute('aria-pressed',pw.type==='text')
  break
 }
 case 'myTasks':{
  const mine=target.getAttribute('aria-pressed')!=='true'
  target.setAttribute('aria-pressed',mine)
  target.textContent=mine?'Tất cả việc':'Chỉ việc của Hà My'
  space.querySelectorAll('tbody tr').forEach((row,j)=>row.hidden=mine&&cases[j].owner!=='Hà My')
  break
 }
 case 'item':item(i);break
 case 'related':if(!i)location.hash=href(7);else inspect(cases[i]);break
 case 'access':
  if(!state.pending.includes(i))state.pending.push(i)
  openScreen()
  toast('Đã ghi yêu cầu chờ duyệt trong bản mô phỏng')
  break
 case 'clear':$('[name=find]').value='';$('[name=filter]').selectedIndex=0;filterList();break
 case 'sortList':{
  const body=$('#listing tbody'),dir=target.dataset.sorted==='up'?-1:1
  target.dataset.sorted=dir===1?'up':'down'
  target.textContent=target.textContent.slice(0,-1)+(dir===1?'↑':'↓')
  const last=row=>row.cells[row.cells.length-1].textContent
  ;[...body.rows].sort((x,y)=>dir*last(x).localeCompare(last(y),'vi',{numeric:true})).forEach(row=>body.append(row))
  break
 }
 case 'reference':location.hash=href(i?14:7);break
 case 'save':state.draft=Object.fromEntries(new FormData($('#loan')));toast('Đã lưu nháp trong phiên này');break
 case 'resetLoan':state.draft={};openScreen();break
 case 'level':case 'record':{
  const values=[...target.cells].flatMap(c=>[c.dataset.label,c.textContent])
  show(values[1],info(values.slice(2))+(cmd==='level'?(i>=4?btn('pick:'+i,'So sánh mức này',true):'<p>Không có báo giá cho mức này.</p>'):''))
  break
 }
 case 'pick':state.rate=40+i*10;location.hash=href(9);break
 case 'supplement':case 'escalate':
  show(cmd==='supplement'?'Yêu cầu bổ sung':'Chuyển cấp',field('Lý do','why',cmd==='supplement'?'Xác minh khoản trả kỳ 01/12':'Cần quản lý cấp trên xem xét')+btn('forward:'+cmd,'Xác nhận',true))
  break
 case 'forward':if($('[name=why]').reportValidity())transition(arg==='supplement'?'Chờ bổ sung':'Chuyển cấp',$('[name=why]').value,12);break
 case 'cancel':$('dialog').close();break
 case 'confirm':
  state.amount=decisionAmount()
  transition(state.amount?'Đã duyệt':'Từ chối',money(state.amount)+' · '+$('[name=basis]').value,state.amount?11:12)
  break
 case 'response':
  state.feedback=a[45+i]
  logEvent(state.feedback,'BG-10284 · '+money(state.amount))
  location.hash=href(12)
  break
 case 'bar':show(target.firstElementChild.textContent,`<div class="amount">${target.lastElementChild.textContent}</div><p>${a[14]}</p>`);break
 case 'cumulative':{
  const cumulative=target.textContent==='Xem lũy kế'
  target.textContent=cumulative?'Xem từng ngày':'Xem lũy kế'
  $('#profit').innerHTML=profit(cumulative)
  break
 }
 case 'cohort':
  space.querySelectorAll('tbody tr').forEach(row=>row.classList.toggle('chosen',row===target))
  $('#cohort').innerHTML=cohort(i)
  break
 case 'incident':show(a[44],info(a.slice(43,53))+note(a[39],a[53])+link(21,'Kiểm tra phiên bản'));break
 }
})
window.onhashchange=openScreen
openScreen()

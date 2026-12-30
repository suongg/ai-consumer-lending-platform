const $ = selector => document.querySelector(selector)
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24">${icons[name]}</svg>`
document.querySelectorAll('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)))

// Desktop-v3 S08, in deadline order. Amounts in millions, time in minutes.
const cases = [
 [10284,'Nguyễn Minh Khang',120,'18,4',90,'Hà My',-135],
 [10279,'Trần Gia Hân',85,'26,1',null,'Minh Đức',-48],
 [10265,'Lê Hoàng Nam',200,'7,2',100,'Thu Hà',18],
 [10251,'Phạm Ngọc Mai',65,'15,3',80,'Hà My',36],
 [10248,'Lý Minh Tú',160,'12,8',90,'Hà My',60],
 [10231,'Đặng Thu Trang',90,'9,6',null,'Minh Đức',120],
 [10220,'Phan Đức An',75,'11,2',100,'Thu Hà',180],
 [10213,'Hoàng Thảo Vy',100,'8,4',80,'Thu Hà',300]
].map(([id,name,capital,risk,rate,owner,time]) => ({
 id:'HS-'+id,name,capital,risk,rate,owner,time,
 kind:rate===null?'review':rate===100?'keep':'reduce',
 state:time<0?'late':time<60?'soon':'other'
}))
const groups = {reduce:'Giảm mức vay',review:'Thẩm định',keep:'Giữ nguyên'}
const money = n => (n*1000000).toLocaleString('vi-VN')+' ₫'
const normalize = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d').trim()
function deadline({time,state}){
 const mins=Math.abs(time)
 const hours=Math.floor(mins/60)
 return `<span class="time ${state}">${icon(time<0?'CircleAlert':'Clock')}${time<0?'Quá':'Còn'} ${hours?hours+' giờ ':''}${mins%60?mins%60+' phút':''}</span>`
}
function badge({kind,rate}){
 const symbol={review:'UserRound',reduce:'ArrowDownRight',keep:'Minus'}[kind]
 return `<span class="badge ${kind}">${icon(symbol)}${kind==='reduce'?'Giảm còn '+rate+'%':groups[kind]}</span>`
}
const metrics=[
 ['TrendingUp','Lợi nhuận ròng','2,48 tỷ ₫','↑ 8,8% so với tuần trước','Kế hoạch tuần là 2,60 tỷ ₫. Chi nhánh đã đạt 95,4% kế hoạch.'],
 ['Wallet','Giải ngân','96,4 tỷ ₫','↑ 6,2% so với tuần trước','Tổng số tiền giải ngân tại Chi nhánh Quận 1 từ 07 đến 13/12/2026.'],
 ['CircleAlert','Dư nợ quá hạn từ 30 ngày','2,7%','Vượt ngưỡng 2,5%','Cao hơn ngưỡng theo dõi 0,2 điểm phần trăm. Đây là chỉ số dư nợ, khác với thời hạn xử lý hồ sơ.'],
 ['Sparkles','AI chuyển thẩm định','17,9%','223 / 1.248 hồ sơ đã phân tích','223 hồ sơ cần người thẩm định xem xét. Trong 8 hồ sơ mẫu có 2 trường hợp này.']
]
function show(title,body){
 $('#detail').innerHTML=`<h2 id="title">${title}</h2>${body}<p>Dữ liệu mô phỏng · 13/12/2026</p>`
 $('dialog').showModal()
}
$('#metrics').innerHTML=metrics.map(([symbol,label,value,change])=>
 `<button><span>${icon(symbol)}${label}${icon('ArrowUpRight')}</span><b>${value}</b><small>${change}</small></button>`).join('')
$('#metrics').querySelectorAll('button').forEach((button,i)=>{
 const [,label,value,change,info]=metrics[i]
 button.onclick=()=>show(label,`<div class="amount">${value}</div><strong>${change}</strong><p>${info}</p>`)
})
function inspect(c){
 show(c.name,`<p>${c.id} · ${deadline(c)}</p>
 <dl><dt>Phụ trách</dt><dd>${c.owner}</dd><dt>Vốn cơ sở</dt><dd>${money(c.capital)}</dd>
 <dt>Rủi ro gốc</dt><dd>${c.risk}%</dd><dt>Khuyến nghị AI</dt><dd>${badge(c)}</dd></dl>
 <div class="callout">${c.rate===null?'Chờ thẩm định · Chưa xác nhận mức cấp':`Mức đề xuất · Chưa phê duyệt<div class="amount">${money(c.capital*c.rate/100)}</div>Chênh lệch với vốn cơ sở · ${money(c.capital*(100-c.rate)/100)}`}</div>
 ${c.id==='HS-10284'?'<a href="#7">Phân tích AI →</a> · <a href="#9">So sánh</a> · <a href="#10">Thẩm định</a>':''}`)
}
let filter='all', direction=1
const tabs=[...document.querySelectorAll('[role=radio]')]
const search=$('input')
const queue=()=>location.hash==='#queue'
function render(){
 const pool=queue()?cases:cases.slice(0,4)
 const rows=pool.filter(c=>(filter==='all'||filter===c.state)&&normalize([c.id,c.name,c.owner].join(' ')).includes(normalize(search.value)))
 rows.sort((a,b)=>direction*(a.time-b.time))
 $('tbody').innerHTML=rows.map(c=>`<tr>
 <td><button>${c.name}<small>${c.id}</small></button></td>
 <td>${money(c.capital)}</td><td>${c.risk}%</td><td>${badge(c)}</td>
 <td>${c.owner}</td><td>${deadline(c)}</td><td>${icon('ChevronRight')}</td></tr>`).join('')
 document.querySelectorAll('tbody tr').forEach((row,i)=>row.onclick=()=>inspect(rows[i]))
 $('#empty').hidden=!!rows.length
 $('[role=status]').textContent=`Hiển thị ${rows.length} / ${pool.length} hồ sơ mẫu`
 $('#sort').innerHTML='Thời hạn '+icon(direction===1?'ArrowUp':'ArrowDown')
 $('#sort').parentElement.setAttribute('aria-sort',direction===1?'ascending':'descending')
 tabs.forEach((tab,i)=>{
  const active=filter===tab.value
  tab.tabIndex=active?0:-1
  tab.setAttribute('aria-checked',active)
  if(active) $('.segment').style.setProperty('--index',i)
 })
 $('#chartLabel').textContent=rows.length?'Theo bộ lọc · '+rows.length+' hồ sơ mẫu':'Chưa có dữ liệu phù hợp'
 for(const key in groups){
  const n=rows.filter(c=>c.kind===key).length
  const bar=$('#chart .'+key)
  bar.querySelector('b').textContent=rows.length?n:'—'
  bar.querySelector('i').style.transform='scaleX('+(n/(rows.length||1))+')'
 }
}
$('#chart').innerHTML=Object.entries(groups).map(([key,label])=>`<div class="${key}">${label}<span><i></i></span><b></b></div>`).join('')
tabs.forEach((tab,i)=>{
 tab.onclick=()=>{filter=tab.value;render()}
 tab.onkeydown=e=>{
  const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[e.key]
  if(!delta)return
  e.preventDefault()
  const next=tabs[(i+delta+tabs.length)%tabs.length]
  next.click()
  next.focus()
 }
})
$('#sort').onclick=()=>{direction*=-1;render()}
search.oninput=render
$('#empty button').onclick=()=>{search.value='';tabs[0].click();search.focus()}
const compact=matchMedia('(max-width:700px)')
function layout(){
 const report=location.hash==='#report'
 const work=$('#work')
 if(report) $('#reports').after(work)
 else if(compact.matches) $('header').after(work)
 else $('#metrics').after(work)
}
compact.addEventListener('change',layout)
function route(){
 const report=location.hash==='#report'
 const heading=queue()?'Hàng đợi thẩm định':report?'Báo cáo tuần':'Tổng quan'
 $('h1').textContent=heading
 document.title=heading+' · Chi nhánh Quận 1'
 document.querySelectorAll('nav a').forEach(a=>{
  if(a.hash===(location.hash||'#overview'))a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 })
 $('#work h2').textContent=queue()?'Hồ sơ chờ xử lý':'Hồ sơ ưu tiên'
 $('footer a').hidden=queue()
 $('.cta').href=queue()?'#10':'#queue'
 $('.cta').firstChild.textContent=queue()?'Thẩm định HS-10284 ':'Mở hàng đợi '
 $('main').classList.toggle('report',report)
 $('main').classList.toggle('queue',queue())
 layout()
 filter='all'
 search.value=''
 direction=1
 render()
 window.scrollTo(0,0)
}
document.querySelectorAll('[data-status]').forEach(button=>button.onclick=()=>{
 search.value=''
 filter=button.dataset.status
 render()
 $('#work').scrollIntoView({block:'nearest'})
 tabs.find(tab=>tab.value===filter).focus({preventScroll:true})
})


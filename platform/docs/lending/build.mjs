import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const root=process.env.LENDING_MODULES
const {marked}=await import(root?pathToFileURL(root+'/marked/lib/marked.esm.js').href:'marked')
const {chromium}=await import(root?pathToFileURL(root+'/playwright/index.mjs').href:'playwright')
let nav='',main=''
for(let i=1;i<=9;i++){
const md=fs.readFileSync('0'+i+'.md','utf8')
const t=md.split('\n')[0].slice(2)
nav+='<a href="#c'+i+'">'+t+'</a>'
main+='<section id="c'+i+'">'+marked.parse(md).replace(/<p><img src="([^"]+)" alt="([^"]+)"><\/p>\s*<p>(.*?)<\/p>/g,(_,src,alt,cap)=>{
const b=fs.readFileSync(src)
if(/Syntax Error|An error has occurred|java\.lang\.Exception/.test(b.toString()))throw Error(src)
return '<figure class="f'+src.slice(9,11)+'"><img alt="'+alt+'" src="data:image/svg+xml;base64,'+b.toString('base64')+'"><figcaption>'+cap+' · <a href="'+src+'">SVG</a></figcaption></figure>'
}).replaceAll('<table>','<div class="grid"><table>').replaceAll('</table>','</table></div>')+'</section>'
}
const html=`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Thiết kế hệ thống · AI Consumer Lending Platform</title><style>
*{box-sizing:border-box}body{margin:0;background:#edf4f5;color:#172f34;font:16px/1.58 "Segoe UI",Arial,sans-serif}header{padding:52px 6%;background:linear-gradient(120deg,#063947,#075869 70%,#208984);color:white}header small{letter-spacing:.17em;color:#c8f1f0}header b{display:block;font-size:clamp(26px,4vw,49px);line-height:1.14;margin:18px 0}header span{border-left:4px solid #ffad27;padding-left:12px}main{display:grid;grid-template-columns:235px minmax(0,1fr);max-width:1480px;margin:auto;padding:26px;gap:24px}article{min-width:0}aside{position:sticky;top:18px;align-self:start}nav a,aside>a{display:block;padding:8px 12px;border-bottom:1px solid #d4e1e3;font-size:14px;text-decoration:none}a{color:#075869}nav a:hover,a:focus{background:#c8f1f0}section{background:white;padding:clamp(18px,3vw,50px);margin-bottom:24px;border-radius:15px}h1,h2,h3{color:#075869;line-height:1.24;break-after:avoid}h1{margin:0 0 20px;font-size:30px}h2{margin-top:34px;font-size:23px}li{margin-bottom:8px}figure{margin:25px 0;break-inside:avoid;text-align:center;border:1px solid #d9e5e6;border-radius:10px;padding:15px}figure img{max-width:100%;max-height:90vh;object-fit:contain;cursor:zoom-in}figcaption{font-size:14px;color:#075869;margin-top:12px}.grid,pre{overflow:auto}pre{background:#edf6f5;padding:18px;font-size:14px}table{border-collapse:collapse;width:100%;font-size:14px;line-height:1.45;min-width:680px}th,td{padding:11px 12px;text-align:left;vertical-align:top;border:1px solid #d4e1e3;overflow-wrap:anywhere}th{background:#075869;color:white}tr:nth-child(even){background:#f3f8f8}td:first-child{font-weight:600;color:#075869}dialog{max-width:96vw;max-height:96vh;border:0;padding:12px}dialog::backdrop{background:#072f3ad9}button{position:sticky;left:0;top:0;color:white;background:#075869;border:none;padding:10px 15px;cursor:pointer}dialog img{display:block;min-width:80vw;width:max-content}
@media(max-width:900px){main{display:block;padding:10px}aside{position:static;margin-bottom:20px}}
@page{size:A4;margin:16mm 13mm 18mm}
@media print{body{background:white;font:10pt/1.38 Arial;print-color-adjust:exact}main,article{display:block;padding:0}aside{position:static;margin-top:10mm}aside>a,dialog{display:none}nav a{font-size:12pt}header{padding:15mm 8mm}header b{font-size:28pt}section{padding:0;margin:0;break-before:page}h1{font-size:19pt}h2{font-size:14pt;margin-top:15pt}h3{font-size:12pt}table{min-width:0;font-size:8.6pt;line-height:1.32}td,th{padding:5pt}tr,li,pre{break-inside:avoid}.grid,pre{overflow:visible}pre{white-space:pre-wrap;font-size:9pt}figure{padding:2mm;margin:4mm 0}figure img{max-height:188mm;max-width:100%;width:auto}.f11 img,.f12 img{max-height:173mm}.f09 img{max-height:80mm}.f15 img{max-height:111mm}section#c1,section#c3{font-size:9.4pt;line-height:1.3}#c1 td,#c3 td{padding:3pt}#c1 h2,#c3 h2{margin-top:9pt}#c3 table{font-size:8.3pt}#c1 li,#c3 li{margin-bottom:4px}p{orphans:3;widows:3}figcaption{font-size:9pt}figcaption a{display:none}figcaption{font-size:0}figcaption strong{font-size:10pt}}
</style><body><header><small>THIẾT KẾ HỆ THỐNG &nbsp; / &nbsp; 01</small><b>AI Consumer Lending Platform</b><span>Kiến trúc · Nghiệp vụ · Tích hợp AI · Kế hoạch triển khai</span></header><main><aside><nav>${nav}</nav><a href="blueprint.pdf">↓ Bản PDF</a><a href="#top">↑ Đầu trang</a></aside><article>${main}</article></main><dialog><button>Đóng ×</button><img alt="Sơ đồ phóng to"></dialog><script>const d=document.querySelector('dialog');document.querySelectorAll('figure img').forEach(i=>{i.tabIndex=0;i.onclick=()=>{d.querySelector('img').src=i.src;d.showModal()};i.onkeydown=e=>{if(e.key==='Enter')i.click()}});d.querySelector('button').onclick=()=>d.close()</script></body></html>`
fs.writeFileSync('index.html',html)
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
const page=await browser.newPage()
await page.goto(pathToFileURL(process.cwd()+'/index.html').href)
await page.evaluate(()=>Promise.all([...document.querySelectorAll('figure img')].map(i=>i.decode())))
for(const w of [360,768,1440]){
await page.setViewportSize({width:w,height:900})
console.log(w,await page.evaluate(()=>[document.body.scrollWidth,document.querySelectorAll('section').length,document.querySelectorAll('figure').length,[...document.querySelectorAll('figure img')].filter(x=>!x.naturalWidth).length]))
}
await page.locator('figure img').first().click()
await page.locator('dialog button').click()
await page.evaluate(()=>document.querySelector("dialog").remove())
await page.pdf({path:'blueprint.pdf',printBackground:true,preferCSSPageSize:true,displayHeaderFooter:true,headerTemplate:'<div></div>',footerTemplate:'<div style="font:9px Arial;color:#075869;width:100%;margin:0 13mm">AI CONSUMER LENDING PLATFORM &nbsp; / &nbsp; V1.0 <span style="float:right"><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>'})
}finally{await browser.close()}
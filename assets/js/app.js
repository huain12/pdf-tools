"use strict";
/* PDF Tools Hub — all processing local in browser. pdf-lib (MIT) + PDF.js (Apache-2.0). */
(function(){
var root=document.documentElement;
var saved=localStorage.getItem("pth-theme");
if(saved)root.setAttribute("data-theme",saved);
document.addEventListener("click",function(e){
 if(e.target.id==="themeBtn"){var t=root.getAttribute("data-theme")==="dark"?"light":"dark";root.setAttribute("data-theme",t);localStorage.setItem("pth-theme",t);}
 if(e.target.id==="menuBtn"){var n=document.getElementById("mainNav");if(n)n.classList.toggle("open");}
});
var search=document.getElementById("toolSearch");
if(search){search.addEventListener("input",function(){
 var q=search.value.toLowerCase(),any=false;
 document.querySelectorAll("[data-tool-card]").forEach(function(c){
  var show=c.textContent.toLowerCase().indexOf(q)>-1;c.style.display=show?"":"none";if(show)any=true;});
 var nr=document.getElementById("noResults");if(nr)nr.style.display=any?"none":"block";
 document.querySelectorAll("[data-sec]").forEach(function(s){
  var vis=false;s.querySelectorAll("[data-tool-card]").forEach(function(c){if(c.style.display!=="none")vis=true;});
  s.style.display=vis?"":"none";});
});}

var box=document.querySelector("[data-tool]");
if(!box)return;
var tool=box.getAttribute("data-tool");
var drop=box.querySelector(".drop"),input=box.querySelector("input[type=file]"),
 status=box.querySelector(".status"),prog=box.querySelector("progress"),
 results=box.querySelector(".results"),thumbsEl=box.querySelector(".thumbs"),
 listEl=box.querySelector(".filelist"),runBtn=box.querySelector("[data-run]"),
 resetBtn=box.querySelector("[data-reset]");
var files=[],pdfDoc=null,pdfBytes=null,pageOrder=[],selected={};
var MAXMB=60;
if(window.pdfjsLib){pdfjsLib.GlobalWorkerOptions.workerSrc="../assets/vendor/pdf.worker.min.js";}

function fmt(b){if(b<1024)return b+" B";if(b<1048576)return (b/1024).toFixed(1)+" KB";return (b/1048576).toFixed(2)+" MB";}
function say(msg,cls){status.textContent=msg;status.className="status "+(cls||"");}
function setProg(v){if(prog){prog.style.display=v==null?"none":"block";if(v!=null)prog.value=v;}}
function dl(bytes,name,type){
 var blob=bytes instanceof Blob?bytes:new Blob([bytes],{type:type||"application/pdf"});
 var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;
 a.className="btn small";a.textContent="⬇ Download "+name+" ("+fmt(blob.size)+")";
 results.appendChild(a);return blob.size;
}
/* vanilla ZIP (store) */
var CRC_T=null;
function crc32(u8){if(!CRC_T){CRC_T=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;CRC_T[n]=c>>>0;}}
 var crc=0xFFFFFFFF;for(var i=0;i<u8.length;i++)crc=CRC_T[(crc^u8[i])&255]^(crc>>>8);return (crc^0xFFFFFFFF)>>>0;}
function zipStore(entries){
 var enc=new TextEncoder(),parts=[],central=[],offset=0;
 entries.forEach(function(e){
  var name=enc.encode(e.name),crc=crc32(e.data),size=e.data.length;
  var h=new DataView(new ArrayBuffer(30));
  h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);
  h.setUint32(14,crc,true);h.setUint32(18,size,true);h.setUint32(22,size,true);h.setUint16(26,name.length,true);
  parts.push(new Uint8Array(h.buffer),name,e.data);
  var c=new DataView(new ArrayBuffer(46));
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);
  c.setUint32(16,crc,true);c.setUint32(20,size,true);c.setUint32(24,size,true);c.setUint16(28,name.length,true);
  c.setUint32(42,offset,true);central.push(new Uint8Array(c.buffer),name);
  offset+=30+name.length+size;});
 var cdSize=central.reduce(function(s,p){return s+p.length;},0);
 var end=new DataView(new ArrayBuffer(22));
 end.setUint32(0,0x06054b50,true);end.setUint16(8,entries.length,true);end.setUint16(10,entries.length,true);
 end.setUint32(12,cdSize,true);end.setUint32(16,offset,true);
 return new Blob(parts.concat(central,[new Uint8Array(end.buffer)]),{type:"application/zip"});
}
function baseName(n){return n.replace(/\.[^.]+$/,"");}
function parseRanges(str,total){
 var out=[];
 str.split(",").forEach(function(part){
  part=part.trim();if(!part)return;
  var m=part.match(/^(\d+)\s*-\s*(\d+)$/);
  if(m){var a=+m[1],b=+m[2];if(a<1||b>total||a>b)throw new Error("Range \""+part+"\" is outside 1–"+total+".");
   var r=[];for(var i=a;i<=b;i++)r.push(i-1);out.push(r);}
  else if(/^\d+$/.test(part)){var p=+part;if(p<1||p>total)throw new Error("Page "+p+" is outside 1–"+total+".");out.push([p-1]);}
  else throw new Error("Could not understand \""+part+"\". Use e.g. 1-3, 5, 8-10.");});
 if(!out.length)throw new Error("Enter at least one page or range, e.g. 1-3, 5.");
 return out;
}
async function loadPdfLib(bytes){
 try{return await PDFLib.PDFDocument.load(bytes,{ignoreEncryption:false});}
 catch(e){
  if(/encrypt/i.test(e.message))throw new Error("This PDF is password-protected. Remove the password first — we cannot open encrypted PDFs.");
  throw new Error("This file could not be read. It may be corrupted or not a real PDF.");
 }
}
async function renderThumbs(bytes,selectable,reorderable){
 thumbsEl.innerHTML="";selected={};
 var task=pdfjsLib.getDocument({data:bytes.slice(0)});
 task.onPassword=function(){say("This PDF is password-protected and cannot be opened here.","err");};
 pdfDoc=await task.promise;
 var total=pdfDoc.numPages;
 pageOrder=[];for(var i=0;i<total;i++)pageOrder.push(i);
 var cap=Math.min(total,120);
 for(var p=1;p<=cap;p++){
  var page=await pdfDoc.getPage(p);
  var vp=page.getViewport({scale:0.32});
  var cv=document.createElement("canvas");cv.width=vp.width;cv.height=vp.height;
  await page.render({canvasContext:cv.getContext("2d"),viewport:vp}).promise;
  (function(p,url){
   var d=document.createElement("div");d.className="thumb";d.dataset.page=p-1;
   d.innerHTML='<img alt="Page '+p+' thumbnail"><div class="pn">Page '+p+"</div>";
   d.querySelector("img").src=url;
   if(selectable){d.style.cursor="pointer";d.title="Click to select page "+p;
    d.addEventListener("click",function(){
     if(selected[p-1]){delete selected[p-1];d.classList.remove("sel");}
     else{selected[p-1]=true;d.classList.add("sel");}
     say(Object.keys(selected).length+" page(s) selected.");});}
   if(reorderable){
    var mv=document.createElement("div");mv.className="mv";
    mv.innerHTML='<button type="button" aria-label="Move left">◀</button><button type="button" aria-label="Move right">▶</button>';
    mv.children[0].addEventListener("click",function(){moveThumb(d,-1);});
    mv.children[1].addEventListener("click",function(){moveThumb(d,1);});
    d.appendChild(mv);}
   thumbsEl.appendChild(d);
  })(p,cv.toDataURL("image/jpeg",0.7));
  setProg(Math.round(p/cap*100));
 }
 setProg(null);
 if(total>cap)say("Showing first "+cap+" of "+total+" page thumbnails (all pages still process).","ok");
 return total;
}
function moveThumb(el,dir){
 var sib=dir<0?el.previousElementSibling:el.nextElementSibling;
 if(!sib)return;
 if(dir<0)thumbsEl.insertBefore(el,sib);else thumbsEl.insertBefore(sib,el);
 pageOrder=[].map.call(thumbsEl.children,function(c){return +c.dataset.page;});
}
function renderFileList(){
 listEl.innerHTML="";
 files.forEach(function(f,i){
  var li=document.createElement("li");
  li.innerHTML='<span class="nm"></span><span class="sz">'+fmt(f.size)+"</span>";
  li.querySelector(".nm").textContent=(i+1)+". "+f.name;
  [["◀",-1],["▶",1]].forEach(function(cfg){
   var b=document.createElement("button");b.type="button";b.textContent=cfg[0];
   b.setAttribute("aria-label","Move file");
   b.addEventListener("click",function(){
    var j=i+cfg[1];if(j<0||j>=files.length)return;
    var t=files[i];files[i]=files[j];files[j]=t;renderFileList();});
   li.appendChild(b);});
  var rm=document.createElement("button");rm.type="button";rm.textContent="✕ Remove";
  rm.addEventListener("click",function(){files.splice(i,1);renderFileList();updateRun();});
  li.appendChild(rm);listEl.appendChild(li);});
}
function updateRun(){runBtn.disabled=!files.length;}
var singlePdf=["split-pdf","pdf-to-jpg","rotate-pdf","delete-pdf-pages","reorder-pdf-pages","extract-pdf-pages","add-page-numbers","add-pdf-watermark","pdf-compressor"];
var selectable=["rotate-pdf","delete-pdf-pages","extract-pdf-pages"];
async function accept(newFiles){
 results.innerHTML="";
 var arr=[].slice.call(newFiles);
 for(var i=0;i<arr.length;i++){
  if(arr[i].size>MAXMB*1048576){say("\""+arr[i].name+"\" is "+fmt(arr[i].size)+" — over the "+MAXMB+" MB browser limit. Try a smaller file.","err");return;}
 }
 if(singlePdf.indexOf(tool)>-1){
  var f=arr[0];
  if(!/\.pdf$/i.test(f.name)&&f.type!=="application/pdf"){say("Please choose a PDF file.","err");return;}
  files=[f];pdfBytes=new Uint8Array(await f.arrayBuffer());
  say("Loading "+f.name+" ("+fmt(f.size)+")…");setProg(5);
  try{
   var total=await renderThumbs(pdfBytes,selectable.indexOf(tool)>-1,tool==="reorder-pdf-pages");
   say(f.name+" — "+total+" page(s), "+fmt(f.size)+"."+(selectable.indexOf(tool)>-1?" Click pages to select them.":""),"ok");
  }catch(e){say(e.message||"Could not open this PDF. It may be corrupted or password-protected.","err");files=[];}
 }else{
  files=files.concat(arr);renderFileList();
  say(files.length+" file(s) ready.","ok");
 }
 updateRun();
}
drop.addEventListener("click",function(){input.click();});
drop.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();input.click();}});
["dragover","dragenter"].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.add("over");});});
["dragleave","drop"].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.remove("over");});});
drop.addEventListener("drop",function(e){accept(e.dataTransfer.files);});
input.addEventListener("change",function(){accept(input.files);input.value="";});
resetBtn.addEventListener("click",function(){
 files=[];pdfBytes=null;pdfDoc=null;selected={};pageOrder=[];
 thumbsEl.innerHTML="";listEl.innerHTML="";results.innerHTML="";say("");setProg(null);updateRun();});
function opt(id){var el=document.getElementById(id);return el?el.value:"";}
function selPages(){return Object.keys(selected).map(Number).sort(function(a,b){return a-b;});}

async function copyToNew(srcDoc,indices){
 var out=await PDFLib.PDFDocument.create();
 var pages=await out.copyPages(srcDoc,indices);
 pages.forEach(function(p){out.addPage(p);});
 return out;
}
var runners={
"merge-pdf":async function(){
 if(files.length<2)throw new Error("Add at least 2 PDF files to merge.");
 var out=await PDFLib.PDFDocument.create(),total=0;
 for(var i=0;i<files.length;i++){
  say("Merging "+files[i].name+"…");setProg(Math.round(i/files.length*100));
  var doc=await loadPdfLib(new Uint8Array(await files[i].arrayBuffer()));
  var pages=await out.copyPages(doc,doc.getPageIndices());
  pages.forEach(function(p){out.addPage(p);});total+=pages.length;}
 var bytes=await out.save();
 dl(bytes,"merged.pdf");
 say("Done — "+files.length+" files merged into "+total+" pages.","ok");},
"split-pdf":async function(){
 var src=await loadPdfLib(pdfBytes),total=src.getPageCount(),mode=opt("splitMode");
 var groups;
 if(mode==="every"){groups=[];for(var i=0;i<total;i++)groups.push([i]);}
 else groups=parseRanges(opt("ranges"),total);
 var entries=[];
 for(var g=0;g<groups.length;g++){
  setProg(Math.round(g/groups.length*100));
  var out=await copyToNew(src,groups[g]);
  var bytes=await out.save();
  var label=groups[g].length>1?"pages-"+(groups[g][0]+1)+"-"+(groups[g][groups[g].length-1]+1):"page-"+(groups[g][0]+1);
  entries.push({name:baseName(files[0].name)+"-"+label+".pdf",data:bytes});
  if(entries.length<=20)dl(bytes,entries[g].name);}
 if(entries.length>1)dl(zipStore(entries),baseName(files[0].name)+"-split.zip","application/zip");
 say("Done — split into "+entries.length+" PDF file(s).","ok");},
"pdf-to-jpg":async function(){
 var scale=parseFloat(opt("scale"))||2,quality=parseFloat(opt("quality"))||0.9;
 var entries=[];
 for(var p=1;p<=pdfDoc.numPages;p++){
  setProg(Math.round(p/pdfDoc.numPages*100));say("Rendering page "+p+" of "+pdfDoc.numPages+"…");
  var page=await pdfDoc.getPage(p),vp=page.getViewport({scale:scale});
  var cv=document.createElement("canvas");cv.width=vp.width;cv.height=vp.height;
  var ctx=cv.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,cv.width,cv.height);
  await page.render({canvasContext:ctx,viewport:vp}).promise;
  var blob=await new Promise(function(r){cv.toBlob(r,"image/jpeg",quality);});
  var data=new Uint8Array(await blob.arrayBuffer());
  var name=baseName(files[0].name)+"-page-"+p+".jpg";
  entries.push({name:name,data:data});
  if(entries.length<=20)dl(blob,name,"image/jpeg");}
 if(entries.length>1)dl(zipStore(entries),baseName(files[0].name)+"-jpg.zip","application/zip");
 say("Done — "+entries.length+" JPG image(s) created.","ok");},
"images-to-pdf":async function(){
 var pageSize=opt("pageSize"),margin=parseFloat(opt("margin"))||0;
 var out=await PDFLib.PDFDocument.create();
 for(var i=0;i<files.length;i++){
  setProg(Math.round(i/files.length*100));say("Adding "+files[i].name+"…");
  var bytes=new Uint8Array(await files[i].arrayBuffer()),img;
  if(/png/i.test(files[i].type)||/\.png$/i.test(files[i].name))img=await out.embedPng(bytes);
  else if(/jpe?g/i.test(files[i].type)||/\.jpe?g$/i.test(files[i].name))img=await out.embedJpg(bytes);
  else{ /* webp/gif/bmp via canvas -> jpg */
   var bmp=await createImageBitmap(files[i]);
   var cv=document.createElement("canvas");cv.width=bmp.width;cv.height=bmp.height;
   var ctx=cv.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(bmp,0,0);
   var blob=await new Promise(function(r){cv.toBlob(r,"image/jpeg",0.92);});
   img=await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));}
  var pw,ph;
  if(pageSize==="a4"){pw=595.28;ph=841.89;}
  else if(pageSize==="letter"){pw=612;ph=792;}
  else{pw=img.width;ph=img.height;}
  if(pageSize!=="fit"&&img.width>img.height){var t=pw;pw=ph;ph=t;}
  var page=out.addPage([pw,ph]);
  var availW=pw-margin*2,availH=ph-margin*2;
  var s=Math.min(availW/img.width,availH/img.height);
  if(pageSize==="fit")s=1;
  var w=img.width*s,h=img.height*s;
  page.drawImage(img,{x:(pw-w)/2,y:(ph-h)/2,width:w,height:h});}
 var outBytes=await out.save();
 dl(outBytes,files.length===1?baseName(files[0].name)+".pdf":"images.pdf");
 say("Done — "+files.length+" image(s) converted to a "+out.getPageCount()+"-page PDF.","ok");},
"rotate-pdf":async function(){
 var angle=parseInt(opt("angle"),10)||90,scope=opt("scope");
 var doc=await loadPdfLib(pdfBytes),pages=doc.getPages();
 var targets=scope==="selected"?selPages():pages.map(function(_,i){return i;});
 if(!targets.length)throw new Error("Click at least one page thumbnail to select it, or choose \"All pages\".");
 targets.forEach(function(i){
  var cur=pages[i].getRotation().angle;
  pages[i].setRotation(PDFLib.degrees(((cur+angle)%360+360)%360));});
 dl(await doc.save(),baseName(files[0].name)+"-rotated.pdf");
 say("Done — rotated "+targets.length+" page(s) by "+angle+"°.","ok");},
"delete-pdf-pages":async function(){
 var sel=selPages();
 if(!sel.length)throw new Error("Click the page thumbnails you want to delete first.");
 var src=await loadPdfLib(pdfBytes),total=src.getPageCount();
 if(sel.length>=total)throw new Error("You selected every page — a PDF needs at least one page left.");
 var keep=[];for(var i=0;i<total;i++)if(sel.indexOf(i)<0)keep.push(i);
 var out=await copyToNew(src,keep);
 dl(await out.save(),baseName(files[0].name)+"-pages-deleted.pdf");
 say("Done — deleted "+sel.length+" page(s), "+keep.length+" remain.","ok");},
"reorder-pdf-pages":async function(){
 var src=await loadPdfLib(pdfBytes);
 var order=pageOrder.length===src.getPageCount()?pageOrder:src.getPageIndices();
 var out=await copyToNew(src,order);
 dl(await out.save(),baseName(files[0].name)+"-reordered.pdf");
 say("Done — new page order: "+order.map(function(i){return i+1;}).join(", ")+".","ok");},
"extract-pdf-pages":async function(){
 var mode=opt("extractMode"),indices;
 var src=await loadPdfLib(pdfBytes),total=src.getPageCount();
 if(mode==="ranges"){indices=[];parseRanges(opt("ranges"),total).forEach(function(r){indices=indices.concat(r);});}
 else{indices=selPages();if(!indices.length)throw new Error("Click page thumbnails to select, or switch to typing page ranges.");}
 var out=await copyToNew(src,indices);
 dl(await out.save(),baseName(files[0].name)+"-extracted.pdf");
 say("Done — extracted "+indices.length+" page(s) into a new PDF.","ok");},
"add-page-numbers":async function(){
 var doc=await loadPdfLib(pdfBytes),pages=doc.getPages();
 var font=await doc.embedFont(PDFLib.StandardFonts.Helvetica);
 var pos=opt("position"),start=parseInt(opt("startAt"),10)||1,
     size=parseFloat(opt("fontSize"))||11,format=opt("format"),skipFirst=document.getElementById("skipFirst").checked;
 pages.forEach(function(page,i){
  if(skipFirst&&i===0)return;
  var n=start+i,text=format.replace("{n}",n).replace("{total}",pages.length);
  var w=font.widthOfTextAtSize(text,size),pw=page.getWidth(),ph=page.getHeight(),x,y;
  x=pos.indexOf("left")>-1?36:pos.indexOf("right")>-1?pw-36-w:(pw-w)/2;
  y=pos.indexOf("top")>-1?ph-30:26;
  page.drawText(text,{x:x,y:y,size:size,font:font,color:PDFLib.rgb(0.25,0.25,0.35)});});
 dl(await doc.save(),baseName(files[0].name)+"-numbered.pdf");
 say("Done — page numbers added to "+pages.length+" page(s).","ok");},
"add-pdf-watermark":async function(){
 var text=opt("wmText").trim();
 if(!text)throw new Error("Type the watermark text first.");
 var doc=await loadPdfLib(pdfBytes),pages=doc.getPages();
 var font=await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
 var size=parseFloat(opt("wmSize"))||48,opacity=parseFloat(opt("wmOpacity"))||0.18,
     angle=parseFloat(opt("wmAngle"))||45,colorName=opt("wmColor");
 var colors={gray:[0.5,0.5,0.55],blue:[0.15,0.39,0.92],purple:[0.49,0.23,0.93],red:[0.86,0.15,0.15],black:[0.1,0.1,0.1]};
 var c=colors[colorName]||colors.gray;
 pages.forEach(function(page){
  var pw=page.getWidth(),ph=page.getHeight();
  var w=font.widthOfTextAtSize(text,size);
  page.drawText(text,{x:(pw-w)/2,y:ph/2,size:size,font:font,opacity:opacity,
   color:PDFLib.rgb(c[0],c[1],c[2]),rotate:PDFLib.degrees(angle)});});
 dl(await doc.save(),baseName(files[0].name)+"-watermarked.pdf");
 say("Done — watermark added to "+pages.length+" page(s).","ok");},
"pdf-compressor":async function(){
 var mode=opt("compMode"),original=pdfBytes.length;
 if(mode==="raster"){
  var dpi=parseFloat(opt("dpi"))||120,quality=parseFloat(opt("quality"))||0.72;
  var out=await PDFLib.PDFDocument.create();
  for(var p=1;p<=pdfDoc.numPages;p++){
   setProg(Math.round(p/pdfDoc.numPages*100));say("Compressing page "+p+" of "+pdfDoc.numPages+"…");
   var page=await pdfDoc.getPage(p),base=page.getViewport({scale:1});
   var vp=page.getViewport({scale:dpi/72});
   var cv=document.createElement("canvas");cv.width=vp.width;cv.height=vp.height;
   var ctx=cv.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,cv.width,cv.height);
   await page.render({canvasContext:ctx,viewport:vp}).promise;
   var blob=await new Promise(function(r){cv.toBlob(r,"image/jpeg",quality);});
   var img=await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
   var np=out.addPage([base.width,base.height]);
   np.drawImage(img,{x:0,y:0,width:base.width,height:base.height});}
  var bytes=await out.save({useObjectStreams:true});
  reportCompress(original,bytes,baseName(files[0].name)+"-compressed.pdf",
   "Image mode turns pages into pictures — text will no longer be selectable or searchable.");
 }else{
  var doc=await loadPdfLib(pdfBytes);
  doc.setProducer("PDF Tools Hub");doc.setCreator("PDF Tools Hub");
  var bytes2=await doc.save({useObjectStreams:true});
  reportCompress(original,bytes2,baseName(files[0].name)+"-compressed.pdf",
   "Standard mode keeps text and quality. PDFs that are already optimized may not shrink.");
 }
 function reportCompress(orig,outBytes,name,note){
  if(outBytes.length>=orig){
   say("This PDF could not be made smaller ("+fmt(orig)+" → "+fmt(outBytes.length)+"). "+note+" Your original is already the smallest — no file was changed.","err");
   dl(pdfBytes,baseName(files[0].name)+"-original.pdf");
  }else{
   var pct=Math.round((1-outBytes.length/orig)*100);
   dl(outBytes,name);
   say("Done — "+fmt(orig)+" → "+fmt(outBytes.length)+" ("+pct+"% smaller). "+note,"ok");
  }
 }}
};
runBtn.addEventListener("click",async function(){
 results.innerHTML="";runBtn.disabled=true;say("Processing…");setProg(2);
 try{
  var key=(tool==="jpg-to-pdf"||tool==="png-to-pdf"||tool==="image-to-pdf")?"images-to-pdf":tool;
  await runners[key]();
 }catch(e){say(e.message||"Something went wrong while processing this file.","err");}
 setProg(null);runBtn.disabled=false;updateRun();
});
updateRun();
})();

'use strict'
const $ = id => document.getElementById(id)
const view = $('view'), ctx = view.getContext('2d'), video = $('video')
const ratio = 88 / 63
let count = 4, frames = [], source, live = false, drag, pendingCamera = 0
const sample = ['Karn, Silver Golem', 'Krenko der Boss', 'Meren of Clan Nel Toth', 'Breya, Etherium Shaper', 'Omnath, Locus of Rage', 'Königin Marchesa']
const duoExample = [sample[0],'Thrasios, Triton Hero','Tymna the Weaver',sample[3]]
const duoRoster = [
  ['Ada','Golem',sample[0]],
  ['Bruno','Partner',duoExample[2]+' + '+duoExample[1]],
  ['Dara','Artefakte',sample[3]]
]
let pairMask = 0, partnerExample = false, synthetic = false
const colors = ['#7ba1b1','#c26443','#769569','#c19655','#7f668d','#b07588']
const {canvas} = Pipeline

// Synthetic test chart. These names go through exactly the same pixel and OCR path as a photo.
function chart(names = sample) {
  const c = canvas(640 * count, 1000), g = c.getContext('2d')
  g.fillStyle = '#283938'
  g.fillRect(0,0,c.width,c.height)
  for (const [i,f] of layout(c.width, c.height).entries()) {
    g.save()
    g.translate(f.x, f.y)
    g.scale(f.w / 630, f.w / 630)
    g.fillStyle = '#101418'
    g.beginPath()
    g.roundRect(0,0,630,880,32)
    g.fill()
    g.fillStyle = '#f5ead1'
    g.fillRect(30,40,570,69)
    g.fillStyle = '#161616'
    g.font = 'bold 35px Georgia, serif'
    g.fillText(names[i],42,87,525)
    const gradient = g.createLinearGradient(0,130,570,825)
    gradient.addColorStop(0, colors[i])
    gradient.addColorStop(1,'#151c2a')
    g.fillStyle = gradient
    g.fillRect(30,121,570,725)
    g.translate(315,476)
    g.strokeStyle = '#f7d99c99'
    g.lineWidth = 2
    for (let k=0;k<8;k++) {
      g.rotate(Math.PI/8)
      g.strokeRect(-136,-136,272,272)
    }
    g.fillStyle = '#f8e6bf'
    g.textAlign = 'center'
    g.font = '90px Georgia,serif'
    g.fillText(['✦','☼','☽','✧','☀','◇'][i],0,28)
    g.restore()
  }
  return c
}
function layout(w,h) {
  const width = Math.min(w/(count*1.1), h*0.88/ratio)
  return Array.from({length:count}, (_,i) => ({
    x:w/2+(i-(count-1)/2)*width*1.08-width/2, y:(h-width*ratio)/2, w:width, titleWidth:.863
  }))
}
let selected = -1, grayPhoto, zoomDrag
const zoom=$('zoom'), zoomCtx=zoom.getContext('2d')
function updateCount() {
  $('minus').disabled = count <= 2 || partnerExample
  $('plus').disabled = count >= (synthetic ? 6 : 12) || partnerExample
  $('count').textContent = count+' Karten'
  $('demoHint').hidden=!partnerExample
  $('pairDemo').textContent=partnerExample?'Beispiel beenden':'Partner-Beispiel'
  renderPairs()
}
const stackMask = () => Pipeline.stackMask(frames)
function seatCount(mask=pairMask){
  let seats=count
  for(let bits=mask;bits;bits>>=1) seats-=bits&1
  return seats
}
function renderPairs(){
  const manual=$('manualPairs').checked
  $('links').hidden=!manual
  $('links').replaceChildren()
  $('pairInfo').textContent=manual ? seatCount()+' Startplätze · '+(stackMask()?'Stapel im Foto bearbeiten. Weitere Paare hier wählen.':'Wähle Paare oder lasse alle einzeln.') :
    'Partner übereinander oder nebeneinander legen. Beide Namen müssen sichtbar sein.'
  if(!manual)return
  for(let i=0;i<count-1;i++){
    const bit=1<<i, active=!!(pairMask&bit)
    const btn=element('button','',(i+1)+' + '+(i+2))
    btn.setAttribute('aria-pressed',String(active))
    btn.disabled=!!(stackMask()&bit) || (!active && (seatCount()<=2 || !!(pairMask&((bit<<1)|(bit>>1)))))
    if(stackMask()&bit)btn.title='Zum Trennen den Stapel im Bild auswählen.'
    btn.onclick=()=>{
      pairMask ^= bit
      $('status').textContent=''
      renderPairs()
      draw()
    }
    $('links').append(btn)
  }
}
$('manualPairs').onchange=()=>{renderPairs(); draw()}
function selectFrame(i) {
  zoomDrag=null
  selected=i
  $('target').value=String(i)
  $('scale').value = i<0 ? 100 : frames[i].scale
  $('scale').dataset.last=$('scale').value
}
function installFrames(items) {
  frames=items
  pairMask=stackMask()
  count=frames.length
  drag=null
  updateCount()
  $('target').replaceChildren(new Option('Alle Rahmen','-1'),...frames.map((f,i)=>new Option('Karte '+(i+1)+(f.stacked?' · vorne':frames[i+1]?.stacked?' · hinten':''),String(i))))
  selectFrame(-1)
  draw()
}
function reset() {
  $('status').textContent=''
  installFrames(layout(view.width,view.height).map(({x,y,w})=>({
    q:[[x,y],[x+w,y],[x+w,y+w*ratio],[x,y+w*ratio]],box:[39.68,43.52,592,108.8],scale:100
  })))
}
function pixels() {
  return grayPhoto ??= Pipeline.gray(source)
}
function detectCards() {
  if(live) return freeze()
  const {frames:found, stacks, reason}=Pipeline.detect(pixels(),view.width,view.height)
  if(reason){
    $('status').textContent=reason==='TOO_MANY_CARDS' ? 'Mehr als zwölf Karten gefunden. Prüfe die Rahmen von Hand.' :
      'Keine eindeutige Kartenreihe gefunden. Rahmen bitte von Hand ausrichten.'
    return
  }
  installFrames(found)
  $('status').textContent=count+' Karten automatisch gefunden. '+(stacks?stacks+' Partnerstapel. ':'')+'Prüfe die grünen Namensfelder.'
}
$('detect').onclick=detectCards
function outline(q) {
  ctx.beginPath()
  ctx.moveTo(...q[0])
  for(const p of q.slice(1))ctx.lineTo(...p)
  ctx.closePath()
}
function draw() {
  ctx.drawImage(source,0,0,view.width,view.height)
  for (const [i,f] of frames.entries()) {
    const w=Cards.dist(f.q[0],f.q[1]), active=selected===i
    ctx.save()
    const front=frames[i+1]?.stacked ? frames[i+1] : null
    outline(front && !active ? [f.q[0],f.q[1],front.q[1],front.q[0]] : f.q)
    ctx.fillStyle = '#0003'
    ctx.fill()
    const paired=front || f.stacked || ($('manualPairs').checked && (pairMask & ((1<<i)|((1<<i)>>1))))
    ctx.strokeStyle = paired ? '#83dfbd' : i === 0 ? '#ffd384' : '#f7f3e7'
    ctx.lineWidth = w*(active ? .012 : .007)
    ctx.stroke()
    ctx.fillStyle = ctx.strokeStyle
    if(!front){
      const [x,y]=Cards.map(f,320,765)
      ctx.beginPath()
      ctx.ellipse(x,y,w*(f.stacked ? .19 : .112),w*.112,0,0,2*Math.PI)
      ctx.fill()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#15232a'
      ctx.font = 'bold '+w*(f.stacked ? .095 : .14)+'px system-ui'
      ctx.fillText(f.stacked ? i+'+'+(i+1) : i+1,x,y)
    }
    if(active) {
      ctx.fillStyle='#ffcf80'
      for(const [a,b] of f.q)ctx.fillRect(a-w*.028,b-w*.028,w*.056,w*.056)
    }
    const rect=Cards.corners(f)
    outline(rect)
    ctx.save()
    ctx.clip()
    ctx.drawImage(source,0,0,view.width,view.height)
    ctx.restore()
    ctx.strokeStyle = '#56ffbb'
    ctx.lineWidth = w*.007
    ctx.stroke()
    ctx.fillStyle = ctx.strokeStyle
    for(const point of [rect[0],rect[2]]) {
      ctx.beginPath()
      ctx.arc(...point,w*.028,0,2*Math.PI)
      ctx.fill()
    }
    ctx.restore()
  }
  drawDetail()
}
function drawDetail(){
  const f=frames[selected]
  $('detail').hidden=!f || live
  if(!f || live)return
  const [l,t,r,b]=f.box
  const start=clamp(Math.round((t+b)/2)-75,744)
  const height=zoomDrag ? 150/zoomDrag.sy : Math.min(894,Math.max(150,b-t+30))
  const top=zoomDrag ? zoomDrag.top : Math.max(0,Math.min(start,894-height,(t+b-height)/2))
  const area=Cards.corners({q:f.q,box:[0,top,640,top+height]})
  const data=Cards.sample(pixels(),view.width,area,640,150)
  const img=zoomCtx.createImageData(640,150)
  for(let i=0;i<data.length;i++){
    img.data[i*4]=img.data[i*4+1]=img.data[i*4+2]=data[i]
    img.data[i*4+3]=255
  }
  zoomCtx.putImageData(img,0,0)
  const sy=150/height,y=(t-top)*sy, bottom=(b-top)*sy
  zoomCtx.beginPath()
  zoomCtx.rect(0,0,640,150)
  zoomCtx.rect(l,y,r-l,bottom-y)
  zoomCtx.fillStyle='#06131477'
  zoomCtx.fill('evenodd')
  zoomCtx.strokeStyle='#24ec9c'
  zoomCtx.lineWidth=2
  zoomCtx.strokeRect(l,y,r-l,bottom-y)
  for(const [x,v] of [[l,y],[r,bottom]]) {
    zoomCtx.beginPath()
    zoomCtx.arc(x,v,7,0,2*Math.PI)
    zoomCtx.fillStyle='#24ec9c'
    zoomCtx.fill()
    zoomCtx.strokeStyle='#113027'
    zoomCtx.stroke()
  }
  $('detailName').textContent='Name · '+$('target').selectedOptions[0].text
  const stacked=f.stacked || frames[selected+1]?.stacked
  $('stackToggle').hidden=synthetic
  $('stackToggle').disabled=!stacked && count>=12
  $('stackToggle').textContent=stacked?'Vorderen Rahmen entfernen':'Partner darunter'
  zoom.dataset.top=top
  zoom.dataset.sy=sy
}
$('refit').onclick=()=>{
  const f=frames[selected]
  if(f) {f.box=Cards.locate(pixels(),view.width,f,!!(f.stacked || frames[selected+1]?.stacked)); draw()}
}
$('stackToggle').onclick=()=>{
  if(selected<0 || synthetic)return
  const i=frames[selected].stacked ? selected-1 : selected
  const items=frames.slice(), remove=items[i+1]?.stacked
  if(remove)items.splice(i+1,1)
  else {
    if(count>=12)return
    const back=items[i]
    const front=Cards.aligned(pixels(),back,{cy:(back.box[1]+back.box[3])/2+150,slope:0},view.width,view.height)
    if(!Cards.valid(front.q)){
      $('status').textContent='Unter diesem Namen fehlt Platz. Verschiebe den Rahmen nach oben.'
      return
    }
    items.splice(i+1,0,{...front,stacked:true})
  }
  installFrames(items)
  selectFrame(remove ? i : i+1)
  draw()
  $('status').textContent=remove?'Vorderer Rahmen entfernt.':'Ziehe den vorderen Rahmen auf die zweite Karte und prüfe beide Namen.'
}
function zoomPoint(e){
  const r=zoom.getBoundingClientRect()
  return [(e.clientX-r.left)*640/r.width,(e.clientY-r.top)*150/r.height]
}
zoom.onpointerdown=e=>{
  if(zoomDrag)return
  const f=frames[selected], [l,t,r,b]=f.box, p=zoomPoint(e)
  const sy=Number(zoom.dataset.sy), top=Number(zoom.dataset.top)
  const left=Cards.dist(p,[l,(t-top)*sy]),right=Cards.dist(p,[r,(b-top)*sy])
  const k=Math.min(left,right)<Math.max(14,14*640/zoom.clientWidth) ? (left<right?0:2) : -1
  zoomDrag={f,p,box:f.box,sy,k,id:e.pointerId,top}
  zoom.setPointerCapture(e.pointerId)
}
zoom.onpointermove=e=>{
  if(!zoomDrag || zoomDrag.id!==e.pointerId)return
  const {f,p,box,sy,k}=zoomDrag,[x,y]=zoomPoint(e)
  moveBox(f,box,k,x-p[0],(y-p[1])/sy)
  draw()
}
zoom.onlostpointercapture=()=>{zoomDrag=null;drawDetail()}
function moveBox(f,box,k,du,dv){
  const [l,t,r,b]=box
  if(k===-1){
    const left=clamp(l+du,640-(r-l)), top=clamp(t+dv,894-(b-t))
    f.box=[left,top,left+r-l,top+b-t]
  } else if(k===0) f.box=[clamp(l+du,r-48),clamp(t+dv,b-16),r,b]
  else f.box=[l,t,Math.max(l+48,Math.min(640,r+du)),Math.max(t+16,Math.min(894,b+dv))]
}
function stop() {
  pendingCamera++
  live = false
  video.srcObject?.getTracks().forEach(t => t.stop())
  video.srcObject = null
  $('camera').textContent = 'Kamera'
}
function display(image, label, mode='photo') {
  partnerExample=mode==='duo'
  synthetic=mode!=='photo'
  pairMask=0
  $('manualPairs').checked=false
  $('settings').hidden=partnerExample
  source = image
  grayPhoto=null
  view.width = image.videoWidth || image.width
  view.height = image.videoHeight || image.height
  $('source').textContent = label
  $('status').textContent = ''
  reset()
}
function demo() {
  stop()
  count=Math.min(count,6)
  display(chart(),'Synthetisches Beispiel','sample')
}
$('pairDemo').onclick=()=>{
  if(partnerExample)return demo()
  stop()
  count=4
  display(chart(duoExample),'Partner-Beispiel','duo')
}
$('demo').onclick = demo
$('reset').onclick = () => { count=seatCount(stackMask()); reset() }
function changeCount(delta) {
  count += delta
  pairMask=0
  updateCount()
  if (!source || synthetic) demo()
  else reset()
}
$('minus').onclick = () => changeCount(-1)
$('plus').onclick = () => changeCount(1)
function clamp(v,max) { return Math.min(Math.max(0,v),max) }
$('target').onchange = () => { selectFrame(Number($('target').value));draw() }
$('scale').oninput = () => {
  const scale=Number($('scale').value)
  const factor=scale/Number($('scale').dataset.last)
  $('scale').dataset.last=scale
  for (const [i,f] of frames.entries()) {
    if(selected>=0 && selected!==i)continue
    const [cx,cy]=Cards.map(f,320,447)
    const next=Math.max(35,Math.min(165,selected<0 ? f.scale*factor : scale))
    const q=f.q.map(([x,y])=>[cx+(x-cx)*next/f.scale,cy+(y-cy)*next/f.scale])
    if(!Cards.valid(q))continue
    const xs=q.map(p=>p[0]),ys=q.map(p=>p[1])
    const dx=Math.max(-Math.min(...xs),Math.min(0,view.width-1-Math.max(...xs)))
    const dy=Math.max(-Math.min(...ys),Math.min(0,view.height-1-Math.max(...ys)))
    if(Math.max(...xs)+dx>=view.width || Math.max(...ys)+dy>=view.height)continue
    f.q=q.map(([x,y])=>[x+dx,y+dy])
    f.scale=next
  }
  draw()
}
function point(e) {
  const r = view.getBoundingClientRect()
  return [(e.clientX-r.left)*view.width/r.width,(e.clientY-r.top)*view.height/r.height]
}
view.onpointerdown = e => {
  if(drag)return
  const p=point(e)
  const hits=[]
  frames.forEach((f,i)=>{
    const w=Cards.dist(f.q[0],f.q[1])
    const rect=Cards.corners(f)
    const radius=Math.min(.09*w,Math.max(w*.045,10*view.width/view.clientWidth))
    const add=(target,part,k,priority)=>{
      const d=Cards.dist(target,p)
      if(d<radius)hits.push({i,part,k,score:priority+d/radius})
    }
    add(rect[0],'box',0,0)
    add(rect[2],'box',2,0)
    if(i===selected) f.q.forEach((pt,k)=>add(pt,'corner',k,0))
    outline(rect)
    if(ctx.isPointInPath(...p))hits.push({i,part:'band',score:1})
    outline(f.q)
    if(ctx.isPointInPath(...p))hits.push({i,part:'card',score:(frames[i+1]?.stacked?3:2)+Cards.dist(p,Cards.map(f,320,447))/w})
  })
  const hit=hits.sort((a,b)=>a.score-b.score)[0]
  selectFrame(hit?.i??-1)
  if(hit){
    view.setPointerCapture(e.pointerId)
    const f=frames[hit.i]
    drag={...hit,f,p,q:f.q,box:f.box,id:e.pointerId}
  }
  draw()
}
view.onpointermove = e => {
  if (!drag || drag.id!==e.pointerId) return
  const {f,p,q,box,part,k}=drag
  const [x,y]=point(e)
  let dx=x-p[0],dy=y-p[1]
  if(part==='box'||part==='band'){
    const [[a,u],[c,v],,[d,z]]=q
    const det=(c-a)*(z-u)-(v-u)*(d-a)
    const du=640*(dx*(z-u)-dy*(d-a))/det, dv=894*(dy*(c-a)-dx*(v-u))/det
    moveBox(f,box,part==='band'?-1:k,du,dv)
  } else if(part==='corner'){
    const next=q.slice()
    next[k]=[clamp(q[k][0]+dx,view.width-1),clamp(q[k][1]+dy,view.height-1)]
    if(Cards.valid(next))f.q=next
  } else {
    const xs=q.map(pt=>pt[0]),ys=q.map(pt=>pt[1])
    dx=Math.max(-Math.min(...xs),Math.min(dx,view.width-1-Math.max(...xs)))
    dy=Math.max(-Math.min(...ys),Math.min(dy,view.height-1-Math.max(...ys)))
    f.q=q.map(([a,b])=>[a+dx,b+dy])
  }
  draw()
}
view.onlostpointercapture = () => { drag = null }
$('file').onchange = async e => {
  const file = e.target.files[0]
  if (!file) return
  e.target.value = ''
  await loadPhoto(file)
}
async function loadPhoto(file, label = 'Foto · Rahmen verschiebbar') {
  stop()
  const token = pendingCamera
  try {
    const photo = await Pipeline.load(file)
    if (pendingCamera !== token) return
    drag = null
    display(photo,label)
    detectCards()
  } catch {
    $('status').textContent = 'Das Foto ist nicht lesbar. Bitte JPEG oder PNG auswählen.'
  }
}
function freeze() {
  const photo = canvas(view.width,view.height)
  photo.getContext('2d').drawImage(video,0,0)
  stop()
  display(photo,'Foto · Rahmen verschiebbar')
  detectCards()
}
$('camera').onclick = async () => {
  if (live) return freeze()
  const token = ++pendingCamera
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:3840},height:{ideal:2160}}})
    if (token !== pendingCamera) return stream.getTracks().forEach(t => t.stop())
    video.srcObject = stream
    await video.play()
    if (token !== pendingCamera) return
    live = true
    $('camera').textContent = 'Aufnehmen'
    display(video,'Kamera · Querformat')
    function tick() {
      if (live && token === pendingCamera) {
        draw()
        requestAnimationFrame(tick)
      }
    }
    tick()
  } catch {
    if (token !== pendingCamera) return
    stop()
    $('status').textContent = 'Kamera nicht verfügbar. Zugriff erlauben oder ein Foto laden.'
  }
}
video.onresize = () => {
  if (live && video.videoWidth && video.videoWidth !== view.width) display(video,'Kamera · Querformat')
}
window.addEventListener('pagehide',()=>{ stop() })
function rows() {
  return $('roster').value.split(/\r?\n/).filter(s=>s.trim()).map(s=>s.split('|').map(f=>f.trim()))
}
$('roster').oninput = () => { $('deckCount').textContent = rows().length+' Decks' }
fetch('/decks.txt').then(r=>r.text()).then(text=>{
  $('roster').value = text
  $('roster').oninput()
})
function element(tag,klass,text) {
  const el = document.createElement(tag)
  el.className = klass
  if (text) el.textContent = text
  return el
}
function review(result, strips, decks) {
  $('seats').replaceChildren()
  const selects = []
  let card=0, detectedPairs=0
  function update() {
    const owners = selects.map(s => decks[s.value]?.[0])
    for (const s of selects) {
      for (const o of s.options) o.disabled = o.value !== '' && !o.selected && owners.includes(decks[o.value][0])
    }
    $('progress').textContent = owners.filter(Boolean).length+' von '+selects.length+' zugeordnet'
  }
  result.split('\n').slice(0,-1).forEach((line,i) => {
    const [raw,text,...ids] = line.split('\t')
    const paired=raw.startsWith('PAIR_')
    const state=paired ? raw.slice(5) : raw
    const texts=paired ? [text,ids.shift()] : [text]
    const row = element('div','seat'), reading = element('div','reading'), choice = element('div','choice')
    if(paired){
      detectedPairs|=1<<card
      reading.append(element('div','pairBadge','Partner · Karten '+(card+1)+' + '+(card+2)))
    }
    for (const name of texts) {
      const img = element('img','')
      img.src = strips[card++]
      img.alt = 'Namensstreifen von Karte '+card
      reading.append(img,element('div','ocr','OCR · '+(name || 'Kein Text')))
    }
    const s = element('select','')
    s.setAttribute('aria-label','Deck für Startplatz '+(i+1))
    s.add(new Option('Deck wählen',''))
    const all = [...new Set([...ids,...decks.map((_,k)=>String(k)).filter(k=>decks[k][2].includes('+')===paired)])]
    for (const id of all) s.add(new Option((ids.includes(id)?'★ ':'')+decks[id].slice(0,2).join(' · '),id))
    const ok = state==='SUGGESTED' || state==='INFERRED'
    if (ok) s.value = ids[0]
    const suggestion = state==='INFERRED' ? 'Vorschlag durch Ausschluss' : 'Vorschlag'
    const flag = element('span',ok?'flag ok':'flag',ok?suggestion:ids.length?'Bitte prüfen · ★ mögliche Treffer':'Kein sicherer Treffer')
    const title = element('div','title',decks[s.value]?.[2])
    s.onchange = () => {
      title.textContent = decks[s.value]?.[2] || ''
      flag.textContent = s.value ? 'Manuell gewählt' : 'Offen'
      flag.className = s.value ? 'flag ok':'flag'
      update()
    }
    selects.push(s)
    choice.append(s,title,flag)
    row.append(element('span','number',String(i+1)),reading,choice)
    $('seats').append(row)
  })
  update()
  pairMask=detectedPairs
  const correction=stackMask() ? 'Für Korrekturen „Zur Aufnahme“ wählen und den Stapel im Foto anklicken.' :
    (pairedRoster(decks)?'Paare ändern über „Zur Aufnahme“ und „Partner manuell“.':'Prüfe die Vorschläge und wähle bei Bedarf ein anderes Deck.')
  $('reviewHint').textContent=count+' Karten · '+selects.length+' Startplätze. '+correction
  $('capture').hidden = $('settings').hidden = true
  $('review').hidden = false
  window.scrollTo(0,0)
}
$('back').onclick = () => {
  $('review').hidden = true
  $('capture').hidden = false
  $('settings').hidden = partnerExample
  renderPairs()
  draw()
}
function pairedRoster(decks) { return decks.some(row=>row[2]?.includes('+')) }
$('scan').onclick = async () => {
  if (live) { freeze(); return }
  stop()
  if (!Pipeline.plausible(frames)) {
    $('status').textContent='Prüfe die Reihenfolge und ob zwei Rahmen denselben Namen lesen.'
    return
  }
  const decks = partnerExample ? duoRoster : rows()
  const manual=$('manualPairs').checked
  if ((manual && (seatCount()<2 || seatCount()>6)) || (!manual && seatCount(stackMask())>6 && !pairedRoster(decks))) {
    $('status').textContent='Es sind 2 bis 6 Startplätze möglich. Markiere Partner oder korrigiere die Kartenanzahl.'
    return
  }
  if (!decks.length || decks.some(fields=>fields.length<3 || fields.some(s=>!s))) {
    $('settings').open = true
    $('status').textContent = 'Bitte Spieler, Deck und Kartenname je Zeile angeben.'
    return
  }
  const invalid=decks.findIndex(fields=>fields.length>6 || fields.slice(2).some(field=>{
    const names=field.split('+').map(s=>s.trim())
    return names.length!==(fields[2].includes('+')?2:1) || names.some(n=>!n) ||
      (names.length===2 && names[0].toLowerCase()===names[1].toLowerCase())
  }))
  if(invalid>=0) {
    $('settings').open=true
    $('status').textContent='Prüfe Deck '+(invalid+1)+'. Pro Sprache beide Partner mit + trennen. Maximal vier Namensvarianten.'
    return
  }
  $('capture').inert = $('settings').inert = true
  $('status').textContent = 'Tesseract liest die Namen …'
  const start = performance.now()
  try {
    const data = [], strips = []
    for (const f of frames) {
      const strip = canvas(960,120), g = strip.getContext('2d')
      const gray=Cards.strip(pixels(),view.width,f)
      const image=g.createImageData(960,120)
      for(let i=0;i<gray.length;i++){
        image.data[4*i]=image.data[4*i+1]=image.data[4*i+2]=gray[i]
        image.data[4*i+3]=255
      }
      g.putImageData(image,0,0)
      data.push(gray)
      strips.push(strip.toDataURL())
    }
    const response = await fetch('/scan',{method:'POST',headers:{'X-Local-Scan':'1','X-Partners':manual?String(pairMask):'auto','X-Stacks':String(stackMask())},body:Pipeline.request(data,decks.map(fields=>fields.join('|')))})
    const text = await response.text()
    if(response.status===422){
      $('manualPairs').checked=true
      renderPairs()
      draw()
      $('status').textContent=text
      return
    }
    if (!response.ok) throw new Error(text)
    $('time').textContent = ((performance.now()-start)/1000).toFixed(2)+' s'
    review(text,strips,decks)
    $('status').textContent = ''
  } catch (e) {
    $('status').textContent = 'Scan fehlgeschlagen. '+e.message
  } finally {
    $('capture').inert = $('settings').inert = false
  }
}
changeCount(0)



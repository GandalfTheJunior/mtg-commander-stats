// Synthetic dark card borders on a light table, independent of the roster and OCR.
const assert = require('node:assert/strict')
const Cards = require('../web/cards.js')
for (let n=2; n<=12; n++) {
  const w=4000, h=3000, width=Math.floor(3600/(1.1*n)), height=Math.round(width*88/63)
  const border=Math.round(width*.035)
  const img=new Uint8Array(w*h).fill(170)
  for(let i=0;i<n;i++) {
    const l=Math.round(200+width*1.1*i), t=Math.round((h-height)/2)
    for(let y=t;y<t+height;y++) {
      img.fill(18,y*w+l,y*w+l+width)
      if(y>t+border && y<t+height-border)img.fill(210,y*w+l+border,y*w+l+width-border)
    }
  }
  assert.equal(Cards.find(img,w,h).length,n)
}
console.log('Rows of 2 to 12 cards passed.')

// Two dark sleeves share an outline. Only the two framed lines carry ink.
for (const offset of [140,180,210]) {
  const w=1600, h=1400, img=new Uint8Array(w*h).fill(180)
  function rect(x,y,width,height,gray) {
    for(let i=y;i<y+height;i++)img.fill(gray,i*w+x,i*w+x+width)
  }
  function card(x,y) {
    rect(x,y,640,894,15)
    rect(x+48,y+45,544,48,195)
    for(let i=72;i<370;i+=11)rect(x+i,y+56,5,24,28)
    rect(x+48,y+106,544,725,114)
  }
  card(80,100)
  card(850,100)
  card(850,100+offset)
  const columns=Cards.find(img,w,h)
  assert.equal(columns.length,2)
  const frames=Cards.expand(img,w,h,columns)
  assert.equal(frames.length,3)
  assert.deepEqual(frames.map(f=>!!f.stacked),[false,false,true])
  for(const [i,f] of frames.entries()){
    const center=Cards.map(f,320,(f.box[1]+f.box[3])/2)
    assert.ok(Math.abs(center[1]-(169+(i===2?offset:0)))<12)
  }
}
console.log('Overlapping partner positions passed.')

// Title start of a stacked card. A sleeve may leave a second dark frame before the title bar,
// but the upright strokes of letters such as l, d or h must not be mistaken for it.
{
  const w=640, h=894
  const card={q:[[0,0],[w-1,0],[w-1,h-1],[0,h-1]]}
  function header(frames, stems) {
    const img=new Uint8Array(w*h).fill(195)
    const rect=(x,width,y,height,gray)=>{for(let i=y;i<y+height;i++)img.fill(gray,i*w+x,i*w+x+width)}
    for(const [x,width] of frames)rect(x,width,0,150,15)
    rect(0,w,0,45,15)
    rect(0,w,106,44,15)
    for(const [x,width] of stems)rect(x,width,57,36,28)
    return img
  }
  const word=start=>Array.from({length:24},(_,i)=>[start+i*13,6])
  for(const width of [5,7,9]) {
    const stems=word(60).map(([x])=>[x,width])
    const [left]=Cards.locate(header([[0,40]],stems),w,card,true)
    assert.ok(left<=60,`stroke width ${width}: title starts at 60, strip at ${left}`)
  }
  for(const frame of [16,24,30]) {
    const inner=50+frame, [left]=Cards.locate(header([[0,38],[50,frame]],word(inner+16)),w,card,true)
    assert.ok(left>=inner-3 && left<=inner+16,`second frame of ${frame}: bar starts at ${inner}, strip at ${left}`)
  }
}
console.log('Stacked title starts passed.')

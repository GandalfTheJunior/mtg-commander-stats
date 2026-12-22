'use strict'
// All geometry lives in original photo coordinates. The card grid is 640 x 894.
const Cards = (() => {
  const H = 894
  function map(f,u,v) {
    const [a,b,c,d] = f.q
    u/=640; v/=H
    return [(1-v)*(a[0]+u*(b[0]-a[0]))+v*(d[0]+u*(c[0]-d[0])),
            (1-v)*(a[1]+u*(b[1]-a[1]))+v*(d[1]+u*(c[1]-d[1]))]
  }
  function corners(f) {
    const [l,t,r,b] = f.box
    return [map(f,l,t),map(f,r,t),map(f,r,b),map(f,l,b)]
  }
  const dist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1])
  function valid(q) {
    return q.every(([x,y],i) => {
      const [u,v]=q[(i+1)%4], [a,b]=q[(i+2)%4]
      return (u-x)*(b-v)-(v-y)*(a-u)>0 && dist(q[i],q[(i+1)%4])>24
    })
  }
  // Estimate the four outer edges, removing rounded corners and isolated shadows.
  function fit(profile, start, end) {
    const trim=Math.round((end-start)*.12)
    let m=0,b=0,n=0
    // Start from the line with the most support. Reflections can interrupt one edge.
    let support=0
    const stride=Math.max(2,Math.floor((end-start)/22))
    for(let i=start+trim;i<=end-trim;i+=stride) {
      for(let j=i+3*stride;j<=end-trim;j+=stride){
        const slope=(profile[j]-profile[i])/(j-i)
        if(Math.abs(slope)>.38)continue
        const base=profile[i]-i*slope
        let hits=0
        for(let k=start+trim;k<=end-trim;k+=2)if(Math.abs(profile[k]-slope*k-base)<3)hits++
        if(hits>support){support=hits;m=slope;b=base}
      }
    }
    for (const tolerance of [4,2.5]) {
      let x=0,y=0,xx=0,xy=0
      n=0
      for(let i=start+trim;i<=end-trim;i++){
        const z=profile[i]
        if(Math.abs(z-m*i-b)>tolerance) continue
        x+=i; y+=z; xx+=i*i; xy+=i*z; n++
      }
      if(n < (end-start)*.36) return null
      m=(n*xy-x*y)/(n*xx-x*x)
      b=(y-m*x)/n
    }
    return Math.abs(m)<.38 ? {m,b,n} : null
  }
  function intersect(vertical,horizontal,step) {
    const x=(vertical.m*horizontal.b+vertical.b)/(1-vertical.m*horizontal.m)
    return [x*step,(horizontal.m*x+horizontal.b)*step]
  }
  function find(gray,W,height) {
    const step=Math.max(1,Math.ceil(Math.max(W,height)/1250))
    const w=Math.floor(W/step),h=Math.floor(height/step),size=w*h
    const small=new Uint8Array(size),mask=new Uint8Array(size),queue=new Int32Array(size)
    const candidates=[]
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*step*W+x*step
      const d=step>>1
      small[y*w+x]=(gray[i]+gray[i+d]+gray[i+d*W]+gray[i+d*W+d])>>2
    }
    const left=new Int32Array(h),right=new Int32Array(h),top=new Int32Array(w),bottom=new Int32Array(w)
    const offsets=[-1,1,-w,w]
    for(const threshold of [32,45,57,65,70,76,82,90,105,125,145]){
      for(let i=w;i<size-w;i++) mask[i]=small[i]<threshold && i%w>0 && i%w<w-1
      for(let p=w;p<size-w;p++){
        if(!mask[p]) continue
        let l=w,r=0,t=h,b=0,n=1
        mask[p]=0;queue[0]=p
        for(let j=0;j<n;j++){
          const i=queue[j], x=i%w,y=(i/w)|0
          if(x<l)l=x
          if(x>r)r=x
          if(y<t)t=y
          if(y>b)b=y
          for(const d of offsets) if(mask[i+d]) {mask[i+d]=0;queue[n++]=i+d}
        }
        const bw=r-l,bh=b-t
        if(bw<w*.05 || bw>w*.58 || bh<h*.085 || bh/bw<1.02 || bh/bw>2.05 || n<bw*bh*.046) continue
        left.fill(w,t,b+1);right.fill(0,t,b+1)
        top.fill(h,l,r+1);bottom.fill(0,l,r+1)
        for(let j=0;j<n;j++){
          const i=queue[j],x=i%w,y=(i/w)|0
          if(x<left[y])left[y]=x
          if(x>right[y])right[y]=x
          if(y<top[x])top[x]=y
          if(y>bottom[x])bottom[x]=y
        }
        const L=fit(left,t,b),R=fit(right,t,b),T=fit(top,l,r),B=fit(bottom,l,r)
        if(!L||!R||!T||!B)continue
        const q=[intersect(L,T,step),intersect(R,T,step),intersect(R,B,step),intersect(L,B,step)]
        const width=(dist(q[0],q[1])+dist(q[2],q[3]))/2
        const aspect=(dist(q[1],q[2])+dist(q[3],q[0]))/(2*width)
        if(!valid(q)||aspect<1.207 || aspect>1.97 || Math.abs(L.m-R.m)>.2 || Math.abs(T.m-B.m)>.18)continue
        if(q.some(([x,y])=>x<0||y<0||x>=W||y>=height))continue
        const score=(T.n+B.n)/(2*bw)+(L.n+R.n)/(2*bh)-Math.abs(aspect-1.397)
        candidates.push({q,width,aspect,score,cx:(l+r)*step/2,cy:(t+b)*step/2})
      }
    }
    const cards=[], rejected=[]
    for(const f of candidates.sort((a,b)=>b.score-a.score)){
      if(cards.some(a=>Math.abs(a.cx-f.cx)<.65*Math.max(a.width,f.width)))continue
      if(rejected.some(a=>Math.abs(a.cx-f.cx)<.1*f.width && Math.abs(a.cy-f.cy)<.1*f.width))continue
      f.stack=detectStack(gray,W,height,f)
      if(!f.stack && f.aspect>1.587)rejected.push(f)
      else cards.push(f)
    }
    // Ignore small background rectangles only when several card widths agree.
    const sizes=cards.map(c=>c.width).sort((a,b)=>a-b)
    const typical=sizes[Math.floor(sizes.length/2)]
    const row=cards.filter(c=>c.width>=.6*typical)
    return (row.length>=3 ? row : cards).sort((a,b)=>a.cx-b.cx)
  }
  function sample(gray,W,q,w,h) {
    const out=new Uint8Array(w*h)
    const [a,b,c,d]=q
    for(let j=0;j<h;j++){
      const v=(j+.5)/h
      const l=a[0]+(d[0]-a[0])*v,t=a[1]+(d[1]-a[1])*v
      const dx=(b[0]+(c[0]-b[0])*v-l)/w, dy=(b[1]+(c[1]-b[1])*v-t)/w
      for(let i=0;i<w;i++){
        const x=Math.min(W-1.001,Math.max(0,l+(i+.5)*dx))
        const y=Math.min(gray.length/W-1.001,Math.max(0,t+(i+.5)*dy))
        const k=Math.floor(y)*W+Math.floor(x),u=x%1,s=y%1
        out[j*w+i]=Math.round((1-s)*((1-u)*gray[k]+u*gray[k+1])+s*((1-u)*gray[k+W]+u*gray[k+W+1]))
      }
    }
    return out
  }
  function header(gray,W,f){
    return sample(gray,W,corners({...f,box:[0,0,640,150]}),640,150)
  }
  // Find the baseline region from vertical strokes, then stop in the blank gap before mana.
  function locate(gray,W,f,stacked=false) {
    const data=header(gray,W,f)
    const rows=new Float64Array(150)
    for(let y=29;y<115;y++){
      const ofs=y*640
      for(let x=74;x<405;x++){
        rows[y]+=Math.min(100,Math.max(0,Math.abs(data[ofs+x-2]-data[ofs+x+2])-24))
      }
    }
    let peak=0,center=65
    for(let y=49;y<99;y++){
      let total=0
      for(let j=y-10;j<=y+10;j++)total+=rows[j]
      if(total>peak){peak=total;center=y}
    }
    if(peak<9000) return [46,44,522,90]
    let left=46,right=535,last=0,first=-1
    for(let x=47;x<578;x++){
      let strength=0
      for(let y=center-11;y<=center+11;y++){
        const i=y*640+x
        strength+=Math.max(0,Math.abs(data[i+1]-data[i-1])-18)
      }
      if(strength>73){
        if(first<0 || (first<68 && last-first<13 && x-last>8))first=x
        last=x
      }
      if(last>104 && x-last>24) {right=last+(stacked?5:10);break}
    }
    if(first>=0 && first<98)left=Math.max(42,first-7)
    if(right===535 && last>420) right=Math.min(585,last+7)
    // A shifted sleeve can leave a second dark frame before the name.
    // Only trim an edge that spans more than the height of a letter and ends a dark area wider
    // than a stroke. Otherwise the l in a name would count as an edge and cut off its start.
    if(stacked)for(let x=38;x<124;x++){
      let edge=0
      for(let y=center-16;y<=center+16;y++){
        const i=y*640+x
        let brightest=0
        for(let k=0;k<=12;k++)brightest=Math.max(brightest,data[i-k])
        if(data[i+4]-brightest>30)edge++
      }
      if(edge>=26 && x+5<right-60)left=Math.max(left,x+5)
    }
    return [left,center-19,right,center+18]
  }
  function strip(gray,W,f){
    const [l,t,r,b]=f.box
    const scale=Math.min(912/(r-l),86/(b-t))
    const w=Math.round(scale*(r-l)),h=Math.round(scale*(b-t))
    const data=sample(gray,W,corners(f),w,h)
    const out=new Uint8Array(960*120).fill(255)
    const hist=new Uint32Array(256)
    for(const v of data)hist[v]++
    function level(frac){
      let sum=0
      for(let i=0;i<256;i++)if((sum+=hist[i])>frac*data.length)return i
      return 255
    }
    const low=level(.05),high=level(.78)
    const gain=255/Math.max(34,high-low)
    for(let j=0;j<h;j++) for(let i=0;i<w;i++){
      out[960*(j+((120-h)>>1))+i+((960-w)>>1)]=Math.max(0,Math.min(255,(data[j*w+i]-low)*gain))
    }
    return out
  }
  // A staggered partner pair has two long, framed title bars in the same column.
  // Rectify the detected outline and search above it too: sometimes only the front card's
  // edges are connected. Keep separate slopes for the two cards.
  function bars(gray,W,f) {
    const start=-332, end=445
    const px=sample(gray,W,corners({...f,box:[0,start,640,end]}),640,end-start)
    const peaks=[]
    for(let k=-12;k<=12;k++) {
      const slope=k/100, rows=[]
      const shifts=[]
      for(let x=112;x<=536;x+=5) shifts.push(x+Math.round(slope*(x-320))*640)
      for(let y=-245;y<=402;y++) {
        const base=(y-start)*640
        let up=0,down=0
        for(const shift of shifts){
          const i=base+shift, diff=px[i+1920]-px[i-1920]
          if(diff>22)up+=Math.min(100,diff)
          if(diff<-22)down+=Math.min(100,-diff)
        }
        rows.push({up,down})
      }
      for(let j=1;j<rows.length-65;j++) {
        const score=rows[j].up
        if(score<1400 || score<rows[j-1].up || score<rows[j+1].up)continue
        let bottom=j+27
        for(let z=j+28;z<=j+64;z++) if(rows[z].down>rows[bottom].down)bottom=z
        if(rows[bottom].down<1200)continue
        const cy=(j+bottom)/2-245
        let dark=0, light=0, ink=0
        for(const shift of shifts) {
          const i=(Math.round(cy)-start)*640+shift
          dark+=px[i-640*54]
          light+=Math.max(px[i],px[i-640*11],px[i+640*11])
          if(Math.abs(px[i-2]-px[i+2])>45 || Math.abs(px[i+3840-2]-px[i+3840+2])>45) ink++
        }
        if(light-dark<shifts.length*30 || ink<6)continue
        peaks.push({cy,slope,score:Math.min(score,rows[bottom].down)+.25*(score+rows[bottom].down)})
      }
    }
    const result=[]
    for(const peak of peaks.sort((a,b)=>b.score-a.score)){
      if(!result.some(other=>Math.abs(other.cy-peak.cy)<58))result.push(peak)
    }
    return result.sort((a,b)=>a.cy-b.cy)
  }
  function aligned(gray,f,bar,W,height) {
    const top=bar.cy-68
    const base=top+Math.min(894,Math.round(894*dist(f.q[0],f.q[1])/dist(f.q[0],f.q[3])*1.4))
    const project=(x,y)=>map(f,x,y+bar.slope*(x-320))
    const q=[project(0,top),project(640,top),project(640,base),project(0,base)]
    for(const p of q){
      p[0]=Math.max(0,Math.min(W-1,p[0]))
      p[1]=Math.max(0,Math.min(height-1,p[1]))
    }
    const card={q,scale:100}
    card.box=locate(gray,W,card,true)
    return card
  }

  function detectStack(gray,W,height,f) {
    const peaks=bars(gray,W,f)
    const near=peaks.filter(p=>p.cy>=29 && p.cy<=114)
    if(near.length!==1)return null
    const anchor=near[0]
    const others=peaks.filter(p=>{
      const gap=Math.abs(anchor.cy-p.cy)
      return gap>=84 && gap<=310 && Math.abs(anchor.slope-p.slope)<=.15
    })
    if(others.length!==1)return null
    const pair=[anchor,others[0]].sort((a,b)=>a.cy-b.cy).map(p=>aligned(gray,f,p,W,height))
    if(pair.some(c=>!valid(c.q)))return null
    pair[1].stacked=true
    return pair
  }
  function expand(gray,W,height,columns) {
    return columns.flatMap(f=>f.stack || [{q:f.q,box:locate(gray,W,f),scale:100}])
  }
  return {expand,aligned,locate,strip,map,valid,corners,dist,find,header,sample}
})()
if(typeof module!=='undefined') module.exports=Cards

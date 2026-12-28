// Colour arithmetic in OKLab, where equal steps look equal. Blends between cords and the
// tint of the background both come from here, so neither turns muddy half way.
const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const gamma=v=>v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055;
export const channels=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);

export function toLab(hex){
  const [r,g,b]=channels(hex).map(linear);
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b), m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),
    s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
}
function labToLinear([L,a,b]){
  const l=(L+.3963377774*a+.2158037573*b)**3, m=(L-.1055613458*a-.0638541728*b)**3, s=(L-.0894841775*a-1.291485548*b)**3;
  return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s];
}
export function toHex(lab){
  let rgb=labToLinear(lab);
  // Outside sRGB: give up chroma, not lightness or hue.
  for(let k=0;k<24&&rgb.some(v=>v<-1e-4||v>1.0001);k++){lab=[lab[0],lab[1]*.94,lab[2]*.94];rgb=labToLinear(lab);}
  return "#"+rgb.map(v=>Math.round(255*gamma(Math.min(1,Math.max(0,v)))).toString(16).padStart(2,"0")).join("");
}
export const mix=(a,b,t)=>{const p=toLab(a),q=toLab(b);return toHex(p.map((v,i)=>v+(q[i]-v)*t));};

/** `count` colours along a line of stops, ends included. */
export function blend(stops,count){
  if(count===1)return [stops[0]];
  return Array.from({length:count},(_,i)=>{
    const at=i/(count-1)*(stops.length-1), k=Math.min(stops.length-2,Math.floor(at));
    return stops.length===1?stops[0]:at===k?stops[k]:at===k+1?stops[k+1]:mix(stops[k],stops[k+1],at-k);
  });
}

export const luminance=hex=>{const [r,g,b]=channels(hex).map(linear);return .2126*r+.7152*g+.0722*b;};
export const contrast=(a,b)=>{const [x,y]=[luminance(a),luminance(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05);};

/**
 * Background tints ("にじみ") for a set of cord colours. Hue and part of the chroma come from the
 * cords; lightness is held in a fixed band, so text over any mixture of them keeps its contrast.
 */
export const grounds={
  mist:{low:.88,high:.97,chroma:.5,limit:.068},
  plain:{low:.975,high:.975,chroma:0,limit:0},
  night:{low:.145,high:.225,chroma:.5,limit:.075}
};
export function tints(colors,ground){
  const {low,high,chroma,limit}=grounds[ground];
  const distinct=[...new Set(colors)], picked=distinct.length<=5?distinct:Array.from({length:5},(_,i)=>distinct[Math.round(i*(distinct.length-1)/4)]);
  // White, black and silver would leave a grey patch; they take a trace of the other colours instead.
  const labs=picked.map(toLab), mean=[1,2].map(k=>labs.reduce((sum,lab)=>sum+lab[k],0)/labs.length);
  return Array.from({length:5},(_,i)=>{
    const [L,a0,b0]=labs[i%labs.length], grey=Math.max(0,1-Math.hypot(a0,b0)/.05)*.9;
    // A pale tint of a deep green turns to mint; lean it towards the yellower, quieter 白緑 of dyed paper.
    const green=Math.max(0,-a0)/(Math.hypot(a0,b0)||1), a=a0+mean[0]*grey, b=b0+mean[1]*grey+green*.03, c=Math.hypot(a,b), k=(1-.45*green)*(c>1e-4?Math.min(limit,c*chroma)/c:0);
    // Repeated colours still differ a little in lightness, so one-colour works keep some depth.
    const lift=(L+(i>=picked.length?.35*((i%2)*2-1):0));
    return [low+(high-low)*Math.min(1,Math.max(0,lift)),a*k,b*k];
  });
}
/** The bookmark count takes the strongest colour of the work, dark enough for white lettering. */
export function sealOf(colors){
  const [,a,b]=colors.map(toLab).sort((p,q)=>Math.hypot(q[1],q[2])-Math.hypot(p[1],p[2]))[0];
  return toHex([.47,a,b]);
}

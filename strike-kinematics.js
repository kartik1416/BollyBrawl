const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
// Anatomical sequencing: the support foot and pelvis drive first; the shoulder
// follows; extension arrives at contact and returns through a bent knee/elbow.
export function kineticStrike(attack,timing){
 const frame=attack.frame,contact=timing.startup,end=contact+timing.active;
 const drive=ease(frame/contact),recover=ease((frame-end)/timing.recovery),wind=ease(frame/(contact*.55))*(1-ease((frame-contact*.55)/(contact*.45)));
 const extension=ease((frame-contact*.55)/(contact*.45))*(1-ease((frame-end)/(timing.recovery*.48)));
 const hip=drive*(1-recover),chamber=ease(frame/(contact*.65))*(1-extension)*(1-ease((frame-end)/(timing.recovery*.55)))+ease((frame-end)/(timing.recovery*.30))*(1-ease((frame-end)/(timing.recovery*.85)));
 return {hip,wind,extension,chamber:clamp(chamber,0,1),plant:1-ease((frame-end-timing.recovery*.55)/(timing.recovery*.45)),drive:hip*.22,opposition:hip*.14};
}
export function strikeFootTarget(attack,motion,side,air=false){
 const sign=side==='L'?1:-1,round=attack.style==='roundhouse',e=motion.extension,c=motion.chamber;
 return [sign*(.14+(round?.26:.04)*e),.12+c*.38+e*(air?1.04:round?1.12:1.04),.04+c*.12+e*(round?.79:.99)];
}

// Fictional tuning masses in kg, not measurements of the people inspiring the roster.
export const fighterMass=kind=>({safari:90,blast:74,spin:80,slap:86,burst:94,spit:84})[kind]||80;
export function contactVelocity(move,kind,chained=false){const impulse=move==='kick'?136:move==='sweep'?90:88;return impulse/fighterMass(kind)*(chained?.5:1);}
export function separateBodies(a,b,minGap=.62){const gap=b.x-a.x;if(Math.abs(gap)>=minGap||Math.abs(a.y-b.y)>=1.15)return;const sign=gap>=0?1:-1,overlap=minGap-Math.abs(gap),total=fighterMass(a.kind)+fighterMass(b.kind);a.x-=sign*overlap*fighterMass(b.kind)/total;b.x+=sign*overlap*fighterMass(a.kind)/total;}

async function extract(){
 const page=location.href,m=location.pathname.match(/^\/(?:[\w-]+\/)?poe2\/profile\/([^/]+)\/([^/]+)\/character\/([^/]+)\/?$/);
 if(location.origin!=='https://poe.ninja'||!m)return null;
 const [account,league,name]=m.slice(1).map(decodeURIComponent);
 if([account,league,name].some(v=>!v||/[/?#\\]/.test(v)))return null;
 const prefix='/api/protected/characters/poe2/profile/characters/'+[account,league,name].map(encodeURIComponent).join('/')+'/model/';
 const found=performance.getEntriesByType('resource').reverse().map(r=>new URL(r.name)).find(u=>u.origin===location.origin&&u.pathname.startsWith(prefix)&&/^\d+$/.test(u.pathname.slice(prefix.length)));
 const response=await fetch(found?.href||prefix+'14',{redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!response.ok)return null;
 const c=(await response.json()).charModel;
 if(page!==location.href||c?.name!==name||c.account.replace('#','-').toLowerCase()!==account.toLowerCase()||!Array.isArray(c.items))return null;
 const clean=s=>String(s).replace(/\[([^\]|]+)\|([^\]]+)\]/g,'$2').replace(/[\[\]]/g,'').replace(/\s+/g,' ').trim();
 const gear=arr=>(arr||[]).map(({itemData:i,itemSlot})=>{
 const mods=Object.entries(i).filter(([k,v])=>k.endsWith('Mods')&&Array.isArray(v)&&v.length).map(([k,v])=>k.slice(0,-4)+': '+v.map(clean).join('; '));
 const props=(i.properties||[]).filter(p=>p.values?.length).map(p=>clean(p.name)+' '+p.values.map(v=>v[0]).join('/'));
 return [i.inventoryId||itemSlot,[i.name,i.typeLine||i.baseType].filter(Boolean).map(clean).join(' '),i.corrupted?'Corrupted':'',...props,...(i.socketedItems||[]).map(r=>'Socket: '+clean(r.typeLine||r.name)),...mods].filter(Boolean).join(' | ');
 });
 const stats=Object.entries(c.defensiveStats||{}).filter(([,v])=>typeof v==='number').map(([k,v])=>k+'='+v).join(', ');
 const skills=(c.skills||[]).map(s=>s.allGems.map(g=>clean(g.name)+' L'+(g.level??'?')+(g.calculatedLevels?.level>g.level?'→'+g.calculatedLevels.level:'')+' Q'+(g.calculatedLevels?.quality??g.quality??'?')).join(' + ')+(s.dps||[]).map(d=>` | ${clean(d.name)} DPS ${d.dps} DoT ${d.dotDps}`).join(''));
 const nodes=(c.keystones||[]).map(k=>clean(k.name+': '+k.stats.join('; ')));
 const ids=[];let matched=0,total=0,quest=0;
 try{
 if(c.passiveTreeName!=='PassiveTree-1.0')throw Error();
 const [tree,a,b]=await Promise.all(['fc3557d7155c610f','cd98ebec519315db','07cd3a5aad0df894'].map(async hash=>{
 const r=await fetch('https://assets.poe.ninja/d/'+hash+'.json',{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error();return r.json();}));
 const choices=Object.values(tree.attributeChoices);
 function effect({id,v}){
 const t=(b.stats[id]||a.stats[id])?.[0]?.t;
 if(t&&v>=0&&!/\{(?!0(?::\+d)?\})/.test(t))return clean(t.replaceAll('{0:+d}','+'+v).replaceAll('{0}',String(v)));
 return id.replaceAll('_',' ')+'='+v;
 }
 for(const [index,key] of ['passiveSelection','passiveSelectionSet1','passiveSelectionSet2','passiveSelectionSet3'].entries()){
 const counts=new Map();
 for(const id of c[key]||[]){
 total++;const base=tree.nodes[id],opt=c.passiveSkillOverrides?.[id];
 if(!base){if(opt?.startsWith('QuestFlag'))quest++;continue;}
 const n=opt?(base.variants?.find(x=>x.id===opt)||choices.find(x=>x.id===opt)):base;
 if(!n?.name)continue;
 const line=clean(n.name)+(base.isAscendancyStart?' (จุดเริ่มต้น)':'')+(n.stats?.length?': '+n.stats.map(effect).join('; '):'');
 counts.set(line,(counts.get(line)||0)+1);matched++;
 }
 if(counts.size)ids.push(index?'ชุดอาวุธ '+index:'โหนดหลัก',...[...counts].map(([s,num])=>num>1?num+' × '+s:s));
 }
 if(total>matched)ids.push(`ไม่พบในตาราง ${total-matched} รหัส (รวมตัวเลือกรางวัลเควสต์ ${quest})`);
 }catch{ids.splice(0,ids.length,'โหลดตาราง Passive ไม่ได้หรือเวอร์ชันไม่ตรง');matched=total=0;}
 if(page!==location.href)return null;
 return {title:`${name} · Lv ${c.level} ${c.class}`,header:`PoE2 | ${name} | Lv ${c.level} ${c.class} | ${c.league} | ${c.updatedUtc||''} | Weapon set ${c.useThirdWeaponSet?3:c.useSecondWeaponSet?2:1} | Bonded ${c.enableBondedMods}`,groups:[['ค่าสถานะ',[stats].filter(Boolean)],['อุปกรณ์และรูน',gear(c.items)],['สกิลและหินสนับสนุน',skills],['ขวดและชาร์ม',gear(c.flasks)],['จิวเวล',gear(c.jewels)],['Keystone',nodes],['Passive Tree '+(total?matched+'/'+total:'ไม่พร้อม'),ids]]};
}
const $=s=>document.querySelector(s),msg=$('#msg'),get=$('#get'),box=$('textarea'),section=$('section');
function show(data){
 $('#info').textContent=data.title;$('#fields').replaceChildren();
 const choices=data.groups.map(([label,lines],i)=>{
 const row=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=!!lines.length;check.disabled=!lines.length;
 row.append(check,label+(lines.length?(i&&i!==6?' · '+lines.length:''):' · ไม่พบข้อมูล'));$('#fields').append(row);check.onchange=update;return check;
 });
 function update(){msg.textContent='';box.value=[data.header,...data.groups.flatMap(([title,lines],i)=>choices[i].checked?['\n'+title,...lines]:[])].join('\n');$('#size').textContent='ดูข้อความ · '+box.value.length.toLocaleString()+' ตัวอักษร';}
 update();section.hidden=false;get.textContent='ดึงข้อมูลใหม่';
}
get.onclick=async()=>{
 get.disabled=true;get.textContent='กำลังดึงข้อมูล…';section.hidden=true;msg.textContent='';
 try{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(new URL(tab.url).origin!=='https://poe.ninja')throw Error();
 const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:extract});if(!result)throw Error();show(result);
 }catch{$('#info').textContent='ไม่พบข้อมูลตัวละคร';msg.textContent='เปิดหน้า poe.ninja/poe2/profile ของตัวละคร รอให้เห็นอุปกรณ์ แล้วลองอีกครั้ง';get.textContent='ลองอีกครั้ง'}finally{get.disabled=false}
};
$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(box.value);msg.textContent='คัดลอกแล้ว · วางในแชทด้วย Ctrl+V'}catch{$('details').open=true;box.select();msg.textContent='กด Ctrl+C เพื่อคัดลอกข้อความที่เลือก'}};
$('#save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([box.value],{type:'text/plain;charset=utf-8'}));a.download='POE2-Build.txt';a.click();msg.textContent='ส่งไฟล์ให้ Chrome ดาวน์โหลดแล้ว';setTimeout(()=>URL.revokeObjectURL(a.href),5000)};
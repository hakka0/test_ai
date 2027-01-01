// Export transparent board overlays and replay measurements from the PC engine.
import { createRequire } from 'node:module';
import { readFileSync, cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { CW, CH, SKILL_MULT } from '../../public/js/data.js';
import { pixelDrills, pixelVariants, training } from '../../public/js/ex-lab-battle.js';
import { pixelIndex, statusRows } from '../../public/js/ex-pixel-index.js';
import { exPlans } from '../../public/js/ex-plans.js';
import { rows, cell, frames, png } from '../../public/js/ex-atlas.js';
import { drawExArea, teamRangeColors } from '../../public/js/ex-effects.js';

const { createCanvas, loadImage } = createRequire(import.meta.url)('@napi-rs/canvas');
const root = fileURLToPath(new URL('../../', import.meta.url));
const media = join(root,'public/ex-pixel');
const dir = resolve(process.argv[2]);
mkdirSync(join(dir,'ranges'),{recursive:true});
const write = (path, value) => writeFileSync(join(dir,path),value);
const entries = Object.entries(pixelIndex);
const motions=JSON.parse(readFileSync(join(media,'motions.json'),'utf8'));
const avatars = createCanvas(52,56*entries.length);
const thumbs = avatars.getContext('2d');
const data = {
  version:2, forge:'0x0funky/agent-sprite-forge@6b4e565a14712af701d94acd13cdbbeb1633d14a',
  clock:{referenceHz:30, practiceHz:60, timeScale:.42, firstTick:1, minimumDelayTicks:6},
  board:{cols:8,rows:8, targetHp:4000, targetDefense:0, skillMultiplier:SKILL_MULT},
  media:{
    actors:{cell:88,anchor:[44,77],frames:32,rows:['좌전방','정면','우전방','좌후방','후면','우후방']},
    basic:{cell:88,anchor:[44,77],frames:32,clock:'motions.json'},
    impact:{cell:64,frames:12}, status:{cell:24,frames:8,rows:statusRows}, common:{cell,frames,rows},
    ranges:{cell:160,columns:['ally','enemy'],attackColors:teamRangeColors},
  },
  skills:{}
};
const csv=[['학생','영문명','EX','키','원본 그룹','성급','조건','총피해','피해 대상 수','피해 횟수 합계','실회복 표시 합계','보호막 부여 표시 합계','최대 체력','공격력','방어 비율','기본 사거리','공격속도','치명 확률','치명 배율','최대 마나','EX 배율','적용 단계 수','첫 발동(초)','마지막 발동(초)','영역','효과','시점 근거']];
const round = n => Number(n.toFixed(5));
const point = u => [round(u.x/CW),round(u.y/CH)];

function overlays(key,sim){
  const visuals=new Map();
  for(const v of sim.visuals){
    if (v.field || v.pulse) continue;
    const {shape,x,y,heading,length,width,radius,angle,count,unit}=v.area;
    const chain=shape==='chain' ? v.selected?.map(point) : undefined;
    const desc={team:v.team,shape,center:point(unit??{x,y}),heading,length,width,radius,angle,count,chain};
    const id=JSON.stringify(desc);
    if(!visuals.has(id)) visuals.set(id,{v,desc,phases:new Set()});
    visuals.get(id).phases.add(v.phase);
  }
  if(!visuals.size)throw Error('Missing area '+key);
  const canvas=createCanvas(320,160*visuals.size);
  const ctx=canvas.getContext('2d');
  const layout=[];
  for(const {v,desc,phases} of visuals.values()){
    for(let col=0;col<2;col++){
      ctx.save();
      ctx.translate(160*col,160*layout.length);
      ctx.beginPath();ctx.rect(0,0,160,160);ctx.clip();
      ctx.scale(.25,.25);
      drawExArea(ctx,(x,y)=>({x:x/CW*80,y:y/CH*80}),v,.66,false,
        col ? [...teamRangeColors].reverse() : teamRangeColors);
      ctx.restore();
    }
    layout.push({...desc,phases:[...phases]});
  }
  write('ranges/'+key+'.png',canvas.toBuffer('image/png'));
  return layout;
}

for(const [key,ref] of entries){
  const path='actors/'+key+'.png';
  thumbs.drawImage(await loadImage(join(media,path)),18,110,52,56,0,ref.impact*56,52,56);
  const results=[];
  for(const [choice,condition] of (pixelVariants[key]??['기본']).entries()){
    for(let star=1;star<=3;star++){
      const s=training(key,star,undefined,false,false,true,choice);
      const c=s.caster, d=c.def;
      const initial=s.units.map(u=>({team:u.team,hp:u.hp,maxHp:u.maxHp,position:point(u)}));
      const stats={maxHp:c.maxHp,atk:c.atk,defense:c.defense,range:d.stats.range,as:c.as,
        crit:c.crit,critDmg:c.critDmg,manaMax:c.manaMax,skillMultiplier:SKILL_MULT[star-1]};
      while(s.frame<s.last)s.step();
      if(!results.length){
        data.skills[key]={name:d.name,nameEn:d.nameEn,school:d.school,weapon:d.weapon,reference:ref,
          plan:{...exPlans[ref.student],label:pixelDrills[key].label},actor:path,basic:motions[key],impactRow:ref.impact,
          rangeRows:overlays(key,s),skill:c.skill,results};
      }
      const steps=c.skill.rules[s.variant].steps;
      const hits=s.log.filter(e=>e.name==='피해' && e.unit.team!==c.team);
      const sum=name=>s.log.reduce((n,e)=>e.name===name?n+e.amount:n,0);
      const affected=new Set(hits.map(e=>e.unit)).size;
      results.push({star,condition,ruleIndex:s.variant,stats,initial,ticks:s.events,
        totalDamage:round(c.damageDealt),targetsDamaged:affected,hits:hits.length,
        displayedHeal:sum('회복'),displayedShield:sum('보호막'),
        displayLog:s.log.map(e=>({tick:e.at,unit:s.units.indexOf(e.unit),type:e.name,amount:e.amount,damage:e.damage}))});
      const unique=items=>[...new Set(items)].join(' / ');
      csv.push([d.name,d.nameEn,c.skill.name,key,ref.group,star,condition,round(c.damageDealt),affected,hits.length,
        sum('회복'),sum('보호막'),...Object.values(stats),steps.length,round(s.events[0]/60),round(s.events.at(-1)/60),
        unique(steps.map(e=>e.target.team+' '+e.target.shape)),
        unique(steps.flatMap(t=>t.effects.map(e=>[e.kind,e.stat??e.mode,e.amount ? '기본 '+e.amount : null,e.percent ? e.percent+'%' : null,
          e.duration?e.duration+'초':null].filter(Boolean).join(' ')))),unique(steps.map(e=>e.basis))]);
    }
  }
}
writeFileSync(join(media,'avatars.png'),avatars.toBuffer('image/png'));
cpSync(media,dir,{recursive:true});
cpSync(join(root,'../docs/EX-81.zip'),join(dir,'EX-81.zip'));
cpSync(join(root,'tools/ex-forge/PACK.md'),join(dir,'README.md'));
write('common.png',Buffer.from(png.split(',')[1],'base64'));
write('EX-Pixel-values.json',JSON.stringify(data,null,2)+'\n');
write('EX-Pixel-values.csv','\uFEFF'+csv.map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n');
console.log(entries.length,'skills,',csv.length-1,'practice outcomes');

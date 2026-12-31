"""Render six-view EX pose strips and a transparent combat symbol atlas.
Usage: python tools/ex-forge/pixel.py /path/to/agent-sprite-forge
"""
import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageColor

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/ex-pixel'
sys.path.insert(0, str(Path(sys.argv[1]) / 'skills/generate2dsprite/scripts'))
import hibit_fx

SIZE = 88
N = 16
DARK = '#14182f'
WHITE = '#fff9eb'
SKIN = '#ffdbc7'
STEEL = '#687395'
TAU = math.tau
sin, cos = math.sin, math.cos


def roster():
    script = """import {PC_STUDENTS} from './public/js/pc-students.js';
    import {exPlans} from './public/js/ex-plans.js';
    console.log(JSON.stringify(Object.fromEntries(PC_STUDENTS.map(s=>[s.key,
        {studentId:s.studentId,slug:s.slug, weapon:s.weapon,...exPlans[s.key]}]))));"""
    return json.loads(subprocess.check_output(['node','--input-type=module','-e',script],cwd=ROOT))


def ink(hexcode, k):
    return tuple(round(c*k) for c in ImageColor.getrgb(hexcode))


def reduce(frames, size, colors=36):
    # One registered crop, scale and indexed palette across every facing.
    result, _, _ = hibit_fx.pixelize([np.asarray(f) for f in frames], target_px=size,
                                      axis='h', palette=None, colors=colors, coverage=.38)
    return [Image.fromarray(x) for x in result]


def bases(slug):
    src = Image.open(ROOT / 'public/units/students/sheets' / (slug+'.png')).convert('RGBA')
    w = src.width//3
    assert src.height == w*2
    faces = []
    for i in range(6):
        x, y = i%3*w, i//3*w
        tile = src.crop((x,y,x+w,y+w))
        faces.append(tile.resize((144,144),Image.Resampling.LANCZOS))
    return reduce(faces,56)


def segment(d, p, q, fill, width):
    d.line((p,q),DARK,width+2)
    d.line((p,q),fill,width)


def orb(d,x,y,r,c,outline=None):
    d.ellipse((x-r,y-r,x+r,y+r),c,outline)


def tool(d, x, y, side, theta, w, color, hot, armored):
    # Weapon parts are plotted on a new local axis for every drawing.
    u,v=cos(theta)*side,sin(theta)
    def at(a,b=0):
        return round(x+u*a-v*b*side),round(y+v*a+u*b*side)
    def block(a,b,l,h,fill):
        d.polygon([at(a,b),at(a+l,b),at(a+l,b+h),at(a,b+h)],fill,DARK)
    long=w in ('SR','RG','RL','MG','FT')
    tip=22 if long else 12 if w in ('HG','SMG') else 17
    block(-5,-2,7,5,STEEL)
    block(2,0,3,6,STEEL)
    block(6,-2,tip-5,3,STEEL)
    block(-2,-4,14 if long else 11,7,WHITE if w in ('AR','RG','SMG') else STEEL)
    d.line([at(0,-2),at(7,-2)],color,2)
    if w in ('MG','GL','FT'):
        orb(d,*at(6,3),4,STEEL,DARK)
        orb(d,*at(6,3),1,color)
    if w in ('SR','RG'):
        block(0,-7,8,4,STEEL)
        orb(d,*at(7,-6),1,color)
    if w in ('RL','RG') or armored:
        block(7,-4,tip-6,8,STEEL)
        d.line([at(8,0),at(tip,0)],color,2)
    block(tip-2,-3,4,5,DARK)
    if hot:
        d.polygon([at(tip,-1),at(tip+4,-5),at(tip+4,-2),at(tip+10),at(tip+3,2),at(tip+2,5)],color)
        d.line([at(tip),at(tip+6)],WHITE,2)
        d.point(at(tip+8,3),WHITE)


def pose(src, actor, key, face, i):
    # A planted foot line and separately drawn legs, arms, props and muzzle.
    t=i/(N-1)
    col=face%3
    back=face>=3
    side=-1 if col==0 else 1
    style, color=actor['style'],actor['color']
    armed=key=='toki_armed'
    shield=style=='guard'
    cast=style in ('med','wave','scan','stamp','pulse','drone','book','pen','box','load','snack','hail','cross','decoy','quake')
    toss=style in ('lob','mine','dice','bottle','splash','firework')
    mobile=style in ('dash','leap','ricochet','swing')
    idx=actor['studentId']
    burst=style in ('salvo','twin','fan','fire','ricochet')
    hot=(i in ((5,7,9,11) if burst else (7,8))) and not cast and not shield and not toss
    recoil=(3 if hot else 0)
    wind=max(0,sin(min(1,t*2.2)*math.pi))
    swing=sin(math.pi*t)**1.35
    reach=min(1,max(0,min((i-1)/4,(15-i)/4)))
    lift=round(12*sin(max(0,min(1,(i-3)/10))*math.pi)) if mobile else 0
    shift=round(9*sin(t*TAU)*swing) if mobile else round(3*swing-3*wind)-recoil
    x=44+side*shift
    foot=77-lift
    bend=round(5*wind+(3 if shield else 1)*swing+recoil/2)
    y=foot-23+bend
    center=src.width//2
    top=y-34
    im=Image.new('RGBA',(SIZE,SIZE))
    d=ImageDraw.Draw(im)
    def attach(tile,px,py):
        im.alpha_composite(tile,(int(px),int(py)))
    def limb(sign,hand):
        a=x+sign*6,y+1
        b=x+sign*(9+round(reach*3)),y+6-round(reach*3)
        segment(d,a,b,STEEL,4)
        segment(d,b,hand,WHITE,3)
        orb(d,*hand,2,SKIN,DARK)
    if armed or key=='toki':
        for sign in [-1,1]:
            ax=x+sign*(12+round(7*reach))
            h=y-11-round(reach*(17 if armed else 9))
            segment(d,(x,y+4),(ax,h+12),STEEL,7)
            d.polygon([(ax-5,h+16),(ax-4,h-5),(ax+4,h),(ax+5,h+17),(ax,y+11)],'#374366',DARK)
            d.line((ax-2,h,ax-2,h+12),color,2)
            d.line((ax+2,h+6,ax+2,h+14),WHITE,2)
    # Footwork and/or recoil on alternating feet, held to the same ground plane.
    for sign in (-1,1):
        k=round((4 if mobile or burst else 2)*reach)
        ankle=x+sign*(5+k),foot-2-(round(swing*6) if mobile and sign==side else 0)
        knee=x+sign*(5+k)+side*round(2*wind),y+14
        segment(d,(x+sign*4,y+9),knee,STEEL,3)
        segment(d,knee,ankle,WHITE if idx%3==0 else ink(color,.44),3)
        d.rounded_rectangle((ankle[0]-3,ankle[1]-2,ankle[0]+3,ankle[1]+2),1,DARK)
        d.line((ankle[0]-2,ankle[1]+1,ankle[0]+2,ankle[1]+1),color)
    def action():
        if not reach:
            return
        for sign in (-side,side):
            dominant=sign==side
            double=style=='twin' or key in ('tsurugi','yuuka')
            up=round((14 if dominant else 6)*reach)
            hx=x+sign*round(9+4*reach)
            hy=y+8-up
            if shield and dominant:
                limb(sign,(hx,y))
                r=round(reach*8)+3
                d.polygon([(hx-r,y-8),(hx,y-11),(hx+r,y-8),(hx+r,y+5),(hx,y+13),(hx-r,y+5)],ink(color,.42),DARK)
                d.line([(hx-r+1,y-7),(hx,y-10),(hx+r-1,y-7),(hx+r-1,y+5),(hx,y+12),(hx-r+1,y+5),(hx-r+1,y-7)],color,2)
                d.line((hx-4,y,hx+4,y),WHITE,2)
                d.line((hx,y-5,hx,y+6),WHITE,2)
            elif cast or toss:
                if toss: hy-=round(10*wind)
                limb(sign,(hx,hy))
                if not dominant:continue
                if style in ('book','pen','box','scan','stamp','wave','drone','med','load'):
                    d.rectangle((hx-6,hy-8,hx+5,hy),DARK)
                    d.rectangle((hx-5,hy-7,hx+4,hy-2),color)
                    d.line((hx-3,hy-5,hx+2,hy-5),WHITE)
                    if style=='book':d.line((hx,hy-8,hx,hy),DARK)
                elif style=='snack':
                    orb(d,hx,hy-4,5,'#ffae62',DARK)
                    d.line((hx-3,hy-4,hx+3,hy-4),'#ef637a',2)
                elif not toss or i<=6:
                    orb(d,hx,hy-5,4,color,DARK)
                    orb(d,hx-1,hy-6,2,WHITE)
                elif i<=10:
                    d.line((hx,hy,hx+side*6,hy-7),WHITE,2)
            elif dominant or double:
                hx=x+sign*(8 if double else 6)
                hy=y+7-round(8*reach)
                limb(sign,(hx,hy))
                angle=1.15*(1-reach)-.07-recoil*.065
                if back:angle-=.67*reach
                if style=='fan':angle+=.4*(t-.5)
                tool(d,hx,hy,sign,angle,actor['weapon'],color,hot and (not double or dominant==(i%4==1)),armed)
            else:
                limb(sign,(x+side*2,y+5))
    if back:action()
    # The original art supplies the costume and head. Trim the lowered weapon
    # outside the jacket silhouette once a hand has lifted its own prop.
    if reach:
        attach(src.crop((center-9,30,center+9,46)),x-9,y-4)
        attach(src.crop((0,0,src.width,33)),x-center+side*round(swing*2),top+2)
    else:
        attach(src.crop((0,0,src.width,46)),x-center,top)
    if not back:action()
    if reach:
        for j in range(4):
            a=3*t+j*TAU/4
            px=x+round(22*cos(a)); py=y+round(6*sin(a))-int(15*((t+j*.23)%1))
            d.line((px,py,px,py-2),color,2)
            d.point((px,py-2),WHITE)
    return im


def actors():
    out=OUT/'actors'
    out.mkdir(parents=True,exist_ok=True)
    profiles=roster()
    for row in json.loads((ROOT/'tools/ex-reference/video-motion.json').read_text()):
        key=next(k for k,v in profiles.items() if v.get('slug') and v.get('studentId')==row['id'])
        actor=profiles[key]
        faces=bases(actor['slug'])
        for variant in ([key,'toki_armed'] if key=='toki' else [key]):
            dest=Image.new('RGBA',(N*SIZE,6*SIZE))
            for f,source in enumerate(faces):
                for i in range(N):
                    img=pose(source,actor,variant,f,i)
                    dest.paste(img,(i*SIZE,f*SIZE))
            dest.save(out/(variant+'.png'))
            print(variant,flush=True)


if __name__=='__main__':
    actors()

"""Render independent six-view EX and basic attack pose strips.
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


from choreography import KEYS, SCORES, READY

N = 32
BASIC = 32
DUAL = {'yuuka','tsurugi','neru','mina'}
SHOOT = {'gun','dual','rocket','heavy','mech','cannon','flame','scope','petal','star','paint','riot'}
TRAVEL = {'leaf','coin','flash','mine','bomb','smoke','heart','bottle','dice','decoy','crate'}
GESTURES = json.loads(Path(__file__).with_name('gestures.json').read_text())


def blend(points, t):
    for (a, left), (b, right) in zip(points, points[1:]):
        if t <= b:
            f = min(1, max(0, (t-a)/(b-a)))
            f = f*f*(3-2*f)
            return [x+(y-x)*f for x,y in zip(left,right)]
    return points[-1][1]


def resources(src, key, facing):
    src = src.copy()
    # Remove the large stowed launcher which crosses the hair in this sheet.
    if key=='alice':
        mask=ImageDraw.Draw(src)
        if facing==5:
            mask.polygon([(0,10),(10,10),(16,30),(0,30)],0)
            mask.rectangle((36,29,51,44),0)
        else:
            mask.polygon([(38,8),(51,8),(51,31),(34,31)],0)
            mask.rectangle((0,29,13,44),0)
    mid = src.width//2
    # Keep the student's original jacket, bangs and shoulders registered.
    head = src.crop((0,0,src.width,30))
    body = src.crop((mid-8,28,mid+8,45))
    tails = src.crop((0,29,src.width,43))
    tails.paste((0,0,0,0),(max(0,mid-11),0,min(tails.width,mid+11),14))
    return head,body,tails


def decorate(d,kind,x,y,c,t):
    dark=ink(c,.43)
    def box(a,b,w,h,col=WHITE):
        d.rectangle((x+a,y+b,x+a+w,y+b+h),col,DARK)
    def line(x1,y1,x2,y2,col=WHITE,n=2):
        d.line((x+x1,y+y1,x+x2,y+y2),col,n)
    def cross():
        line(-3,0,3,0)
        line(0,-3,0,3)
    if kind in ('drone','med'):
        for sign in (-1,1):
            line(0,1,sign*7,-2,STEEL,3)
            box(sign*7-5,-4,10,2,c)
            line(sign*7-4,-6,sign*7+3,-6,WHITE,1)
        box(-6,-3,12,8,dark)
        if kind=='med':cross()
        else:orb(d,x,y+1,3,c,DARK);orb(d,x,y,1,WHITE)
    elif kind in ('riot','tower','hex'):
        r=11 if kind=='hex' else 9
        p=[(x+a,y+b)for a,b in [(0,-15),(r,-10),(r,7),(0,15),(-r,7),(-r,-10),(0,-15)]]
        d.polygon(p,dark,DARK)
        d.line(p,c,2)
        if kind=='hex':
            for a in (-6,6):line(0,-8,a,-4,c,1);line(0,7,a,3,c,1)
            cross()
        else:
            box(-6,-7,12,5,c)
            line(-4,6,4,6,WHITE,1)
    elif kind in ('pad','mag','book','pen','radio','milk','remote','flare','seal'):
        w=9 if kind=='book' else 6 if kind in ('pad','pen','seal') else 4
        box(-w,-9,w*2,13,WHITE if kind=='milk' else dark)
        box(-w+1,-7,2*w-2,9,c)
        if kind in ('radio','flare','remote'):line(2,-9,2,-15,DARK)
        if kind=='book':line(0,-8,0,3,WHITE,1)
        if kind=='pen':line(3,3,8,-10,WHITE)
        line(-w+3,-4,w-3,-4)
    elif kind in ('wave','horn'):
        d.polygon([(x-8,y-4),(x+7,y-10),(x+7,y+6),(x-8,y+1)],WHITE,DARK)
        box(-8,-4,7,6,c)
        line(6,-9,6,5,c)
    elif kind in ('donut','burger','pan'):
        orb(d,x,y,7,'#ffb950',DARK)
        if kind=='donut':orb(d,x,y,3,dark,DARK)
        else:line(-6,0,6,0,'#db5e3c',3);line(-5,2,5,2,'#96d047')
    elif kind in ('hammer','stamp','flag','brush','charm'):
        line(0,5,0,-17,DARK,4);line(0,4,0,-16,WHITE)
        if kind=='flag':
            d.polygon([(x,y-17),(x+14,y-13),(x+2,y-6)],c,DARK)
        else:box(-8,-17,16,8,c);line(-5,-13,5,-13)
    elif kind=='decoy':
        orb(d,x,y,10,WHITE,DARK)
        for a in [-4,4]:orb(d,x+a,y-3,1,DARK)
        box(-3,0,6,3,'#ffbf42')
    elif kind in ('armor','trail','cooler','fan','leaf','star','petal','coin','heart'):
        n=5 if kind in ('star','leaf') else 4
        pts=[(x+round(math.sin(j*math.pi/n+t)*r),y-round(math.cos(j*math.pi/n+t)*r))for j in range(n*2)for r in [9 if j%2==0 else 4]]
        d.polygon(pts,c,DARK);orb(d,x,y,3,WHITE)
    elif kind in ('case','crate','dice'):
        box(-8,-8,16,16,c)
        if kind=='dice':
            for k in (-4,0,4):orb(d,x+k,y+k,2,DARK)
        else:cross()
    elif kind=='bottle':
        box(-3,-7,6,11,c);box(-2,-11,4,6,WHITE)
    else:
        orb(d,x,y,6,dark,DARK)
        box(-2,-9,4,4,c)
        line(-4,0,4,0,c)


def gun(d,x,y,side,pitch,w,c,hot,heavy,back,straight):
    length={'MG':23,'SR':25,'RL':23,'RG':26,'SG':17,'HG':10,'SMG':13,'FT':20}.get(w,19)
    length=min(length,36-abs(x-44))
    if straight:length*=.82
    if back:pitch-=30 if straight else 14
    # Keep the muzzle (including its flash) inside the cell on kneeling poses.
    pitch=min(pitch, math.degrees(math.asin(min(1,max(0,79-y)/(length+8)))))
    angle=math.radians(pitch)
    def pt(a,b=0):
        return (round(x+side*(a*cos(angle)-b*sin(angle))),round(y+a*sin(angle)+b*cos(angle)))
    def box(a,b,u,v,col):
        d.polygon([pt(a,b),pt(u,b),pt(u,v),pt(a,v)],col,DARK)
    box(-6,-2,4,3,STEEL)
    box(2,-1,6,6,STEEL)
    box(2,-3,length,0,STEEL)
    box(-2,-5,length*.66,2,WHITE if w in ('SMG','AR','RG') else '#495772')
    d.line([pt(0,-3),pt(length*.6,-3)],c,2)
    if w in ('MG','GL','FT'):
        orb(d,*pt(6,3),5 if heavy else 4,STEEL,DARK)
        orb(d,*pt(6,3),2,c)
    if w in ('SR','RG'):
        box(0,-8,9,-5,STEEL)
        orb(d,*pt(8,-7),1,c)
    if w in ('RL','RG') or heavy:
        box(6,-6,length-2,3,STEEL)
        d.line([pt(7,-2),pt(length,-2)],c,3)
        d.line([pt(8,-2),pt(length-3,-2)],WHITE,1)
    box(length-2,-4,length+1,1,DARK)
    if hot:
        d.polygon([pt(length,-1),pt(length+3,-6),pt(length+4,-3),pt(length+8,-1),pt(length+3,3),pt(length+3,6)],c)
        d.line([pt(length,-1),pt(length+6,-1)],WHITE,2)


def draw(parts, actor, key, face, pose, data, prop, t, power, hot, kick):
    # Draw each stance from scratch. Feet stay on one baseline as the torso
    # lunges forward. The far arm and rear-facing gear pass behind the body.
    head,body,tails=parts
    color=actor['color']
    back=face>=3
    straight=face%3==1
    side=-1 if face%3==0 else 1
    if straight and data['turn']<0:side*=-1
    x,bend,lean,width,foot,hx,hy,sx,sy,pitch=pose
    high=prop in ('mech','heavy','cannon')
    dual=prop=='dual'
    swing=sin(t*TAU)*power
    width+=power*(data['spread']-5)*.65
    height=power*(4-data['crouch'])
    bend+=height if bend>0 else -min(power*data['lift'],3)
    lean+=power*(data['tilt']-1)+swing*data['sweep']*.42
    pitch+=swing*data['sweep']*2.3
    hx+=power*(data['reach']-4)*.62
    hy-=power*data['right']*1.45
    sy-=power*data['left']*1.45
    foot+=power*data['step']*.66
    shift=round(x-kick*2)
    hip=44+side*shift
    lift=round(max(0,-bend))
    y=54+round(min(10,bend))
    lead=round(max(-9,min(9,lean-2*kick)))
    chest=hip+side*round(lead*.5)
    cx=hip+side*lead
    canvas=Image.new('RGBA',(SIZE,SIZE))
    d=ImageDraw.Draw(canvas)
    def paste(im,x,y):canvas.alpha_composite(im,(round(x-im.width/2),round(y)))
    armor=key=='toki_armed' or prop=='armor'
    if armor:
        for sign in (-1,1):
            a=hip+sign*round(13+power*9)
            b=y-10-round(power*16)
            segment(d,(hip,y+3),(a,b+12),STEEL,8)
            d.polygon([(a-6,b+16),(a-5,b-5),(a+5,b),(a+6,b+24),(a,y+11)],'#374366',DARK)
            d.line((a-2,b,a-2,b+16),color,3)
            d.line((a+2,b+4,a+2,b+10),WHITE,2)
    paste(tails,cx-side*lead*.44,y-5)
    for sign in (-1,1):
        up=round(max(0,sign*foot))
        ax=44+side*round(sign*width+.3*shift)
        ay=75-lift-up
        knee=(hip+side*round(sign*width*.68+max(0,bend)*.4+up*.5),round((ay+y+8)*.5)-up//3)
        segment(d,(hip+sign*side*4,y+6),knee,'#79869d',4)
        segment(d,knee,(ax,ay),ink(color,.47),4)
        d.rounded_rectangle((ax-3,ay-2,ax+4,ay+2),1,DARK)
        d.line((ax-2,ay+1,ax+3,ay+1),color)
    if prop in SHOOT and not dual:
        # During recoil the grip moves into the shoulder. The other hand
        # follows the fore-end except on one-handed and shield stances.
        hy=min(hy,68-y)
        if actor['weapon']!='HG' and prop!='riot':
            sx=hx+7*cos(math.radians(pitch))
            sy=hy+7*sin(math.radians(pitch))+3
    def hands():
        for sign,xx,yy in [(-1,sx,sy),(1,hx,hy)]:
            if dual and sign<0:xx=min(-9,xx)
            if dual and sign>0:xx=max(9,xx)
            hand=(chest+side*round(xx),min(70,y+round(yy)))
            shoulder=(chest+side*sign*6,y)
            elbow=(round((hand[0]+shoulder[0])/2+sign*side*3),round((hand[1]+y)/2+4))
            segment(d,shoulder,elbow,ink(color,.56),5)
            segment(d,elbow,hand,WHITE,3)
            orb(d,*hand,2,SKIN,DARK)
            if prop in SHOOT and (sign>0 or dual):
                gun(d,*hand,side*sign,pitch-kick*12+(sign-1)*swing*7,actor['weapon'],color,
                    hot and (not dual or sign==hot),high,back,straight)
            elif prop=='riot' and sign<0:decorate(d,prop,*hand,color,t)
        if power < .04:return
        px,py=chest+side*round(hx),y+round(hy)
        if prop in ('star','petal','paint') and t>.45:
            decorate(d,prop,chest-side*18,y-17,color,t)
        if prop in SHOOT:return
        if prop in ('drone','med') and t>.15:
            px=chest+side*round(16+6*sin(t*math.pi))
            py=y-10-round(19*sin(t*math.pi))
        if prop=='hex':
            if t < .4:
                decorate(d,'pad',px,py,color,t)
                return
            for j in (-1,1):
                decorate(d,prop,chest+j*round(5+power*15*sin((t-.39)*4.8)),y+1,color,t)
            return
        if prop in TRAVEL and t>.43:
            if t>.71:return
            px+=side*round(35*(t-.43))
            py-=round(16*sin((t-.43)*10))
        decorate(d,prop,min(76,max(11,px)),min(70,max(18,py)),color,t)
    if back:hands()
    paste(body,chest,y-5)
    # Pixel-aligned head roll with nearest sampling and a stable neck anchor.
    roll=side*round(-lead*.95+2.5*swing)
    tilted=head.rotate(roll,resample=Image.Resampling.NEAREST,expand=True) if roll else head
    paste(tilted,cx,y-34-(tilted.height-head.height)//2)
    if not back:hands()
    return canvas

def basic_track(actor,key,source):
    data=source['pose']
    timing=source['timing']
    if timing:
        shots=sorted(set(timing['shotFrames']))
        length=timing['animationFrames']['AttackIngDuration']
    else:
        shots=[]
        length=24
    # Preserve distinct shot times, including gaps shorter than a uniform
    # sample interval. Sample the rest of the strip in the largest gaps.
    times=set([0,length]+shots+[v+1 for v in shots if v+1<=length])
    while len(times)<BASIC-10:
        a,b=max(zip(sorted(times),sorted(times)[1:]),key=lambda p:p[1]-p[0])
        times.add((a+b)/2)
    assert len(times)==BASIC-10
    times=[-5,-4,-3,-2,-1]+sorted(times)+[length+j for j in range(1,6)]
    weapon=actor['weapon']
    dual=key.split('@')[0] in DUAL
    if dual:target='twin'
    elif weapon in ('SR','RG'):target='sight'
    elif weapon in ('MG','FT'):target='hip'
    elif weapon in ('GL','RL'):target='loft'
    elif weapon=='HG':target='point'
    elif weapon=='SG':target='low'
    else:target='aim'
    prep,tail=READY[key.split('@')[0]].split()
    if '@' in key:prep,target,tail=('spring','knee','low') if not dual else ('cross','twin','fan')
    if key=='toki_armed':prep,target,tail='cross','hip','wide'
    prop='dual' if dual else 'mech' if key=='toki_armed' else 'gun'
    if key=='hoshino':prop='riot'
    points=[(-5,KEYS['rest']),(-2,KEYS[prep]),(0,KEYS[target]),(length*.75,KEYS[tail]),(length,KEYS[target]),(length+5,KEYS['rest'])]
    frames=[]
    for i,f in enumerate(times):
        recent=max([x for x in shots if x<=f],default=-100)
        heat=max(0,1-(f-recent)/3)
        hot=(1 if shots.index(f)%2==0 else -1) if f in shots else 0
        pose=blend(points,f)
        if 0<=f<=length:
            pose[1]+=1.5*sin(TAU*f/length)
            pose[2]-=2*sin(math.pi*f/length)
            pose[9]+=5*sin(TAU*f/length)
        frames.append((pose,data,prop,i/(BASIC-1),min(1,(f+5)/5,(length+5-f)/5),hot,heat))
    return frames,times


def ex_track(key,ref):
    profile=GESTURES[key]
    # Shimiko has only a cut-in. Author the book gesture from the support role.
    data=profile['ex'] or next(iter(profile['basic'].values()))['pose']
    prop,*story=SCORES[key].split()
    positive=[f for f,w in ref['events'] if w]
    release=(positive or [x[0] for x in ref['events']])[0]
    accent=max(.22,min(.68,release/ref['duration']))
    points=list(zip([0,accent*.35,accent*.72,accent,accent+.42*(1-accent),accent+.78*(1-accent),1],
                    [KEYS[k] for k in ['rest',*story,'rest']]))
    flashes={round(f*(N-1)/ref['duration']) for f in positive}
    for i in range(N):
        t=i/(N-1)
        pose=blend(points,t)
        if key=='iori':
            pose=blend([(j/8,KEYS[k])for j,k in enumerate('rest spring vault fall vault low vault fall rest'.split())],t)
        active=prop in SHOOT and i in flashes
        hot=(1 if sorted(flashes).index(i)%2==0 else -1) if active else 0
        yield pose,data,prop,t,min(1,6*t,6*(1-t)),hot,1 if active else .3 if i-1 in flashes else 0


def render(faces,actor,key,track,path):
    frames=list(track)
    dest=Image.new('RGBA',(SIZE*len(frames),6*SIZE))
    for j,face in enumerate(faces):
        parts=resources(face,key,j)
        for i,sample in enumerate(frames):
            tile=draw(parts,actor,key,j,*sample)
            dest.paste(tile,(i*SIZE,j*SIZE))
    dest.save(path,compress_level=5)


def actors():
    import os
    profiles=roster()
    refs=json.loads(subprocess.check_output(['node','--input-type=module','-e',
        "import {pixelIndex} from './public/js/ex-pixel-index.js'; console.log(JSON.stringify(pixelIndex))"],cwd=ROOT))
    assert set(refs)==set(SCORES)==set(READY)==set(GESTURES)
    for sub in ('actors','basic'):(OUT/sub).mkdir(parents=True,exist_ok=True)
    cache=os.getenv('FORGE_FACE_CACHE')
    motions={}
    for key,ref in refs.items():
        if sys.argv[2:] and key not in sys.argv[2:]:continue
        student=ref['student']
        actor=profiles[student]
        if cache:
            faces=[Image.open(Path(cache)/f'{student}-{i}.png').convert('RGBA') for i in range(6)]
        else:
            faces=bases(actor['slug'])
        render(faces,actor,key,ex_track(key,ref),OUT/'actors'/(key+'.png'))
        variants=[]
        for variant,(clip,source) in enumerate(GESTURES[key]['basic'].items()):
            tag=key+('@2' if variant else '')
            frames,times=basic_track(actor,tag,source)
            render(faces,actor,tag,frames,OUT/'basic'/(tag+'.png'))
            timing=source['timing']
            variants.append(dict(key=tag,clip=clip,samples=times,shots=timing['shotFrames'] if timing else [],
                                 weights=timing['damageWeights'] if timing else [],timing=timing['animationFrames'] if timing else None))
        motions[key]=variants
        print(key,flush=True)
    if not sys.argv[2:]:
        (OUT/'motions.json').write_text(json.dumps(motions,ensure_ascii=False,separators=(',',':'))+'\n')


if __name__=='__main__':
    actors()

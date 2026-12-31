"""Create per-skill effects and common combat badges, no original particle assets."""
import json
import math
import sys
from zipfile import ZipFile
from PIL import Image, ImageDraw
from pixel import ROOT, OUT, TAU, DARK, WHITE, ink, reduce, roster, cos, sin, orb

with ZipFile(ROOT.parent/'docs/EX-81.zip') as archive:
    db=json.loads(archive.read('EX-81.json'))
profiles=roster()
symbols={
    'attack':'sword','defense':'plate','speed':'speed','range':'reticle','hurt':'heart',
    'crit':'star','critDamage':'spark','skill':'spark','shield':'plate','heal':'heal',
    'stun':'star','fear':'ghost','confusion':'spiral','provoke':'alert','focus':'reticle',
    'mark':'diamond','burn':'burn','poison':'drop','dot':'burn','regen':'heal','cleanse':'star',
    'charge':'bolt','walk':'speed','pierce':'sword','buff':'plus','debuff':'minus'
}
aliases={'AttackPower':'attack','DefensePower':'defense','NormalAttackSpeed':'speed','Critical':'critDamage',
         'CriticalRate':'crit','WeaponRange':'range','Shield_On':'shield','Heal':'heal','Stun':'stun',
         'Provoke':'provoke','Fear':'fear','Confusion':'confusion','Poison':'poison','Burn':'burn',
         'DotHeal':'regen','Accuracy':'focus','Dispel':'cleanse','HealByHit_Damaged':'heal',
         'ConcentratedTarget':'focus','MaxHp':'hurt','MoveSpeed':'walk','FormConversion':'charge',
         'HealEffectiveness':'heal','DamageByHit_Damaged':'mark','Dodge':'speed','Accumulate':'charge'}
colors={'stun':'#ffda61','shield':'#52deff','heal':'#50ffc1','burn':'#ff733b','fear':'#ff8ebb','poison':'#b796ff'}


def glyph(d,x,y,motif,r,fill,bg):
    def pt(a,b):return round(x+a*r),round(y+b*r)
    def line(points,w=.24):d.line([pt(*z) for z in points],fill,round(w*r),joint='curve')
    def poly(points):d.polygon([pt(*z) for z in points],fill)
    if motif in ('star','spark','diamond'):
        n={'star':5,'spark':4,'diamond':4}[motif]
        poly([(sin(TAU*j/(2*n))*k,-cos(TAU*j/(2*n))*k) for j in range(2*n)
              for k in [1 if j%2==0 else .45 if motif=='star' else .32 if motif=='spark' else .7]])
    elif motif=='plate':
        poly([(-.8,-.75),(0,-1),(.8,-.75),(.7,.4),(0,1),(-.7,.4)])
        d.polygon([pt(.08,-.68),pt(.56,-.54),pt(.43,.28),pt(.08,.6)],bg)
    elif motif=='speed':
        for k in [-.35,.35]:line([(k-.37,-.72),(k+.23,0),(k-.37,.72)],.38)
    elif motif=='reticle':
        d.ellipse([pt(-.72,-.72),pt(.72,.72)],outline=fill,width=round(.22*r))
        for j in range(4):
            a=j*TAU/4
            line([(cos(a)*t,sin(a)*t) for t in (.27,1)])
    elif motif=='spiral':
        line([(cos(a*.43)*a/29,sin(a*.43)*a/29) for a in range(30)])
    elif motif=='heart':
        for sign in (1,-1):orb(d,*pt(.4*sign,-.35),round(.5*r),fill)
        poly([(-.87,-.15),(.87,-.15),(0,.95)])
    elif motif=='ghost':
        orb(d,x,y-r//4,round(.73*r),fill)
        poly([(-.73,-.2),(.73,-.2),(.73,.84),(.3,.54),(0,.9),(-.32,.54),(-.73,.84)])
        for s in (1,-1):orb(d,*pt(s*.27,-.25),round(.16*r),bg)
    elif motif=='sword':
        poly([(-.5,.1),(.5,-.9),(.96,-.96),(.84,-.45),(-.12,.5)])
        line([(-.78,-.04),(.02,.76)]);line([(-.83,.83),(-.34,.34)])
    elif motif=='bolt':poly([(.12,-1),(-.77,.14),(-.14,.14),(-.46,1),(.8,-.27),(.2,-.27)])
    elif motif in ('drop','burn'):
        orb(d,*pt(0,.26),round(r*.68),fill)
        poly([(-.68,.2),(.1,-1),(.65,.12)])
        if motif=='burn':orb(d,*pt(.09,.47),round(.29*r),bg)
    elif motif=='alert':
        line([(0,-.95),(0,.24)],.43);orb(d,*pt(0,.7),round(.22*r),fill)
    else:
        line([(-.85,0),(.85,0)],.44)
        if motif!='minus':line([(0,-.85),(0,.85)],.44)


def badge(key,phase):
    im=Image.new('RGBA',(96,96)); d=ImageDraw.Draw(im)
    bad=key.startswith(('Debuff','CrowdControl')) or key in ('debuff','burn','stun','fear','confusion','provoke','mark','focus','dot','poison')
    kind=aliases.get(key.partition('_')[2],key)
    c=colors.get(kind,'#ff7787' if bad else '#60edff')
    bg='#532039' if bad else '#0b3857'
    d.rounded_rectangle((4,4,91,91),21,bg,DARK,5)
    d.rounded_rectangle((9,9,86,86),16,outline=c,width=6)
    glyph(d,48,46,symbols.get(kind,'diamond'),30,WHITE,bg)
    d.arc((8,8,87,87),phase*45,phase*45+75,WHITE,7)
    return im


def vfx(key,s,p,i):
    t=(i+0.35)/12; fade=1-t
    im=Image.new('RGBA',(200,200));d=ImageDraw.Draw(im)
    c=p['color']; hue=ink(c,.55)
    motif=p['fx'];style=p['style']
    num=5+s['id']%5
    rad=17+70*(1-fade**3)
    def pt(r,a):return round(100+cos(a)*r),round(100+sin(a)*r)
    def ring(r,tilt,h):
        for j in range(3):
            a=tilt+j*120
            d.arc((100-r,100-r,100+r,100+r),a,a+82,h,round(fade*7)+1)
    if motif in ('rune','echo','ward','shock','nova','ice') or style in ('scope','wave','scan','rail','guard','link'):
        ring(rad*.88,100*t,c)
        ring(rad*.7,-120*t,WHITE)
    if style in ('scope','scan','pen','rail'):
        for n in range(4):
            a=n*TAU/4+.3*fade
            d.line((pt(rad*.42,a),pt(rad*.84,a)),WHITE,4)
    for j in range(num):
        a=TAU*j/num+(s['id']%11)*.12+t*(1 if j%2 else -.25)
        r=rad*(.72+(j*11%9)*.032)
        x,y=pt(r,a)
        k=round(4+fade*13)
        if motif in ('heart','mend','boost','notes') or style in ('med','pulse','stamp','snack','book','wave','guard'):
            glyph(d,x,y,{'heart':'heart','mend':'heal','boost':'speed','ward':'plate','notes':'star'}.get(motif,'spark'),k,c if j%2 else WHITE,hue)
        elif motif in ('paint','flame','dust','petal'):
            orb(d,x,y,k,hue)
            orb(d,x,y-4,k-1,c)
            if motif=='flame':d.polygon([(x-k,y),(x+k,y),(x+k//2,y-k*2)],c)
            orb(d,x-3,y-6,k//2,WHITE)
        elif motif=='shock':
            d.line([pt(r*.2,a),pt(r*.55,a+.21),pt(r*.71,a-.06),pt(r,a+.14)],c,k//2+2)
            d.line([pt(r*.2,a),pt(r*.55,a+.21),pt(r*.71,a-.06),pt(r,a+.14)],WHITE,3)
        else:
            d.polygon([pt(r*.1,a),pt(r*.61,a-.15*fade),pt(r,a),pt(r*.63,a+.15*fade)],c)
            d.line([pt(r*.4,a),pt(r*.91,a)],WHITE,3)
        orb(d,*pt(r+8,a+.14),max(1,k//4),WHITE)
    if key in ('mika','sakurako','koharu','azusa'):
        for sign in (1,-1):
            for j in range(3):
                x=100+sign*(32+j*9)*sin(t*math.pi)
                d.polygon([(100,113),(x,82+j*11),(x+sign*26,50+j*16),(x+sign*16,87+j*11)],WHITE)
    r=round(34*fade**3)+3
    orb(d,100,100,r,c)
    glyph(d,100,100,'spark',r*2,WHITE,c)
    return im


def strip(images,size,colors):
    frames=reduce(images,size-4,colors)
    result=Image.new('RGBA',(len(images)*size,size))
    for j,im in enumerate(frames):
        if im.width>size:im.thumbnail((size,size),Image.Resampling.NEAREST)
        result.paste(im,(j*size+(size-im.width)//2,(size-im.height)//2))
    return result


def export():
    keys=list(symbols)+sorted(db['commonVisuals'])
    badges=Image.new('RGBA',(24*8,len(keys)*24))
    for j,key in enumerate(keys):
        badges.paste(strip([badge(key,i) for i in range(8)],24,6),(0,j*24))
    badges.save(OUT/'status.png')
    rows=[]
    for s in db['students']:
        for key in ([s['key'],'toki_armed'] if s['key']=='toki' else [s['key']]):
            rows.append((key,s))
    atlas=Image.new('RGBA',(12*64,len(rows)*64))
    for j,(key,s) in enumerate(rows):
        p=profiles[s['key']]
        if key=='toki':p={**p,'style':'guard','fx':'ward'}
        atlas.paste(strip([vfx(key,s,p,i) for i in range(12)],64,6),(0,j*64))
    atlas.save(OUT/'impact.png')
    (OUT/'layers.json').write_text(json.dumps(dict(status=keys,impact=[k for k,_ in rows]),indent=2)+'\n')


if __name__=='__main__':
    export()

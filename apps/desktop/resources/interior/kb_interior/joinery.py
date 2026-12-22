"""Built-in casework and hardware, oriented towards local -Y."""
from math import pi, sin, cos, radians
from . import lighting, details, upholstery
from . import architecture

def strip(g,root,name,x,y,z,w,power=4.0):
    g.box(name+' · 型材',(x,y,z+.003),(w,.021,.009),'metal',.001,root)
    g.box(name+' · 扩散罩',(x,y,z-.002),(w-.006,.016,.003),'led',.0009,root)
    lighting.light(g,name,(x,y,z-.008),(x,y+.035,z-.4),power*w,(w,.016),root,spread=127)

def tote(g,parent,x,z):
    root = g.group("皮革通勤包",(x,.064,z),parent=parent)
    root.rotation_euler.x=.051
    for j in (-1,1):
        g.tube("提带",[(-.115,j*.045,-.298),(-.091,j*.035,-.168),(-.013,.051,-.001),
                 (.011,.051,-.001),(.102,j*.032,-.158),(.106,j*.042,-.298)],
               .006,'brown',root,curved=True)
    verts,faces=[],[]
    n=80
    for j in range(27):
        t=j/26
        for i in range(n):
            a=i*2*pi/n
            x=(.144+.036*t)*sin(a)
            y=(.069-.021*t)*cos(a)*(.98+.08*sin(8*a+3*t))+.004*sin(11*t+a*8)
            z=-.494+t*.224-.015*sin(3*a+1)*t**4
            verts.append((x,y,z))
            k=j*n+i
            m=j*n+(i+1)%n
            if j:
                faces.append((k,k-n,m-n,m))
    bag=g.mesh("皮料 · 自然褶皱",verts,faces,'leather',root,smooth=True)
    solid=bag.modifiers.new('皮厚','SOLIDIFY')
    solid.thickness=.0025
    g.tube('滚边',verts[-n:],.0026,'smoke',root,closed=True,detail=2)
    for d in (-1,1):
        g.cyl('黄铜铆钉',(d*.11,-.041,-.296),.006,.004,'bronze',root,(pi/2,0,0))

def header(g,parent,name,width,x,front,back,material,*,sides=(-1,1)):
    """A separate field-cut fascia and returns. Keep the installation allowance above the case."""
    lo = g.soffit - g.settings['cabinetReserve']
    hi = g.soffit - g.settings['cabinetReveal']
    def board(label,xy,size,face):
        piece = g.box(label,(*xy,(hi+lo)*.5),(*size,hi-lo),material,.00085,parent)
        piece['收口件'] = True
        piece['正面收口'] = face
        return piece
    board(name,(x,front+.009),(width,.018),True)
    for sign in sides:
        board(name+'回板',(x+sign*(width*.5-.009),(back+front+.018)*.5),(.018,back-front-.018),False)


def entry(g,root,top):
    # Concealed shoe storage, real shelves, a change tray and a separate seated bay.
    reserve=g.settings['cabinetReserve']
    limit=top-reserve if reserve else top-.008
    h=limit+.036 if reserve else limit
    g.box('玄关 · 背板',(0,.18,limit*.5),(1.47,.017,limit),'walnut',.001,root)
    g.box('玄关 · 退进地脚',(0,.041,.046),(1.424,.246,.092),'smoke',.002,root)
    if reserve:
        header(g,root,'玄关 · 收顶条',1.472,0,-.180,.187,'ivory')
    else:
        g.box('玄关 · 收顶条',(0,.004,h-.018),(1.47,.364,.036),'ivory',.001,root)
    for x in (-.727,.162,.727):
        g.box('玄关 · 侧封板',(x,0,(limit+.09)*.5),(.018,.374,limit-.09),'ivory',.001,root)
    for z in (.1,.279,.457,.635,.810,.947,1.445,1.996,h-.048):
        if z<h-.027:
            g.box('鞋柜 · 可调层板',(-.281,.002,z),(.87,.344,.018),'oak',.001,root)
    for i in range(2):
        x=-.281+(i-.5)*.431
        g.box('鞋柜 · 下门',(x,-.184,.514),(.427,.021,.818),'cream',.002,root)
        g.box('鞋柜 · 上门',(x,-.184,(1.45+h-.036)*.5),(.427,.021,h-1.49),'cream',.002,root)
        for ht in (.24,.781):
            g.box('鞋柜 · 铰链',(x+(.192 if i else -.192),-.154,ht),(.037,.035,.043),'metal',.003,root)
    g.box('鞋柜 · 暗拉手',(-.281,-.163,.934),(.867,.017,.016),'bronze',.002,root)
    g.box('鞋柜 · 石材搁板',(-.281,0,.957),(.864,.383,.019),'counter',.002,root)
    g.box('鞋柜 · 木饰背板',(-.281,.153,1.197),(.869,.04,.48),'smoke',.001,root)
    for x in (-.707,.142):
        g.box('鞋柜 · 生态板',(x,-.006,1.197),(.022,.349,.481),'walnut',.001,root)
    architecture.socket(g,root,(-.060,.124,1.122),dark=True)
    architecture.socket(g,root,(.043,.124,1.122),switch=True,dark=True)
    strip(g,root,'鞋柜 · 层板灯',-.281,-.092,1.426,.805,4.8)
    strip(g,root,'进门 · 地脚灯',0,-.108,.087,1.389,1.58)
    details.vase(g,root,(-.561,-.035,.967),.673,'porcelain',True,73)
    details.bowl(g,root,(-.218,-.069,.967),.59,'limestone')
    for j in range(2):
        g.rod("钥匙",(-.26+j*.015,-.068,.981),(-.217+j*.013,-.048,.981),.003,'bronze',root)
    g.box("换鞋凳 · 底柜",(.445,0,.244),(.545,.37,.306),"walnut",.003,root)
    g.box("换鞋凳 · 抽屉",(.445,-.19,.239),(.534,.015,.269),"walnut",.002,root)
    g.box("换鞋凳 · 拉手",(.445,-.198,.357),(.181,.02,.005),"bronze",.002,root)
    upholstery.cushion(g,"换鞋凳 · 坐垫",(.445,-.019,.429),(.532,.352,.074),'upholstery',
                       root,radius=.041,fullness=.006,seam=True)
    for i in range(17):
        g.box("换鞋凳 · 竖纹",(.19+.0318*i,.149,1.175),(.027,.031,1.552),'walnut',.002,root)
    for x in (.296,.584):
        g.rod("衣钩 · 底座",(x,.145,1.69),(x,.077,1.69),.012,'bronze',root)
        g.cyl("衣钩 · 挡头",(x,.079,1.698),.021,.008,'gold',root,(pi/2,0,0))
    tote(g,root,.349,1.695)
    case=h-.002 if reserve else h
    g.box("玄关 · 顶柜",(.445,.004,(case+1.901)/2),(.542,.347,case-1.969),'oak',.002,root)
    g.box("玄关 · 顶柜门",(.445,-.184,(h+1.901)/2),(.54,.021,h-1.981),'cream',.002,root)
    strip(g,root,'衣帽区 · 下照',.445,-.08,1.929,.50,4.6)

def wardrobe(g,root,top):
    if g.settings['cabinetReserve']:
        header(g,root,'衣柜 · 移门收口',1.755,0,-.252,.273,'walnut')
        top=top-g.settings['cabinetReserve']+.0065
    g.box("衣柜 · 地脚",(0,.035,.041),(1.705,.456,.082),"smoke",.002,root)
    g.box("衣柜 · 箱体",(0,.029,(top+.078)/2),(1.755,.488,top-.091),"walnut",.002,root)
    for h in (.079,top-.041):
        g.box("衣柜 · 双轨",(0,-.246,h),(1.749,.077,.019),'bronze',.002,root)
    for i in (-1,1):
        x=i*.427
        y=-.248+i*.013
        g.box("衣柜 · 移门",(x,y,(top+.034)/2),(.885,.021,top-.142),"ivory",.002,root)
        g.box("衣柜 · 移门压条",(x-i*.431,y-.011,(top+.034)/2),(.018,.005,top-.144),'smoke',.001,root)
        g.box("衣柜 · 嵌入拉手",(x-i*.362,y-.011,1.082),(.026,.004,.515),"bronze",.001,root)
        g.box("衣柜 · 指槽",(x-i*.362,y-.013,1.082),(.019,.002,.499),"trim",.0009,root)


def tap(g,parent,p,scale=1.,m="chrome"):
    root=g.group('水槽 · 混水龙头',p,parent=parent)
    root.scale=(scale,)*3
    g.cyl('龙头 · 密封圈',(0,0,.006),.034,.012,'graphite',root,n=56)
    g.cyl("龙头 · 阀体",(0,0,.072),.027,.138,m,root,n=56)
    g.cyl("龙头 · 接头",(0,0,.151),.019,.03,m,root)
    g.tube("曲颈出水管",[(0,0,.156),(0,0,.291),(0,-.016,.334),(0,-.062,.373),
           (0,-.122,.373),(0,-.174,.338),(0,-.185,.275)],.014,m,root,curved=True,detail=5)
    g.cyl("起泡器",(0,-.185,.272),.017,.049,m,root)
    g.cyl("起泡器 · 出水面",(0,-.185,.247),.014,.003,'ink',root)
    g.rod("阀柄",(.0,0,.092),(.049,0,.092),.019,m,root)
    g.rod("阀柄 · 扳杆",(.042,0,.102),(.042,-.027,.199),.005,m,root)

def sink(g,parent,x,y,top):
    root=g.group("台下水槽",(x,y,top),parent=parent)
    vs,fs=[],[]
    profile=[(.320,.207,.002),(.317,.205,.004),(.292,.187,.004),(.286,.182,-.002),
             (.284,.18,-.018),(.279,.178,-.147),(.271,.17,-.167),(.260,.157,-.175),(.252,.147,-.177)]
    steps=10
    count=4*(steps+1)
    for k,(w,d,z) in enumerate(profile):
        for j,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
            for i in range(steps+1):
                r=.029
                t=(j+i/steps)*pi/2
                vs.append(((w-r)*sx+cos(t)*r,(d-r)*sy+sin(t)*r,z))
        if k:
            for i in range(count):
                a,b=k*count+i,k*count+(i+1)%count
                fs.append((a-count,b-count,b,a))
    fs.append(tuple(range(len(vs)-count,len(vs))))
    g.mesh("拉丝不锈钢 · 槽体",vs,fs,'metal',root,smooth=True)
    g.cyl('下水盖',(0,0,-.173),.048,.006,'chrome',root)
    for i in range(10):
        t=i*pi/5
        g.cyl("地漏网孔",(sin(t)*.028,cos(t)*.028,-.169),.003,.002,'ink',root,n=14)

def range_top(g,root,x,h):
    g.rounded('双头电磁灶',(x,-.019,h+.007),(.641,.396,.014),.026,'enamel',root,edge=.003)
    for s in (-1,1):
        for radius in (.117,.106,.078):
            g.lathe('电磁灶 · 加热区',(x+.148*s,.018,h+.0141),
                    [(radius-.00064,0),(radius+.00064,0)],'metal',root,n=64)
        for j in range(5):
            g.box('电磁灶 · 触控键',(x+.148*s+(j-2)*.023,-.166,h+.0145),
                  (.012,.008,.0007),'plinth',.0003,root)
    pot=g.group("带盖双耳锅",(x-.149,.018,h+.014),parent=root)
    g.lathe('炖锅 · 搪瓷',(0,0,0),[(0,.001),(.082,.001),(.094,.005),(.099,.017),(.104,.107),
            (.106,.11),(.102,.114),(.096,.11),(.092,.02),(0,.012)],"cup",pot,n=72)
    g.lathe('锅盖',(0,0,0),[(0,.11),(.108,.11),(.108,.116),(.103,.123),(.083,.132),
            (.059,.138),(.031,.141),(0,.141)],'cup',pot,n=72)
    for s in (-1,1):
        g.tube('锅耳',[(s*.101,.029,.09),(s*.136,.017,.087),(s*.137,-.019,.087),
                      (s*.101,-.027,.09)],.006,'chrome',pot,curved=True)
    g.cyl("盖钮",(0,0,.151),.024,.024,'bronze',pot,r=.004)

def kitchen(g,root,top,tall=True):
    # A 3.34 m run includes a full-height fridge. The compact cabinet is compatible with 1.x plans.
    s = .33 if tall else 0.
    body = g.group("厨房 · 水槽和灶台",(s,0,0),parent=root)
    if g.settings['cabinetReserve']:
        header(g,body,'厨房 · 吊柜收口',2.643,0,-.044,.294,'cream')
        top=top-g.settings['cabinetReserve']+.006
    h=.888
    board=1.325
    g.box("地柜 · 地脚",(0,.051,.056),(2.585,.483,.112),"smoke",.001,body)
    g.box("地柜 · 底衬",(0,.03,.380),(2.625,.533,.556),"smoke",.001,body)
    g.box("地柜 · 拉手槽",(0,-.242,.769),(2.623,.053,.166),"graphite",.001,body)
    for side in (-1,1):
        g.box("地柜 · 封边",(side*1.308,.0,.475),(.02,.597,.75),"walnut",.001,body)
    # One continuous worktop with a real sink opening.
    sx=.775
    for a,b,y1,y2 in [(-board,sx-.291,-.307,.30),(sx+.291,board,-.307,.30),
                       (sx-.291,sx+.291,.16,.30),(sx-.291,sx+.291,-.307,-.216)]:
        g.box("岩板 · 水槽开孔",((a+b)/2,(y1+y2)/2,h-.017), (b-a,y2-y1,.034),'counter',.0007,body)
    sink(g,body,sx,-.028,h)
    tap(g,body,(sx,.221,h))
    g.box("岩板 · 挡水条",(0,.274,h+.027),(2.648,.029,.054),'counter',.002,body)
    g.box("岩板 · 厨房背墙",(0,.290,1.259),(2.643,.019,.744),'counter',.001,body)
    for x in (-.212,.126,.231):
        architecture.socket(g,body,(x,.274,1.137),dark=True)
    for i in range(3):
        z,h0=((.234,.257),(.496,.257),(.725,.19))[i]
        g.box("地柜 · 深抽",(-.255,-.279,z),(.653,.028,h0),"oak",.002,body)
        g.box("地柜 · 暗拉手",(-.255,-.294,z+h0/2-.012),(.614,.012,.008),"bronze",.001,body)
    for x in (.38,.991):
        g.box("水槽 · 对开门",(x,-.279,.465),(.604,.028,.716),'oak',.002,body)
    hob=-.94
    g.box("嵌入式 · 烤箱",(hob,-.26,.471),(.676,.077,.728),'graphite',.005,body)
    g.box("烤箱 · 门板",(hob,-.301,.438),(.656,.019,.502),'enamel',.005,body)
    g.box("烤箱 · 视窗",(hob,-.311,.411),(.568,.005,.321),'darkglass',.002,body)
    g.box("烤箱 · 面板",(hob,-.301,.761),(.656,.023,.111),'black',.003,body)
    for q in (-1,1):
        g.cyl('烤箱 · 旋钮',(hob+q*.228,-.325,.76),.029,.033,'silver',body,(pi/2,0,0))
        g.box('烤箱 · 把手座',(hob+q*.201,-.325,.624),(.026,.052,.017),'metal',.001,body)
    g.box('烤箱 · 把手',(hob,-.351,.624),(.524,.022,.025),'silver',.004,body)
    for i in range(4):
        g.box('烤箱 · 时钟',(hob+(i-1.5)*.012,-.313,.755),(.006,.001,.012),'display',.0004,body)
    range_top(g,body,hob,h)
    # Match the cooker hood and overhead cabinet depth to a 600 mm worktop.
    z=1.601
    g.box('厨房 · 吊柜箱体',(0,.126,(top+z)/2),(2.643,.337,top-z-.012),'oak',.002,body)
    for i in range(5):
        g.box("厨房 · 无拉手柜门",((i-2)*.526,-.048,(top+z)/2),(.523,.025,top-z-.022),'cream',.002,body)
    g.box('油烟机 · 嵌入体',(hob,.023,1.569),(.751,.514,.066),'graphite',.004,body)
    g.box('油烟机 · 前沿',(hob,-.236,1.576),(.744,.017,.048),'black',.002,body)
    for i in range(12):
        g.box("油烟机 · 滤网",(hob,.029+.017*i,1.534),(.56,.009,.006),'metal',.001,body)
    strip(g,body,"灶台 · 任务照明",hob,-.17,1.531,.652,5.5)
    strip(g,body,"台面 · 任务照明",.383,-.011,1.59,1.765,6.4)
    details.fruit(g,body,(-.176,-.082,h))
    board1=g.rounded("砧板",(.372,.223,h+.183),(.229,.37,.022),.025,'walnut',body,(pi/2-.23,0,.055),.004)
    for i in range(2):
        x=-.487+i*.099
        g.lathe("玻璃调味罐",(x,.122,h),[(0,0),(.038,0),(.041,.005),(.041,.131),
                (.038,.136),(.037,.13),(.037,.007),(0,.004)],'crystal',body)
        g.cyl('香料',(x,.122,h+.053),.036,.099,'honey' if i else 'flax',body)
        g.cyl('软木塞',(x,.122,h+.142),.041,.018,'oak',body)
    if tall:
        x=-1.33
        if g.settings['cabinetReserve']:
            header(g,root,'冰箱 · 高柜收口',.666,x,-.298,.303,'cream')
            top-=.0025
        g.box("冰箱 · 隔热柜体",(x,.008,1.026),(.643,.584,2.034),'graphite',.009,root)
        g.box("冰箱 · 地脚",(x,.012,.041),(.603,.506,.082),'ink',.006,root)
        for i,(z1,z2) in enumerate([(.065,.572),(.58,.822),(.838,2.038)]):
            g.box("冰箱 · 门板",(x,-.296,(z1+z2)/2),(.638,.042,z2-z1),'metal',.007,root)
        g.box("冰箱 · 触控面板",(x-.165,-.317,1.593),(.055,.004,.226),'enamel',.001,root)
        g.box("冰箱 · 温控灯",(x-.165,-.32,1.65),(.023,.002,.011),'display',.0008,root)
        g.box('冰箱 · 过顶柜体',(x,.0,(top+2.086)/2),(.651,.572,top-2.096),'smoke',.004,root)
        g.box("冰箱 · 柜门",(x,-.296,(top+2.091)/2),(.642,.026,top-2.114),'cream',.002,root)
        for a in (-1.,1.):
            g.box("冰箱 · 侧板",(x+a*.327,0.,top/2),(.012,.606,top-.007),'oak',.001,root)


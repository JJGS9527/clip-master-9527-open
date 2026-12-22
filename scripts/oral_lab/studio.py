"""Desktop labeling workspace. Qt only runs on the UI process."""
import sys
from datetime import datetime
from PySide6 import QtWidgets as Q, QtGui as G, QtCore as C
from .annotate import *
from .synth import export_frame

def select(root,title,folder=False,pattern=''):
    if folder: fn=Q.QFileDialog.getExistingDirectory(root,title,str(OUT))
    else: fn=Q.QFileDialog.getOpenFileName(root,title,str(OUT),pattern)[0]
    return Path(fn) if fn else None

def preview(img):
    h,w=img.shape[:2]
    return G.QPixmap.fromImage(G.QImage(img.copy().tobytes(),w,h,w*3,G.QImage.Format_RGB888).copy())

def btn(label,fn,primary=False):
    b=Q.QPushButton(label)
    if primary:b.setObjectName('primary')
    b.clicked.connect(lambda checked=False:fn())
    return b

def line(*widgets):
    l=Q.QHBoxLayout()
    for w in widgets:
        if isinstance(w,str):l.addWidget(Q.QLabel(w))
        elif w is None:l.addStretch()
        else:l.addWidget(w)
    return l

def slider(minimum,maximum,v):
    s=Q.QSlider(C.Qt.Horizontal);s.setRange(minimum,maximum);s.setValue(v)
    return s

def spin(a,b,v):
    s=Q.QSpinBox();s.setRange(a,b);s.setValue(v)
    return s

def jobpath(name):
    return OUT/(name+'-'+datetime.now().strftime('%y%m%d-%H%M%S-%f'))

class Canvas(Q.QWidget):
    def __init__(self,host,editable=False):
        super().__init__()
        self.host=host;self.editable=editable
        self.last=None;self.image=None
        self.setMinimumSize(340,190)
        self.setSizePolicy(Q.QSizePolicy.Expanding,Q.QSizePolicy.Expanding)
        if editable:self.setCursor(C.Qt.CrossCursor)

    def show_rgb(self,a):
        self.image=preview(np.ascontiguousarray(a))
        self.update()

    def rect_img(self):
        sz=self.image.size().scaled(self.size(),C.Qt.KeepAspectRatio)
        return C.QRect((self.width()-sz.width())//2,(self.height()-sz.height())//2,sz.width(),sz.height())

    def paintEvent(self,e):
        painter=G.QPainter(self)
        painter.fillRect(self.rect(),G.QColor('#0a0f17'))
        if self.image is not None:painter.drawPixmap(self.rect_img(),self.image)
        painter.end()

    def paint(self,e):
        ui=self.host
        if not self.editable or ui.synthetic or self.image is None or not ui.loaded:return
        box=self.rect_img()
        pos=e.position().toPoint()
        if not box.contains(pos):self.last=None;return
        pt=(int((pos.x()-box.x())*W/box.width()),int((pos.y()-box.y())*H/box.height()))
        val=254 if e.buttons()&C.Qt.RightButton else ui.brush
        cv2.line(ui.manual,self.last or pt,pt,int(val),ui.size_slider.value(),cv2.LINE_8)
        self.last=pt
        ui.paint_overlay()

    def mousePressEvent(self,e):
        ui=self.host
        if not self.editable or not ui.loaded or ui.synthetic:return
        ui.timer.stop()
        if e.modifiers()&C.Qt.ShiftModifier:
            rect=self.rect_img();at=e.position().toPoint()
            if rect.contains(at):
                value={'state':'occluded'} if e.button()==C.Qt.RightButton else {'state':'visible','xy':[
                    int(W*(at.x()-rect.x())/rect.width()),int(H*(at.y()-rect.y())/rect.height())]}
                ui.mark_tip(value)
            return
        ui.remember()
        self.last=None
        self.paint(e)

    def mouseMoveEvent(self,e):
        if e.buttons() and self.last is not None:self.paint(e)

    def mouseReleaseEvent(self,e):
        if self.last is not None:self.host.save()
        self.last=None

class Lab(Q.QWidget):
    def __init__(self):
        super().__init__()
        self.setWindowTitle('口腔标注与三维合成  ·  本地工作台')
        self.resize(1200,755)
        self.loaded=False;self.synthetic=False;self.proc=None
        self.brush=2;self.history=[]
        self.timer=C.QTimer(self);self.timer.timeout.connect(self.next)
        layout=Q.QVBoxLayout(self);layout.setSpacing(10);layout.setContentsMargins(20,16,20,16)
        self.notice=Q.QLabel('就绪');self.notice.setObjectName('good')
        title=Q.QLabel('口腔标注工作台');title.setObjectName('title')
        layout.addLayout(line(title,None,btn('本人样本',lambda:self.open(OUT/'我1-适配标注')),
          btn('近景样本',lambda:self.open(OUT/'近景-自动标注')),btn('打开标注目录',self.folder),
          btn('查看三维序列',self.synth_file)))
        self.tip=Q.QLabel('');self.tip.setObjectName('good')
        self.mode=Q.QComboBox();self.mode.addItems(['叠加标注','纯色标签','原始预测','模型置信度','人工修订'])
        self.mode.currentIndexChanged.connect(self.paint_overlay)
        self.alpha=slider(0,100,64);self.alpha.setMaximumWidth(130)
        self.alpha.valueChanged.connect(self.paint_overlay)
        layout.addLayout(line(self.tip,None,self.mode,'不透明度',self.alpha))
        pair=Q.QHBoxLayout()
        self.left=Canvas(self);self.right=Canvas(self,True)
        pair.addWidget(self.left);pair.addWidget(self.right)
        layout.addLayout(pair,1)
        self.timeline=slider(0,239,0);self.timeline.valueChanged.connect(self.frame)
        self.position=Q.QLabel()
        self.play=btn('播放 / 暂停',self.toggle)
        bar=line(self.play,btn('上帧',lambda:self.jump(-1)),btn('下帧',lambda:self.jump(1)),self.timeline,self.position,btn('下一处疑难',self.uncertain))
        bar.setStretch(3,1);layout.addLayout(bar)
        self.tools=Q.QWidget()
        tool=Q.QVBoxLayout(self.tools);tool.setContentsMargins(0,0,0,0)
        self.palette={}
        row=Q.QHBoxLayout()
        for i,text in [*enumerate(NAMES), (8,'牙齿未分排'),(255,'不确定'),(254,'擦除修订')]:
            b=btn(text,lambda i=i:self.select_pen(i))
            row.addWidget(b);self.palette[i]=b
        tool.addLayout(row)
        self.size_slider=slider(1,26,5);self.size_slider.setMaximumWidth(100)
        self.select_pen(2)
        tool.addLayout(line('画笔直径',self.size_slider,'Shift＋左键定舌尖，右键标遮挡',btn('清除点位',lambda:self.mark_tip({'state':'unknown'})),None,btn('撤销本帧',self.undo),
                  btn('从前帧传入',self.propagate),btn('确认候选为修订',self.confirm),btn('导出标签集',self.export)))
        layout.addWidget(self.tools)
        self.tabs=Q.QTabWidget()
        self.start=spin(0,10000000,0);self.frames=spin(1,36000,240);self.conf=spin(10,100,75)
        self.model=Q.QComboBox();self.model.addItem('通用分割',str(MODEL));self.model.addItem('本人适配',str(OUT/'本人适配模型/oral-seg.onnx'))
        self.add_tab('视频自动标注',line('起始帧',self.start,'帧数',self.frames,'置信阈值 %',self.conf,
          self.model,btn('选择权重',self.weights),None,btn('选择视频并标注',self.video,True)))
        self.seqs=spin(1,10000,6);self.length=spin(4,240,64);self.width_box=spin(96,960,320);self.seed=spin(0,999999,80)
        self.motion=Q.QComboBox()
        for label,key in [('随机组合','mixed'),('固定开口','paired'),('标准序列','standard')]:self.motion.addItem(label,key)
        self.gap=spin(0,19,12)
        self.gap.setSuffix(' mm');self.gap.hide()
        self.motion.currentIndexChanged.connect(lambda _:self.gap.setVisible(self.motion.currentData()=='paired'))
        self.add_tab('三维合成',line(self.motion,self.gap,'序列数',self.seqs,'每段帧数',self.length,'宽度',self.width_box,'种子',self.seed,
                          None,btn('生成新数据集',self.generate,True)))
        self.steps=spin(60,4800,680)
        self.extra=None;self.train_label=Q.QLabel('基础集与本项目修订')
        self.add_tab('人工修订复训',line('训练步数',self.steps,btn('附加合成集',self.additional),self.train_label,btn('重置',self.reset_data),None,
                                    btn('训练候选模型',self.retrain,True)))
        self.tabs.setMaximumHeight(106);layout.addWidget(self.tabs)
        layout.addWidget(self.notice)
        for key,fn in [('Left',lambda:self.jump(-1)),('Right',lambda:self.jump(1)),('Space',self.toggle),('Ctrl+Z',self.undo)]:
            G.QShortcut(G.QKeySequence(key),self,activated=fn)
        self.open(OUT/'近景-自动标注')

    def add_tab(self,name,controls):
        panel=Q.QWidget();panel.setLayout(controls);self.tabs.addTab(panel,name)

    def select_pen(self,i):
        self.brush=i
        for j,b in self.palette.items():
            color='#'+''.join(f'{v:02x}' for v in PALETTE[j]) if j!=254 else '#97a9bf'
            b.setStyleSheet(f'border: 2px solid {color};background:{color if i==j else "#202d3c"};color:{"#070e15" if i==j and j not in [0,6,255] else "#f8fdff"};padding:6px;')

    def folder(self):
        path=select(self,'选择含 index.json 的目录',True)
        if path:self.open(path)

    def synth_file(self):
        path=select(self,'选择 train 或 val 中的三维序列',False,'NPZ (*.npz)')
        if path:self.open(path)

    def open(self,path):
        self.timer.stop()
        try:
            if path.is_file():
                with np.load(path,allow_pickle=False) as d:
                    block={k:d[k] for k in ('rgb','mask','hidden','tip','depth_mm','pose')}
                self.block=block
                self.synthetic=True
                self.frameset=list(range(len(block['rgb'])))
                self.fps=30
                self.mode.setItemText(2,'遮挡对象');self.mode.setItemText(3,'深度图');self.mode.setItemText(4,'舌尖位置')
            else:
                index=read_json(path/'index.json')
                frames=[r for r in index['frames'] if r['valid']]
                if not frames:raise ValueError('没有可用帧')
                self.frameset=frames;self.fps=index['fps']
                self.synthetic=False
                self.mode.setItemText(2,'原始预测');self.mode.setItemText(3,'模型置信度');self.mode.setItemText(4,'人工修订')
            self.tools.setEnabled(not self.synthetic)
            self.loaded=False
            self.mode.setCurrentIndex(0)
            self.path=path
            self.timeline.setRange(0,len(self.frameset)-1);self.timeline.setValue(0)
            self.loaded=True;self.frame()
        except Exception as e:self.notice.setText('无法打开  '+str(e)[-95:])

    def frame(self):
        if not self.loaded:return
        n=self.timeline.value();self.history=[];self.pending=None
        self.position.setText(f'{n+1} / {len(self.frameset)}')
        if self.synthetic:
            block=self.block
            self.img=block['rgb'][n];self.mask=block['mask'][n]
            self.tip.setText(f'{self.path.name}    开口控制 {block["pose"][n,0]:.1f} mm    舌尖'+('可见' if block['tip'][n,2] else '遮挡'))
        else:
            r=self.frameset[n]
            self.name=r['name']
            self.img=load_image(self.path/'rgb'/self.name)[:,:,::-1].copy()
            self.mask=load_image(self.path/'auto'/self.name)
            self.manual=changes(self.path,self.name)
            self.tipfile=self.path/'tips'/(Path(self.name).stem+'.json')
            self.tipvalue=read_json(self.tipfile) if self.tipfile.exists() else {'state':'unknown'}
            self.tip.setText(f'{self.path.name}    原帧 {r["frame"]}    内嘴宽 {r["mouthWidth"]:.0f} px    唇区待核 {100*r["unknown"]:.1f}%')
        self.left.show_rgb(self.img);self.paint_overlay()

    def paint_overlay(self):
        if not self.loaded:return
        k=self.mode.currentIndex()
        n=self.timeline.value()
        if self.synthetic:
            label=self.mask
            if k==2:
                bits=self.block['hidden'][n]
                arr=np.stack([((bits&2)>0)*247,((bits&1)>0)*217,((bits&4)>0)*230],-1).astype('u1')
            elif k==3:
                z=self.block['depth_mm'][n]
                arr=cv2.applyColorMap(np.clip(255-(z-80)*6,0,255).astype('u1'),cv2.COLORMAP_TURBO)[:,:,::-1]
            elif k==4:
                arr=self.img.copy()
                x,y,seen=self.block['tip'][n]
                cv2.circle(arr,(round(x),round(y)),5,(72,250,197) if seen else (255,152,77),2)
        else:
            mask=self.manual if self.pending is None else np.where(self.pending==254,self.manual,self.pending)
            label=np.where(mask==254,self.mask,mask)
            if k==2:arr=PALETTE[load_image(self.path/'raw'/self.name)]
            if k==3:arr=cv2.applyColorMap(load_image(self.path/'confidence'/self.name),cv2.COLORMAP_VIRIDIS)[:,:,::-1]
            if k==4:arr=PALETTE[mask]
        if k==0:
            opacity=(self.alpha.value()/100)*np.where(label==255,.24,np.where(label==0,.13,1.))
            arr=(self.img+(PALETTE[label].astype('f')-self.img)*opacity[...,None]).astype('u1')
        if k==1:arr=PALETTE[label]
        if not self.synthetic and self.tipvalue.get('state')!='unknown':
            arr=arr.copy()
            if self.tipvalue['state']=='visible':
                cv2.drawMarker(arr,tuple(self.tipvalue['xy']),(232,254,91),cv2.MARKER_CROSS,12,1)
            else:cv2.putText(arr,'OCCL.',(5,14),0,.39,(255,206,121),1,16)
        self.right.show_rgb(arr)

    def mark_tip(self,value):
        self.tipvalue=value
        write_json(self.tipfile,dict(**value,cropWidth=W,cropHeight=H))
        self.paint_overlay()
        self.notice.setText('已保存舌尖状态    '+self.name)

    def jump(self,d):
        self.timer.stop();self.timeline.setValue(self.timeline.value()+d)
    def toggle(self):
        if self.timer.isActive():self.timer.stop()
        else:self.timer.start(max(15,round(1000/self.fps)))
    def next(self):
        self.timeline.setValue((self.timeline.value()+1)%len(self.frameset))

    def uncertain(self):
        self.timer.stop()
        if not self.loaded or self.synthetic:return
        length=len(self.frameset)
        start=self.timeline.value()
        for i in range(1,length):
            n=(start+i)%length
            row=self.frameset[n]
            if row['unknown']>.25 and not (self.path/'edits'/row['name']).exists():
                self.timeline.setValue(n);return
        self.notice.setText('没有找到未修订且待核超过四分之一的画面')

    def remember(self):
        self.pending=None
        self.history=(self.history+[self.manual.copy()])[-30:]
        if self.mode.currentIndex() in (2,3):self.mode.setCurrentIndex(0)

    def undo(self):
        if self.synthetic:return
        self.pending=None
        if self.history:self.manual=self.history.pop();self.save()
        self.paint_overlay()

    def save(self):
        save_changes(self.path,self.name,self.manual)
        self.notice.setText('已保存手绘修订    '+self.name)

    def propagate(self):
        self.timer.stop()
        n=self.timeline.value()
        if self.frameset[n]['cut'] or not n or self.frameset[n-1]['frame']+1!=self.frameset[n]['frame']:
            self.notice.setText('首帧、失跟或运动变化过大，已停止传播');return
        old=self.frameset[n-1]['name']
        source=load_image(self.path/'rgb'/old)[:,:,::-1].copy()
        xy,good=transport(grey(source),grey(self.img))
        mark=changes(self.path,old)
        labels=np.where(mark==254,load_image(self.path/'auto'/old),mark)
        projected=cv2.remap(labels,xy,None,cv2.INTER_NEAREST,borderMode=cv2.BORDER_CONSTANT,borderValue=255)
        self.pending=np.where(good&(projected<9)&(self.manual==254),projected,254).astype('u1')
        self.mode.setCurrentIndex(0)
        self.paint_overlay()
        self.notice.setText('前一帧的传播建议尚未写入。检查后确认，或撤销以放弃。')

    def confirm(self):
        self.timer.stop()
        proposed=self.pending if self.pending is not None else np.where(self.mask<8,self.mask,254)
        if Q.QMessageBox.question(self,'确认标注','将当前帧尚未修订的候选像素确认为训练标注？')!=Q.QMessageBox.Yes:return
        self.remember()
        self.manual=np.where(self.manual==254,proposed,self.manual).astype('u1')
        self.save();self.paint_overlay()

    def export(self):
        folder=jobpath('标签导出')
        catalog(folder)
        for a in self.frameset:
            name=a['name']
            final=self.path/'merged'/name
            for sub,src in [('mask',final if final.exists() else self.path/'auto'/name),('rgb',self.path/'rgb'/name)]:
                target=folder/sub/name;target.parent.mkdir(exist_ok=True,parents=True)
                target.write_bytes(src.read_bytes())
        for src in (self.path/'tips').glob('*.json'):write_json(folder/'tips'/src.name,read_json(src))
        write_json(folder/'mapping.json',read_json(self.path/'index.json'))
        write_json(folder/'source.json',dict(input=str(self.path),reviewedFiles=[p.name for p in (self.path/'edits').glob('*.png')]))
        self.notice.setText('已导出含自动建议的标签集    '+str(folder))

    def weights(self):
        path=select(self,'选择模型',False,'ONNX (*.onnx)')
        if path:self.model.addItem(path.parent.name,str(path));self.model.setCurrentIndex(self.model.count()-1)

    def video(self):
        choice=select(self,'导入口播视频',False,'视频 (*.mov *.mp4 *.mkv *.avi *.webm)')
        if choice:
            target=jobpath('标注')
            self.launch('annotate',[choice,target,'--model',self.model.currentData(),'--start',self.start.value(),
                           '--count',self.frames.value(),'--threshold',self.conf.value()/100],target)

    def generate(self):
        dst=jobpath('合成')
        self.launch('synth',[dst,'--width',self.width_box.value(),'--frames',self.length.value(),
                              '--sequences',self.seqs.value(),'--seed',self.seed.value(),'--motion',self.motion.currentData(),'--aperture',self.gap.value()],dst)
    def additional(self):
        path=select(self,'选择含 manifest.json 的合成目录',True)
        if path and (path/'manifest.json').is_file():
            self.extra=path;self.train_label.setText('已附加 '+path.name[-18:])
    def reset_data(self):
        self.extra=None;self.train_label.setText('基础集与本项目修订')
    def retrain(self):
        if self.synthetic or not self.loaded:
            self.notice.setText('请先打开有手绘修订的真人标注项目');return
        dst=jobpath('候选模型')
        self.launch('learn',[OUT/'三维训练集',OUT/'真人种子笔迹.json',dst,'--steps',self.steps.value(),'--edits',self.path]+(['--augment-set',self.extra] if self.extra else []),dst)

    def launch(self,kind,args,path):
        if self.proc is not None:return
        self.timer.stop()
        proc=C.QProcess(self);self.proc=proc
        proc.setWorkingDirectory(str(PKG.parent))
        proc.setProcessChannelMode(C.QProcess.MergedChannels)
        proc.readyReadStandardOutput.connect(self.receive)
        proc.finished.connect(lambda code,status:self.done(kind,path,code))
        proc.errorOccurred.connect(lambda err:self.failed_start(err))
        self.tabs.setEnabled(False)
        self.notice.setText('正在处理    '+str(path))
        proc.start(sys.executable,['-B','-u','-m','oral_lab.'+kind,*map(str,args)])

    def failed_start(self,err):
        if err==C.QProcess.FailedToStart:
            self.tabs.setEnabled(True);self.notice.setText('启动失败    '+self.proc.errorString())
            self.proc.deleteLater();self.proc=None

    def receive(self):
        msg=bytes(self.proc.readAllStandardOutput()).decode('utf8',errors='replace').strip()
        if msg:self.notice.setText(msg.splitlines()[-1][-105:])

    def done(self,kind,path,code):
        self.tabs.setEnabled(True);self.proc.deleteLater();self.proc=None
        if code:return
        self.notice.setText('完成    '+str(path))
        if kind=='annotate':self.open(path)
        if kind=='synth':self.open(next((path/'train').glob('*.npz')))
        if kind=='learn':self.model.addItem(path.name,str(path/'oral-seg.onnx'));self.model.setCurrentIndex(self.model.count()-1)
    def closeEvent(self,e):
        if self.proc is not None:
            self.notice.setText('后台任务进行中，请等待当前任务结束');e.ignore()
        else:e.accept()

STYLE="""
QWidget{background:#101824;color:#dce7f1;font:10pt "Microsoft YaHei UI";}
QPushButton,QComboBox,QSpinBox{background:#1d2d40;border:1px solid #33465b;border-radius:6px;padding:6px 9px;}
QPushButton:hover{border-color:#78e4d2;}
QPushButton#primary{background:#62dfc3;color:#10241e;font-weight:600;}
QLabel#title{font-size:17pt;font-weight:600;color:#f4f8ff;}
QLabel#good{color:#7de1ce;}
QTabWidget::pane{border:1px solid #324052;}
QTabBar::tab{padding:8px 15px;color:#91a7be;background:#172231;}
QTabBar::tab:selected{color:#75e1c8;background:#223348;}
QSlider::groove:horizontal{height:6px;background:#25374a;}
QSlider::sub-page:horizontal{background:#54bba3;}
QSlider::handle:horizontal{background:#b2f4e3;width:13px;margin:-4px 0;border-radius:6px;}
"""
def make_app(args):
    app=Q.QApplication(args)
    fonts=Path(os.environ.get('SystemRoot',''))/'Fonts'
    for file in ['msyh.ttc','msyhbd.ttc']:
        if (fonts/file).is_file():G.QFontDatabase.addApplicationFont(str(fonts/file))
    app.setStyleSheet(STYLE)
    return app

if __name__=='__main__':
    app=make_app(sys.argv)
    ui=Lab()
    if len(sys.argv)>1:ui.open(Path(sys.argv[1]))
    ui.show()
    sys.exit(app.exec())

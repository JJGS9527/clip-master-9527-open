"""Review aligned same-aperture pairs offline. Keep seed grades and edits separate."""
import argparse
import io
import json
import os
from pathlib import Path
import threading
import tkinter as tk
import wave

import numpy as np
from PIL import Image, ImageTk


def read(path):
    return json.loads(path.read_text('utf8'))


def prepare(folder, clips):
    rows = read(folder/'补充显隐复核.json')
    offsets = read(folder/'取音偏移.json')
    pixels, voices = [None]*len(rows), [None]*len(rows)
    for name in sorted({a['file'] for a in rows}):
        if Path(name).name != name:
            raise ValueError('invalid clip name')
        with np.load(clips/name,allow_pickle=False) as source:
            video, pcm = source['chip'], source['wave']
            audio = np.pad(pcm,(16000,16000))
            for i,a in enumerate(rows):
                if a['file']!=name: continue
                k = a['frame']
                pixels[i] = video[np.clip(np.arange(k-2,k+3),0,len(video)-1)]
                center = 16000+int(round(k*16000/30))+offsets[name]*16
                voices[i] = np.rint(audio[center-7200:center+7200].clip(-1,1)*32767).astype('<i2')
    np.savez_compressed(folder/'帧对资料.npz',images=np.stack(pixels),audio=np.stack(voices),
                        ids=np.array([a['file']+'#'+str(a['frame']) for a in rows]))


BG,FG,DIM,ACCENT = '#111921','#f3f7fa','#95aebf','#70e1c5'


class Review:
    def __init__(self,root,folder,testing):
        self.root = root
        self.out = folder/('人工修订.json' if not testing else '自检暂存.json')
        base = read(folder/'补充显隐复核.json')
        self.rows = read(self.out) if self.out.exists() and not testing else base
        self.base = base
        with np.load(folder/'帧对资料.npz',allow_pickle=False) as examples:
            keys = [a['file']+'#'+str(a['frame']) for a in self.rows]
            if examples['ids'].tolist()!=keys or len(keys)%2:
                raise ValueError('帧号不匹配，请检查修订文件')
            self.images,self.voices = examples['images'],examples['audio']
        self.page = 0
        self.saved = tk.StringVar(value='修订自动另存，原始分级始终保留')
        self.title = tk.StringVar()
        root.title('同开口发音  ·  帧对核对')
        root.configure(bg=BG,padx=18,pady=14)
        self.canvases,self.info,self.buttons,self.tips = [],[],[],[]
        self.photo = {}
        nav = tk.Frame(root,bg=BG)
        nav.pack(fill='x',pady=(0,10))
        self.button(nav,'‹  上一对',lambda:self.move(-1)).pack(side='left')
        self.button(nav,'下一对  ›',lambda:self.move(1)).pack(side='right')
        self.label(nav,self.title,14,ACCENT).pack(expand=True)
        pair = tk.Frame(root,bg=BG)
        pair.pack()
        for n in (0,1):
            side = tk.Frame(pair,bg=BG,padx=9)
            side.pack(side='left')
            info = tk.StringVar()
            self.info.append(info)
            self.label(side,info,10,FG).pack(anchor='w',pady=4)
            c = tk.Canvas(side,width=400,height=216,highlightthickness=0,bg=BG)
            self.canvases.append(c)
            c.pack()
            c.bind('<Button-1>',lambda e,n=n:self.mark(n,e.x,e.y))
            c.bind('<Button-3>',lambda e,n=n:self.set_tip(n,'unknown'))
            strip = tk.Label(side,bg=BG,bd=0)
            strip.pack(pady=4)
            self.photo['strip',n] = strip
            for key,name in [('enamel','露齿'),('tongue','舌面')]:
                row = tk.Frame(side,bg=BG)
                row.pack(fill='x',pady=2)
                self.label(row,name,10,FG).pack(side='left',padx=(0,6))
                for value,text in [(0,'不可见'),(1,'少量'),(2,'明显'),(None,'不确定')]:
                    btn = self.button(row,text,lambda n=n,k=key,v=value:self.change(n,k,v))
                    btn.pack(side='left',padx=2)
                    self.buttons.append((n,key,value,btn))
            line = tk.Frame(side,bg=BG)
            line.pack(fill='x',pady=4)
            self.button(line,'听发音',lambda n=n:self.play(n)).pack(side='left')
            self.button(line,'舌尖被遮挡',lambda n=n:self.set_tip(n,'occluded')).pack(side='left',padx=4)
            self.button(line,'舌尖不确定',lambda n=n:self.set_tip(n,'unknown')).pack(side='left')
            self.button(line,'还原',lambda n=n:self.restore(n)).pack(side='right')
            tip = tk.StringVar()
            self.tips.append(tip)
            self.label(side,tip,10,ACCENT).pack(anchor='w')
        self.label(root,'点击大图标记可见舌尖，右键清除。小图依次为前两帧、当前帧、后两帧。方向键切换帧对。',10,DIM).pack(pady=(10,3))
        self.label(root,self.saved,10,ACCENT).pack()
        root.bind('<Left>',lambda e:self.move(-1))
        root.bind('<Right>',lambda e:self.move(1))
        self.draw()

    @staticmethod
    def button(master,text,fn):
        return tk.Button(master,text=text,command=fn,bg='#253340',fg=FG,font=('Microsoft YaHei UI',10),
                         bd=0,padx=9,pady=4,activebackground=ACCENT,activeforeground=BG,cursor='hand2')

    @staticmethod
    def label(master,text,size,color):
        binding = {'textvariable':text} if isinstance(text,tk.StringVar) else {'text':text}
        return tk.Label(master,bg=BG,fg=color,font=('Microsoft YaHei UI',size),**binding)

    def move(self,delta):
        self.page = (self.page+delta)%(len(self.rows)//2)
        self.draw()

    def draw(self):
        start = self.page*2
        a,b = self.rows[start:start+2]
        self.title.set(f"第 {self.page+1} / {len(self.rows)//2} 对    ·    "+('训练' if a['split']=='train' else '留出核对')+
                       f"    ·    开口差 {abs(a['gap']-b['gap']):.4f}")
        for n,row in enumerate((a,b)):
            block = self.images[start+n]
            self.info[n].set(f"{Path(row['file']).stem}    帧 {row['frame']}    开口 {row['gap']:.4f}")
            self.photo[n] = ImageTk.PhotoImage(Image.fromarray(block[2]).resize((400,216),Image.Resampling.BICUBIC))
            c = self.canvases[n]
            c.delete('all')
            c.create_image(0,0,image=self.photo[n],anchor='nw')
            small = Image.fromarray(np.hstack(block)).resize((400,43),Image.Resampling.LANCZOS)
            self.photo['small',n] = ImageTk.PhotoImage(small)
            self.photo['strip',n].configure(image=self.photo['small',n])
            tip = row.get('tip',{})
            state = {'unknown':'不确定','occluded':'被遮挡','visible':'可见'}.get(tip.get('state'),'待核对')
            if tip.get('state')=='visible':
                x,y = tip['xy']
                x,y = x*400,y*216
                c.create_oval(x-6,y-6,x+6,y+6,outline=ACCENT,width=2)
            self.tips[n].set('舌尖  ·  '+state)
        for n,k,value,btn in self.buttons:
            selected = self.rows[start+n][k]==value
            btn.configure(bg=ACCENT if selected else '#253340',fg=BG if selected else FG)

    def change(self,n,key,value):
        i = self.page*2+n
        self.rows[i] = {**self.rows[i],key:value}
        self.save()

    def restore(self,n):
        i = self.page*2+n
        self.rows[i] = dict(self.base[i])
        self.save()

    def mark(self,n,x,y):
        self.change(n,'tip',dict(state='visible',xy=[round((x+.5)/400,6),round((y+.5)/216,6)]))

    def set_tip(self,n,state):
        self.change(n,'tip',dict(state=state))

    def save(self):
        partial = self.out.with_suffix('.writing')
        partial.write_text(json.dumps(self.rows,ensure_ascii=False,indent=2),'utf8')
        os.replace(partial,self.out)
        self.saved.set('已另存至验收目录的 '+self.out.name+'    ·    本次修改不会自动替换模型')
        self.draw()

    def play(self,n):
        import winsound
        buffer = io.BytesIO()
        with wave.open(buffer,'wb') as w:
            w.setparams((1,2,16000,0,'NONE',''))
            w.writeframes(self.voices[self.page*2+n].tobytes())
        threading.Thread(target=winsound.PlaySound,args=(buffer.getvalue(),winsound.SND_MEMORY),daemon=True).start()


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('folder',type=Path)
    p.add_argument('--prepare',type=Path)
    p.add_argument('--test',action='store_true')
    args = p.parse_args()
    if args.prepare:
        prepare(args.folder,args.prepare)
    else:
        root = tk.Tk()
        if args.test:root.withdraw()
        viewer = Review(root,args.folder,args.test)
        if args.test:
            viewer.move(-1)
            viewer.mark(1,204,146)
            assert read(viewer.out)[-1]['tip']['state']=='visible'
            viewer.set_tip(1,'occluded')
            assert read(viewer.out)[-1]['tip']=={'state':'occluded'}
            viewer.restore(1)
            viewer.move(1)
            assert viewer.page==0 and read(viewer.out)==viewer.base
            assert viewer.voices.shape==(len(viewer.rows),14400)
            viewer.out.unlink()
            print('Validated',viewer.images.shape,viewer.voices.shape)
            root.destroy()
        else:root.mainloop()

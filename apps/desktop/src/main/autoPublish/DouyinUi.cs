// Windows .NET Framework. 账号操作和作品投稿分别绑定到抖音主窗口和创作者中心。
// 元素引用只在一次快照内有效。每个写操作重新核对前台窗口、文档和控件。
using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Automation;
using System.Web.Script.Serialization;
using A = System.Windows.Automation.AutomationElement;

public sealed class DouyinUi {
    public sealed class Request { public string op; public int index; public string text; public string binding; }
    public sealed class Node {
        public string kind, name, value, id;
        public bool? selected;
        public int index;
    }
    delegate bool EnumProc(IntPtr h, IntPtr arg);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr arg);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint mode);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point p);
    [DllImport("oleacc.dll")] static extern int AccessibleObjectFromPoint(Point point,
        [MarshalAs(UnmanagedType.Interface)] out Accessibility.IAccessible element,
        [MarshalAs(UnmanagedType.Struct)] out object child);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out Point point);
    [DllImport("user32.dll")] static extern void mouse_event(uint flag, int dx, int dy, int delta, UIntPtr extra);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, IntPtr w, IntPtr l, uint flags, uint ms, out IntPtr result);
    [DllImport("user32.dll")] static extern uint SendInput(uint count, Input[] keys, int size);
    [StructLayout(LayoutKind.Sequential)] struct Point { public int x, y; }
    [StructLayout(LayoutKind.Sequential)] struct Keyboard { public ushort key, scan; public uint flags, time; public UIntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] struct Mouse { public int x, y; public uint data, flags, time; public UIntPtr extra; }
    [StructLayout(LayoutKind.Explicit)] struct Payload {
        [FieldOffset(0)] public Keyboard key;
        [FieldOffset(0)] public Mouse mouse;
    }
    [StructLayout(LayoutKind.Sequential)] struct Input { public uint type; public Payload payload; }

    IntPtr window;
    bool edge, session;
    bool dispatched;
    string snapshotUrl;
    A document;
    readonly List<A> controls = new List<A>();
    readonly List<Node> nodes = new List<Node>();
    static readonly Condition docs = new PropertyCondition(A.ControlTypeProperty, ControlType.Document);
    static string Value(A e) { return e.GetCurrentPropertyValue(ValuePattern.ValueProperty, true) as string ?? ""; }
    static bool Creator(A doc) {
        Uri uri;
        return Uri.TryCreate(Value(doc), UriKind.Absolute, out uri) && uri.Scheme == "https" &&
            uri.IsDefaultPort && uri.UserInfo.Length == 0 && uri.Host == "creator.douyin.com" && uri.AbsolutePath.StartsWith("/creator-micro/", StringComparison.Ordinal);
    }
    static List<IntPtr> Windows() {
        var list = new List<IntPtr>();
        EnumWindows((h, arg) => { if (IsWindowVisible(h)) list.Add(h); return true; }, IntPtr.Zero);
        return list;
    }
    static uint Pid(IntPtr h) { uint pid; GetWindowThreadProcessId(h, out pid); return pid; }
    List<IntPtr> Clients() {
        var ids = new HashSet<uint>();
        foreach (var p in Process.GetProcessesByName(edge ? "msedge" : "douyin")) using (p) ids.Add((uint)p.Id);
        return Windows().FindAll(h => ids.Contains(Pid(h)));
    }
    bool Allowed(A doc) {
        Uri u;
        if (!session) return Creator(doc);
        return Uri.TryCreate(Value(doc), UriKind.Absolute, out u) && u.Scheme == "https" && u.IsDefaultPort &&
            u.UserInfo.Length == 0 && ((edge && Creator(doc)) || u.Host == "www.douyin.com");
    }
    // 桌面账号操作只绑定抖音主窗口。投稿窗口仅用于检查在编稿件，绝不在其中操作账号。
    A DesktopHome(IntPtr h) {
        A main = null;
        foreach (A doc in A.FromHandle(h).FindAll(TreeScope.Descendants, docs)) {
            if (Creator(doc)) {
                var path = new Uri(Value(doc)).AbsolutePath.TrimEnd('/') + "/";
                if (path.Contains("/post/") || path.Contains("/edit/") ||
                    doc.FindFirst(TreeScope.Descendants, new PropertyCondition(A.NameProperty, "填写作品标题")) != null)
                    throw new Exception("请先处理未完成的稿件，未切换账号");
                continue;
            }
            if (!Allowed(doc) || (!IsIconic(h) && (doc.Current.IsOffscreen || doc.Current.BoundingRectangle.IsEmpty))) continue;
            if (main != null) throw new Exception("检测到多个抖音主页，请仅保留一个「我的」页面");
            main = doc;
        }
        return main;
    }
    A FindDocument(IntPtr h) {
        A active = null;
        foreach (A doc in A.FromHandle(h).FindAll(TreeScope.Descendants, docs)) {
            if (!Allowed(doc) || (!IsIconic(h) && (doc.Current.IsOffscreen || doc.Current.BoundingRectangle.IsEmpty))) continue;
            // 弹窗里的 iframe 不能替代顶层工作页。
            bool nested = false;
            for (A parent=TreeWalker.RawViewWalker.GetParent(doc); parent!=null; parent=TreeWalker.RawViewWalker.GetParent(parent)) {
                if (parent.Current.ControlType==ControlType.Document && Allowed(parent)) { nested=true; break; }
                if (new IntPtr(parent.Current.NativeWindowHandle)==h) break;
            }
            if (nested) continue;
            if (active!=null) throw new Exception("抖音工作页不唯一，请保留一个可见的工作页");
            active=doc;
        }
        return active;
    }
    // 进程超时后只恢复原来的窗口。此操作不搜索、不切换标签、不打开投稿入口。
    string Binding() {
        if (window == IntPtr.Zero) return "";
        return (edge ? "edge" : "desktop") + "/" + (session ? "profile" : "creator") + "/" + Pid(window) + "/" + window.ToInt64();
    }
    string DocumentKey() {
        if(session || document==null)return "";
        // 仅用于同一次任务中确认读到的是原文档，不保存登录凭据。
        return Binding()+"/"+String.Join(".",Array.ConvertAll(document.GetRuntimeId(), x=>x.ToString()));
    }
    void Rebind(string key) {
        if (String.IsNullOrEmpty(key)) throw new Exception("原工作窗口不可用");
        edge=key.StartsWith("edge/", StringComparison.Ordinal);
        session=key.Contains("/profile/");
        document=null; window=IntPtr.Zero; controls.Clear(); nodes.Clear();
        foreach (var h in Clients()) {
            window=h;
            if (Binding()==key) {
                document = session && !edge ? DesktopHome(h) : FindDocument(h);
                if (document==null) throw new ElementNotAvailableException();
                return;
            }
        }
        window=IntPtr.Zero;
        throw new Exception("原抖音窗口已关闭，请核对当前稿件");
    }
    // 只使用客户端已有的 Edge 窗口，不启动新浏览器、不读取或复制登录凭证。
    // 标签标题仅用于定位。切回后必须独立核对顶层文档的来源，再由发布端核对账号。
    bool ExistingTab(bool profile) {
        var found=new List<A>();
        var clients=Clients().FindAll(h=>BrowserBar(h)!=null);
        if (clients.Count!=1) return false;
        var hWnd=clients[0];
        var root=A.FromHandle(hWnd);
        foreach(A tab in root.FindAll(TreeScope.Descendants,Kind(ControlType.TabItem))) {
            string n=tab.Current.Name.Trim();
            if(profile ? !n.Contains("的抖音 - 抖音") :
               !(n=="抖音创作者中心" || n.StartsWith("抖音创作者中心 - ",StringComparison.Ordinal)))continue;
            // 网页中同名的选项卡不属于浏览器标签栏。
            var parent=TreeWalker.RawViewWalker.GetParent(tab);
            while(parent!=null && !Automation.Compare(parent,root) && parent.Current.ControlType!=ControlType.Document)
                parent=TreeWalker.RawViewWalker.GetParent(parent);
            if(parent==null||!Automation.Compare(parent,root))continue;
            found.Add(tab);
        }
        if(found.Count>1) throw new Exception("有多个抖音工作标签，请选中本次要用的标签页");
        if(found.Count!=1)return false;
        window=hWnd; Activate();
        var target=found[0];
        object pat;
        if (!target.TryGetCurrentPattern(SelectionItemPattern.Pattern, out pat))
            throw new Exception("已找到工作标签，请先在 Edge 选中该标签");
        var item=(SelectionItemPattern)pat;
        if(!item.Current.IsSelected) { Foreground(); dispatched=true; item.Select(); }
        document=WaitEdge(profile ? "www.douyin.com" : "creator.douyin.com",14);
        if(!Allowed(document) || (!profile && !Creator(document))) throw new Exception("未核实工作标签对应的抖音页面");
        return true;
    }
    // 只在现有 Edge 中操作。点击地址栏并搜索固定关键词，绝不向浏览器传入链接或账号资料。
    static Condition Kind(ControlType k) { return new PropertyCondition(A.ControlTypeProperty,k); }
    void KeyStroke(ushort vk, bool ctrl) {
        Foreground();
        var seq = new List<Input>();
        var c = new Input {type=1}; c.payload.key.key = 17;
        var k = new Input {type=1}; k.payload.key.key = vk;
        if (ctrl) seq.Add(c);
        seq.Add(k); k.payload.key.flags=2; seq.Add(k);
        if (ctrl) { c.payload.key.flags=2; seq.Add(c); }
        dispatched=true;
        if (SendInput((uint)seq.Count,seq.ToArray(),Marshal.SizeOf(typeof(Input)))!=seq.Count)
            throw new Exception("Edge 键盘输入未完成");
    }
    A BrowserBar(IntPtr h) {
        var root=A.FromHandle(h);
        var names=new OrCondition(new PropertyCondition(A.NameProperty,"地址和搜索栏"),new PropertyCondition(A.NameProperty,"地址栏和搜索栏"),
            new PropertyCondition(A.NameProperty,"Address and search bar"),new PropertyCondition(A.NameProperty,"地址栏和搜索框"),
            new PropertyCondition(A.AutomationIdProperty,"view_1020"));
        foreach (A e in root.FindAll(TreeScope.Descendants,new AndCondition(Kind(ControlType.Edit),names))) {
            bool valid=false;
            for (A t=e;t!=null;t=TreeWalker.RawViewWalker.GetParent(t)) {
                if (t.Current.ControlType==ControlType.Document) break;
                if (Automation.Compare(t,root)) { valid=true;break; }
            }
            if (valid) return e;
        }
        return null;
    }
    A EdgePage(string host) {
        Foreground();
        foreach(A d in A.FromHandle(window).FindAll(TreeScope.Descendants,docs)) {
            Uri u;
            if (!Uri.TryCreate(Value(d),UriKind.Absolute,out u) || u.Scheme!="https" || d.Current.IsOffscreen || d.Current.BoundingRectangle.IsEmpty) continue;
            if (host=="search" ? (u.Host=="www.bing.com"||u.Host=="cn.bing.com"||u.Host=="www.baidu.com"||u.Host=="www.google.com"||u.Host=="www.sogou.com") : u.Host==host) return d;
        }
        return null;
    }
    A WaitEdge(string host,int seconds) {
        var watch=Stopwatch.StartNew();
        do {
            Thread.Sleep(300);
            try { var d=EdgePage(host); if(d!=null)return d; } catch(ElementNotAvailableException){}
        }while(watch.Elapsed.TotalSeconds<seconds);
        throw new Exception(host=="search"?"未看到搜索引擎的抖音结果，已停止":"未从页面按钮进入 "+host+"，已停止");
    }
    void SearchOfficial(bool profileOnly=false) {
        var windows=Clients().FindAll(h=>BrowserBar(h)!=null);
        if (windows.Count!=1)throw new Exception("请保留一个可操作的 Edge 主窗口，检测到地址栏数量 "+windows.Count);
        window=windows[0]; Activate();
        foreach(A d in A.FromHandle(window).FindAll(TreeScope.Descendants,docs)) {
            if(Creator(d) && (Value(d).Contains("/post/")||Value(d).Contains("/edit/")))throw new Exception("当前有未处理稿件，请先检查");
        }
        // 切号始终走抖音主页，优先复用已有「我的」，不从创作者中心切换。
        if(profileOnly) {
            document=EdgePage("www.douyin.com");
            if(document!=null && Allowed(document))return;
            if(ExistingTab(true))return;
        }
        document=null;
        KeyStroke(84,true);
        Thread.Sleep(650);
        A bar=BrowserBar(window);
        if(bar==null)throw new Exception("Edge 新标签页未显示地址栏");
        Click(bar);
        Thread.Sleep(160);
        if(!Automation.Compare(bar,A.FocusedElement))throw new Exception("地址栏未获得焦点");
        KeyStroke(65,true);
        SetText(bar,"抖音");
        if(!Automation.Compare(bar,A.FocusedElement)||Value(bar)!="抖音")throw new Exception("未核对到唯一的搜索词抖音");
        KeyStroke(13,false);
        document=WaitEdge("search",15);
        var watch=Stopwatch.StartNew();
        do {
            Thread.Sleep(350);
            var page=EdgePage("search");if(page==null) continue;
            document=page;
            foreach(A link in document.FindAll(TreeScope.Descendants,Kind(ControlType.Hyperlink))) {
                var name=link.Current.Name.Trim();
                if(!name.StartsWith("抖音")||name.Contains("下载")||name.Contains("百科")||name.Contains("精选")||name.Contains("创作")||name.Contains("直播")) continue;
                Uri uri;
                if(!Uri.TryCreate(Value(link),UriKind.Absolute,out uri)||uri.Scheme!="https")continue;
                var ok=uri.Host=="www.douyin.com"&&uri.AbsolutePath.Trim('/')=="";
                if(!ok && (uri.Host=="www.bing.com"||uri.Host=="cn.bing.com"||uri.Host=="www.baidu.com") &&
                   (name=="抖音"||name.Contains("记录美好生活")||name=="抖音官网")){
                    var box=link;
                    for(int i=0;i<4;i++){
                        box=TreeWalker.RawViewWalker.GetParent(box);
                        if(box==null||box.Current.ControlType==ControlType.Document||box.Current.BoundingRectangle.Height>600)break;
                        foreach(A text in box.FindAll(TreeScope.Descendants,Kind(ControlType.Text))){
                            var label=text.Current.Name.Trim().Replace("https://","").TrimEnd('/');
                            if(label=="www.douyin.com"||label=="douyin.com"){ok=true;break;}
                        }
                        if(ok)break;
                    }
                }
                if(!ok||!InViewport(link))continue;
                Click(link);document=WaitEdge("www.douyin.com",22);return;
            }
        }while(watch.Elapsed.TotalSeconds<9);
        throw new Exception("搜索结果没有可验证的抖音官网入口，未点击广告或下载站");
    }
    void AttachEdge(bool activate = true) {
        edge = true;
        controls.Clear(); nodes.Clear();
        for (int attempt=0; ; attempt++) {
            document = null; window = IntPtr.Zero;
            try {
                foreach (var h in Clients()) {
                    A doc = FindDocument(h);
                    if (doc == null) continue;
                    if (document != null) throw new Exception("检测到多个 Edge 创作者中心，请只保留一个可见的抖音创作者中心");
                    window = h;
                    document = doc;
                }
                break;
            } catch (ElementNotAvailableException) {
                // 重建中的文档不能视为「未登录」或「不存在」。原地重读，不能因此另开搜索。
                if (attempt>=2) throw;
                Thread.Sleep(180*(attempt+1));
            }
        }
        if (activate && document==null) ExistingTab(false);
        if (session && document==null && !ExistingTab(true)) {
            SearchOfficial(); return;
        }
        if (session && document != null && Creator(document)) {
            if (document != null && (Value(document).Contains("/post/") || Value(document).Contains("/edit/")))
                throw new Exception("创作者中心有在编稿件，已停止切换账号");
        }
        if (document == null) throw new Exception("请从「我的」主页进入创作者中心");
        if (activate) Activate();
    }
    void Activate() {
        if (IsIconic(window)) ShowWindow(window, 9);
        if (!IsZoomed(window)) ShowWindow(window, 3);
        // 启动和原生对话框关闭时，焦点可能晚于窗口可见性。只在绑定阶段重试，不在提交时重复点击。
        for (int i = 0; i < 3 && GetForegroundWindow()!=window; i++) {
            SetForegroundWindow(window);
            Thread.Sleep(420 + i * 180);
            if (GetForegroundWindow() == window) break;
        }
        if (edge && !IsZoomed(window)) throw new Exception("Edge 未成功最大化，请手动最大化后重试");
        Foreground();
    }
    A Entry(IntPtr h, bool bind = false) {
        foreach (A doc in A.FromHandle(h).FindAll(TreeScope.Descendants, docs)) {
            Uri u;
            if (!Uri.TryCreate(Value(doc), UriKind.Absolute, out u) || u.Scheme != "https" || u.Host != "www.douyin.com") continue;
            var entries = doc.FindAll(TreeScope.Descendants, new AndCondition(new PropertyCondition(A.NameProperty, "投稿"), new PropertyCondition(A.ControlTypeProperty, ControlType.Text)));
            if (entries.Count == 1) {
                if (bind) document = doc;
                return entries[0];
            }
        }
        return null;
    }
    void Attach(bool activate) {
        edge=false; window=IntPtr.Zero; document=null; controls.Clear(); nodes.Clear();
        bool opened = false;
        for (int i = 0; i < 36; i++) {
            var clients = Clients();
            if (clients.Count == 0) throw new Exception(session ? "请先打开抖音桌面版主窗口，进入「我的」主页" : "请打开并登录抖音桌面版，再进入投稿的创作者中心");
            foreach (var h in clients) {
                IntPtr result;
                SendMessageTimeout(h, 0x3d, IntPtr.Zero, new IntPtr(-4), 2, 300, out result);
                A doc;
                try { doc = session ? DesktopHome(h) : FindDocument(h); } catch (ElementNotAvailableException) { continue; }
                if (doc == null) continue;
                if (document != null) throw new Exception(session ? "有多个抖音主窗口，请仅保留一个「我的」主页" : "有多个抖音创作者中心，请只保留本次要操作的一个");
                window = h;
                document = doc;
            }
            if (document != null) { if (activate) Activate(); return; }
            if (session && i >= 3) throw new Exception("未找到抖音主窗口，请打开「我的」主页后重试。不会从投稿窗口切换账号");
            if (i == 2 && !opened && !session) {
                var homes = clients.FindAll(h => Entry(h) != null);
                if (homes.Count != 1) break;
                if (!activate) return;
                window = homes[0];
                Activate();
                var button = Entry(window, true);
                if (button == null) break;
                try { Click(button); }
                finally { document = null; }
                opened = true;
            }
            Thread.Sleep(350);
        }
        throw new Exception("请在抖音桌面版手动打开「投稿」并进入作品发布或内容管理");
    }
    void Foreground() {
        if (GetForegroundWindow() != window) throw new Exception(session && !edge ? "抖音主窗口失去焦点，请让「我的」主页保持在前台" : "抖音窗口失去焦点，已停止输入。请让创作者中心保持在前台");
    }
    // 只有站点头像区域里「抖音号」前的昵称可作为工作页身份。作品标题、评论、简介不参与。
    string HeaderOwner() {
        if(session || document==null || !Creator(document) ||
           new Uri(snapshotUrl).AbsolutePath.TrimEnd('/')!="/creator-micro/content/manage")return null;
        var anchors=document.FindAll(TreeScope.Descendants,new PropertyCondition(A.AutomationIdProperty,"header-avatar"));
        if(anchors.Count!=1)return null;
        var header=anchors[0];
        string prev=null;
        foreach(A e in header.FindAll(TreeScope.Descendants,new OrCondition(Kind(ControlType.Text),Kind(ControlType.Button)))) {
            var name=e.Current.Name.Trim();
            if(name=="抖音号" || name.StartsWith("抖音号：") || name.StartsWith("抖音号:"))return prev;
            if(name.Length>0)prev=name;
        }
        return null;
    }
    void Snapshot() {
        nodes.Clear(); controls.Clear();
        if (!Clients().Contains(window)) throw new Exception("抖音创作者中心已关闭");
        document = FindDocument(window);
        if (document == null) throw new ElementNotAvailableException();
        snapshotUrl = Value(document);
        var cache = new CacheRequest();
        cache.Add(A.NameProperty); cache.Add(A.ControlTypeProperty); cache.Add(A.AutomationIdProperty);
        var kinds = new List<Condition>();
        foreach (var k in new [] {ControlType.Button, ControlType.Text, ControlType.Edit, ControlType.MenuItem,
                ControlType.ListItem, ControlType.RadioButton, ControlType.CheckBox, ControlType.ComboBox, ControlType.Hyperlink})
            kinds.Add(new PropertyCondition(A.ControlTypeProperty, k));
        if (session) {
            kinds.Add(new PropertyCondition(A.AutomationIdProperty, "header-avatar"));
            kinds.Add(new PropertyCondition(A.AutomationIdProperty, "douyin_login_comp_btn_id"));
            kinds.Add(new PropertyCondition(A.ControlTypeProperty, ControlType.Image));
        }
        if (!session) cache.Add(ValuePattern.ValueProperty);
        using (cache.Activate()) {
            foreach (A e in document.FindAll(TreeScope.Descendants, new OrCondition(kinds.ToArray()))) {
                var c = e.Cached;
                var k = c.ControlType;
                var n = new Node { kind = k.ProgrammaticName.Substring("ControlType.".Length), name = c.Name ?? "",
                    id = c.AutomationId, index = controls.Count };
                if (!session && k == ControlType.Edit) n.value = e.GetCachedPropertyValue(ValuePattern.ValueProperty,true) as string ?? "";
                if (session && k == ControlType.Hyperlink && Value(e) == "https://www.douyin.com/user/self" && n.name.Length == 0)
                    n.id = "header-avatar";
                if (session && k == ControlType.Edit) n.name = "";
                if (k == ControlType.CheckBox || k == ControlType.RadioButton) {
                    object p;
                    if (e.TryGetCurrentPattern(TogglePattern.Pattern, out p))
                        n.selected = ((TogglePattern)p).Current.ToggleState == ToggleState.On;
                    else if (e.TryGetCurrentPattern(SelectionItemPattern.Pattern, out p))
                        n.selected = ((SelectionItemPattern)p).Current.IsSelected;
                }
                nodes.Add(n); controls.Add(e);
            }
        }
        if (snapshotUrl != Value(document) || !Allowed(document)) throw new ElementNotAvailableException();
    }
    A Control(int index) {
        Foreground();
        if (!Allowed(document) || !Clients().Contains(window)) throw new Exception("创作者中心窗口已改变");
        if (snapshotUrl != Value(document) || index < 0 || index >= controls.Count) throw new ElementNotAvailableException();
        A e = controls[index];
        if (e.Current.Name != nodes[index].name || !e.Current.IsEnabled) throw new Exception("控件已变化或不可用，请检查「" + nodes[index].name + "」");
        return e;
    }
    static bool Within(A e, A ancestor) {
        for (int i = 0; e != null && i < 45; i++, e = TreeWalker.RawViewWalker.GetParent(e))
            if (Automation.Compare(e, ancestor)) return true;
        return false;
    }
    void Move(Point pt) {
        Foreground();
        if (GetAncestor(WindowFromPoint(pt), 2) != window || !SetCursorPos(pt.x, pt.y))
            throw new Exception("目标被遮挡，请展开抖音窗口");
    }
    void ConfirmPoint(Point pt) {
        Point now;
        Foreground();
        if (!GetCursorPos(out now) || now.x != pt.x || now.y != pt.y || GetAncestor(WindowFromPoint(now), 2) != window)
            throw new Exception("鼠标位置或目标窗口已改变，已停止操作");
    }
    // Chromium 的离屏元素通常没有坐标，也不支持 ScrollItem。优先滚动文档文字范围，
    // 否则从最近可见的表单项判断方向，在本窗口内滚动并重新读取目标，绝不按估计位置点击。
    bool InViewport(A e) {
        var r = e.Current.BoundingRectangle;
        if (r.IsEmpty || r.Width <= 0 || r.Height <= 0) return false;
        if (document == null) return true;
        var view = document.Current.BoundingRectangle;
        return !view.IsEmpty && view.Contains(r.Left + r.Width / 2, r.Top + r.Height / 2) && !e.Current.IsOffscreen;
    }
    void Reveal(A e) {
        if (InViewport(e)) return;
        object pat;
        try {
            if (e.TryGetCurrentPattern(ScrollItemPattern.Pattern, out pat))
                ((ScrollItemPattern)pat).ScrollIntoView();
            else if (document != null && document.TryGetCurrentPattern(TextPattern.Pattern, out pat)) {
                var range = ((TextPattern)pat).RangeFromChild(e);
                if (range != null) range.ScrollIntoView(false);
            }
        } catch (InvalidOperationException) {} catch (ArgumentException) {} catch (NotSupportedException) {}
        Thread.Sleep(180);
        int index = controls.IndexOf(e);
        if (document == null || index < 0 || InViewport(e)) return;
        var bounds = document.Current.BoundingRectangle;
        if (bounds.IsEmpty) throw new Exception("请将创作者中心保持在前台");
        var area = new Point { x = (int)(bounds.Left + bounds.Width * 0.45), y = (int)(bounds.Top + bounds.Height * 0.56) };
        int direction = -1;
        for (int distance = 1; distance <= 48; distance++) {
            if (index >= distance && InViewport(controls[index-distance])) break;
            if (index+distance < controls.Count && InViewport(controls[index+distance])) { direction = 1; break; }
        }
        for (int i = 0; i < 18 && !InViewport(e); i++) {
            var r = e.Current.BoundingRectangle;
            if (!r.IsEmpty && r.Top >= bounds.Bottom) direction = -1;
            else if (!r.IsEmpty && r.Bottom <= bounds.Top) direction = 1;
            else if (i == 6) direction = -direction;
            Move(area);
            ConfirmPoint(area);
            mouse_event(0x0800, 0, 0, direction * 240, UIntPtr.Zero);
            Thread.Sleep(225);
        }
    }
    void Hover(A e) {
        Reveal(e);
        var b = e.Current.BoundingRectangle;
        if (b.IsEmpty) throw new Exception("菜单不可见");
        Move(new Point { x = (int)(b.Left + b.Width / 2), y = (int)(b.Top + b.Height / 2) });
        Thread.Sleep(340);
    }
    // 有的桌面客户端从 UIA 命中的是外层空白文档。仅在主窗口的账号操作中，以
    // Windows 另一套无障碍接口复核实际命中的文字和边界。其他操作仍要求原有的 UIA 命中。
    bool AccountLabelAt(A e, Point pt, System.Windows.Rect r) {
        if (edge || document == null || !Within(e, document) || !InViewport(e) ||
            e.Current.BoundingRectangle != r || !e.Current.IsEnabled) return false;
        string name = e.Current.Name;
        // 只在尚未打开创作者中心时处理主页的「投稿」入口，不适用于上传表单或最终「发布」按钮。
        if (!session) {
            Uri origin;
            if (name != "投稿" || !Uri.TryCreate(Value(document), UriKind.Absolute, out origin) ||
                origin.Scheme != "https" || origin.Host != "www.douyin.com" || origin.AbsolutePath.TrimEnd('/') != "/user/self") return false;
        } else if (!Allowed(document) || name == "投稿") return false;
        switch (name) {
            case "投稿": break;
            case "我的": case "登录": case "登录抖音": case "立即登录": case "一键登录":
            case "退出登录": case "退出账号": case "退出": case "确认退出": case "确定退出":
            case "确定": case "确认": case "切换账号": break;
            default: return false;
        }
        try {
            Accessibility.IAccessible element;
            object child;
            if (AccessibleObjectFromPoint(pt, out element, out child) != 0 || element == null ||
                element.get_accName(child) != name) return false;
            int x, y, w, h;
            element.accLocation(out x, out y, out w, out h, child);
            return w > 0 && h > 0 && x <= pt.x && pt.x < x + w && y <= pt.y && pt.y < y + h &&
                Math.Abs(r.Left - x) <= 3 && Math.Abs(r.Top - y) <= 3 &&
                Math.Abs(r.Width - w) <= 4 && Math.Abs(r.Height - h) <= 4;
        } catch (COMException) { return false; }
    }
    void Click(A e, bool preview = false) {
        Reveal(e);
        // 弹窗和列表会在创建控件后继续位移。等待相邻采样稳定后再定位，并保留逐点命中复核。
        var r = e.Current.BoundingRectangle;
        int stable = 0;
        for (int i = 0; i < 12 && stable < 2; i++) {
            Thread.Sleep(115);
            var next = e.Current.BoundingRectangle;
            stable = next == r && !next.IsEmpty && !e.Current.IsOffscreen ? stable + 1 : 0;
            r = next;
        }
        if (stable < 2 || r.IsEmpty || r.Width <= 0 || r.Height <= 0) throw new Exception("控件不可见，请展开抖音创作者中心");
        var pt = new Point { x = (int)(r.Left + r.Width / 2), y = (int)(r.Top + r.Height / 2) };
        Move(pt);
        Thread.Sleep(90);
        // Chromium 在指针首次移入时可能仍返回悬停前的节点。重复命中测试，绝不盲点。
        for (int i = 0; i < 4; i++) {
            ConfirmPoint(pt);
            var hit = A.FromPoint(new System.Windows.Point(pt.x, pt.y));
            if (hit != null && (Within(hit, e) || (hit.Current.Name == e.Current.Name && Within(e, hit)))) break;
            if (hit != null && hit.Current.ControlType == ControlType.Document && AccountLabelAt(e, pt, r)) break;
            if (hit != null && e.Current.Name == "上传封面" && e.Current.BoundingRectangle == r &&
                hit.Current.BoundingRectangle.Contains(pt.x, pt.y) && Within(hit, document)) {
                // 封面选择器把同一块区域分成可见标题和透明文件投放层，二者是兄弟节点。
                A box = TreeWalker.RawViewWalker.GetParent(e);
                for (int d = 0; box != null && d < 8 && !Automation.Compare(box, document); d++) {
                    if (box.Current.ControlType == ControlType.Window) break;
                    box = TreeWalker.RawViewWalker.GetParent(box);
                }
                if (box != null && box.Current.ControlType == ControlType.Window && Within(hit, box) &&
                    box.FindFirst(TreeScope.Descendants, new PropertyCondition(A.NameProperty, "点击上传文件或拖拽文件到这里")) != null &&
                    (hit.Current.ControlType == ControlType.Group || hit.Current.Name == "点击上传文件或拖拽文件到这里")) break;
            }
            if (hit != null && hit.Current.ControlType == ControlType.Group && Within(e, hit)) {
                var rect = hit.Current.BoundingRectangle;
                // 抖音的自绘声明和封面弹窗把点击层挂在整块 Group 上。只允许命中目标自身的祖先，
                // 并检查鼠标仍落在当前控件的原始矩形中；兄弟弹层与异窗遮挡始终拒绝。
                var now = e.Current;
                if ((now.BoundingRectangle == r || (now.Name == "内容由AI生成" &&
                    !now.BoundingRectangle.IsEmpty && Math.Abs(now.BoundingRectangle.Top - r.Top) <= 4 &&
                    Math.Abs(now.BoundingRectangle.Left - r.Left) <= 4)) && !now.IsOffscreen && now.IsEnabled &&
                    now.BoundingRectangle.Contains(pt.x, pt.y) && rect.Contains(pt.x, pt.y) &&
                    Within(hit, document) && (now.ControlType == ControlType.CheckBox ||
                    now.ControlType == ControlType.RadioButton || (now.ControlType == ControlType.Button && now.Name != "发布") ||
                    now.ControlType == ControlType.ListItem || (now.ControlType == ControlType.Text &&
                    (now.Name == "添加作品简介" || now.Name == "请选择合集" || now.Name == "请选择自主声明" ||
                    now.Name == "内容由AI生成" || now.Name == "不允许" || now.Name == "允许" || now.Name == "立即发布" ||
                    now.Name == "公开" || now.Name == "上传封面" || now.Name == "点击上传" || now.Name == "选择封面")))) break;
                // 只接纳包住单个文字的行，不接受整个页面或包含其他操作的菜单。
                if (rect.Height <= r.Height * 3 && rect.Width <= Math.Max(400, r.Width * 3) &&
                    hit.FindAll(TreeScope.Descendants, new PropertyCondition(A.ControlTypeProperty, ControlType.Text)).Count == 1) break;
            }
            if (i == 3) throw new Exception("「" + e.Current.Name + "」被其他控件遮挡 " +
                (hit == null ? "未命中" : hit.Current.ControlType.ProgrammaticName + " " + (Within(e, hit) ? "父容器" : "不同控件")));
            Thread.Sleep(120);
        }
        ConfirmPoint(pt);
        if (preview) return;
        dispatched=true;
        mouse_event(2, 0, 0, 0, UIntPtr.Zero);
        mouse_event(4, 0, 0, 0, UIntPtr.Zero);
    }
    void Description(A e, string text) {
        if (e.Current.Name != "添加作品简介") throw new Exception("没有定位到空白简介");
        Click(e);
        Thread.Sleep(360);
        Foreground();
        var focus = A.FocusedElement;
        if (focus == null || !Within(focus, document) || focus.Current.ControlType == ControlType.Button ||
            (focus.Current.ControlType == ControlType.Edit && focus.Current.Name.Contains("填写作品标题")))
            throw new Exception("作品简介没有获得焦点");
        var keys = new List<Input>();
        foreach (char ch in text.Replace("\r", "")) {
            var k = new Input { type = 1 };
            if (ch == '\n') k.payload.key.key = 13;
            else { k.payload.key.scan = ch; k.payload.key.flags = 4; }
            keys.Add(k); k.payload.key.flags |= 2; keys.Add(k);
        }
        Foreground();
        if (SendInput((uint)keys.Count, keys.ToArray(), Marshal.SizeOf(typeof(Input))) != keys.Count)
            throw new Exception("简介输入中断");
    }
    void SetText(A e, string text) {
        var p = (ValuePattern)e.GetCurrentPattern(ValuePattern.Pattern);
        dispatched=true;
        p.SetValue(text);
        // 只写一次。Chromium 可能稍后才回填值，或者重建编辑框。
        // 编辑框重建交由上层读取原稿，不能对失效控件再次 SetValue。
        var watch=Stopwatch.StartNew();
        for(int i=0;watch.ElapsedMilliseconds<2200;i++) {
            if (p.Current.Value == text) return;
            Thread.Sleep(Math.Min(240,50+i*35));
        }
        if (p.Current.Value != text) throw new Exception("输入值与任务不一致");
    }
    bool OwnsDialog(IntPtr dialog) {
        if (dialog == IntPtr.Zero || dialog == window) return false;
        if (OwnerChain(dialog)) return true;
        // 部分内嵌浏览器把文件框暴露成窗口的 UIA 子对话框，原生所有者句柄为空。
        A d = A.FromHandle(dialog);
        return d.Current.ClassName == "#32770" && d.Current.Name == "打开" &&
            Within(d, A.FromHandle(window));
    }
    bool OwnerChain(IntPtr dialog) {
        if (dialog == IntPtr.Zero || dialog == window) return false;
        for (int i = 0; i < 6 && dialog != IntPtr.Zero; i++) {
            dialog = GetWindow(dialog, 4);
            if (dialog == window) return true;
        }
        return false;
    }
    void ChooseFile(string path) {
        if (!Path.IsPathRooted(path) || !File.Exists(path)) throw new Exception("文件不可用");
        IntPtr h = IntPtr.Zero;
        for (int i = 0; i < 150; i++) {
            h = GetForegroundWindow();
            try { if (OwnsDialog(h)) break; } catch (ElementNotAvailableException) {}
            Thread.Sleep(120);
        }
        if (!OwnsDialog(h)) throw new Exception("未找到属于当前抖音窗口的文件选择框");
        A editor = null, ok = null;
        for (int i = 0; i < 24 && GetForegroundWindow() == h; i++) {
            var d = A.FromHandle(h);
            if (d.Current.ClassName == "#32770" && d.Current.Name == "打开") {
                editor = d.FindFirst(TreeScope.Descendants, new AndCondition(new PropertyCondition(A.AutomationIdProperty, "1148"), new PropertyCondition(A.ControlTypeProperty, ControlType.Edit)));
                ok = d.FindFirst(TreeScope.Descendants, new AndCondition(new PropertyCondition(A.AutomationIdProperty, "1"), new PropertyCondition(A.ControlTypeProperty, ControlType.Button)));
                if (editor != null && ok != null) break;
            }
            Thread.Sleep(100);
        }
        if (editor == null || ok == null || !ok.Current.Name.StartsWith("打开") || GetForegroundWindow() != h) throw new Exception("没有找到抖音的打开文件控件");
        SetText(editor, path);
        if (GetForegroundWindow() != h || !OwnsDialog(h) || Value(editor) != path) throw new Exception("文件选择框或文件名已变化");
        var open=(InvokePattern)ok.GetCurrentPattern(InvokePattern.Pattern);
        dispatched=true; open.Invoke();
        for (int i = 0; i < 100 && IsWindowVisible(h); i++) Thread.Sleep(120);
        if (IsWindowVisible(h)) throw new Exception("抖音未接受所选文件，请检查文件格式");
        Thread.Sleep(400);
        Foreground();
    }
    object Execute(Request req) {
        dispatched=false;
        switch (req.op) {
            case "rebind": Rebind(req.binding); break;
            case "attach": session = false; Attach(true); break;
            case "creatorEdge":
                if(!edge || !session || document==null || EdgePage("www.douyin.com")==null) throw new Exception("请从抖音主页进入创作者中心");
                var entry=Control(req.index);
                if(entry.Current.Name!="投稿" && entry.Current.Name!="创作者中心" && entry.Current.Name!="发布视频") throw new Exception("未找到网页投稿控件");
                Click(entry);
                document=WaitEdge("creator.douyin.com",18);
                if(!Creator(document))throw new Exception("未进入官方创作者中心");
                session=false;break;
            case "probeEdge": session=false; AttachEdge(false); break;
            case "attachEdge": session = false; AttachEdge(); break;
            case "edgeSearch": edge = true; session = true; SearchOfficial(true); break;
            case "sessionEdge": session = true; AttachEdge(); break;
            case "sessionDesktop": session = true; Attach(true); break;
            case "hover": Hover(Control(req.index)); break;
            case "resume":
                if (document == null || !Creator(document) || !Clients().Contains(window))
                    throw new Exception("投稿窗口已关闭或切换");
                Activate();
                var current = FindDocument(window);
                if (current == null || !Automation.Compare(document, current)) throw new Exception("原稿件页面已改变，请重新核对");
                break;
            case "probe": session=false; Attach(false); break;
            case "scan":
                if (document == null && window == IntPtr.Zero) return new { url = "home", nodes = nodes };
                Snapshot(); return new { url = snapshotUrl, nodes = nodes, binding=Binding(), documentKey=DocumentKey(), creatorOwner=HeaderOwner() };
            case "checkClick": Click(Control(req.index), true); break;
            case "click": Click(Control(req.index)); break;
            case "title":
                var title = Control(req.index);
                if (Value(title).Length != 0) throw new Exception("已有标题，请核对稿件");
                SetText(title, req.text); break;
            case "description": Description(Control(req.index), req.text); break;
            case "file": ChooseFile(req.text); break;
            default: throw new Exception("未知的桌面操作");
        }
        return new { binding=Binding() };
    }
    [STAThread]
    public static void Main() {
        Console.InputEncoding = Console.OutputEncoding = new UTF8Encoding(false);
        Run();
    }
    public static void Run() {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) {}
        try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) {}
        var json = new JavaScriptSerializer();
        using(var lease=new Mutex(false,@"Local\ClipMaster9527.DouyinPublish.Window")) {
        try {
            if(!lease.WaitOne(0)) {
                Console.WriteLine(json.Serialize(new { error="另一个任务正在操作抖音窗口，请稍后再试" }));
                return;
            }
        } catch (AbandonedMutexException) {}
        try {
        var session = new DouyinUi();
        string line;
        while ((line = Console.ReadLine()) != null) {
            try { Console.WriteLine(json.Serialize(session.Execute(json.Deserialize<Request>(line)))); }
            catch (ElementNotAvailableException) { Console.WriteLine(json.Serialize(new { stale = true, dispatched=session.dispatched, error = "抖音正在切换页面" })); }
            catch (Exception ex) { Console.WriteLine(json.Serialize(new { dispatched=session.dispatched, error = ex.Message })); }
        }
        } finally { lease.ReleaseMutex(); }
        }
    }
}

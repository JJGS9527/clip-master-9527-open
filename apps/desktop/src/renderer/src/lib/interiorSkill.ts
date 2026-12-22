import type { AgentSkill } from './agentSkills'

export const INTERIOR_SKILL: Omit<AgentSkill, 'source'> = {
  id: 'skill-interior-design', slug: 'interior-design', name: '室内设计',
  description: '把业主需求和 CAD 图纸做成写实家装短片。用 Blender 俯视演示改造，按人眼高度走进屋内核对吊顶、灯光、家具和动线。',
  scenarios: ['室内设计', '刁钻的业主', '毛坯房', '住宅改造', '户型图', '家装', '吊顶灯光', 'DXF', 'CAD', 'Blender 室内巡视'],
  tools: ['inspect_interior_cad', 'make_interior_style1', 'read_timeline', 'list_assets', 'generate_voiceover',
    'add_subtitle', 'place_asset', 'capture_preview', 'review_video', 'export_video', 'save_project'],
  checkpoints: ['检查图纸比例、开口、层高和入户方向。', '核对家具使用空间、门扇、顶面、灯具与逐帧巡视净距。', '抽看片头、转身、顶面和近景，对照需求交付可编辑工程。'],
  body: [
    '住宅房主称业主。先加载 style1。把每个条件写成现场能看到的动作，标出谁使用、物件在哪里和人在何处停留。区分原话、设计假设和演示对白，模拟委托需明示，不能虚构真实评价。',
    '使用室内设计 Blender 扩展。真实项目先用 inspect_interior_cad 核对图纸。brief 存备注，needs 或 furniture 决定布局。尺寸缺失时标出假设。不得从平面图编造结构、承重、梁位、采光朝向、消防、给排水或电路条件。涉及施工、机电和可实现程度的结论需要专业现场复核。',
    '先用同一视角交代毛坯与设计效果，再按同一张图俯看改造。巡视由门口起步，既要看使用动作，也要抬头看天花和灯光如何照到家具上。最后回到户型全貌。按该户的矛盾和取舍写对白，不照搬样片条件。'
  ].join('\n'),
  refs: [{
    name: 'style1', title: '风格1：刁钻的业主', body: [
      '按同一张图俯视演示改造，再走进屋内看吊顶、灯光和家具细节。',
      '先 inspect_interior_cad，再 make_interior_style1 配合 dryRun:true。dxfPath 是本机 ASCII DXF 绝对路径。DWG 先转存。只有明确要求示范才用 demo:true，两者不能同传。示范片 48 秒，1920×1080，24 fps，80 采样。预检时核对 scale、size、floor、walls、openings 和 warnings。坐标从墙线包围盒左下角起算，单位米，楼板投影不等同于套内面积。',
      'plan.layers 含 wall、door、window、floor，每项可用逗号分隔多个图层。连续墙轴线叠加门窗线标洞口，FLOOR 为一条外围闭合多段线。wallMode 默认 axis，可识别狭长矩形。规则成对、端部对齐或等距斜接的边线可显式改用 pairs，复核 pairedWalls 和墙厚。有断口、曲墙、歧义或比例失真时先整理原图。图纸单位 unit 为 mm/cm/m/in/ft 或 auto。height、thickness 用米。',
      'needs 可选 entry 玄关藏鞋、dining 四人用餐、study 临窗办公、sofa 客厅休息、kitchenWall 带冰箱厨房、compactBed 1.4 米床、wardrobe 移门衣柜。无 furniture 时几何试排，可用 areas 按需求限定 [左,下,右,上]。确认功能区、设备条件、门扇开启、餐椅后撤和通道，必要时改为明确布局。施工落位不可只依赖自动试排。',
      '柜顶与吊顶一起核对。cabinetReserve 为柜身顶到吊顶底的预留高度，0 沿用原柜。设为 0.022 到 0.1 米可另做收口板，cabinetReveal 为收口板上缝，范围 0.002 到 0.016 米。两者差至少 0.014 米。以上是本插件的建模范围，安装余量需按现场最低净高、材料和装配方法复核。原户型可试 0.044 和 0.006。要看尺寸时在 Blender 的室内设计面板导出 A3 立面。',
      '手工 furniture 每组为 [种类,x,y,角度]，0 度背向 +Y，逆时针按 90 度旋转。另有 kitchen、coffee、bed、vanity、toilet、shower、showerCorner、plant、fern、shelf。wetAreas 用矩形数组指定湿区。doors 依洞口顺序设 style、hinge、angle 和可选 swing，strictSwings:true 拦截扫过家具。windows 依次用 sheer、drape、curtain、blind、plain 或 frost。mounts 每项为 [art/sconce/socket/switch/thermostat/towels,x,y,z,角度]。colors 用六位色值改 oak、walnut、wall、ceiling、moss、wool 等材质。',
      'ceilingStyle 取 auto 优先读分区，无分区时自动平顶。flat 重新排平顶，cove 尝试在干区布置灯槽，surface 不下吊改用明装灯。改选这三项会重排顶面，原风口和暖风机需重新定位。ceilingKeepouts 按 [左,下,右,上] 矩形数组留出已知的梁、设备和检修位置，只用于避让。层高扣除 ceilingDrop 得到下吊底标高。ceilings 每区指定 bounds 矩形，可加 tray 内口矩形、spots 筒灯点阵、vents 风口 [x,y,长度,角度] 数组、service 暖风灯 [x,y,角度] 数组。检查开孔与灯槽、墙、风口、高柜和窗帘盒有无冲突。spotReserve 指定孔边几何预留量，单位米。该值按所选产品与现场条件确定。吊灯自动随餐桌，pendantBottom 是灯底距地高度。daylight、sun、sunAngle、sunAzimuth、outdoorLight、outdoorRotation 调窗光。warmth 是主灯色温，lamps 为总强度，fixturePower、covePower、pendantPower、accentPower 控制四组。按镜头核对台面阴影、玻璃反射和窗外亮度。',
      '在 Blender 中通过写实预览检查材质和环境光，用快速布置移动物件。墙顶、地板、柜板、石材与布艺共 12 类配色可保留原纹理改色。在当前巡视机位渲染 360° 全景与离线看房页，可抬头核对顶面。用当前模型核查比对生成物与参数，再导出图纸、饰面色卡和现场复核单。现场值、允许偏差和产品资料均需另行取得，不能用模型通过率代替现场还原率。',
      'plan.route 每项为 [机位x,机位y,观察点x,观察点y,观察点高度]。eye 1.2–1.95 米，lens 14–48 毫米，建议先试 21 毫米。pace 与点数一致，自 0 严格递增。步长 stride、起伏 walkBob、左右摆动 walkSway 用米。walkShutter 取 0 到 0.75 帧。focusKeys 每项为 [巡视进度,焦距对象距离]，aperture 调景深。核对 layout.motion 的最近距离、峰值速度和转向速度。模型保持真实尺寸，禁止穿柜、穿门或用静图推拉冒充行走。',
      '可另做一条全程人眼巡视。示例用 demo:true 和 evening:true，66 秒，含入户和卫浴开门、随动作分组亮灯、移焦和真实枝叶近景。外部平台和树是取景假设。真实图纸要另编门、路线和时序。先在 dryRun 读 layout.continuous 的逐帧净距、峰值和 doorGaps，核对门扇与把手扫掠。出图后再看门框、五金与人之间是否留足余量。',
      '一镜到底启用 plan.continuous。空对象按全长播放基础路线。自定 points 每项为 [秒,x,y,看向x,看向y,看向高度]，从 0 到 seconds。doors 按门洞顺序以 1 起算的字符串编号为键，值为 [秒,角度] 列表。lights 按四组名称给 [秒,0到1亮度] 列表。focus 为 [秒,对焦距离] 列表，chapters 为 [秒,位置名] 列表。开门动作与把手联动，镜头不得穿过关闭的门。仅在确知外部条件或明确演示时用 landing 指定门外平台的入户门号。',
      '时间均以秒计。intro 的 from、to 同路线点，reveal 切换交房与设计，end 进入俯视。finish 为硬装，reveal 按种类定家具入场，other 为其余。pull 为餐椅后撤，含 start、duration、hold、distance。walk 开始巡视，curtain 的 index 从 0 起算，另设 start、duration、fraction 控制合帘。return 回俯视，seconds 设总长。先量对白再分配时长，用装修细节回应条件，字幕避开设计重点。',
      '业主已选材料时，在 Blender 的实物样板与纹理尺度面板先核对所选网格或同类饰面范围。只用有权使用的底色图、粗糙度或光泽度图和配套法线图。宽高填整张图的实际覆盖米数，核对木纹方向、法线格式、柜体收口和布纹比例。另存试样 .blend，导出实物样板清单。不要把贴图当作已经采购的型号。',
      '固定曝光、时段和相机，单独打开筒灯、反光槽、吊灯和局部照明，再核对组合效果。可在 Blender 的筒灯配光与 IES 面板选中透镜或光源，试 24°、36°、60° 模拟光束，或导入符合条件的 Type C 下射型 IES。只比较归一化分布，不据此承诺现场照度。样板与配光在另存的工程中保留，单用方案 JSON 重建时需要重新应用。',
      'sceneOnly:true 保存 .blend、天花平面 SVG、按原图坐标与单位导出的灯位 DXF 和灯位 CSV。同步返回饰面表 finishSchedule、模型核查 modelAudit、立面实测表 elevationSchedule、柜顶和标高测点 elevationAudit、现场复核表 fieldSchedule 和离线填写页 fieldReview。有嵌灯时另有孔边余量表 holeSchedule。DXF 提供重建的轴线与洞口作对位参考，换图使用时核对原点、插入比例及单位。先低分辨率抽帧，核对后再用 Cycles 高清出片。width 为偶数，samples 1–512，noiseThreshold 控制自适应采样。显存紧张可降低 tileSize 和关闭 gpuDenoise。正常调用渲染并入库上轨，place:false 仅入库。复用已核对的同方案等长视频可传 renderAssetId。voiceAssetId 传配音素材，captions 为 [{start,end,text}]，时间是片内秒。交付模型、图纸、参数、声音分轨、成片和剪辑工程。'
    ].join('\n')
  }]
}

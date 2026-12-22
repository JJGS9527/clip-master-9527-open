/**
 * 细节展示口播（make_detail_show）的细节词库：每个赛道常说的细节词、对应部位、找素材时一起认的近义词。
 *
 * 用在三处：
 * - 自动模式：不给 items / words 时，按这个词库在原话里扫出细节词（口红、眼影、外套、鞋、果园…）；
 * - 配素材：拿细节词 + 近义词去对素材名、画面理解结论（inspect_assets 的描述 / 关键词）、镜头切分的每段说明；
 * - 定部位：口红 → 嘴唇、外套 → 上身…（竖排时按部位排上下、指示线指到那里）。
 *
 * 只是线索：模型给了 items（细节词 + 素材）就按模型的来。
 */
import type { DsRole } from '@kb/preview-engine'

export type LexEntry = { w: string; alias?: readonly string[]; role?: DsRole }

const E = (w: string, role?: DsRole, alias: readonly string[] = []): LexEntry => ({ w, ...(role ? { role } : {}), ...(alias.length ? { alias } : {}) })

/** 按赛道分的细节词（同一个词可以出现在几个赛道里） */
export const DS_LEXICON: Readonly<Record<string, readonly LexEntry[]>> = {
  beauty: [
    E('口红', 'lips', ['唇膏', 'lipstick', '涂口红', '唇部']),
    E('唇釉', 'lips', ['唇彩', '唇蜜', 'lip gloss', '口红']),
    E('唇泥', 'lips', ['口红']),
    E('唇线笔', 'lips', ['唇线', 'lip liner']),
    E('润唇膏', 'lips', ['唇膏', 'lip balm']),
    E('色号', 'lips', ['试色', 'swatch']),
    E('试色', 'lips', ['色号', 'swatch']),
    E('眼影', 'eyes', ['眼影盘', 'eyeshadow', '眼妆']),
    E('眼线', 'eyes', ['眼线笔', '眼线液', 'eyeliner']),
    E('睫毛膏', 'lash', ['睫毛', 'mascara']),
    E('假睫毛', 'lash', ['睫毛']),
    E('睫毛夹', 'lash', ['睫毛']),
    E('卧蚕', 'eyes', ['卧蚕笔']),
    E('眉笔', 'brows', ['眉毛', '画眉', 'eyebrow']),
    E('眉粉', 'brows', ['眉毛', 'eyebrow']),
    E('眉毛', 'brows', ['眉笔', 'eyebrow']),
    E('腮红', 'cheek', ['blush', '脸颊']),
    E('高光', 'cheek', ['highlighter']),
    E('修容', 'cheek', ['阴影', 'contour']),
    E('粉底液', 'skin', ['粉底', 'foundation', '底妆']),
    E('粉底', 'skin', ['粉底液', 'foundation', '底妆']),
    E('气垫', 'skin', ['粉扑', 'cushion', '底妆']),
    E('遮瑕', 'skin', ['concealer']),
    E('妆前乳', 'skin', ['隔离', 'primer']),
    E('隔离', 'skin', ['妆前乳']),
    E('散粉', 'skin', ['蜜粉', '定妆', 'powder']),
    E('蜜粉', 'skin', ['散粉', '定妆']),
    E('定妆喷雾', 'skin', ['定妆', '喷雾', 'setting spray']),
    E('美妆蛋', 'skin', ['海绵', 'beauty blender']),
    E('粉扑', 'skin', ['气垫']),
    E('化妆刷', 'skin', ['刷子', 'brush', '刷']),
    E('卸妆', 'skin', ['卸妆油', '卸妆水']),
    E('香水', undefined, ['perfume']),
    E('美甲', 'hand', ['指甲', 'nail']),
    E('指甲油', 'hand', ['甲油', 'nail polish'])
  ],
  skincare: [
    E('洁面', 'skin', ['洗面奶', '洁面乳', 'cleanser']),
    E('洗面奶', 'skin', ['洁面', 'cleanser']),
    E('爽肤水', 'skin', ['化妆水', 'toner']),
    E('化妆水', 'skin', ['爽肤水', 'toner']),
    E('精华', 'skin', ['精华液', 'serum']),
    E('乳液', 'skin', ['lotion']),
    E('面霜', 'skin', ['cream']),
    E('眼霜', 'eyes', ['eye cream']),
    E('面膜', 'skin', ['mask']),
    E('防晒', 'skin', ['防晒霜', 'sunscreen']),
    E('身体乳', undefined, ['body lotion']),
    E('护手霜', 'hand', ['hand cream'])
  ],
  hair: [
    E('卷发棒', 'hair', ['卷发', 'curling']),
    E('直板夹', 'hair', ['夹板']),
    E('吹风机', 'hair', ['吹头发', 'hair dryer']),
    E('发膜', 'hair', ['护发']),
    E('护发精油', 'hair', ['精油']),
    E('洗发水', 'hair', ['shampoo']),
    E('发夹', 'hat', ['抓夹', '发饰']),
    E('发箍', 'hat', ['发饰']),
    E('指甲油', 'hand', ['甲油']),
    E('美甲', 'hand', ['指甲'])
  ],
  fashion: [
    E('外套', 'outer', ['jacket', 'coat']),
    E('大衣', 'outer', ['外套', 'coat']),
    E('风衣', 'outer', ['外套', 'trench']),
    E('夹克', 'outer', ['外套', 'jacket']),
    E('西装', 'outer', ['西服', 'blazer']),
    E('羽绒服', 'outer', ['外套']),
    E('开衫', 'outer', ['针织', 'cardigan']),
    E('衬衫', 'top', ['shirt', '上衣']),
    E('T恤', 'top', ['t恤', 'tee', '上衣']),
    E('卫衣', 'top', ['hoodie', '上衣']),
    E('毛衣', 'top', ['针织', 'sweater', '上衣']),
    E('针织衫', 'top', ['针织', '毛衣']),
    E('背心', 'top', ['吊带']),
    E('吊带', 'top', ['背心']),
    E('上衣', 'top', ['衬衫', 'T恤']),
    E('连衣裙', 'dress', ['裙子', 'dress']),
    E('半身裙', 'bottom', ['裙子', 'skirt']),
    E('裙子', 'bottom', ['半身裙', 'skirt']),
    E('牛仔裤', 'bottom', ['裤子', 'jeans']),
    E('阔腿裤', 'bottom', ['裤子']),
    E('西裤', 'bottom', ['裤子']),
    E('工装裤', 'bottom', ['裤子']),
    E('短裤', 'bottom', ['裤子']),
    E('裤子', 'bottom', ['pants', '牛仔裤']),
    E('运动鞋', 'shoes', ['鞋', 'sneakers']),
    E('球鞋', 'shoes', ['鞋', 'sneakers']),
    E('高跟鞋', 'shoes', ['鞋', 'heels']),
    E('乐福鞋', 'shoes', ['鞋', 'loafers']),
    E('靴子', 'shoes', ['鞋', 'boots']),
    E('马丁靴', 'shoes', ['靴子', '鞋']),
    E('凉鞋', 'shoes', ['鞋']),
    E('鞋子', 'shoes', ['鞋', 'shoes']),
    E('包包', 'bag', ['包', 'bag']),
    E('托特包', 'bag', ['包']),
    E('斜挎包', 'bag', ['包']),
    E('双肩包', 'bag', ['包']),
    E('帽子', 'hat', ['hat', 'cap']),
    E('围巾', 'acc', ['scarf']),
    E('腰带', 'acc', ['皮带', 'belt']),
    E('项链', 'acc', ['necklace']),
    E('耳环', 'acc', ['耳饰', 'earrings']),
    E('耳饰', 'acc', ['耳环']),
    E('手链', 'hand', ['bracelet']),
    E('手表', 'hand', ['watch']),
    E('墨镜', 'acc', ['眼镜', 'sunglasses']),
    E('眼镜', 'acc', ['glasses']),
    E('袜子', 'shoes', ['socks'])
  ],
  food: [
    E('鸡蛋', undefined, ['蛋', 'egg']),
    E('牛肉', undefined, ['beef']),
    E('猪肉', undefined, ['五花肉', 'pork']),
    E('五花肉', undefined, ['猪肉']),
    E('排骨', undefined, ['ribs']),
    E('鸡翅', undefined, ['鸡']),
    E('鸡腿', undefined, ['鸡']),
    E('虾', undefined, ['虾仁', 'shrimp']),
    E('鱼', undefined, ['fish']),
    E('豆腐', undefined, ['tofu']),
    E('土豆', undefined, ['马铃薯', 'potato']),
    E('番茄', undefined, ['西红柿', 'tomato']),
    E('西红柿', undefined, ['番茄', 'tomato']),
    E('青椒', undefined, ['辣椒']),
    E('辣椒', undefined, ['chili']),
    E('洋葱', undefined, ['onion']),
    E('葱花', undefined, ['小葱', '葱']),
    E('大蒜', undefined, ['蒜', '蒜末', 'garlic']),
    E('蒜末', undefined, ['蒜']),
    E('姜片', undefined, ['姜', 'ginger']),
    E('生抽', undefined, ['酱油', 'soy sauce']),
    E('老抽', undefined, ['酱油']),
    E('蚝油', undefined, ['oyster sauce']),
    E('料酒', undefined, ['黄酒']),
    E('白糖', undefined, ['糖', 'sugar']),
    E('食用油', undefined, ['油', 'oil']),
    E('面粉', undefined, ['flour']),
    E('米饭', undefined, ['rice']),
    E('面条', undefined, ['面', 'noodles']),
    E('火锅', undefined, ['hotpot']),
    E('蛋糕', undefined, ['cake']),
    E('奶茶', undefined, ['milk tea']),
    E('咖啡', undefined, ['coffee'])
  ],
  explore: [
    E('门头', undefined, ['招牌', '店门', '门口', 'storefront']),
    E('招牌菜', undefined, ['菜品', '招牌']),
    E('环境', undefined, ['装修', '店内', 'interior']),
    E('装修', undefined, ['环境', '店内']),
    E('菜单', undefined, ['menu']),
    E('价格', undefined, ['价目', '人均']),
    E('人均', undefined, ['价格']),
    E('甜品', undefined, ['dessert']),
    E('饮品', undefined, ['饮料', 'drink']),
    E('排队', undefined, ['queue']),
    E('包间', undefined, ['环境']),
    E('露台', undefined, ['环境'])
  ],
  review: [
    E('外观', undefined, ['外形', '颜值']),
    E('做工', undefined, ['细节', '工艺']),
    E('材质', undefined, ['质感', '面料']),
    E('细节', undefined, ['特写']),
    E('包装', undefined, ['开箱', '盒子']),
    E('配件', undefined, ['accessories']),
    E('尺寸', undefined, ['大小']),
    E('重量', undefined, ['重']),
    E('价格', undefined, ['售价'])
  ],
  digital: [
    E('屏幕', undefined, ['显示屏', 'screen']),
    E('摄像头', undefined, ['镜头', 'camera']),
    E('镜头', undefined, ['摄像头', 'lens']),
    E('电池', undefined, ['续航', 'battery']),
    E('续航', undefined, ['电池']),
    E('充电', undefined, ['充电器', 'charger']),
    E('芯片', undefined, ['处理器', 'chip']),
    E('散热', undefined, ['风扇']),
    E('键盘', undefined, ['keyboard']),
    E('接口', undefined, ['type-c', 'usb', 'port']),
    E('耳机', undefined, ['earphones']),
    E('音质', undefined, ['音响', 'speaker']),
    E('手机壳', undefined, ['case'])
  ],
  agri: [
    E('果园', undefined, ['果树', 'orchard']),
    E('大棚', undefined, ['温室', 'greenhouse']),
    E('采摘', undefined, ['摘', 'picking']),
    E('产地', undefined, ['基地', '原产地']),
    E('基地', undefined, ['产地']),
    E('包装', undefined, ['打包', '箱子', 'packing']),
    E('发货', undefined, ['快递', '物流']),
    E('施肥', undefined, ['肥料']),
    E('浇水', undefined, ['灌溉']),
    E('种子', undefined, ['育苗']),
    E('稻田', undefined, ['水稻']),
    E('苹果', undefined, ['apple']),
    E('橙子', undefined, ['脐橙', 'orange']),
    E('脐橙', undefined, ['橙子']),
    E('葡萄', undefined, ['grape']),
    E('草莓', undefined, ['strawberry']),
    E('西瓜', undefined, ['watermelon']),
    E('猕猴桃', undefined, ['奇异果', 'kiwi']),
    E('土鸡蛋', undefined, ['鸡蛋', '土鸡']),
    E('蜂蜜', undefined, ['honey']),
    E('玉米', undefined, ['corn']),
    E('茶叶', undefined, ['茶园', 'tea'])
  ],
  home: [
    E('收纳盒', undefined, ['收纳', 'storage']),
    E('收纳', undefined, ['收纳盒']),
    E('香薰', undefined, ['蜡烛', 'aroma']),
    E('台灯', undefined, ['灯', 'lamp']),
    E('抱枕', undefined, ['靠枕', 'pillow']),
    E('沙发', undefined, ['sofa']),
    E('地毯', undefined, ['rug']),
    E('窗帘', undefined, ['curtain']),
    E('水杯', undefined, ['杯子', 'cup']),
    E('锅', undefined, ['pan']),
    E('空气炸锅', undefined, ['炸锅']),
    E('扫地机', undefined, ['扫地机器人'])
  ],
  baby: [
    E('奶瓶', undefined, ['bottle']),
    E('奶粉', undefined, ['formula']),
    E('辅食', undefined, ['米粉']),
    E('尿不湿', undefined, ['纸尿裤', 'diaper']),
    E('纸尿裤', undefined, ['尿不湿']),
    E('推车', undefined, ['婴儿车', 'stroller']),
    E('安全座椅', undefined, ['座椅']),
    E('玩具', undefined, ['toy']),
    E('绘本', undefined, ['书'])
  ],
  pets: [
    E('猫粮', undefined, ['粮', 'cat food']),
    E('狗粮', undefined, ['粮', 'dog food']),
    E('猫砂', undefined, ['cat litter']),
    E('罐头', undefined, ['湿粮']),
    E('冻干', undefined, ['零食']),
    E('猫抓板', undefined, ['抓板']),
    E('逗猫棒', undefined, ['玩具']),
    E('牵引绳', undefined, ['狗绳', 'leash']),
    E('猫爬架', undefined, ['爬架']),
    E('宠物窝', undefined, ['窝'])
  ],
  jewelry: [
    E('项链', 'acc', ['吊坠', 'necklace']),
    E('吊坠', 'acc', ['项链']),
    E('耳环', 'cheek', ['耳饰', 'earrings']),
    E('耳钉', 'cheek', ['耳饰']),
    E('戒指', 'hand', ['ring']),
    E('手镯', 'hand', ['手链', 'bracelet']),
    E('手链', 'hand', ['手镯']),
    E('胸针', 'acc', ['brooch']),
    E('珍珠', 'acc', ['pearl']),
    E('钻石', 'hand', ['diamond'])
  ],
  fitness: [
    E('哑铃', undefined, ['dumbbell']),
    E('瑜伽垫', undefined, ['垫子', 'yoga mat']),
    E('弹力带', undefined, ['阻力带']),
    E('壶铃', undefined, ['kettlebell']),
    E('跳绳', undefined, ['jump rope']),
    E('蛋白粉', undefined, ['protein']),
    E('筋膜枪', undefined, ['按摩枪']),
    E('运动鞋', 'shoes', ['鞋']),
    E('运动内衣', 'top', ['bra'])
  ],
  travel: [
    E('行李箱', undefined, ['箱子', 'luggage']),
    E('收纳袋', undefined, ['收纳']),
    E('护照', undefined, ['passport']),
    E('相机', undefined, ['camera']),
    E('充电宝', undefined, ['移动电源']),
    E('酒店', undefined, ['hotel']),
    E('机票', undefined, ['航班']),
    E('目的地', undefined, ['景点', '风景']),
    E('景点', undefined, ['风景'])
  ]
}

/** 模板 id → 用哪几个赛道的词库 */
const TEMPLATE_LEX: Readonly<Record<string, readonly string[]>> = {
  beauty: ['beauty', 'skincare'],
  skincare: ['skincare', 'beauty'],
  hair: ['hair', 'beauty'],
  fashion: ['fashion'],
  lookbook: ['fashion'],
  menswear: ['fashion'],
  food: ['food'],
  explore: ['explore', 'food'],
  store: ['explore', 'food'],
  review: ['review', 'digital', 'home'],
  digital: ['digital', 'review'],
  agri: ['agri', 'food'],
  home: ['home', 'review'],
  baby: ['baby'],
  pets: ['pets'],
  jewelry: ['jewelry', 'fashion'],
  fitness: ['fitness'],
  travel: ['travel']
}

export function lexiconFor(templateId: string | undefined): LexEntry[] {
  const keys = templateId && TEMPLATE_LEX[templateId] ? TEMPLATE_LEX[templateId] : Object.keys(DS_LEXICON)
  const seen = new Set<string>()
  const out: LexEntry[] = []
  for (const k of keys) {
    for (const e of DS_LEXICON[k] ?? []) {
      if (seen.has(e.w)) continue
      seen.add(e.w)
      out.push(e)
    }
  }
  // 长词优先（「粉底液」先于「粉底」，扫原话时不会把长词拆开）
  return out.sort((a, b) => b.w.length - a.w.length)
}

/** 一个细节词的部位和近义词（词库里没有的按包含关系猜，再没有就不写部位） */
export function lexEntryOf(word: string): LexEntry | undefined {
  const w = word.trim().toLowerCase()
  if (!w) return undefined
  let hit: LexEntry | undefined
  for (const list of Object.values(DS_LEXICON)) {
    for (const e of list) {
      if (e.w.toLowerCase() === w) return e
      if (!hit && (w.includes(e.w.toLowerCase()) || (e.w.length >= 2 && e.w.toLowerCase().includes(w) && w.length >= 2))) hit = e
    }
  }
  return hit
}

# build-mg-styles.mjs 的字体辅助（fontTools）：中文字体子集化、可变字体切静态实例、查字符覆盖。
#
#   python scripts/mg-styles-fonts.py subset   <输入> <输出> <woff|woff2>        GB2312 全部汉字 + ASCII + 常用中文标点 / 全角符号
#   python scripts/mg-styles-fonts.py instance <输入> <输出> <woff|woff2> 轴=值 …  可变字体切成一个静态实例（如 opsz=72 wght=900 SOFT=100）
#   python scripts/mg-styles-fonts.py covers   <输入> <文字>                        打印缺哪些字（空 = 全有）
#   python scripts/mg-styles-fonts.py unzip    <zip> <包内路径> <输出>               从官方发布的 zip 里取一个文件（原样，不改）
#
# 只在整理 mg-styles 字体时跑（生成物一起提交），应用构建和运行时都不需要 Python。
import sys
import zipfile

from fontTools import subset
from fontTools.ttLib import TTFont


def charset():
    chars = set(chr(c) for c in range(0x20, 0x7F))
    # GB2312：一级 + 二级汉字（B0A1–F7FE）+ 符号区（A1A1–A9FE：标点、全角字母数字、序号、制表符…）
    for b1 in list(range(0xA1, 0xAA)) + list(range(0xB0, 0xF8)):
        for b2 in range(0xA1, 0xFF):
            try:
                chars.add(bytes([b1, b2]).decode("gb2312"))
            except UnicodeDecodeError:
                pass
    chars.update("·—–…‘’“”、。，；：？！～（）【】《》〈〉「」『』〔〕￥%‰°′″℃№※★☆●○◆◇■□▲△→←↑↓×÷±≈≠≤≥　")
    return "".join(sorted(chars))


def save(font, out, flavor):
    font.flavor = flavor
    font.save(out)


def cmd_subset(src, out, flavor):
    opts = subset.Options()
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.name_languages = ["*"]
    opts.notdef_outline = True
    opts.flavor = flavor
    font = subset.load_font(src, opts)
    sub = subset.Subsetter(opts)
    sub.populate(text=charset())
    sub.subset(font)
    subset.save_font(font, out, opts)


def cmd_instance(src, out, flavor, axes):
    from fontTools.varLib import instancer

    font = TTFont(src)
    loc = {}
    for kv in axes:
        k, v = kv.split("=", 1)
        loc[k] = float(v)
    static = instancer.instantiateVariableFont(font, loc, updateFontNames=False)
    save(static, out, flavor)


def cmd_covers(src, text):
    cmap = TTFont(src).getBestCmap() or {}
    print("".join(ch for ch in text if ord(ch) not in cmap))


def cmd_unzip(src, member, out):
    with zipfile.ZipFile(src) as z, z.open(member) as f, open(out, "wb") as o:
        o.write(f.read())


if __name__ == "__main__":
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == "subset":
        cmd_subset(args[0], args[1], args[2])
    elif cmd == "instance":
        cmd_instance(args[0], args[1], args[2], args[3:])
    elif cmd == "covers":
        cmd_covers(args[0], args[1])
    elif cmd == "unzip":
        cmd_unzip(args[0], args[1], args[2])
    else:
        raise SystemExit("未知命令：" + cmd)

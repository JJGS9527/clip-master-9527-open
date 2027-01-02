// .NET Framework 4.8. This helper runs after Electron has exited, without elevation.
using System;
using System.IO;
using System.IO.Compression;
using System.Collections.Generic;
using System.Text;
using System.Text.RegularExpressions;
using System.Security.Cryptography;
using System.Web.Script.Serialization;

#pragma warning disable 0649 // JavaScriptSerializer binds these fields after signature verification.
internal sealed class Entry {
    public string path, before, after;
    public long size;
    public int[][] ops;
}
internal sealed class Plan {
    public string edition, from, version, notes, baseExe, baseAsar, nextExe, nextAsar, body;
    public Entry[] files;
    public long bytes;
    public int schema;
}

#pragma warning restore 0649
internal static class Guard {
    internal const int Prefix = 12 + 384;
    internal static void Check(bool ok, string msg) {
        if (!ok) throw new InvalidDataException(msg);
    }
    internal static string Hex(byte[] bytes) { return BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant(); }
    internal static string Hash(Stream input) {
        using (var h = SHA256.Create()) return Hex(h.ComputeHash(input));
    }
    internal static string Hash(string file) {
        using (var s = File.OpenRead(file)) return Hash(s);
    }
    internal static bool IsHash(string value) { return value != null && Regex.IsMatch(value, @"\A[a-f0-9]{64}\z"); }
    internal static bool IsVersion(string v) {
        return v != null && Regex.IsMatch(v, @"\A(0|[1-9][0-9]{0,5})(\.(0|[1-9][0-9]{0,5})){2}\z");
    }
    internal static bool IsProgramPath(string name) {
        if (String.IsNullOrEmpty(name) || name.Length > 240) return false;
        var parts = name.Split('/');
        const RegexOptions options = RegexOptions.CultureInvariant | RegexOptions.IgnoreCase;
        if (parts.Length == 1) {
            if (name != ReleaseKey.Product + ".exe" && name != ReleaseKey.Product + "Updater.exe" &&
              !Regex.IsMatch(name, @"\A(AGENTS\.md|kb-agent\.cmd|先读我\.txt|version|LICENSE\.electron\.txt|LICENSES\.chromium\.html|chrome_(100|200)_percent\.pak|resources\.pak|(d3dcompiler_47|dxcompiler|dxil|ffmpeg|libEGL|libGLESv2|vk_swiftshader|vulkan-1)\.dll|icudtl\.dat|(snapshot_blob|v8_context_snapshot)\.bin|vk_swiftshader_icd\.json)\z",options)) return false;
        } else if (!Regex.IsMatch(parts[0],@"\A(resources|locales|Codex|说明|风格包)\z",options)) return false;
        foreach (var part in parts) {
            if (part.Length == 0 || part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || part.EndsWith(".") || part.EndsWith(" ") ||
              Regex.IsMatch(part, @"~[0-9]|\A(con|prn|aux|nul|clock\$|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³])(\.|\z)|\A(\.git|\.env(\..*)?|\.kb-resource-secret|用户数据|缓存|模型下载|userData)\z",options)) return false;
        }
        return !Regex.IsMatch(name,@"\.(dpapi|pfx|pem|key|jjgs9527)\z",options);
    }
    internal static void NoLink(string path) {
        try { Check((File.GetAttributes(path) & FileAttributes.ReparsePoint) == 0, "程序路径中存在重定向，请在普通本地目录更新。"); }
        catch (FileNotFoundException) {}
        catch (DirectoryNotFoundException) {}
    }
    internal static string Child(string root, string name) {
        string current = root;
        NoLink(current);
        foreach (var part in name.Split('/')) {
            Check(part.Length > 0 && part != "." && part != ".." && part.IndexOfAny(Path.GetInvalidFileNameChars()) < 0, "文件名无效。");
            current = Path.Combine(current,part);
            NoLink(current);
        }
        return current;
    }
    internal static byte[] ReadExactly(Stream s, int count) {
        var data = new byte[count];
        int offset = 0;
        while (offset < count) {
            int n = s.Read(data,offset,count-offset);
            if (n == 0) throw new EndOfStreamException("更新包不完整，请重新下载。");
            offset += n;
        }
        return data;
    }
}

internal sealed class Package {
    internal Plan Info;
    internal byte[] Header;
    private Stream source;
    private readonly byte[] buffer = new byte[1024 * 256];
    internal static Package Read(Stream s, bool journal) {
        var prefix = Guard.ReadExactly(s,12);
        int length = BitConverter.ToInt32(prefix,8);
        Guard.Check(Encoding.ASCII.GetString(prefix,0,8)=="CM9527D1" && length>0 && length<=8*1024*1024,"无法识别这个增量包。");
        var sig = Guard.ReadExactly(s,384);
        var data = Guard.ReadExactly(s,length);
        using (var rsa = new RSACryptoServiceProvider(new CspParameters(24))) {
            rsa.PersistKeyInCsp = false;
            rsa.ImportParameters(new RSAParameters { Modulus=Convert.FromBase64String(ReleaseKey.Modulus), Exponent=new byte[] {1,0,1} });
            Guard.Check(rsa.VerifyData(data,CryptoConfig.MapNameToOID("SHA256"),sig),"更新签名无效。请检查版本类型和文件来源。");
        }
        var serializer = new JavaScriptSerializer { MaxJsonLength=8*1024*1024, RecursionLimit=16 };
        var info = serializer.Deserialize<Plan>(new UTF8Encoding(false,true).GetString(data));
        Validate(info);
        var header = new byte[Guard.Prefix+length];
        Buffer.BlockCopy(prefix,0,header,0,12);
        Buffer.BlockCopy(sig,0,header,12,sig.Length);
        Buffer.BlockCopy(data,0,header,Guard.Prefix,length);
        if (journal) Guard.Check(s.Length==header.Length,"备份记录不完整。");
        else Guard.Check(s.Length==header.Length+info.bytes && Guard.Hash(s)==info.body,"更新包损坏，请重新下载。");
        s.Position=header.Length;
        return new Package { Info=info, Header=header, source=s };
    }
    internal static void Validate(Plan p) {
        const string error="更新清单不正确。";
        Guard.Check(p!=null && p.schema==1 && p.edition==ReleaseKey.Edition && Guard.IsVersion(p.from) && Guard.IsVersion(p.version)
            && new Version(p.version)>new Version(p.from) && p.files!=null && p.files.Length>0 && p.files.Length<=50000
            && Guard.IsHash(p.baseAsar) && Guard.IsHash(p.nextAsar) && Guard.IsHash(p.baseExe) && Guard.IsHash(p.nextExe)
            && Guard.IsHash(p.body) && p.bytes>=0 && p.bytes<=Int32.MaxValue && p.notes!=null && p.notes.Length<=4000,error);
        long body = 0;
        bool app=false,exe=p.baseExe==p.nextExe;
        var paths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var e in p.files) {
            Guard.Check(e!=null && Guard.IsProgramPath(e.path) && paths.Add(e.path) && e.before!=e.after
              && (e.before==null || Guard.IsHash(e.before)) && (e.after==null || Guard.IsHash(e.after))
              && e.size>=0 && e.size<=1073741824 && (e.after!=null || e.size==0) && e.ops!=null,error);
            if (e.path=="resources/app.asar") app=e.before==p.baseAsar && e.after==p.nextAsar;
            if (e.path==ReleaseKey.Product+".exe") exe=e.before==p.baseExe && e.after==p.nextExe;
            long size=0;
            foreach (var op in e.ops) {
                Guard.Check(op!=null && op.Length==3 && op[1]>0 &&
                  ((op[0]==0 && op[2]>=0 && e.before!=null) ||
                   (op[0]==1 && op[1]<=2097152 && op[2]>0 && op[2]<=2200000)),error);
                size+=op[1];
                if (op[0]==1) body+=op[2];
            }
            Guard.Check(size==e.size,error);
        }
        Guard.Check(app && exe && body==p.bytes,error);
    }
    private void Copy(Stream input, Stream output, int count) {
        while (count>0) {
            int n=input.Read(buffer,0,Math.Min(count,buffer.Length));
            if (n==0) throw new InvalidDataException("重建数据不完整。");
            output.Write(buffer,0,n);
            count-=n;
        }
    }
    internal void Stage(Entry e, string old, string output) {
        if (e.after==null) return;
        using (var src=e.before==null?null:File.OpenRead(old))
        using (var dst=new FileStream(output,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
            foreach (var op in e.ops) {
                if (op[0]==0) {
                    Guard.Check((long)op[2]+op[1]<=src.Length,"旧版本文件长度不一致。");
                    src.Position=op[2];
                    Copy(src,dst,op[1]);
                } else {
                    using (var ms=new MemoryStream(Guard.ReadExactly(source,op[2]),false))
                    using (var raw=new DeflateStream(ms,CompressionMode.Decompress)) {
                        Copy(raw,dst,op[1]);
                        Guard.Check(raw.ReadByte()==-1,"差分块长度不符。");
                    }
                }
            }
            dst.Flush(true);
        }
        Guard.Check(Guard.Hash(output)==e.after,"新文件校验失败，已停止更新。");
    }
}

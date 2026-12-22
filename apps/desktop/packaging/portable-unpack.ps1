# portable-release.mjs 将本模板和两份 ZIP 的名称、摘要写入同一个 CMD。参数来自本次构建。
# 每行结尾保留语句分隔符，打包时折叠成一条 PowerShell 命令。
$ErrorActionPreference = 'Stop';
$root = $env:KB_PAIR_ROOT;
$dest = [IO.Path]::Combine($root, '{{FOLDER}}');
$stage = [IO.Path]::Combine($root, '.unpack-' + [IO.Path]::GetRandomFileName());
$streams = @();
try {
  Add-Type -AssemblyName System.IO.Compression.FileSystem;
  if (Test-Path -LiteralPath $dest) { throw ('目标已存在，已保留原目录。请换一个空文件夹解压。' + $dest) };
  $parts = @(@{ name = '{{PROGRAM}}'; hash = '{{PROGRAM_SHA}}' }, @{ name = '{{SFX}}'; hash = '{{SFX_SHA}}' });
  foreach ($part in $parts) {
    $file = [IO.Path]::Combine($root, $part.name);
    if (![IO.File]::Exists($file)) { throw ('请把两个 ZIP 和解压脚本放在同一个文件夹。缺少 ' + $part.name) };
    Write-Host ('正在核对 ' + $part.name);
    $stream = [IO.File]::OpenRead($file);
    $streams += $stream;
    $sha = [Security.Cryptography.SHA256]::Create();
    try { $actual = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '') } finally { $sha.Dispose() };
    if ($actual -ne $part.hash) { throw ($part.name + ' 校验失败，请重新取得这一版的原始压缩包。') };
  };
  foreach ($stream in $streams) {
    Write-Host ('正在解压 ' + [IO.Path]::GetFileName($stream.Name));
    [IO.Compression.ZipFile]::ExtractToDirectory($stream.Name, $stage, [Text.Encoding]::UTF8);
  };
  $lib = [IO.Path]::Combine($stage, '素材', '无版权音效');
  if (![IO.File]::Exists([IO.Path]::Combine($stage, 'ClipMaster9527Open.exe')) -or ![IO.File]::Exists([IO.Path]::Combine($lib, 'catalog.json'))) { throw '缺少主程序或音效目录清单。' };
  $count = [IO.Directory]::GetFiles($lib, '*.ogg', [IO.SearchOption]::AllDirectories).Length;
  if ($count -ne {{COUNT}}) { throw '音效包解压不完整。' };
  [IO.Directory]::Move($stage, $dest);
  Write-Host ('已解压便携版并安装 ' + $count + ' 个音效。请双击下方程序。') -ForegroundColor Green;
  Write-Host ([IO.Path]::Combine($dest, 'ClipMaster9527Open.exe'));
} catch {
  Write-Host $_.Exception.Message -ForegroundColor Red;
  if ([IO.Directory]::Exists($stage)) { Write-Host ('未完成的临时目录 ' + $stage) };
  exit 1;
} finally {
  foreach ($stream in $streams) { $stream.Dispose() };
};

# PowerShell 7, Windows. Keep the DPAPI key outside the working tree and all artifacts.
[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet('init','sign')][string]$Mode,
  [Parameter(Mandatory)][string]$KeyFile,
  [Parameter(Mandatory)][string]$Trust,
  [string]$InputFile,
  [ValidateSet('open','pro')][string]$Edition
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if (!$IsWindows) { throw 'Windows is required for DPAPI.' }
$rsa = [System.Security.Cryptography.RSA]::Create(3072)
$scope = [System.Security.Cryptography.DataProtectionScope]::CurrentUser
$secret = $null
try {
  if ($Mode -eq 'init') {
    if (!$Edition -or (Test-Path -LiteralPath $KeyFile) -or (Test-Path -LiteralPath $Trust)) {
      throw 'Supply an edition and two new paths. Never overwrite a release key.'
    }
    $secret = $rsa.ExportPkcs8PrivateKey()
    $encrypted = [System.Security.Cryptography.ProtectedData]::Protect($secret, $null, $scope)
    $fs = [IO.File]::Open($KeyFile,'CreateNew','Write','None')
    try { $fs.Write($encrypted) } finally { $fs.Dispose() }
    $pub = $rsa.ExportParameters($false)
    $product = if ($Edition -eq 'open') { 'ClipMaster9527Open' } else { 'ClipMaster9527' }
    $public = [ordered]@{
      edition=$Edition
      product=$product
      modulus=[Convert]::ToBase64String($pub.Modulus)
      exponent=[Convert]::ToBase64String($pub.Exponent)
    }
    [IO.File]::WriteAllText($Trust,($public | ConvertTo-Json)+"`n",[Text.UTF8Encoding]::new($false))
    return
  }
  $config = Get-Content -LiteralPath $Trust -Raw | ConvertFrom-Json
  $secret = [System.Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($KeyFile),$null,$scope)
  $used = 0
  $rsa.ImportPkcs8PrivateKey($secret,[ref]$used)
  if ($used -ne $secret.Length -or $config.modulus -cne [Convert]::ToBase64String($rsa.ExportParameters($false).Modulus)) {
    throw 'Key does not match the release trust anchor.'
  }
  $sig = $rsa.SignData([IO.File]::ReadAllBytes($InputFile),[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
  [Console]::Write([Convert]::ToBase64String($sig))
} finally {
  if ($null -ne $secret) { [System.Array]::Clear($secret,0,$secret.Length) }
  $rsa.Dispose()
}

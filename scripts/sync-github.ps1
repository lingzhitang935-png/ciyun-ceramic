param(
  [Parameter(Mandatory = $true)]
  [string]$TokenFile,
  [string]$Message = "chore: sync source & live site"
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Owner = "lingzhitang935-png"
$Repo = "ciyun-ceramic"
$Root = (Get-Location).Path
$Token = (Get-Content -Path $TokenFile -Raw).Trim()

if (-not $Token) {
  throw "GitHub token file is empty."
}

$Headers = @{
  "Authorization"        = "Bearer $Token"
  "Accept"               = "application/vnd.github+json"
  "X-GitHub-Api-Version" = "2022-11-28"
  "User-Agent"           = "ciyun-ceramic-sync"
}

function Invoke-GhApi {
  param(
    [string]$Endpoint,
    [string]$Method = "GET",
    $Body = $null
  )
  $uri = "https://api.github.com/repos/$Owner/$Repo$Endpoint"
  $params = @{
    Uri         = $uri
    Method      = $Method
    Headers     = $Headers
    TimeoutSec  = 60
  }
  if ($null -ne $Body) {
    $params.ContentType = "application/json; charset=utf-8"
    $json = $Body | ConvertTo-Json -Depth 10 -Compress
    $params.Body = [System.Text.Encoding]::UTF8.GetBytes($json)
  }

  for ($attempt = 1; $attempt -le 3; $attempt++) {
    try {
      return Invoke-RestMethod @params
    } catch {
      if ($attempt -eq 3) { throw }
      Start-Sleep -Seconds 2
    }
  }
}

function Get-ProjectFiles {
  param([string]$BaseDir)
  $ignoreDirs = @("node_modules", "dist", ".git")
  $ignoreFiles = @("ciyun-ceramic-dist.zip", ".env", ".env.local")

  $all = Get-ChildItem -Path $BaseDir -Recurse -File
  $result = @()
  foreach ($f in $all) {
    $rel = $f.FullName.Substring($BaseDir.Length + 1).Replace('\', '/')
    $parts = $rel.Split('/')
    $skip = $false
    foreach ($d in $ignoreDirs) {
      if ($parts -contains $d) { $skip = $true; break }
    }
    if ($skip -or ($ignoreFiles -contains $f.Name)) { continue }
    $result += [PSCustomObject]@{ Full = $f.FullName; Rel = $rel }
  }
  return $result
}

function Sync-Branch {
  param(
    [string]$BranchName,
    [array]$Files,
    [string]$CommitMsg
  )
  Write-Output "Syncing $($Files.Count) files to branch '$BranchName'..."

  $parentSha = $null
  $refExists = $false
  try {
    $refData = Invoke-GhApi -Endpoint "/git/ref/heads/$BranchName"
    $parentSha = $refData.object.sha
    $refExists = $true
  } catch {
    try {
      $mainRef = Invoke-GhApi -Endpoint "/git/ref/heads/main"
      $parentSha = $mainRef.object.sha
    } catch {
      $parentSha = $null
    }
  }

  $treeItems = @()
  $count = 0
  foreach ($f in $Files) {
    $bytes = [System.IO.File]::ReadAllBytes($f.Full)
    $b64 = [System.Convert]::ToBase64String($bytes)
    $blob = Invoke-GhApi -Endpoint "/git/blobs" -Method "POST" -Body @{
      content  = $b64
      encoding = "base64"
    }
    $treeItems += @{
      path = $f.Rel
      mode = "100644"
      type = "blob"
      sha  = $blob.sha
    }
    $count++
    if ($count % 10 -eq 0 -or $count -eq $Files.Count) {
      Write-Output "  uploaded $count / $($Files.Count) blobs..."
    }
  }

  $tree = Invoke-GhApi -Endpoint "/git/trees" -Method "POST" -Body @{
    tree = $treeItems
  }

  $commitBody = @{
    message = $CommitMsg
    tree    = $tree.sha
  }
  $parentsJson = if ($parentSha) { "[`"$parentSha`"]" } else { "[]" }
  $commitJson = "{`"message`":$(($CommitMsg | ConvertTo-Json)),`"tree`":`"$($tree.sha)`",`"parents`":$parentsJson}"
  $commit = Invoke-RestMethod -Uri "https://api.github.com/repos/$Owner/$Repo/git/commits" -Method "POST" -Headers $Headers -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($commitJson)) -TimeoutSec 60

  if ($refExists) {
    Invoke-GhApi -Endpoint "/git/refs/heads/$BranchName" -Method "PATCH" -Body @{
      sha   = $commit.sha
      force = $true
    } | Out-Null
  } else {
    Invoke-GhApi -Endpoint "/git/refs" -Method "POST" -Body @{
      ref = "refs/heads/$BranchName"
      sha = $commit.sha
    } | Out-Null
  }

  Write-Output "[OK] Branch '$BranchName' updated -> $($commit.sha.Substring(0, 7))"
}

# 1. Sync full source code to 'source' branch
$sourceFiles = Get-ProjectFiles -BaseDir $Root
Sync-Branch -BranchName "source" -Files $sourceFiles -CommitMsg "$Message [source]"

# 2. Sync built production dist/ to 'main' branch (auto-updates GitHub Pages!)
$distDir = Join-Path $Root "dist"
if (-not (Test-Path $distDir)) {
  throw "dist/ folder not found. Run npm.cmd run build first."
}
$distFiles = Get-ProjectFiles -BaseDir $distDir
Sync-Branch -BranchName "main" -Files $distFiles -CommitMsg "$Message [pages-dist]"

Write-Output "ALL_SYNCED_OK: https://$Owner.github.io/$Repo/"

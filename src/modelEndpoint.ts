// Shared by the settings UI and the main process. The renderer only displays a
// warning; permission to use a remote HTTP URL is granted in the main process.
export function modelBase(value: string) {
  const raw = value.trim();
  if (!/^https?:\/\/[^/\\\s]/i.test(raw) || /[\\\u0000-\u001f\u007f]/.test(raw))
    throw Error("接口地址格式无效。");
  const url = new URL(raw);
  if (
    url.username ||
    url.password ||
    url.href.includes("?") ||
    url.href.includes("#")
  )
    throw Error("接口地址不能包含账号、密码、查询参数或片段。");
  return url.href.replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
}
export function remoteHttp(value: string) {
  try {
    const u = new URL(value);
    return (
      u.protocol === "http:" &&
      !["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)
    );
  } catch {
    return false;
  }
}

// Keep test-only approvals in this account session. Only an explicit save can
// remember matching endpoints across restarts. Backups never transport consent.
export function httpPermissions(confirm: (url: string) => boolean) {
  const allowed = new Set<string>();
  function restore(urls: string[], saved: unknown) {
    allowed.clear();
    if (Array.isArray(saved))
      for (const url of urls)
        if (remoteHttp(url) && saved.includes(url)) allowed.add(url);
  }
  function approve(url: string) {
    if (!remoteHttp(url) || allowed.has(url)) return true;
    if (!confirm(url)) return false;
    allowed.add(url);
    return true;
  }
  function forSave(urls: string[]) {
    const remote = [...new Set(urls.filter(remoteHttp))];
    for (const url of remote)
      if (!approve(url)) throw Error("已取消保存，原配置未更改。");
    return remote;
  }
  return { restore, approve, forSave };
}

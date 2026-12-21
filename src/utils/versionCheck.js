/**
 * 靜態部署版本檢測工具 (Static Build Version Checker)
 * - 透過不快取的 ./version.json 比對線上建置版本號與 Git Build Hash
 * - 偵測到新版時可一鍵清除舊版 Service Worker App Shell 快取並重載
 */

export async function checkStaticVersion({
  currentVersion,
  currentBuildHash,
  fetchImpl = typeof fetch === 'function' ? fetch : null
}) {
  if (!fetchImpl) {
    return { status: 'error', error: 'fetch_unavailable' };
  }

  let timer = null;
  try {
    let signal;
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      signal = AbortSignal.timeout(6000);
    } else if (typeof AbortController !== 'undefined') {
      const controller = new AbortController();
      timer = setTimeout(() => controller.abort(), 6000);
      signal = controller.signal;
    }
    const res = await fetchImpl(`./version.json?t=${Date.now()}`, {
      cache: 'no-store',
      ...(signal ? { signal } : {})
    });
    if (!res || !res.ok) {
      return { status: 'error', error: `http_${res?.status || 'unknown'}` };
    }
    const data = await res.json();
    if (!data || typeof data.version !== 'string') {
      return { status: 'error', error: 'invalid_payload' };
    }

    const remoteVersion = data.version;
    const remoteBuildHash = data.buildHash || '';
    const remoteBuildTime = data.buildTime || '';

    const versionChanged = Boolean(currentVersion && remoteVersion !== currentVersion);
    const hashChanged = Boolean(
      currentBuildHash &&
        remoteBuildHash &&
        currentBuildHash !== 'local' &&
        remoteBuildHash !== 'local' &&
        remoteBuildHash !== currentBuildHash
    );

    if (versionChanged || hashChanged) {
      return {
        status: 'update_available',
        remoteVersion,
        remoteBuildHash,
        remoteBuildTime
      };
    }

    return {
      status: 'latest',
      remoteVersion,
      remoteBuildHash,
      remoteBuildTime
    };
  } catch {
    return { status: 'error', error: 'network_error' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function applyStaticUpdate() {
  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith('japan-map-shell-') || k.startsWith('japan-map-data-'))
          .map((k) => caches.delete(k))
      );
    }
    if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update().catch(() => {})));
    }
  } catch {
    // Fallback to direct reload
  }
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

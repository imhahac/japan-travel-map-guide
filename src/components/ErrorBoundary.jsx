import React from 'react';
import { applyStaticUpdate } from '../utils/versionCheck.js';

function isChunkLoadFailure(error) {
  const msg = String(error?.message || error || '');
  const name = String(error?.name || '');
  return (
    name === 'ChunkLoadError' ||
    /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed/i.test(msg)
  );
}

/**
 * 全域及 Lazy Modal 共用錯誤邊界
 * - 捕捉動態分包載入失敗（如離線斷線或版本更新後舊 Hash 失效），提示一鍵清理快取並重新載入
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error) {
    if (typeof this.props.onError === 'function') {
      this.props.onError(error);
    }
  }

  handleReset = () => {
    if (isChunkLoadFailure(this.state.error)) {
      applyStaticUpdate();
      return;
    }
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isChunkErr = isChunkLoadFailure(this.state.error);
    const { compact = false, title, onClose } = this.props;

    if (compact) {
      return (
        <div className="modal-backdrop" role="alertdialog" aria-modal="true" aria-label={title || '元件載入失敗'} onClick={onClose}>
          <div className="error-boundary-card" onClick={(e) => e.stopPropagation()}>
            <h4>{title || (isChunkErr ? '模組檔案無法載入' : '畫面發生預期外錯誤')}</h4>
            <p>
              {isChunkErr
                ? '可能因為裝置目前離線，或網站剛發布新版本導致舊程式區塊已更新。'
                : '點擊下方按鈕重試；若持續失敗請更新並重載頁面。'}
            </p>
            <div className="error-boundary-actions">
              <button type="button" className="btn-action btn-primary" onClick={this.handleReset}>
                {isChunkErr ? '更新快取並重載' : '重試'}
              </button>
              {onClose && (
                <button type="button" className="btn-action btn-secondary" onClick={onClose}>
                  關閉
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="error-boundary-fullscreen" role="alert">
        <div className="error-boundary-card">
          <h3>{isChunkErr ? '靜態資源版本已更新或無法連線' : '頁面暫時無法顯示'}</h3>
          <p>
            {isChunkErr
              ? '系統偵測到新版本部署或離線載入逾時，請點擊下方按鈕刷新最新靜態資源。'
              : '抱歉，應用程式遭遇未預期狀況，您的收藏清單仍安全儲存在瀏覽器中。'}
          </p>
          <div className="error-boundary-actions">
            <button type="button" className="btn-action btn-primary" onClick={() => applyStaticUpdate()}>
              重新載入最新版
            </button>
            {!isChunkErr && (
              <button type="button" className="btn-action btn-secondary" onClick={this.handleReset}>
                嘗試恢復畫面
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}

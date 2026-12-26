import React, { lazy, Suspense } from 'react';
import TaxiAddressModal from './TaxiAddressModal.jsx';
import SpotEmbedModal from './SpotEmbedModal.jsx';
import ManualPinModal from './ManualPinModal.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import { MAX_COMPARE_HOTELS } from '../utils/hotelCompare.js';

const CollectionsModal = lazy(() => import('./CollectionsModal.jsx'));
const HotelCompareModal = lazy(() => import('./HotelCompareModal.jsx'));
const PhrasebookModal = lazy(() => import('./PhrasebookModal.jsx'));
const CurrencyTaxModal = lazy(() => import('./CurrencyTaxModal.jsx'));
const TaxReceiptModal = lazy(() => import('./TaxReceiptModal.jsx'));

export default function AppModals({
  compareHotels,
  onOpenCompareModal,
  onClearCompareHotels,
  onRemoveCompareHotel,
  isCompareModalOpen,
  onCloseCompareModal,
  combinedSpots,
  categoryCounts = {},
  stations,
  onFocusHotel,
  isCollectionsModalOpen,
  onCloseCollectionsModal,
  collectionsState,
  resolveShardsForSpotIds,
  ensureShardsLoaded,
  onSelectCollectionGroup,
  onCreateGroup,
  onRenameGroup,
  onDeleteGroup,
  onImportJson,
  activeGroupId,
  manualPinCoords,
  onSaveManualPin,
  onCloseManualPin,
  taxiCardSpot,
  onCloseTaxiCard,
  embedPreview,
  onCloseEmbedPreview,
  phrasebookModal,
  onClosePhrasebook,
  currencyModal,
  onSelectTaxFreeBrandOnMap,
  onCloseCurrencyModal,
  isReceiptModalOpen,
  receipts,
  onSaveReceipt,
  onToggleReceiptFlag,
  onRemoveReceipt,
  onClearReceipts,
  onOpenReceiptModal,
  onCloseReceiptModal,
  onOpenCurrencyFromReceipt,
  showToast
}) {
  return (
    <>
      {compareHotels.length > 0 && !isCompareModalOpen && (
        <div className="floating-compare-tray" role="region" aria-label="飯店 PK 比較托盤">
          <span className="compare-tray-text">
            ⚖️ 已選 <strong>{compareHotels.length}</strong>/{MAX_COMPARE_HOTELS} 間飯店
          </span>
          <button
            type="button"
            className="compare-tray-go"
            disabled={compareHotels.length < 2}
            onClick={onOpenCompareModal}
          >
            {compareHotels.length < 2 ? '再選 1 間即可 PK' : '開始 PK 比較'}
          </button>
          <button type="button" className="banner-reset-btn" onClick={onClearCompareHotels}>
            清空
          </button>
        </div>
      )}

      {isCollectionsModalOpen && (
        <ErrorBoundary compact title="收藏視窗載入失敗" onClose={onCloseCollectionsModal}>
          <Suspense fallback={null}>
            <CollectionsModal
              isOpen={isCollectionsModalOpen}
              onClose={onCloseCollectionsModal}
              collectionsState={collectionsState}
              allSpots={combinedSpots}
              categoryCounts={categoryCounts}
              spotsById={new Map(combinedSpots.map((s) => [s.id, s]))}
              resolveShardsForSpotIds={resolveShardsForSpotIds}
              ensureShardsLoaded={ensureShardsLoaded}
              onSelectGroup={onSelectCollectionGroup}
              onCreateGroup={(name) => {
                onCreateGroup(name);
                showToast(`已建立分組「${name}」`);
              }}
              onRenameGroup={(groupId, name) => {
                onRenameGroup(groupId, name);
                showToast(`已重新命名為「${name}」`);
              }}
              onDeleteGroup={(groupId) => {
                onDeleteGroup(groupId);
                showToast('已刪除該分組');
              }}
              onImportJson={onImportJson}
              onNotify={showToast}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {isCompareModalOpen && (
        <ErrorBoundary compact title="飯店 PK 比較視窗載入失敗" onClose={onCloseCompareModal}>
          <Suspense fallback={null}>
            <HotelCompareModal
              isOpen={isCompareModalOpen}
              hotels={compareHotels}
              allSpots={combinedSpots}
              stations={stations}
              onRemoveHotel={onRemoveCompareHotel}
              onClearAll={onClearCompareHotels}
              onFocusHotel={onFocusHotel}
              onClose={onCloseCompareModal}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {manualPinCoords && (
        <ManualPinModal
          key={`${manualPinCoords.lat},${manualPinCoords.lng}`}
          coords={manualPinCoords}
          groups={collectionsState.groups}
          activeGroupId={activeGroupId}
          onSave={onSaveManualPin}
          onClose={onCloseManualPin}
        />
      )}

      <TaxiAddressModal spot={taxiCardSpot} onClose={onCloseTaxiCard} />

      <SpotEmbedModal
        spot={embedPreview?.spot || null}
        initialMode={embedPreview?.mode || 'streetview'}
        onClose={onCloseEmbedPreview}
      />

      {phrasebookModal && (
        <ErrorBoundary compact title="日語溝通卡載入失敗" onClose={onClosePhrasebook}>
          <Suspense fallback={null}>
            <PhrasebookModal
              isOpen={Boolean(phrasebookModal)}
              spot={phrasebookModal.spot || null}
              onClose={onClosePhrasebook}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {currencyModal && (
        <ErrorBoundary compact title="免稅試算器載入失敗" onClose={onCloseCurrencyModal}>
          <Suspense fallback={null}>
            <CurrencyTaxModal
              key={`${currencyModal.spotBrand || currencyModal.spotName || 'global'}-${currencyModal.initialTab || 'calc'}`}
              isOpen={Boolean(currencyModal)}
              spotName={currencyModal.spotName || ''}
              spotBrand={currencyModal.spotBrand || ''}
              initialTab={currencyModal.initialTab || 'calc'}
              receiptsCount={receipts?.length || 0}
              onSaveReceipt={(payload) => {
                onSaveReceipt?.(payload);
                showToast('已存入 2026/11 退稅收據紀錄本');
              }}
              onOpenReceiptModal={() => {
                onCloseCurrencyModal?.();
                onOpenReceiptModal?.();
              }}
              onSelectBrandOnMap={onSelectTaxFreeBrandOnMap}
              onClose={onCloseCurrencyModal}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {isReceiptModalOpen && (
        <ErrorBoundary compact title="退稅收據本載入失敗" onClose={onCloseReceiptModal}>
          <Suspense fallback={null}>
            <TaxReceiptModal
              isOpen={isReceiptModalOpen}
              receipts={receipts || []}
              onAddReceipt={(payload) => {
                onSaveReceipt?.(payload);
                showToast('已新增退稅收據紀錄');
              }}
              onToggleReceiptFlag={onToggleReceiptFlag}
              onRemoveReceipt={onRemoveReceipt}
              onClearReceipts={onClearReceipts}
              onOpenCalc={onOpenCurrencyFromReceipt}
              onClose={onCloseReceiptModal}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </>
  );
}

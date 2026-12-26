import { useState, useEffect, useCallback, useRef } from 'react';
import {
  loadTaxReceipts,
  saveTaxReceipts,
  createTaxReceiptRecord
} from '../utils/taxReceiptsStorage.js';

export function useTaxReceipts(onStorageError) {
  const [taxReceipts, setTaxReceipts] = useState(() => loadTaxReceipts());
  const receiptsRef = useRef(taxReceipts);
  useEffect(() => {
    receiptsRef.current = taxReceipts;
    try {
      saveTaxReceipts(taxReceipts);
    } catch {
      onStorageError?.('裝置儲存空間不足，退稅收據可能無法保存');
    }
  }, [taxReceipts, onStorageError]);

  const handleSaveTaxReceipt = useCallback((payload) => {
    const rec = createTaxReceiptRecord(payload);
    if (!rec) return;
    setTaxReceipts((prev) => [rec, ...prev].slice(0, 200));
  }, []);

  const handleToggleTaxReceiptFlag = useCallback((id, field) => {
    if (field !== 'customsChecked' && field !== 'refundReceived') return;
    setTaxReceipts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: !item[field] } : item))
    );
  }, []);

  const handleRemoveTaxReceipt = useCallback((id) => {
    setTaxReceipts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleClearTaxReceipts = useCallback(() => {
    setTaxReceipts([]);
  }, []);

  const handleMergeTaxReceipts = useCallback((incoming) => {
    if (!Array.isArray(incoming) || incoming.length === 0) return 0;
    const existingIds = new Set((receiptsRef.current || []).map((r) => r.id));
    const nextNew = incoming.filter((r) => r && r.id && !existingIds.has(r.id));
    if (nextNew.length === 0) return 0;
    setTaxReceipts((prev) => {
      const prevIds = new Set(prev.map((r) => r.id));
      const deduped = nextNew.filter((r) => !prevIds.has(r.id));
      if (deduped.length === 0) return prev;
      return [...deduped, ...prev].slice(0, 200);
    });
    return nextNew.length;
  }, []);

  return {
    taxReceipts,
    handleSaveTaxReceipt,
    handleToggleTaxReceiptFlag,
    handleRemoveTaxReceipt,
    handleClearTaxReceipts,
    handleMergeTaxReceipts
  };
}

import { useState, useEffect, useCallback } from 'react';
import {
  loadTaxReceipts,
  saveTaxReceipts,
  createTaxReceiptRecord
} from '../utils/taxReceiptsStorage.js';

export function useTaxReceipts() {
  const [taxReceipts, setTaxReceipts] = useState(() => loadTaxReceipts());

  useEffect(() => {
    saveTaxReceipts(taxReceipts);
  }, [taxReceipts]);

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
    let added = 0;
    setTaxReceipts((prev) => {
      const existingIds = new Set(prev.map((r) => r.id));
      const nextNew = incoming.filter((r) => r && r.id && !existingIds.has(r.id));
      added = nextNew.length;
      if (nextNew.length === 0) return prev;
      return [...nextNew, ...prev].slice(0, 200);
    });
    return added;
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

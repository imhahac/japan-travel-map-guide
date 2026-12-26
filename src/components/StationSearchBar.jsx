import React, { useState, useRef, useEffect } from 'react';
import { Search, X, Train } from 'lucide-react';

export default function StationSearchBar({ stations = [], selectedStation, onSelectStation, onClearStation }) {
  const [query, setQuery] = useState(selectedStation?.name || '');
  const [prevStationName, setPrevStationName] = useState(selectedStation?.name || '');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const wrapperRef = useRef(null);

  // Sync query when selectedStation prop changes externally (without useEffect setState)
  const nextStationName = selectedStation?.name || '';
  if (nextStationName !== prevStationName) {
    setPrevStationName(nextStationName);
    setQuery(nextStationName);
  }

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredStations = query.trim()
    ? stations.filter(s =>
        s.name.toLowerCase().includes(query.toLowerCase()) ||
        (s.prefecture && s.prefecture.toLowerCase().includes(query.toLowerCase())) ||
        (s.line && s.line.toLowerCase().includes(query.toLowerCase()))
      ).slice(0, 10)
    : stations.slice(0, 8); // show top 8 stations when empty

  const handleSelect = (st) => {
    setQuery(st.name);
    setIsOpen(false);
    onSelectStation(st);
  };

  const handleClear = () => {
    setQuery('');
    setIsOpen(false);
    onClearStation();
  };

  const handleKeyDown = (e) => {
    if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
    if (!isOpen) {
      if (e.key === 'ArrowDown') setIsOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredStations.length === 0) return;
      setHighlightIdx((prev) => (prev + 1) % filteredStations.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredStations.length === 0) return;
      setHighlightIdx((prev) => (prev - 1 + filteredStations.length) % filteredStations.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightIdx >= 0 && highlightIdx < filteredStations.length) {
        handleSelect(filteredStations[highlightIdx]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div className="search-container" ref={wrapperRef}>
      <div className="search-input-wrapper">
        <Search size={18} className="search-icon" />
        <input
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls="station-search-listbox"
          aria-autocomplete="list"
          className="search-input"
          placeholder="搜尋車站 (例如: 新宿、札幌、博多、東京)..."
          aria-label="搜尋車站生活圈"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setHighlightIdx(0);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
        />
        {query && (
          <button type="button" className="search-clear-btn" onClick={handleClear} title="清除搜尋" aria-label="清除搜尋">
            <X size={16} />
          </button>
        )}
      </div>

      {isOpen && (
        <div id="station-search-listbox" className="autocomplete-dropdown" role="listbox">
          <div style={{ padding: '0.4rem 0.85rem', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, borderBottom: '1px solid var(--border)' }}>
            {query.trim() ? `符合「${query}」的車站` : '熱門日本樞紐車站'}
          </div>

          {filteredStations.length === 0 ? (
            <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              找不到符合的車站，請嘗試輸入如「新宿」、「上野」或「京都」
            </div>
          ) : (
            filteredStations.map((st, idx) => (
              <div
                key={st.name + idx}
                role="option"
                aria-selected={idx === highlightIdx}
                tabIndex={0}
                className={`autocomplete-item ${idx === highlightIdx ? 'active' : ''}`}
                onClick={() => handleSelect(st)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelect(st);
                  }
                }}
              >
                <div className="station-suggest-left">
                  <Train size={16} color="var(--primary-text, #00489d)" />
                  <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>{st.name}</span>
                  <span className="station-badge">{st.prefecture}</span>
                </div>
                <div className="station-suggest-count">
                  {st.count} 間周邊飯店/店家
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

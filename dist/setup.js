/* Preparazione partita: riepilogo, opzioni solo se servono, pedina scelta in vista */
(() => {
  const $ = (q) => document.querySelector(q);
  const label = (q) => $(q + ' .active')?.firstChild?.textContent.trim() || '';
  function refresh() {
    const mode = $('#modeGrid .active')?.dataset.mode;
    ['#betGrid', '#betLabel'].forEach((q) => { const el = $(q); if (el) el.style.display = mode === 'board' ? '' : 'none'; });
    const n = Number($('#countGrid .active')?.dataset.count || 1);
    const theme = label('#boardWorldSwitch').replace(/^\P{L}+/u, '');
    const out = $('#setupSummary');
    if (out) out.textContent = [n === 1 ? '1 giocatore' : n + ' giocatori', theme, label('#modeGrid'), label('#timerGrid'), label('#goalGrid')].filter(Boolean).join(' · ');
    document.querySelectorAll('.look-row').forEach((row) => {
      const on = row.querySelector('.look-token.on');
      if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - row.clientWidth / 2 + on.clientWidth / 2;
    });
  }
  document.addEventListener('click', () => setTimeout(refresh, 60));
  refresh();
})();
